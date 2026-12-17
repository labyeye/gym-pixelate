"""
NestGym payment OCR service (internal, only the Node backend calls it).

POST /screenshot  member's UPI payment screenshot -> {utr, amount, text}
POST /statement   owner's UPI app / bank export (xlsx, xls, csv, pdf) -> {rows: [{utr, amounts, credit, text}]}

The backend does the matching (claim UTR == statement UTR and the amount agrees) and books the payment.
Run:  PAYMENT_OCR_API_KEY=<secret> uvicorn main:app --host 127.0.0.1 --port 8092
"""

import csv
import io
import os
import re

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile

API_KEY = os.environ.get("PAYMENT_OCR_API_KEY", "")
MAX_BYTES = 10 * 1024 * 1024

app = FastAPI(title="NestGym payment OCR")
_ocr = None


def ocr_engine():
    global _ocr
    if _ocr is None:  # model load takes a second; do it on first use, not at import
        from rapidocr_onnxruntime import RapidOCR

        _ocr = RapidOCR()
    return _ocr


def check_key(key):
    if API_KEY and key != API_KEY:
        raise HTTPException(401, "bad api key")


async def read(file: UploadFile):
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "file too large (10 MB max)")
    return data


# ---------------------------------------------------------------- text helpers

# a UTR / RRN is 12 digits; apps sometimes print it in groups ("4334 1234 5678")
UTR_RE = re.compile(r"(?<![\dA-Za-z])(\d(?:[ ]?\d){11})(?![\d])")
UTR_WORDS = re.compile(r"utr|upi\s*ref|ref(?:erence)?\s*(?:no|id|number)|rrn|upi\s*transaction\s*id|bank\s*ref", re.I)
# money: "₹1,500" "Rs. 1500.00" "INR 1,500" "1,500.00"; bare integers only count with a currency mark
MONEY_RE = re.compile(
    r"(?:(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d{1,2})?))|(?<![\d/.-])(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{2})(?![\d/])",
    re.I,
)
CREDIT_WORDS = re.compile(r"\b(credit(?:ed)?|cr|received|deposit|money\s+received)\b", re.I)
DEBIT_WORDS = re.compile(r"\b(debit(?:ed)?|dr|paid\s+to|withdrawal|sent\s+to)\b", re.I)


def utrs_in(text):
    out = []
    for m in UTR_RE.finditer(text or ""):
        u = m.group(1).replace(" ", "")
        if u not in out:
            out.append(u)
    return out


def money_in(text, skip=()):
    vals = []
    for m in MONEY_RE.finditer(text or ""):
        raw = (m.group(1) or m.group(2)).replace(",", "")
        if raw in skip:
            continue
        try:
            v = round(float(raw), 2)
        except ValueError:
            continue
        if 0 < v < 10_000_000 and v not in vals:
            vals.append(v)
    return vals


def credit_flag(text):
    c, d = CREDIT_WORDS.search(text or ""), DEBIT_WORDS.search(text or "")
    if c and not d:
        return True
    if d and not c:
        return False
    return None


# ---------------------------------------------------------------- screenshot


def read_screenshot(data):
    result, _ = ocr_engine()(data)
    boxes = []
    for box, text, _score in result or []:
        ys = [p[1] for p in box]
        boxes.append({"text": text.strip(), "y": min(ys), "x": min(p[0] for p in box), "h": max(ys) - min(ys)})
    boxes.sort(key=lambda b: (round(b["y"] / 12), b["x"]))  # reading order, rows ~12px tall
    lines = [b["text"] for b in boxes]

    # UTR: a 12-digit number on (or right after) a "UTR / UPI Ref / transaction ID" label wins over a stray one
    utr = None
    for i, line in enumerate(lines):
        if UTR_WORDS.search(line):
            found = utrs_in(line) or (utrs_in(lines[i + 1]) if i + 1 < len(lines) else [])
            if found:
                utr = found[0]
                break
    if not utr:
        anywhere = utrs_in("\n".join(lines))
        utr = anywhere[0] if len(anywhere) == 1 else None  # two candidates and no label: don't guess

    # amount: the success screen prints it in the biggest font, so take the tallest money-looking box
    amount, best_h = None, 0
    for b in boxes:
        t = b["text"].replace(" ", "")
        # OCR sometimes reads the "₹" sign as ? % or z, so allow one of those in front
        if re.fullmatch(r"(?:₹|rs\.?|inr|[?%z])?\d[\d,]*(?:\.\d{1,2})?", t, re.I) and len(t.replace(",", "")) < 10:
            digits = re.sub(r"^[^\d]+", "", t).replace(",", "")
            if b["h"] > best_h:
                try:
                    amount, best_h = round(float(digits), 2), b["h"]
                except ValueError:
                    pass
    labelled = money_in("\n".join(lines))
    if labelled and (amount is None or amount not in labelled):
        amount = labelled[0]  # an explicit ₹/Rs value beats the size guess
    return {"utr": utr, "amount": amount, "text": "\n".join(lines)}


@app.post("/screenshot")
async def screenshot(file: UploadFile = File(...), x_api_key: str = Header(default="")):
    check_key(x_api_key)
    return read_screenshot(await read(file))


# ---------------------------------------------------------------- statement

