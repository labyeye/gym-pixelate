"""Self-check: python test_main.py  (needs the requirements installed; builds its own sample files)."""

import io

import openpyxl
from PIL import Image, ImageDraw, ImageFont

from main import parse_statement, read_screenshot, rows_from_text


def font(size):
    for name in ("arial.ttf", "seguisym.ttf", "DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def phone_screenshot(lines):
    img = Image.new("RGB", (720, 1280), "white")
    d = ImageDraw.Draw(img)
    y = 80
    for text, size in lines:
        d.text((60, y), text, fill="black", font=font(size))
        y += size + 40
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def by_utr(rows):
    return {r["utr"]: r for r in rows}


# 1. PhonePe-style success screen: labelled UTR, big amount
shot = read_screenshot(phone_screenshot([
    ("Payment Successful", 34),
    ("Rs. 1,500", 72),
    ("Paid to IRON PARADISE GYM", 26),
    ("30 Nov 2026, 10:42 am", 22),
    ("Transaction ID", 22),
    ("T2511301042123456789", 22),
    ("UTR: 433412345678", 24),
]))
assert shot["utr"] == "433412345678", shot
assert shot["amount"] == 1500, shot

# 2. GPay-style: "UPI transaction ID" label, UTR on the next line, no currency word OCR can read
shot = read_screenshot(phone_screenshot([
    ("2,000", 80),
    ("Completed", 28),
    ("UPI transaction ID", 24),
    ("512398765432", 24),
    ("To: Iron Paradise Gym", 24),
]))
assert shot["utr"] == "512398765432", shot
assert shot["amount"] == 2000, shot

# 3. PhonePe statement PDF text: credit + debit, amount two lines above the UTR
pdf_text = """Date Transaction Details Type Amount
Nov 30, 2026 Received from RAHUL SHARMA CREDIT ₹1,500
10:42 am Transaction ID T2511301042123456789
UTR No. 433412345678
Credited to XXXXXX1234
Nov 29, 2026 Paid to ELECTRICITY BOARD DEBIT ₹2,300
08:10 pm Transaction ID T2511292010123456789
UTR No. 433300001111
Debited from XXXXXX1234
"""
rows = by_utr(rows_from_text(pdf_text))
assert rows["433412345678"]["amounts"] == [1500.0] and rows["433412345678"]["credit"] is True, rows
assert rows["433300001111"]["credit"] is False, rows

# 4. Paytm-style xlsx with a header row
wb = openpyxl.Workbook()
ws = wb.active
ws.append(["Statement for 9876543210"])
ws.append(["Date", "Activity", "Source/Destination", "UPI Ref No", "Amount", "Status"])
ws.append(["01/12/2026", "Received", "PRIYA", "512398765432", "2,000.00", "SUCCESS"])
ws.append(["01/12/2026", "Paid", "SHOP", "512300000000", "-450.00", "SUCCESS"])
buf = io.BytesIO()
wb.save(buf)
rows = by_utr(parse_statement("paytm.xlsx", buf.getvalue()))
assert rows["512398765432"]["amounts"] == [2000.0], rows

# 5. bank CSV: narration carries the UTR, separate withdrawal / deposit columns
csv_text = (
    "Txn Date,Description,Ref No,Withdrawal Amt,Deposit Amt,Balance\n"
    "02/12/2026,UPI/600011112222/AMIT/ybl,600011112222,,1800.00,25300.00\n"
    "02/12/2026,UPI/600033334444/RENT/okaxis,600033334444,5000.00,,20300.00\n"
)
rows = by_utr(parse_statement("bank.csv", csv_text.encode()))
assert rows["600011112222"]["credit"] is True and 1800.0 in rows["600011112222"]["amounts"], rows
assert rows["600033334444"]["credit"] is False, rows

print("all payment-ocr checks passed")
