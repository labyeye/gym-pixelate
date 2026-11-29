const crypto = require("crypto");
const Invoice = require("../models/Invoice");
const Member = require("../models/Member");
const PaymentLink = require("../models/PaymentLink");
const Setting = require("../models/Setting");
const Tenant = require("../models/Tenant");
const { fail, r2, recordPayment } = require("./gym");
const { parsePhone } = require("./phone");

/*
 * "Pay your fee" links for members: a WhatsApp message with a public /pay/<token> page that shows the
 * gym's UPI QR / pay button. Money goes straight to the gym's UPI ID; staff mark the invoice paid.
 * The token is the only credential, and what is owed is re-read from the invoice every time.
 */

/** The gym's UPI details, or null when UPI collection is off. */
async function upiOf(tenantId) {
  const s = await Setting.findOne({ tenantId })
    .select("onlinePaymentsEnabled upiId upiName companyName")
    .lean();
  if (!s?.onlinePaymentsEnabled || !s.upiId) return null;
  return { vpa: s.upiId, name: s.upiName || s.companyName || "" };
}

/** upi://pay link every UPI app understands (amount in rupees, note shows in the payer's app). */
const upiUri = (upi, amount, note) =>
  "upi://pay?" +
  new URLSearchParams({
    pa: upi.vpa,
    pn: upi.name,
    am: Number(amount).toFixed(2),
    cu: "INR",
    tn: String(note || "").slice(0, 50),
  }).toString();
const LINK_TTL_DAYS = 30;
const MAX_SEND_ATTEMPTS = 3;
const frontendUrl = () =>
  process.env.FRONTEND_URL ||
  process.env.CLIENT_URL ||
  "https://gym.pixelatenest.com";
const linkUrl = (token) => `${frontendUrl()}/pay/${token}`;
const IST_MS = 5.5 * 60 * 60 * 1000;
const monthKey = (d = new Date()) =>
  new Date(d.getTime() + IST_MS).toISOString().slice(0, 7);
const balanceOf = (inv) => r2(inv.totalAmount - inv.paidAmount);
const isOwing = (inv) =>
  ["pending", "partial"].includes(inv.status) && balanceOf(inv) >= 1;

/** Creates (or revives) the single link for an invoice. */
async function ensureLink(tenantId, inv) {
  if (!inv.memberId)
    throw fail(400, "Walk-in invoices have no member to send a link to");
  if (!isOwing(inv)) throw fail(409, "Nothing is due on this invoice");
  const expiresAt = new Date(Date.now() + LINK_TTL_DAYS * 86400000);
  const existing = await PaymentLink.findOne({ invoiceId: inv._id });
  if (existing) {
    // a partial payment, or an old expired link, comes back to life with a fresh window
    if (existing.status !== "pending" || existing.expiresAt < new Date()) {
      existing.status = "pending";
      existing.paidAt = undefined;
    }
    existing.expiresAt = expiresAt;
    return existing.save();
  }
  return PaymentLink.create({
    tenantId,
    invoiceId: inv._id,
    memberId: inv.memberId,
    token: crypto.randomBytes(24).toString("base64url"),
    expiresAt,
  });
}

async function gymName(tenantId) {
  const [s, t] = await Promise.all([
    Setting.findOne({ tenantId }).select("companyName").lean(),
    Tenant.findById(tenantId).select("name").lean(),
  ]);
  return s?.companyName || t?.name || "your gym";
}