HEAD = {
    "credit": re.compile(r"credit|deposit|\bcr\b|received", re.I),
    "debit": re.compile(r"debit|withdraw|\bdr\b", re.I),
    "amount": re.compile(r"amount|amt", re.I),
    "type": re.compile(r"^\s*(type|cr\s*/\s*dr|dr\s*/\s*cr|txn\s*type|transaction\s*type)\s*$", re.I),
}


def rows_from_table(table):
    """Spreadsheet rows -> statement rows. Finds the header to know which column is credit / amount / type."""
    cols, out = {}, []
    for raw in table:
        cells = ["" if c is None else str(c).strip() for c in raw]
        if not any(cells):
            continue
        if not cols and not utrs_in(" ".join(cells)):
            found = {}
            for i, c in enumerate(cells):
                for k, rx in HEAD.items():
                    if k not in found and rx.search(c) and len(c) < 40:
                        found[k] = i
            if "amount" in found or "credit" in found:
                cols = found
            continue
        text = " | ".join(cells)
        utrs = utrs_in(text)
        if not utrs:
            continue

        def cell(k):
            i = cols.get(k)
            return cells[i] if i is not None and i < len(cells) else ""

        amounts = []
        for k in ("credit", "amount"):
            v = cell(k).replace(",", "").replace("₹", "").strip()
            try:
                if v and float(v) > 0:
                    amounts.append(round(float(v), 2))
            except ValueError:
                pass
        if not amounts:
            amounts = money_in(text, skip=utrs)
        credit = None
        if "credit" in cols and "debit" in cols:
            credit = bool(cell("credit").strip(" -0.")) or (False if cell("debit").strip(" -0.") else None)
        elif "type" in cols:
            credit = credit_flag(cell("type"))
        else:
            credit = credit_flag(text)
        for u in utrs:
            out.append({"utr": u, "amounts": amounts, "credit": credit, "text": text[:300]})
    return out


# a transaction starts on a line that begins with its date: "Nov 30, 2026", "30 Nov 2026", "30/11/2026", "2026-11-30"
MONTHS = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*"
DATE_START = re.compile(
    rf"^\s*(?:{MONTHS}\s+\d{{1,2}},?\s+\d{{4}}|\d{{1,2}}[\s-]{MONTHS}[\s-]\d{{2,4}}|\d{{1,2}}[/.-]\d{{1,2}}[/.-]\d{{2,4}}|\d{{4}}-\d{{2}}-\d{{2}})",
    re.I,
)


def rows_from_text(text):
    """PDF text: cut into transactions at each date line, then read UTR, amount and credit/debit per transaction."""
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    starts = [i for i, l in enumerate(lines) if DATE_START.match(l)]
    if starts:
        blocks = [lines[a:b] for a, b in zip(starts, starts[1:] + [len(lines)])]
    else:  # ponytail: no date lines found, so each UTR line + 2 lines above it; a new layout may need its own rule
        blocks = [lines[max(0, i - 2) : i + 1] for i, l in enumerate(lines) if utrs_in(l)]
    out = []
    for blk in blocks:
        block = "\n".join(blk)
        utrs = utrs_in(block)
        for u in utrs:
            out.append({"utr": u, "amounts": money_in(block, skip=utrs), "credit": credit_flag(block), "text": block[:300]})
    return out


def parse_statement(name, data, password=None):
    ext = os.path.splitext(name or "")[1].lower()
    if ext == ".pdf" or data[:4] == b"%PDF":
        import pdfplumber

        try:
            pdf = pdfplumber.open(io.BytesIO(data), password=password or None)
        except Exception as e:
            if "password" in str(e).lower():  # pdfminer says "PDFPasswordIncorrect"
                raise HTTPException(422, "This PDF is password protected. Enter its password and try again.")
            raise HTTPException(422, "Could not open this PDF")
        with pdf:
            text = "\n".join((p.extract_text() or "") for p in pdf.pages)
        if not text.strip():
            raise HTTPException(422, "This PDF has no text (a scan?). Export the statement as PDF or Excel from the app instead.")
        return rows_from_text(text)
    if ext in (".xlsx", ".xlsm") or data[:2] == b"PK":
        import openpyxl

        wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        rows = []
        for ws in wb.worksheets:
            rows += rows_from_table(ws.iter_rows(values_only=True))
        return rows
    if ext == ".xls" and data[:4] == b"\xd0\xcf\x11\xe0":
        import xlrd

        book = xlrd.open_workbook(file_contents=data)
        rows = []
        for sh in book.sheets():
            rows += rows_from_table(sh.row_values(r) for r in range(sh.nrows))
        return rows
    text = data.decode("utf-8-sig", errors="replace")
    if "<tr" in text.lower():  # many banks' ".xls" is really an HTML table
        table = []
        for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", text, re.I | re.S):
            cells = re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, re.I | re.S)
            table.append([re.sub(r"<[^>]+>|&nbsp;", " ", c).strip() for c in cells])
        return rows_from_table(table)
    try:
        dialect = csv.Sniffer().sniff(text[:4096], delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    return rows_from_table(csv.reader(io.StringIO(text), dialect))


@app.post("/statement")
async def statement(
    file: UploadFile = File(...),
    password: str = Form(default=""),
    x_api_key: str = Header(default=""),
):
    check_key(x_api_key)
    rows = parse_statement(file.filename, await read(file), password)
    return {"rows": rows}


@app.get("/health")
def health():
    return {"ok": True}
