const express = require("express");
const asyncHandler = require("express-async-handler");
const Invoice = require("../models/Invoice");
const Member = require("../models/Member");
const MemberAttendance = require("../models/MemberAttendance");
const Membership = require("../models/Membership");
const Tenant = require("../models/Tenant");
const { checkPermission } = require("../middleware/checkPermission");
const { istDay, istDayStart, r2 } = require("../utils/gym");
const { runWithTenant } = require("../utils/tenantScope");
const { mustSetup2fa } = require("../utils/twoFaPolicy");
const { mount, fail } = require("../utils/nestoConnect");

// Read-only data for Nesto. Only the fields listed here leave NestGym: no health, ID, address or face data.
// Access follows the gym's own permission settings.
const router = express.Router();
const MAX_ROWS = 50;

mount(router, async (user, res) => {
  if (user.role === "member") fail(res, 403, "Only gym staff can connect Nesto.");
  // Without a gym, NestGym does not filter data by gym, so such an account may not connect.
  const tenant =
    user.tenantId && (await Tenant.findById(user.tenantId).select("name status planExpiresAt").lean());
  if (!tenant) fail(res, 403, "This account has no gym in NestGym.");
  if (tenant.status !== "active" || (tenant.planExpiresAt && tenant.planExpiresAt < new Date()))
    fail(res, 403, "The NestGym plan of this gym is not active.");
  if (await mustSetup2fa(user))
    fail(res, 403, "Your gym requires two-factor authentication. Turn it on in NestGym first.");
  return { name: user.name, role: user.role, company: tenant.name };
});

// Everything below sees this gym only, as after `protect`.
router.use((req, res, next) => runWithTenant(req.user.tenantId, next));

