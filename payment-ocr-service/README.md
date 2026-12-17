# NestGym payment OCR service

Internal service, only the Node backend calls it (never expose it publicly).

- `POST /screenshot`: a member's UPI payment screenshot. Returns `{utr, amount, text}`.
- `POST /statement`: the owner's export from PhonePe / Paytm / their bank (`.xlsx`, `.xls`, `.csv`, `.pdf`, optional `password` field for locked PDFs). Returns `{rows: [{utr, amounts, credit, text}]}`.

The backend matches claim UTR + amount against the statement rows and books the verified payments.

## Setup

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python test_main.py          # self-check, prints "all payment-ocr checks passed"
```

The OCR model (rapidocr, ONNX) ships inside the pip package: no Tesseract or GPU needed.

## Run

```bash
PAYMENT_OCR_API_KEY=<shared-secret> uvicorn main:app --host 127.0.0.1 --port 8092
```

Backend `.env`:

```
PAYMENT_OCR_URL=http://127.0.0.1:8092
PAYMENT_OCR_API_KEY=<same shared-secret>
```

If the service is down, members can still type the UTR by hand, and the owner can confirm screenshots manually.
Statement import needs the service.