const rupees = (n) =>
  `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Text a staff member can paste/share manually if the WhatsApp API is not set up. */
async function shareMessage(tenantId, inv, member, link) {
  return `Hi ${member.name}, ${rupees(balanceOf(inv))} is due at ${await gymName(tenantId)} (invoice ${inv.invoiceNumber}). Pay securely online: ${linkUrl(link.token)}`;
}

/**
 * Sends this month's reminder for every outstanding invoice that has not had one this month.
 * Needs the platform WhatsApp number + the approved template (see WHATSAPP_PAYLINK_TEMPLATE_NAME).
 */
async function sendDue(tenantId, now = new Date()) {
  const stats = { sent: 0, skipped: 0, failed: 0, noPhone: 0 };
  const cfgWa = await Setting.findOne({ tenantId })
    .select("whatsappEnabled reminders.paymentLink")
    .lean();
  if (
    cfgWa &&
    (cfgWa.whatsappEnabled === false || cfgWa.reminders?.paymentLink === false)
  )
    return stats; // owner turned it off
  const month = monthKey(now);
  const name = await gymName(tenantId);
  const invoices = await Invoice.find({
    tenantId,
    status: { $in: ["pending", "partial"] },
    memberId: { $ne: null },
  }).limit(500);
  for (const inv of invoices) {
    if (!isOwing(inv)) continue;
    const member = await Member.findById(inv.memberId).select(
      "name phone whatsappOptIn",
    );
    const phone = member && parsePhone(member.phone);
    if (!member || !phone) {
      stats.noPhone++;
      continue;
    }
    if (member.whatsappOptIn === false) {
      stats.skipped++;
      continue;
    }
    const link = await ensureLink(tenantId, inv);
    if (
      link.lastSentMonth === month ||
      link.sendAttempts >= MAX_SEND_ATTEMPTS
    ) {
      stats.skipped++;
      continue;
    }
    try {
      await require("./waTemplates").sendTemplate(
        "paymentLink",
        phone.e164,
        {
          name: member.name,
          gym: name,
          amount: rupees(balanceOf(inv)),
          invoiceNo: inv.invoiceNumber,
          link: linkUrl(link.token),
        },
        { tenantId, chargeKind: "payment_link" },
      );
      link.sentAt = new Date();
      link.lastSentMonth = month;
      link.lastError = undefined;
      stats.sent++;
    } catch (err) {
      if (err.code === "NO_CREDITS") {
        // no top-up yet: do not burn the member's retry attempts, and stop this gym's run
        link.lastError = err.message;
        await link.save();
        stats.noCredits = true;
        break;
      }
      link.sendAttempts += 1;
      link.lastError = err.message;
      stats.failed++;
    }
    await link.save();
  }
  return stats;
}

/* ------------------------------------------------------------------ public side */

async function loadLink(token) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100)
    return null;
  const link = await PaymentLink.findOne({ token });
  if (link && link.status === "pending" && link.expiresAt < new Date()) {
    link.status = "expired";
    await link.save();
  }
  return link;
}

async function details(token) {
  const link = await loadLink(token);
  if (!link) return null;
  const [inv, member, name, upi] = await Promise.all([
    Invoice.findOne({ _id: link.invoiceId, tenantId: link.tenantId }),
    Member.findOne({ _id: link.memberId, tenantId: link.tenantId }).select(
      "name",
    ),
    gymName(link.tenantId),
    upiOf(link.tenantId),
  ]);
  let status = link.status;
  if (status === "pending" && (!inv || !isOwing(inv))) status = "settled"; // paid at the desk meanwhile
  const amount = inv ? balanceOf(inv) : 0;
  const online =
    status === "pending" &&
    (await require("./feeCollect").onlineReady(link.tenantId));
  return {
    online,
    ...(online && { pay: require("./feeCollect").withFee(amount) }),
    upiId: upi?.vpa || null,
    upiUri:
      upi && status === "pending" && amount >= 1
        ? upiUri(upi, amount, `Invoice ${inv.invoiceNumber}`)
        : null,
    status, // pending | paid | expired | settled
    gymName: name,
    memberName: member?.name || "",
    invoiceNumber: inv?.invoiceNumber,
    amount,
    description: inv?.items?.[0]?.description,
    paidAt: link.paidAt,
    expiresAt: link.expiresAt,
  };
}

/**
 * Member says "I paid by UPI" and gives the 12-digit UTR: the balance is booked right away (like a gateway),
 * so the owner has nothing to approve. A UTR can be used once per gym. If the money never arrived the owner
 * refunds that payment from the invoice (the note says it was member-reported).
 * ponytail: trusts the member's UTR (a plain UPI ID has no bank API); real verification needs a gateway.
 */
async function claimUpi(tenantId, invoiceId, utr, { userId } = {}) {
  utr = String(utr || "").replace(/\s/g, "");
  if (!/^\d{12}$/.test(utr))
    throw fail(
      400,
      "Enter the 12-digit UTR / UPI reference number from your payment app",
    );
  if (!(await upiOf(tenantId)))
    throw fail(400, "UPI payments are not set up for this gym");
  const inv = await Invoice.findOne({ _id: invoiceId, tenantId });
  if (!inv) throw fail(404, "Invoice not found");
  const key = `utr:${utr}`;
  const used = await Invoice.findOne({
    tenantId,
    "payments.idempotencyKey": key,
  }).select("_id");
  if (used && String(used._id) !== String(inv._id))
    throw fail(409, "This UTR was already used for another payment");
  if (used) return inv; // same claim sent twice
  if (!isOwing(inv)) throw fail(409, "Nothing is due on this invoice");
  return recordPayment(tenantId, inv._id, {
    amount: balanceOf(inv),
    method: "upi",
    reference: utr,
    idempotencyKey: key,
    userId,
    note: "UPI paid, UTR given by member (auto-recorded). Refund it if the money did not reach you.",
  });
}

/** Public pay link: same thing, the link token is the credential. */
async function claimLink(token, utr) {
  const link = await loadLink(token);
  if (!link) throw fail(404, "Payment link not found");
  if (link.status === "expired")
    throw fail(410, "This payment link has expired");
  const inv = await claimUpi(link.tenantId, link.invoiceId, utr);
  if (!isOwing(inv) && link.status !== "paid") {
    link.status = "paid";
    link.paidAt = new Date();
    await link.save();
  }
  return { status: isOwing(inv) ? "pending" : "paid" };
}

module.exports = {
  claimUpi,
  claimLink,
  ensureLink,
  shareMessage,
  sendDue,
  details,
  upiOf,
  upiUri,
  linkUrl,
  monthKey,
};
