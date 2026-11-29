const Setting = require("../models/Setting");
const Invoice = require("../models/Invoice");
const Member = require("../models/Member");
const PaymentLink = require("../models/PaymentLink");
const cashfree = require("./cashfreeService");
const { fail, r2, recordPayment } = require("./gym");

/*
 * Online fee collection through OUR Cashfree account with Easy Split (like Amazon pays its sellers):
 * the member pays on the /pay/<token> page, Cashfree settles the money to the gym's own bank account
 * (the gym is a Cashfree "vendor"), and the invoice is marked paid automatically (verify call + webhook).
 * The owner only fills bank + PAN once (Settings > Get paid online).
 *
 * Off until CASHFREE_SPLIT_ENABLED=true (Easy Split must be switched on by Cashfree for our account).
 * PLATFORM_FEE_PERCENT (default 0) is what we keep from each payment.
 */
const enabled = () => process.env.CASHFREE_SPLIT_ENABLED === "true";
const feePct = () =>
  Math.min(20, Math.max(0, Number(process.env.PLATFORM_FEE_PERCENT) || 0));
/**
 * Convenience fee paid by the member on top of the fee, so the owner receives the full fee.
 * Grossed up: total = fee / (1 - pct), so pct of the total (what Cashfree + we keep) equals the extra charged.
 * Set PLATFORM_FEE_PERCENT = Cashfree MDR incl. GST (+ any margin of ours).
 */
const withFee = (base) => {
  const total = Math.round((base / (1 - feePct() / 100)) * 100) / 100;
  return { base, fee: Math.round((total - base) * 100) / 100, total };
};
const vendorIdFor = (tenantId) => `gym_${tenantId}`;

/* ------------------------------------------------------------ owner: settlement account */

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;

function cleanForm(b = {}) {
  const f = {
    name: String(b.accountHolder || "").trim(),
    email: String(b.email || "").trim(),
    phone: String(b.phone || "")
      .replace(/\D/g, "")
      .slice(-10),
    accountNumber: String(b.accountNumber || "").replace(/\s/g, ""),
    ifsc: String(b.ifsc || "")
      .trim()
      .toUpperCase(),
    pan: String(b.pan || "")
      .trim()
      .toUpperCase(),
    accountType: b.accountType === "INDIVIDUAL" ? "INDIVIDUAL" : "BUSINESS",
  };
  if (f.name.length < 3)
    throw fail(400, "Enter the account holder name as in the bank");
  if (!/^\S+@\S+\.\S+$/.test(f.email)) throw fail(400, "Enter a valid email");
  if (f.phone.length !== 10) throw fail(400, "Enter a 10-digit mobile number");
  if (!/^\d{9,18}$/.test(f.accountNumber))
    throw fail(400, "Enter a valid bank account number");
  if (!IFSC.test(f.ifsc))
    throw fail(400, "Enter a valid IFSC, like SBIN0001234");
  if (!PAN.test(f.pan)) throw fail(400, "Enter a valid PAN, like ABCDE1234F");
  return f;
}

/** Owner saves bank + PAN: creates (or updates) the gym as a Cashfree vendor. */
async function saveSettlement(tenantId, body) {
  if (!enabled())
    throw fail(400, "Online payments are coming soon. Use UPI for now.");
  const f = cleanForm(body);
  const id = vendorIdFor(tenantId);
  const vendor = {
    vendor_id: id,
    status: "ACTIVE",
    name: f.name.replace(/[^a-zA-Z0-9 .\/&-]/g, "").slice(0, 100),
    email: f.email,
    phone: f.phone,
    verify_account: true,
    dashboard_access: false,
    schedule_option: 1,
    bank: {
      account_number: f.accountNumber,
      account_holder: f.name,
      ifsc: f.ifsc,
    },
    // business_type must be one of Cashfree's list (sandbox error lists them); no fitness category exists for gyms
    kyc_details: { account_type: f.accountType, business_type: "Miscellaneous", pan: f.pan },
  };
  let res;
  try {
    res = await cashfree.createVendor(vendor);
  } catch (e) {
    if (!/exist/i.test(e.message)) throw fail(400, `Cashfree: ${e.message}`);
    const { vendor_id, ...rest } = vendor;
    res = await cashfree.updateVendor(id, rest).catch((e2) => {
      throw fail(400, `Cashfree: ${e2.message}`);
    });
  }
  const settlement = {
    vendorId: id,
    status: res?.status || "IN_BANK_VALIDATION",
    holder: f.name,
    bankLast4: f.accountNumber.slice(-4),
    ifsc: f.ifsc,
    panLast4: f.pan.slice(-4),
    remarks: "",
    updatedAt: new Date(),
  };
  await Setting.updateOne(
    { tenantId },
    { $set: { settlement } },
    { upsert: true },
  );
  return { enabled: true, ...settlement };
}

