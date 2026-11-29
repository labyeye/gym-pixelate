/*
 * Every WhatsApp template NestGym sends, in one place. Names, language, text and the order of the
 * {{n}} values live here in code (not in .env). Only the platform token / phone number id stay in env.
 *
 *   node scripts/wa-templates.js          list what's on Meta vs what this file expects
 *   node scripts/wa-templates.js create   submit every missing template below to Meta for approval
 *
 * `vars` = names of the values, in {{1}}, {{2}}... order. `example` = sample values Meta asks for.
 * Text rules (Meta): no {{n}} as the very first/last thing, no two {{n}} side by side, body params
 * may not contain new lines (send() flattens them).
 */
const T = {
  // ── money ───────────────────────────────────────────────────────────────
  receipt: {
    name: "nestgym_payment_receipt",
    category: "UTILITY",
    header: "DOCUMENT", // the PDF receipt
    vars: ["name", "gym", "amount", "receiptNo", "balance"],
    body:
      "Hi {{1}},\n\nThank you for your payment at *{{2}}*. Your receipt is attached.\n\n" +
      "🧾 Receipt no: *{{4}}*\n✅ Amount paid: *{{3}}*\n💳 Balance due: *{{5}}*\n\n" +
      "Please keep this receipt for your records. For any question about your membership or payment, reply to this message or speak to the front desk.\n\n" +
      "Train hard, stay consistent! 💪",
    example: [
      "Rahul Sharma",
      "Iron Fitness Patna",
      "Rs. 4,130",
      "INV-00025",
      "Rs. 4,130",
    ],
  },
  paymentLink: {
    name: "nestgym_fee_payment_link", // already in use since launch; keep the name
    category: "UTILITY",
    vars: ["name", "gym", "amount", "invoiceNo", "link"],
    body:
      "Hi {{1}},\n\nA fee of *{{3}}* is due at *{{2}}* (invoice {{4}}).\n\n" +
      "💳 Pay securely online: {{5}}\n\nIf you have already paid, please ignore this message. Thank you!",
    example: [
      "Rahul Sharma",
      "Iron Fitness Patna",
      "Rs. 2,000",
      "INV-00025",
      "https://nestgym.in/pay/abc123",
    ],
  },

  // ── membership life-cycle ───────────────────────────────────────────────
  membershipActivated: {
    name: "nestgym_membership_activated",
    category: "UTILITY",
    vars: ["name", "gym", "plan", "start", "end"],
    body:
      "Hi {{1}}, welcome to *{{2}}*! 🎉\n\nYour membership is confirmed.\n\n" +
      "🏋️ Plan: *{{3}}*\n📅 Valid from *{{4}}* to *{{5}}*\n\n" +
      "Carry your member ID or the NestGym app when you visit. Let's crush those goals together! 💪",
    example: [
      "Rahul Sharma",
      "Iron Fitness Patna",
      "Gold - 3 Months",
      "01 Dec 2026",
      "01 Mar 2027",
    ],
  },
  membershipRenewed: {
    name: "nestgym_membership_renewed",
    category: "UTILITY",
    vars: ["name", "gym", "plan", "start", "end"],
    body:
      "Hi {{1}}, your membership at *{{2}}* has been renewed ✅\n\n" +
      "🏋️ Plan: *{{3}}*\n📅 Valid from *{{4}}* to *{{5}}*\n\n" +
      "Thank you for staying with us. Keep the streak going! 🔥",
    example: [
      "Rahul Sharma",
      "Iron Fitness Patna",
      "Gold - 3 Months",
      "01 Mar 2027",
      "30 May 2027",
    ],
  },
  expiring: {
    name: "nestgym_plan_expiring",
    category: "UTILITY",
    vars: ["name", "gym", "date"],
    body:
      "Hi {{1}}, your membership at *{{2}}* ends on *{{3}}* ⏳\n\n" +
      "Renew before it ends so your training doesn't stop. Visit the front desk or reply to this message and we'll help you renew.\n\nThank you!",
    example: ["Rahul Sharma", "Iron Fitness Patna", "04 Dec 2026"],
  },
  expired: {
    name: "nestgym_plan_expired",
    category: "UTILITY",
    vars: ["name", "gym", "date"],
    body:
      "Hi {{1}}, your membership at *{{2}}* ended on *{{3}}*.\n\n" +
      "We'd love to see you back! Renew at the front desk or reply to this message and we'll set it up for you. 💪",
    example: ["Rahul Sharma", "Iron Fitness Patna", "28 Nov 2026"],
  },
  frozen: {
    name: "nestgym_membership_frozen",
    category: "UTILITY",
    vars: ["name", "gym", "days", "resume"],
    body:
      "Hi {{1}}, your membership at *{{2}}* is paused for *{{3}} days* ❄️\n\n" +
      "It resumes on *{{4}}*, and your end date has moved ahead by the same days, so you don't lose any of your plan.\n\nTake care!",
    example: ["Rahul Sharma", "Iron Fitness Patna", "10", "11 Dec 2026"],
  },
  resumed: {
    name: "nestgym_membership_resumed",
    category: "UTILITY",
    vars: ["name", "gym", "end"],
    body:
      "Hi {{1}}, welcome back! Your membership at *{{2}}* is active again ✅\n\n" +
      "📅 Your plan now ends on *{{3}}*.\n\nSee you at the gym! 💪",
    example: ["Rahul Sharma", "Iron Fitness Patna", "11 Mar 2027"],
  },

  // ── gym → members ───────────────────────────────────────────────────────
  announcement: {
    name: "nestgym_announcement",
    category: "UTILITY",
    vars: ["name", "gym", "title", "message"],
    body:
      "Hi {{1}}, an update from *{{2}}* 📢\n\n*{{3}}*\n{{4}}\n\n" +
      "For any question, reply to this message or speak to the front desk.",
    example: [
      "Rahul Sharma",
      "Iron Fitness Patna",
      "Gym closed on Sunday",
      "The gym stays closed on 7 Dec for maintenance. Regular timings resume on Monday.",
    ],
  },
  birthday: {
    name: "nestgym_birthday_wish",
    category: "MARKETING",
    vars: ["name", "gym"],
    body: "Happy Birthday, {{1}}! 🎂🎉\n\nEveryone at *{{2}}* wishes you a healthy, strong and happy year ahead.\n\nEnjoy your day! 💪",
    example: ["Rahul Sharma", "Iron Fitness Patna"],
  },
  anniversary: {
    name: "nestgym_anniversary_wish",
    category: "MARKETING",
    vars: ["name", "gym"],
    body: "Happy Anniversary, {{1}}! 💐\n\nWarm wishes to you and your family from everyone at *{{2}}*.\n\nHave a wonderful day!",
    example: ["Rahul Sharma", "Iron Fitness Patna"],
  },
  memberCheckin: {
    name: "nestgym_member_checkin",
    category: "UTILITY",
    vars: ["name", "gym", "detail"],
    body: "Hi {{1}}, you checked {{3}} at *{{2}}* ✅\n\nHave a great workout!",
    example: ["Rahul Sharma", "Iron Fitness Patna", "in at 07:15 AM"],
  },

  // ── staff & trainers ────────────────────────────────────────────────────
  staffCheckin: {
    name: "nestgym_staff_checkin",
    category: "UTILITY",
    vars: ["name", "gym", "detail"],
    body: "Hi {{1}}, your attendance at *{{2}}* is marked: checked {{3}} ✅",
    example: ["Priya Verma", "Iron Fitness Patna", "in at 06:02 AM"],
  },
  staffLeaveRequest: {
    name: "nestgym_staff_leave_request",
    category: "UTILITY",
    vars: ["name", "gym", "detail"],
    body: "New leave request at *{{2}}* 📝\n\n{{1}} has asked for leave: {{3}}.\n\nOpen NestGym to approve or reject it.",
    example: [
      "Priya Verma",
      "Iron Fitness Patna",
      "Casual leave, 12 Dec to 13 Dec",
    ],
  },
  staffLeaveDecision: {
    name: "nestgym_staff_leave_decision",
    category: "UTILITY",
    vars: ["name", "gym", "detail"],
    body: "Hi {{1}}, your leave request at *{{2}}* has been {{3}}.\n\nOpen NestGym for details.",
    example: [
      "Priya Verma",
      "Iron Fitness Patna",
      "approved (12 Dec to 13 Dec)",
    ],
  },
  staffAbsent: {
    name: "nestgym_staff_absent",
    category: "UTILITY",
    vars: ["name", "gym", "detail"],
    body:
      "Hi {{1}}, there is no check-in from you at *{{2}}* today ({{3}}).\n\n" +
      "If you are working, please check in on NestGym. If you are on leave, please apply for it.",
    example: ["Priya Verma", "Iron Fitness Patna", "04 Dec 2026"],
  },
};

const LANG = "en";

// Meta rejects body params with new lines, tabs or 4+ spaces; also cap the length.
const clean = (v) =>
  String(v ?? "-")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/ {4,}/g, "   ")
    .trim()
    .slice(0, 900) || "-";

/** Values object -> params array in the template's {{n}} order. */
function paramsFor(kind, values) {
  const t = T[kind];
  if (!t) throw new Error(`Unknown WhatsApp template kind: ${kind}`);
  return t.vars.map((k) => clean(values[k]));
}

/** Send one template from the platform number (charged to the gym's credits when tenantId is given). */
function sendTemplate(
  kind,
  phoneE164,
  values,
  { tenantId, document, chargeKind } = {},
) {
  const { sendPlatformTemplate } = require("./whatsappOtp");
  return sendPlatformTemplate(
    phoneE164,
    T[kind].name,
    paramsFor(kind, values),
    LANG,
    tenantId ? { tenantId, kind: chargeKind || kind } : null,
    document || null,
  );
}

module.exports = { TEMPLATES: T, LANG, paramsFor, sendTemplate };
