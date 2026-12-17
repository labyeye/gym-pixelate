// Client for the internal Python payment OCR service (../payment-ocr-service): reads the UTR + amount off a
// member's UPI screenshot, and the transactions out of the owner's UPI app / bank statement export.
const fs = require("fs");
const path = require("path");

const URL_ = (process.env.PAYMENT_OCR_URL || "http://127.0.0.1:8092").replace(/\/$/, "");
const KEY = process.env.PAYMENT_OCR_API_KEY || "";

async function post(route, buffer, filename, fields = {}, timeoutMs = 30_000) {
  const form = new FormData();
  form.append("file", new Blob([buffer]), filename);
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  let res;
  try {
    res = await fetch(`${URL_}${route}`, {
      method: "POST",
      headers: KEY ? { "x-api-key": KEY } : {},
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    console.error(`[paymentOcr] ${route} unreachable at ${URL_}:`, err.cause?.code || err.name);
    const e = new Error("The payment reader is not running. Try again in a minute.");
    e.status = 424; // < 500 so the message reaches the owner in production
    throw e;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401)
      console.error("[paymentOcr] 401: PAYMENT_OCR_API_KEY differs between backend and payment-ocr-service");
    const e = new Error(
      res.status === 401
        ? "The payment reader is not set up correctly. Contact support."
        : typeof data.detail === "string"
          ? data.detail
          : "Could not read this file",
    );
    e.status = res.status === 401 ? 424 : 422;
    throw e;
  }
  return data;
}

/** {utr, amount} read off a screenshot on disk, or null when the reader is down (the claim still goes through). */
async function readScreenshot(filePath) {
  try {
    const out = await post("/screenshot", fs.readFileSync(filePath), path.basename(filePath));
    return { utr: out.utr || null, amount: Number(out.amount) || null };
  } catch (e) {
    console.error("[paymentOcr] screenshot not read:", e.message);
    return null;
  }
}

/** [{utr, amounts, credit, text}] from a statement file; throws a message the owner can act on. */
async function readStatement(buffer, filename, password) {
  const out = await post("/statement", buffer, filename, password ? { password } : {}, 120_000);
  return Array.isArray(out.rows) ? out.rows : [];
}

module.exports = { readScreenshot, readStatement };