const text = (v) => (typeof v === "string" ? v.trim().slice(0, 80) : "");
const like = (v) => new RegExp(v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
const day = (d) => (d ? new Date(+new Date(d) + 5.5 * 3600000).toISOString().slice(0, 10) : null);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// Whole Indian days, from the start of `from` to the end of `to`.
function between(res, from, to) {
  const range = { $gte: istDay(from), $lte: istDay(to, true) };
  if (!DATE.test(from) || !DATE.test(to) || isNaN(range.$gte) || isNaN(range.$lte) || range.$gte > range.$lte)
    fail(res, 400, "Dates must be YYYY-MM-DD, with the start before the end.");
  return range;
}
const LIVE = ["active", "upcoming", "frozen"];

router.get(
  "/members",
  checkPermission("Members", "read"),
  asyncHandler(async (req, res) => {
    const [search, status, from, to] = ["search", "status", "from", "to"].map((k) => text(req.query[k]));
    const filter = {
      tenantId: req.user.tenantId,
      ...(search && { $or: ["name", "phone", "memberCode"].map((k) => ({ [k]: like(search) })) }),
      ...(status && { status }),
      ...((from || to) && { createdAt: between(res, from || "2000-01-01", to || "2100-01-01") }),
    };
    const [total, rows] = await Promise.all([
      Member.countDocuments(filter),
      Member.find(filter).select("name memberCode phone status createdAt").sort({ createdAt: -1 }).limit(MAX_ROWS).lean(),
    ]);
    const plans = await Membership.find({ memberId: { $in: rows.map((m) => m._id) }, status: { $in: [...LIVE, "expired"] } })
      .select("memberId planName endDate status")
      .sort({ endDate: 1 })
      .lean();
    const latest = new Map(plans.map((p) => [String(p.memberId), p])); // the last one written wins: the latest end date
    res.json({
      success: true,
      data: {
        total,
        members: rows.map((m) => {
          const p = latest.get(String(m._id));
          return { name: m.name, code: m.memberCode, phone: m.phone, status: m.status, added: day(m.createdAt), plan: p?.planName || "", plan_status: p?.status || "none", plan_ends: day(p?.endDate) };
        }),
      },
    });
  }),
);

router.get(
  "/renewals",
  checkPermission("Memberships", "read"),
  asyncHandler(async (req, res) => {
    const range = between(res, text(req.query.from), text(req.query.to));
    const [active, ending] = await Promise.all([
      Membership.countDocuments({ tenantId: req.user.tenantId, status: "active" }),
      Membership.find({ tenantId: req.user.tenantId, status: { $in: ["active", "expired"] }, endDate: range })
        .select("memberId planName endDate totalAmount paidAmount")
        .populate("memberId", "name phone")
        .sort({ endDate: 1 })
        .lean(),
    ]);
    // Someone who already has a later membership has renewed, as in reportController.renewals.
    const later = await Membership.find({
      memberId: { $in: ending.map((m) => m.memberId?._id).filter(Boolean) },
      status: { $in: LIVE },
      endDate: { $gt: range.$lte },
    })
      .select("memberId")
      .lean();
    const renewed = new Set(later.map((m) => String(m.memberId)));
    const rows = ending.filter((m) => m.memberId && !renewed.has(String(m.memberId._id)));
    const now = new Date();
    res.json({
      success: true,
      data: {
        active_memberships: active,
        total: rows.length,
        already_expired: rows.filter((m) => m.endDate < now).length,
        members: rows.slice(0, MAX_ROWS).map((m) => ({
          name: m.memberId.name,
          phone: m.memberId.phone,
          plan: m.planName,
          ends: day(m.endDate),
          expired: m.endDate < now,
          due: r2(Math.max(0, m.totalAmount - m.paidAmount)),
        })),
      },
    });
  }),
);

router.get(
  "/money",
  checkPermission("Reports", "read"),
  asyncHandler(async (req, res) => {
    const [from, to] = [text(req.query.from), text(req.query.to)];
    const range = between(res, from, to);
    const { tenantId } = req.user; // aggregations are not scoped by utils/tenantScope
    const [collected, dues] = await Promise.all([
      Invoice.aggregate([
        { $match: { tenantId, status: { $ne: "cancelled" } } },
        { $unwind: "$payments" },
        { $match: { "payments.paidAt": range } },
        { $group: { _id: "$payments.method", total: { $sum: "$payments.amount" }, n: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),
      Invoice.aggregate([
        { $match: { tenantId, status: { $in: ["pending", "partial"] } } },
        { $group: { _id: "$memberId", due: { $sum: { $subtract: ["$totalAmount", "$paidAmount"] } } } },
        { $match: { due: { $gt: 0 } } },
        { $sort: { due: -1 } },
      ]),
    ]);
    const top = dues.slice(0, MAX_ROWS);
    const people = await Member.find({ _id: { $in: top.map((d) => d._id).filter(Boolean) } }).select("name phone").lean();
    const byId = new Map(people.map((p) => [String(p._id), p]));
    const sum = (rows, k) => r2(rows.reduce((t, r) => t + r[k], 0));
    res.json({
      success: true,
      data: {
        from,
        to,
        collected: sum(collected, "total"), // refunds are negative payments, so this is net
        payments: sum(collected, "n"),
        by_method: Object.fromEntries(collected.map((c) => [c._id, r2(c.total)])),
        unpaid_now: sum(dues, "due"),
        members_with_dues: dues.length,
        dues: top.map((d) => ({ name: byId.get(String(d._id))?.name || "Walk-in", phone: byId.get(String(d._id))?.phone, due: r2(d.due) })),
      },
    });
  }),
);

router.get(
  "/visits",
  checkPermission("Members", "read"),
  asyncHandler(async (req, res) => {
    const date = text(req.query.date);
    between(res, date, date);
    const filter = { tenantId: req.user.tenantId, date: istDayStart(istDay(date)) };
    const [total, rows] = await Promise.all([
      MemberAttendance.countDocuments(filter),
      MemberAttendance.find(filter).select("memberId checkIn checkOut").populate("memberId", "name").sort({ checkIn: 1 }).limit(MAX_ROWS).lean(),
    ]);
    res.json({
      success: true,
      data: { date, total, visits: rows.filter((r) => r.memberId).map((r) => ({ name: r.memberId.name, in: r.checkIn, out: r.checkOut })) },
    });
  }),
);

module.exports = router;
