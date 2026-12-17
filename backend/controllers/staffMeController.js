const asyncHandler = require("express-async-handler");
const StaffAttendance = require("../models/StaffAttendance");
const User = require("../models/User");
const Branch = require("../models/Branch");
const VaultDocument = require("../models/VaultDocument");
const TrainerAssignment = require("../models/TrainerAssignment");
const Announcement = require("../models/Announcement");
const hr = require("../utils/staffHr");
const { fail, istDay } = require("../utils/gym");
const { buildPayroll } = require("./staffController");

const PRESENT = ["present", "late", "half_day"];
const ymd = (d) =>
  new Date(d.getTime() + 5.5 * 3600000).toISOString().slice(0, 10);
const hhmm = (t) => {
  const [h, m] = String(t || "").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

// One call for the "My Profile" page every staff login (trainer, receptionist, accountant, manager) sees:
// profile + this month's attendance + this month's salary + own documents (+ assigned clients for trainers).
const profileMe = asyncHandler(async (req, res) => {
  const u = req.user;
  if (u.role === "member" || u.role === "super_admin")
    throw fail(403, "Staff only");
  const month = /^\d{4}-\d{2}$/.test(String(req.query.month || ""))
    ? req.query.month
    : ymd(new Date()).slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const start = istDay(`${month}-01`);
  const end = istDay(`${month}-${String(days).padStart(2, "0")}`, true);

  const now = new Date();
  const [me, branch, rows, docs, setting, announcements] = await Promise.all([
    User.findById(u._id).lean(),
    u.branchId ? Branch.findById(u.branchId).select("name").lean() : null,
    StaffAttendance.find({
      tenantId: u.tenantId,
      userId: u._id,
      date: { $gte: start, $lte: end },
    })
      .sort("date")
      .lean(),
    VaultDocument.find({ tenantId: u.tenantId, userId: u._id })
      .select("title category createdAt")
      .sort("-createdAt")
      .limit(100)
      .lean(),
    hr.getSetting(u.tenantId),
    // dashboard card, like NestHR's ESS announcements: staff + everyone notices that are live now
    Announcement.find({
      tenantId: u.tenantId,
      audience: { $in: ["all", "staff"] },
      publishAt: { $lte: now },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .select("title body kind pinned publishAt")
      .sort("-pinned -publishAt")
      .limit(5)
      .lean(),
  ]);

  const records = rows.map((r) => ({
    date: ymd(r.date),
    status: r.status,
    checkIn: r.checkIn,
    checkOut: r.checkOut,
    hours:
      r.checkIn && r.checkOut
        ? Math.max(0, (hhmm(r.checkOut) - hhmm(r.checkIn)) / 60)
        : 0,
  }));
  const count = (...st) => records.filter((r) => st.includes(r.status)).length;
  const worked = count(...PRESENT);
  const marked = records.filter(
    (r) => !["weekly_off", "holiday"].includes(r.status),
  ).length;
  const summary = {
    present: count("present"),
    late: count("late"),
    halfDays: count("half_day"),
    leave: count("paid_leave", "unpaid_leave"),
    absent: count("absent"),
    hours: Math.round(records.reduce((s, r) => s + r.hours, 0) * 10) / 10,
    percent: marked ? Math.round((worked / marked) * 100) : 0,
  };

  // salary for the month, from the same sheet the owner sees (null while payroll is switched off)
  let salary = null;
  try {
    const sheet = await buildPayroll({ user: u, query: { month } });
    salary = sheet.data.find((r) => String(r.userId) === String(u._id)) || null;
  } catch (_) {
    salary = null;
  }

  let clients = null;
  if (u.role === "trainer") {
    const a = await TrainerAssignment.find({
      tenantId: u.tenantId,
      trainerId: u._id,
      isActive: true,
    })
      .populate("memberId", "name phone photo memberCode")
      .lean();
    clients = a
      .filter((x) => x.memberId)
      .map((x) => ({
        _id: x.memberId._id,
        name: x.memberId.name,
        phone: x.memberId.phone,
        photo: x.memberId.photo,
        memberCode: x.memberId.memberCode,
      }));
  }

  const tp = me.trainerProfile || {};
  res.json({
    success: true,
    data: {
      month,
      profile: {
        _id: me._id,
        name: me.name,
        email: me.email,
        phone: me.phone,
        role: me.role,
        avatar: me.avatar,
        status: me.status,
        employeeId: me.employeeId,
        branch: branch?.name || "",
        monthlySalary: me.monthlySalary || 0,
        joinedOn: ymd(tp.joiningDate ? new Date(tp.joiningDate) : me.createdAt),
        dob: tp.dob ? ymd(new Date(tp.dob)) : "",
        gender: tp.gender || "",
        bloodGroup: tp.bloodGroup || "",
        address: [tp.address, tp.city, tp.pincode].filter(Boolean).join(", "),
        emergencyContact: tp.emergencyContact || null,
        trainer:
          me.role === "trainer"
            ? {
                specializations: tp.specializations || [],
                certifications: tp.certifications || [],
                experienceYears: tp.experienceYears,
                bio: tp.bio,
                shift: tp.shift,
                maxClients: tp.maxClients,
              }
            : null,
        shift: {
          start: me.attendanceProfile?.shiftStart || "",
          end: me.attendanceProfile?.shiftEnd || "",
        },
      },
      attendanceOn: hr.moduleOn(setting, me.role === "trainer" ? "trainer" : "staff"),
      summary,
      records,
      salary,
      documents: docs,
      clients,
      announcements,
    },
  });
});

module.exports = { profileMe };
