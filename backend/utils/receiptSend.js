const Invoice = require("../models/Invoice");
const Member = require("../models/Member");
const Setting = require("../models/Setting");
const Tenant = require("../models/Tenant");
const NotificationLog = require("../models/NotificationLog");
const { runWithTenant } = require("./tenantScope");
const { parsePhone } = require("./phone");
const { sendTemplate } = require("./waTemplates");
const { buildReceiptPdf } = require("./receiptPdf");

/*
 * After a payment, WhatsApp the member a PDF receipt (the same cheque-style receipt as "Download receipt").
 * On unless the gym turns off Settings > WhatsApp > "Payment receipt" (or the master WhatsApp switch).
 * Template: waTemplates.js -> receipt (PDF header + name, gym, amount, receipt no, balance).
 * Costs the gym one utility message of WhatsApp credits. One message per payment row (deduped by NotificationLog).
 */
const inr = (n) =>
  "Rs. " + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

/**
 * manual = staff pressed "Send receipt on WhatsApp": ignores the auto-receipt switch and the
 * once-per-payment dedupe, and returns { status, reason } so the app can say why it didn't go.
 */
async function sendReceipt(tenantId, invoiceId, { manual = false } = {}) {
  const out = (status, reason) => (manual ? { status, reason } : status);
  return runWithTenant(tenantId, async () => {
    const s = await Setting.findOne({ tenantId }).lean();
    if (!s || s.whatsappEnabled === false)
      return out("skip", "WhatsApp is turned off in Settings");
    if (!manual && s.reminders?.receipt === false) return "skip";
    const inv = await Invoice.findById(invoiceId);
    if (!inv) return out("skip", "Invoice not found");
    if (!inv.memberId) return out("skip", "Walk-in sale: no member to send to"); // nobody to message
    const member = await Member.findById(inv.memberId).select(
      "name memberCode phone whatsappOptIn erasedAt",
    );
    if (!member || member.erasedAt) return out("skip", "Member not found");
    if (member.whatsappOptIn === false)
      return out("skip", "Member has opted out of WhatsApp");
    const phone = parsePhone(member.phone);
    if (!phone) return out("skip", "Member's phone number is not valid");
    const pays = (inv.payments || []).filter((p) => p.type !== "refund");
    const last = pays[pays.length - 1];
    if (!last) return out("skip", "No payment on this invoice yet");
    const refKey = manual
      ? `receipt-resend:${inv._id}:${Date.now()}`
      : `receipt:${inv._id}:${last._id}`;
    try {
      await NotificationLog.create({
        tenantId,
        memberId: member._id,
        kind: "receipt",
        refKey,
      });
    } catch (e) {
      if (e.code === 11000) return out("skip", "Already sent");
      throw e;
    }
    try {
      const gym =
        s.companyName ||
        (await Tenant.findById(tenantId).select("name").lean())?.name ||
        "your gym";
      if (inv.membershipId && !inv.membershipId.startDate && inv.populate)
        await inv.populate("membershipId", "startDate endDate");
      const pdf = await buildReceiptPdf({
        invoice: inv,
        member,
        setting: s,
        gymName: gym,
      });
      await sendTemplate(
        "receipt",
        phone.e164,
        {
          name: member.name,
          gym,
          amount: inr(last.amount),
          receiptNo: inv.invoiceNumber,
          balance: inr(Math.max(0, inv.totalAmount - inv.paidAmount)),
        },
        {
          tenantId,
          document: {
            buffer: pdf,
            filename: `Receipt_${String(inv.invoiceNumber).replace(/[^\w-]/g, "_")}.pdf`,
          },
        },
      );
      await NotificationLog.updateOne({ tenantId, refKey }, { status: "sent" });
      return out("sent");
    } catch (err) {
      if (err.code === "NO_CREDITS") {
        await NotificationLog.deleteOne({ tenantId, refKey });
        return out(
          "failed",
          "Not enough WhatsApp credits. Top up in Settings > Credits",
        );
      }
      await NotificationLog.updateOne(
        { tenantId, refKey },
        { status: "failed", error: String(err.message).slice(0, 300) },
      );
      return out("failed", String(err.message).slice(0, 200));
    }
  });
}

module.exports = { sendReceipt };