/** Current settlement state; asks Cashfree again while it is still being verified. */
async function getSettlement(tenantId) {
  const s = (await Setting.findOne({ tenantId }).select("settlement").lean())
    ?.settlement;
  if (!enabled()) return { enabled: false };
  if (!s?.vendorId) return { enabled: true, status: "NOT_STARTED" };
  if (s.status !== "ACTIVE") {
    try {
      const v = await cashfree.getVendor(s.vendorId);
      if (v?.status && v.status !== s.status) {
        s.status = v.status;
        s.remarks = v.remarks || "";
        await Setting.updateOne(
          { tenantId },
          {
            $set: {
              "settlement.status": s.status,
              "settlement.remarks": s.remarks,
            },
          },
        );
      }
    } catch (e) {
      console.error("[feeCollect] vendor status", e.message);
    }
  }
  return { enabled: true, ...s };
}

/** Can members of this gym pay online right now? */
async function onlineReady(tenantId) {
  if (!enabled()) return false;
  const s = (await Setting.findOne({ tenantId }).select("settlement").lean())
    ?.settlement;
  return s?.status === "ACTIVE";
}

/* ------------------------------------------------------------ member: pay a link online */

async function startLinkPayment(link) {
  if (!(await onlineReady(link.tenantId)))
    throw fail(
      400,
      "Online payment is not set up for this gym yet. Please pay by UPI.",
    );
  const inv = await Invoice.findOne({
    _id: link.invoiceId,
    tenantId: link.tenantId,
  });
  const balance = inv ? r2(inv.totalAmount - inv.paidAmount) : 0;
  if (!inv || !["pending", "partial"].includes(inv.status) || balance < 1)
    throw fail(409, "Nothing is due on this invoice any more");
  const member = await Member.findOne({
    _id: link.memberId,
    tenantId: link.tenantId,
  }).select("name phone email");
  const amt = withFee(balance);
  const order = await cashfree.createOrder({
    amount: amt.total,
    receipt: `gf_${String(link._id).slice(-10)}_${Date.now()}`,
    customer: {
      id: String(link.memberId),
      name: member?.name,
      email: member?.email,
      phone: member?.phone,
    },
    // the gym gets exactly the fee; the convenience fee stays with us and pays Cashfree
    splits: [{ vendor_id: vendorIdFor(link.tenantId), amount: amt.base }],
    notifyUrl: `${cashfree.backendUrl()}/api/webhooks/cashfree-fees`,
    notes: { kind: "gym_fee", invoice: String(inv._id) },
  });
  link.orderId = order.orderId;
  link.orderBase = amt.base;
  await link.save();
  return { ...order, ...amt };
}

/** Books a paid Cashfree order on its invoice. Idempotent (verify call and webhook can both arrive). */
async function settleOrder(orderId) {
  const link = await PaymentLink.findOne({ orderId });
  if (!link) return { status: "unknown" };
  const paid = await cashfree.verifyOrder(orderId);
  if (!paid.paid) return { status: "pending" };
  if (link.orderBase != null && paid.amount + 0.01 < link.orderBase) {
    console.error(`[feeCollect] ${orderId} paid ${paid.amount} < fee ${link.orderBase}`);
    return { status: "pending" };
  }
  let inv;
  try {
    inv = await recordPayment(link.tenantId, link.invoiceId, {
      amount: link.orderBase ?? paid.amount, // the fee only; the convenience fee is not the gym's income
      method: "online",
      reference: paid.paymentId,
      idempotencyKey: `cf:${paid.paymentId}`,
      note: "Paid online (Cashfree), settles to the gym's bank account",
    });
  } catch (e) {
    // paid at the desk meanwhile: the money is real, so flag it for a refund instead of losing it
    console.error(`[feeCollect] ${orderId} paid but not booked: ${e.message}`);
    link.lastError = `Paid online ₹${paid.amount} (Cashfree ${paid.paymentId}) but could not book: ${e.message}. Refund it from Cashfree.`;
    await link.save();
    return { status: "paid" };
  }
  if (!["pending", "partial"].includes(inv.status) && link.status !== "paid") {
    link.status = "paid";
    link.paidAt = new Date();
    await link.save();
  }
  return { status: inv.status === "paid" ? "paid" : "partial" };
}

/** POST /api/webhooks/cashfree-fees (raw body for the signature). */
async function webhook(req, res) {
  const raw = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(req.rawBody || "");
  if (
    !cashfree.verifyWebhook(
      raw,
      req.get("x-webhook-signature"),
      req.get("x-webhook-timestamp"),
    )
  )
    return res.status(401).json({ success: false });
  let evt = {};
  try {
    evt = JSON.parse(raw.toString("utf8"));
  } catch {}
  const orderId = evt?.data?.order?.order_id;
  if (orderId && String(orderId).startsWith("gf_")) {
    try {
      await settleOrder(orderId);
    } catch (e) {
      console.error("[feeCollect] webhook", orderId, e.message);
      return res.status(500).json({ success: false }); // Cashfree retries
    }
  }
  res.json({ success: true });
}

module.exports = {
  enabled,
  withFee,
  saveSettlement,
  getSettlement,
  onlineReady,
  startLinkPayment,
  settleOrder,
  webhook,
  vendorIdFor,
};
