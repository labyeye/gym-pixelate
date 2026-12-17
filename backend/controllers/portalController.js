const crypto = require("crypto");
const fs = require("fs");
const {
  generatePassword,
  checkPasswordRules,
} = require("../utils/passwordPolicy");
const asyncHandler = require("express-async-handler");
const Member = require("../models/Member");
const User = require("../models/User");
const Invoice = require("../models/Invoice");
const Membership = require("../models/Membership");
const ClassBooking = require("../models/ClassBooking");
const WorkoutPlan = require("../models/WorkoutPlan");
const DietPlan = require("../models/DietPlan");
const BodyMeasurement = require("../models/BodyMeasurement");
const TrainerAssignment = require("../models/TrainerAssignment");
const Locker = require("../models/Locker");
const Setting = require("../models/Setting");
const PTPackage = require("../models/PTPackage");
const classes = require("./classController");
const logActivity = require("../utils/activityLogger");
const links = require("../utils/paymentLinks");
const GymClass = require("../models/GymClass");
const {
  fail,
  r2,
  recordPayment,
  createInvoice,
  sellMembership,
} = require("../utils/gym");
const MembershipPlan = require("../models/MembershipPlan");
const membershipCtl = require("./membershipController");

/* ------------------------------------------------------------ staff side: grant access */

// Creates the member's login, or resets its password. Returns the user and whether it was just created.
const provisionLogin = async (member, temp) => {
  let user = member.userId ? await User.findById(member.userId) : null;
  const created = !user;
  if (user) {
    user.password = temp;
    user.status = "active";
    user.failedLogins = 0;
    user.lockUntil = undefined;
    await user.save();
  } else {
    // a real email the member already has is the nicest login; otherwise a generated one that can't clash across gyms
    const generated = `${String(member.memberCode || member._id).toLowerCase()}.${String(member.tenantId).slice(-6)}@members.nestgym.app`;
    const wanted =
      member.email && !(await User.exists({ email: member.email }))
        ? member.email
        : generated;
    user = await User.create({
      name: member.name,
      email: wanted,
      password: temp,
      role: "member",
      phone: member.phone,
      tenantId: member.tenantId,
      branchId: member.branchId,
    });
    member.userId = user._id;
    await member.save();
  }
  return { user, created };
};

// The password is returned ONCE for the desk to hand over (typed by the desk, else generated).
const grantAccess = asyncHandler(async (req, res) => {
  const member = await Member.findById(req.params.id);
  if (!member) throw fail(404, "Member not found");
  if (member.status !== "active") throw fail(409, `Member is ${member.status}`);
  const given = req.body?.password;
  if (given) {
    const bad = checkPasswordRules(given);
    if (bad) throw fail(400, bad);
  }
  const temp = given || generatePassword(10);
  const { user, created } = await provisionLogin(member, temp);
  logActivity({
    user: req.user,
    action: "UPDATE",
    module: "Member",
    description: `Portal access ${created ? "created" : "reset"} for ${member.name}`,
    targetId: member._id,
    ip: req.ip,
  });
  res.json({
    success: true,
    data: { login: user.email, password: temp, memberName: member.name },
  });
});

const revokeAccess = asyncHandler(async (req, res) => {
  const member = await Member.findById(req.params.id);
  if (!member?.userId) throw fail(404, "This member has no portal access");
  await User.updateOne(
    { _id: member.userId },
    { $set: { status: "inactive" } },
  );
  res.json({ success: true, message: "Portal access disabled" });
});

/* ------------------------------------------------------------------------ member side */

const mine = async (req) => {
  if (req.user.role !== "member")
    throw fail(403, "This area is for gym members");
  const m = await Member.findOne({ userId: req.user._id });
  if (!m)
    throw fail(
      404,
      "Your member profile was not found. Please contact the gym.",
    );
  if (m.status !== "active")
    throw fail(
      403,
      `Your membership account is ${m.status}. Please contact the gym.`,
    );
  return m;
};

const overview = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const [memberships, invoices, trainers, locker, pt, workout, diet, setting] =
    await Promise.all([
      Membership.find({ memberId: member._id }).sort("-startDate").limit(5),
      Invoice.find({
        memberId: member._id,
        status: { $in: ["pending", "partial"] },
      }),
      TrainerAssignment.find({ memberId: member._id, isActive: true }).populate(
        "trainerId",
        "name phone",
      ),
      Locker.findOne({ memberId: member._id, status: "assigned" }).select(
        "number validTill",
      ),
      PTPackage.find({ memberId: member._id, status: "active" })
        .populate("trainerId", "name")
        .select("name totalSessions sessions trainerId validTill"),
      WorkoutPlan.exists({ memberId: member._id, status: "active" }),
      DietPlan.exists({ memberId: member._id, status: "active" }),
      Setting.findOne({}).select(
        "companyName companyPhone companyAddress onlinePaymentsEnabled upiId gymTiming modules",
      ),
    ]);
  // "report card" numbers for the member dashboard (NestHR ESS style): visits this month + latest weight
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [visitsThisMonth, lastWeigh, branch] = await Promise.all([
    setting?.modules?.memberAttendance === true
      ? require("../models/MemberAttendance").countDocuments({
          memberId: member._id,
          date: { $gte: monthStart },
        })
      : null,
    BodyMeasurement.findOne({ memberId: member._id, weightKg: { $gt: 0 } })
      .sort("-measuredAt")
      .select("weightKg measuredAt")
      .lean(),
    require("../models/Branch").findById(member.branchId).select("name").lean(),
  ]);
  // opt-in modules (Settings > Modules), off until the owner switches them on
  const modules = {
    classes: setting?.modules?.classes === true,
    personalTraining: setting?.modules?.personalTraining === true,
    workoutDiet: setting?.modules?.workoutDiet === true,
    memberAttendance: setting?.modules?.memberAttendance === true,
    tournaments: setting?.modules?.tournaments === true,
  };
  // Membership status shown on the member's home card (no gate/check-in any more, just "is my plan running").
  const now = new Date();
  const current = memberships.find(
    (m) => ["active", "frozen"].includes(m.status) && m.endDate >= now,
  );
  const warnings = [];
  if (current) {
    const daysLeft = Math.ceil((current.endDate - now) / 86400000);
    if (current.status === "frozen") warnings.push("Membership is frozen");
    else if (daysLeft <= 7)
      warnings.push(
        `Membership expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`,
      );
  }
  const access = {
    allowed:
      !!current && current.status === "active" && member.status === "active",
    reason: current ? undefined : "No active membership",
    warnings,
    membership: current || null,
  };
  const due = r2(
    invoices.reduce((s, i) => s + i.totalAmount - i.paidAmount, 0),
  );
  res.json({
    success: true,
    data: {
      member: {
        name: member.name,
        memberCode: member.memberCode,
        photo: member.photo,
        phone: member.phone,
        email: member.email,
        gender: member.gender,
        dob: member.dob,
        joinedOn: member.joinedOn || member.createdAt,
        address: [member.address, member.city, member.pincode]
          .filter(Boolean)
          .join(", "),
        branch: branch?.name || "",
        bloodGroup: member.health?.bloodGroup || "",
        emergencyContact: member.emergencyContact?.name
          ? {
              name: member.emergencyContact.name,
              phone: member.emergencyContact.phone,
              relation: member.emergencyContact.relation,
            }
          : null,
        fitness: {
          goal: member.fitness?.goal || "",
          level: member.fitness?.level || "",
          heightCm: member.fitness?.heightCm,
          startWeightKg: member.fitness?.startWeightKg,
          targetWeightKg: member.fitness?.targetWeightKg,
        },
      },
      report: {
        visitsThisMonth,
        latestWeightKg: lastWeigh?.weightKg ?? null,
        weighedOn: lastWeigh?.measuredAt ?? null,
      },
      gym: {
        name: setting?.companyName,
        phone: setting?.companyPhone,
        address: setting?.companyAddress,
        // text, not the {open, close} object: web + mobile render it straight into the page
        timing: setting?.gymTiming?.open
          ? `${setting.gymTiming.open} – ${setting.gymTiming.close || ""}`
          : null,
        onlinePayments: !!(setting?.onlinePaymentsEnabled && setting?.upiId),
        upiId: setting?.onlinePaymentsEnabled ? setting?.upiId || null : null,
      },
      access: {
        allowed: access.allowed,
        reason: access.reason,
        warnings: access.warnings,
        membership: access.membership && {
          planName: access.membership.planName,
          startDate: access.membership.startDate,
          endDate: access.membership.endDate,
          status: access.membership.status,
        },
      },
      memberships,
      due,
      trainers,
      locker: setting?.modules?.lockers === true ? locker : null,
      pt: modules.personalTraining ? pt : [],
      hasWorkout: modules.workoutDiet && !!workout,
      hasDiet: modules.workoutDiet && !!diet,
      modules,
    },
  });
});

const invoices = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const data = await Invoice.find({
    memberId: member._id,
    status: { $ne: "cancelled" },
  })
    .sort("-issuedAt")
    .limit(50);
  res.json({ success: true, count: data.length, data });
});

const plans = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const mods = (await Setting.findOne({}).select("modules").lean())?.modules;
  const wd = mods?.workoutDiet === true;
  const [workout, diet, measurements] = await Promise.all([
    wd &&
      WorkoutPlan.findOne({ memberId: member._id, status: "active" })
        .sort("-createdAt")
        .populate("trainerId", "name"),
    wd &&
      DietPlan.findOne({ memberId: member._id, status: "active" }).sort(
        "-createdAt",
      ),
    BodyMeasurement.find({ memberId: member._id })
      .sort("-measuredAt")
      .limit(20),
  ]);
  res.json({
    success: true,
    data: {
      workout: workout || null,
      diet: diet || null,
      measurements,
      goal: member.fitness,
    },
  });
});

// One 0-10 rating (+ optional comment) per member per 30 days.
const addFeedback = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const score = Number(req.body?.score);
  if (!Number.isInteger(score) || score < 0 || score > 10)
    throw fail(400, "Pick a score from 0 to 10");
  const Feedback = require("../models/Feedback");
  if (
    await Feedback.exists({
      memberId: member._id,
      createdAt: { $gt: new Date(Date.now() - 30 * 86400000) },
    })
  )
    throw fail(429, "Thanks, you already rated us this month");
  await Feedback.create({
    tenantId: member.tenantId,
    memberId: member._id,
    score,
    comment: String(req.body?.comment || "").slice(0, 500),
  });
  res.status(201).json({ success: true });
});

// Members log their own weigh-ins (trainers see them in Body Progress).
const addMeasurement = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const pick = [
    "weightKg",
    "heightCm",
    "bodyFatPct",
    "waistCm",
    "chestCm",
    "hipsCm",
    "armCm",
    "thighCm",
    "notes",
  ];
  const body = Object.fromEntries(
    pick
      .filter((k) => req.body[k] !== undefined && req.body[k] !== "")
      .map((k) => [k, req.body[k]]),
  );
  if (!Object.keys(body).length)
    throw fail(400, "Enter at least one measurement");
  const doc = await BodyMeasurement.create({
    ...body,
    tenantId: member.tenantId,
    memberId: member._id,
    recordedBy: req.user._id,
  });
  res.status(201).json({ success: true, data: doc });
});

const visits = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const data = await require("../models/MemberAttendance")
    .find({ memberId: member._id })
    .sort("-date")
    .limit(60)
    .select("date checkIn checkOut")
    .lean();
  res.json({ success: true, count: data.length, data });
});

const myBookings = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const data = await ClassBooking.find({
    memberId: member._id,
    sessionDate: { $gte: new Date() },
    status: { $in: ["booked", "waitlisted"] },
  })
    .sort("sessionDate")
    .populate("classId", "name room durationMin");
  res.json({ success: true, count: data.length, data });
});

// active memberships (with what the plan includes) that can cover a class on a given date
const classCover = async (memberId) =>
  Membership.find({ memberId, status: "active" }).populate(
    "planId",
    "includes",
  );
const covers = (list, when) =>
  list.filter((m) => m.startDate <= when && m.endDate >= when);

// Sessions + what this member pays: price 0 = included in the plan, price > 0 = pay the drop-in fee online to book.
const sessions = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const [out, ms, s] = await Promise.all([
    classes.buildSessions(req),
    classCover(member._id),
    Setting.findOne({ tenantId: member.tenantId })
      .select("onlinePaymentsEnabled upiId")
      .lean(),
  ]);
  for (const x of out) {
    const live = covers(ms, new Date(x.sessionDate));
    const included = live.some((m) => m.planId?.includes?.classes);
    x.hasMembership = live.length > 0;
    x.price = included ? 0 : x.dropInPrice;
  }
  res.json({
    success: true,
    count: out.length,
    onlinePayments: !!(s?.onlinePaymentsEnabled && s?.upiId),
    data: out,
  });
});

// Drop-in class with a fee: book it and raise an unpaid invoice; the member pays it by UPI (or at the desk).
const classBookPaid = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const when = new Date(req.body.sessionDate);
  const cls = await GymClass.findOne({ _id: req.body.classId, isActive: true });
  if (!cls) throw fail(404, "Class not found");
  if (!(cls.dropInPrice > 0)) throw fail(400, "This class has no drop-in fee");
  if (when < new Date()) throw fail(400, "That session has already started");
  if (!classes.isScheduled(cls, when))
    throw fail(400, `${cls.name} does not run at that time`);
  const live = covers(await classCover(member._id), when);
  if (!live.length)
    throw fail(403, "You need an active membership on that date");
  if (live.some((m) => m.planId?.includes?.classes))
    throw fail(
      409,
      "This class is already included in your plan, just book it",
    );
  const invoice = await createInvoice({
    tenantId: member.tenantId,
    branchId: cls.branchId,
    memberId: member._id,
    items: [
      {
        kind: "other",
        description: `${cls.name} drop-in (${when.toLocaleDateString("en-IN")})`,
        quantity: 1,
        unitPrice: cls.dropInPrice,
        gstPercent: 0,
      },
    ],
    payNow: 0,
    userId: member.userId,
    idempotencyKey: req.body.idempotencyKey,
  });
  const booking = await classes.placeBooking(cls, member._id, when, {
    invoiceId: invoice._id,
  });
  const upi = await links.upiOf(member.tenantId);
  res.status(201).json({
    success: true,
    data: booking,
    invoice,
    upiUri: upi
      ? links.upiUri(upi, cls.dropInPrice, `Invoice ${invoice.invoiceNumber}`)
      : null,
    waitlisted: booking.status === "waitlisted",
  });
});

const book = asyncHandler(async (req, res, next) => {
  const member = await mine(req);
  req.body = {
    classId: req.body.classId,
    sessionDate: req.body.sessionDate,
    memberId: member._id,
  }; // never trust a client memberId
  return classes.bookClass(req, res, next);
});

const cancelBooking = asyncHandler(async (req, res, next) => {
  const member = await mine(req);
  const b = await ClassBooking.findOne({
    _id: req.params.id,
    memberId: member._id,
  });
  if (!b) throw fail(404, "Booking not found");
  return classes.cancelBooking(req, res, next);
});

const announcements = asyncHandler(async (req, res) => {
  await mine(req);
  const now = new Date();
  const data = await require("../models/Announcement")
    .find({
      tenantId: req.user.tenantId,
      audience: { $ne: "staff" },
      publishAt: { $lte: now },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
    .sort("-pinned -publishAt")
    .limit(20);
  res.json({ success: true, data });
});

/* -------------------------------------------------------------------- online payment */

// ── Changing plan (member side) ──────────────────────────────────────────
// Members may switch to a dearer plan within 24 h of buying; they pay only the difference.
// After that the gym owner / manager does it (and the member is told so).
const currentActive = (memberId) =>
  Membership.findOne({
    memberId,
    status: "active",
    endDate: { $gt: new Date() },
  }).sort("-createdAt");

const changeOptions = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const cur = await currentActive(member._id);
  if (!cur)
    return res.json({
      success: true,
      data: { canChange: false, reason: "You have no running membership." },
    });
  const withinWindow =
    Date.now() - cur.createdAt <= membershipCtl.CHANGE_WINDOW_MS;
  if (!withinWindow)
    return res.json({
      success: true,
      data: {
        canChange: false,
        current: { planName: cur.planName },
        reason:
          "Plan changes after 24 hours are handled by the gym. Please contact the front desk.",
      },
    });
  const plans = await MembershipPlan.find({
    isActive: true,
    _id: { $ne: cur.planId },
    price: { $gte: cur.price },
  }).sort("price");
  const options = [];
  for (const p of plans) {
    const q = await membershipCtl.quoteUpgrade(cur, p);
    options.push({
      _id: p._id,
      name: p.name,
      durationDays: p.durationDays,
      price: p.price,
      newTotal: q.newTotal,
      credit: q.credit,
      payable: q.payable,
    });
  }
  res.json({
    success: true,
    data: {
      canChange: true,
      current: { planName: cur.planName, paid: cur.paidAmount },
      windowEndsAt: new Date(
        cur.createdAt.getTime() + membershipCtl.CHANGE_WINDOW_MS,
      ),
      options,
    },
  });
});

// Creates the new membership with only the difference billed; the member then pays that invoice online or at the desk.
const changePlan = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const plan = await MembershipPlan.findOne({
    _id: req.body.planId,
    isActive: true,
  });
  if (!plan) throw fail(404, "Plan not found");
  const cur = await currentActive(member._id);
  if (!cur) throw fail(409, "You have no running membership to change");
  if (Date.now() - cur.createdAt > membershipCtl.CHANGE_WINDOW_MS)
    throw fail(
      403,
      "Plan changes after 24 hours are handled by the gym. Please contact the front desk.",
    );
  if (String(cur.planId) === String(plan._id) || plan.price < cur.price)
    throw fail(400, "Pick a higher plan than your current one");
  const old = await Membership.findOneAndUpdate(
    { _id: cur._id, status: "active" },
    { $set: { status: "upgraded" } },
    { new: false },
  );
  if (!old) throw fail(409, "Your membership just changed. Please refresh.");
  try {
    const r = await membershipCtl.performUpgrade({
      old,
      plan,
      userId: req.user._id,
      tenantId: member.tenantId,
    });
    logActivity({
      user: req.user,
      action: "CREATE",
      module: "Membership",
      description: `${member.name} changed plan to ${plan.name} within 24h (credit ₹${r.credit}, ${r.invoice.invoiceNumber})`,
      targetId: r.membership._id,
      ip: req.ip,
    });
    res.status(201).json({
      success: true,
      data: {
        membership: r.membership,
        invoice: r.invoice,
        credit: r.credit,
        payable: r.payable,
      },
    });
  } catch (e) {
    await Membership.updateOne(
      { _id: old._id },
      { $set: { status: "active" } },
    );
    throw e;
  }
});

// ── Renewing an expired membership (member side) ─────────────────────────
// Open to a member who has no running membership; any active plan can be picked (their last one first).
const LIVE = ["active", "frozen", "upcoming"];
const runningFor = (memberId) =>
  Membership.findOne({
    memberId,
    status: { $in: LIVE },
    endDate: { $gt: new Date() },
  });

const renewOptions = asyncHandler(async (req, res) => {
  const member = await mine(req);
  if (await runningFor(member._id))
    return res.json({ success: true, data: { canRenew: false } });
  const last = await Membership.findOne({
    memberId: member._id,
    status: { $in: [...LIVE, "expired"] },
  }).sort("-endDate");
  const plans = await MembershipPlan.find({ isActive: true }).sort("price");
  const options = plans.map((p) => {
    const g = p.gstPercent || 0;
    const unit = r2(p.priceIncludesGst ? p.price / (1 + g / 100) : p.price);
    return {
      _id: p._id,
      name: p.name,
      durationDays: p.durationDays,
      price: p.price,
      total: r2(unit + r2(unit * (g / 100))),
      last: !!last && String(last.planId) === String(p._id),
    };
  });
  options.sort((a, b) => Number(b.last) - Number(a.last));
  res.json({
    success: true,
    data: {
      canRenew: options.length > 0,
      expiredOn: last?.endDate || null,
      lastPlan: last?.planName || null,
      options,
    },
  });
});

// Bills the plan and starts it now; the member pays the invoice online or at the desk.
const renewPlan = asyncHandler(async (req, res) => {
  const member = await mine(req);
  if (await runningFor(member._id))
    throw fail(409, "Your membership is still running");
  const plan = await MembershipPlan.findOne({
    _id: req.body.planId,
    isActive: true,
  });
  if (!plan) throw fail(404, "Plan not found");
  const last = await Membership.findOne({
    memberId: member._id,
    status: { $in: [...LIVE, "expired"] },
  }).sort("-endDate");
  const { membership, invoice } = await sellMembership({
    tenantId: member.tenantId,
    branchId: last?.branchId,
    memberId: member._id,
    planId: plan._id,
    includeAdmission: false,
    payNow: 0,
    userId: req.user._id,
    isRenewal: true,
    previousMembershipId: last?._id || null,
    idempotencyKey: req.body.idempotencyKey,
  });
  logActivity({
    user: req.user,
    action: "CREATE",
    module: "Membership",
    description: `${member.name} renewed ${plan.name} from the member app (${invoice.invoiceNumber})`,
    targetId: membership._id,
    ip: req.ip,
  });
  res.status(201).json({ success: true, data: { membership, invoice } });
});

// UPI pay details for one of the member's unpaid invoices. Staff mark it paid once the money lands.
const payInfo = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const inv = await Invoice.findOne({
    _id: req.params.id,
    memberId: member._id,
    status: { $in: ["pending", "partial"] },
  });
  if (!inv) throw fail(404, "Nothing to pay on this invoice");
  const [upi, online] = await Promise.all([
    links.upiOf(member.tenantId),
    require("../utils/feeCollect").onlineReady(member.tenantId),
  ]);
  if (!upi && !online)
    throw fail(
      400,
      "Online payment is not set up for this gym. Please pay at the front desk.",
    );
  const amount = r2(inv.totalAmount - inv.paidAmount);
  // online: the member is sent to the public pay page, which runs the Cashfree checkout
  const payUrl = online
    ? links.linkUrl((await links.ensureLink(member.tenantId, inv)).token)
    : null;
  res.json({
    success: true,
    data: {
      payUrl,
      upiId: upi?.vpa || null,
      payeeName: upi?.name || null,
      amount,
      invoiceNumber: inv.invoiceNumber,
      upiUri: upi
        ? links.upiUri(upi, amount, `Invoice ${inv.invoiceNumber}`)
        : null,
    },
  });
});

// Member paid by UPI and types only the UTR: waits for the owner's verification (see paymentLinks.submitClaim).
const claimUpi = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const inv = await Invoice.findOne({
    _id: req.params.id,
    memberId: member._id,
  });
  if (!inv) throw fail(404, "Invoice not found");
  const updated = await links.claimUpi(
    member.tenantId,
    inv._id,
    req.body?.utr,
    {
      userId: req.user._id,
    },
  );
  logActivity({
    user: req.user,
    action: "PAYMENT",
    module: "Invoice",
    description: `${member.name} sent UPI UTR ${String(req.body.utr).trim()} on ${updated.invoiceNumber} for verification`,
    targetId: updated._id,
    ip: req.ip,
  });
  res.json({ success: true, data: updated });
});

// Member uploads the UPI screenshot: the payment reader picks the UTR (and amount) off it. Nothing is booked
// until the owner imports their statement or confirms it (paymentLinks.submitClaim / matchStatement).
const claimProof = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const inv = await Invoice.findOne({
    _id: req.params.id,
    memberId: member._id,
    status: { $in: ["pending", "partial"] },
  });
  const drop = () => req.file && fs.unlink(req.file.path, () => {});
  if (!inv) {
    drop();
    throw fail(404, "Nothing to pay on this invoice");
  }
  if (!req.file) throw fail(400, "Upload the payment screenshot");
  const typed = String(req.body.utr || "").replace(/\s/g, "");
  const read = await require("../utils/paymentOcr").readScreenshot(req.file.path);
  const utr = typed || read?.utr || null;
  // the reader ran and found no UTR: ask for it, the owner's statement can only be matched on the UTR
  if (!utr && read) {
    drop();
    throw fail(
      422,
      "We couldn't read the UTR from this screenshot. Type the 12-digit UTR / UPI reference shown in your payment app.",
      { code: "UTR_NEEDED" },
    );
  }
  const base = (
    process.env.API_BASE_URL || `${req.protocol}://${req.get("host")}`
  ).replace(/\/$/, "");
  let saved;
  try {
    saved = await links.submitClaim(member.tenantId, inv._id, {
      utr,
      amount: Number(req.body.amount) || read?.amount || undefined,
      ocrAmount: read?.amount || undefined,
      screenshot: `${base}/uploads/${req.file.filename}`,
    });
  } catch (e) {
    drop();
    throw e;
  }
  logActivity({
    user: req.user,
    action: "PAYMENT",
    module: "Invoice",
    description: `${member.name} sent UPI proof of ₹${saved.paymentClaim.amount} on ${inv.invoiceNumber}${utr ? ` (UTR ${utr})` : ""}`,
    targetId: inv._id,
    ip: req.ip,
  });
  res.json({
    success: true,
    data: { utr, amount: saved.paymentClaim.amount, ocrAmount: read?.amount || null },
  });
});

const tournaments = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const rows = await require("../models/Tournament")
    .find({ tenantId: member.tenantId, date: { $gte: new Date(Date.now() - 86400000) } })
    .sort("date")
    .lean();
  const data = rows.map(({ entries, ...t }) => ({
    ...t,
    entryCount: entries.length,
    registered: entries.some((e) => String(e.memberId) === String(member._id)),
  }));
  res.json({ success: true, data });
});

const registerTournament = asyncHandler(async (req, res) => {
  const member = await mine(req);
  const Tournament = require("../models/Tournament");
  const t = await Tournament.findOne({ _id: req.params.id, tenantId: member.tenantId });
  if (!t) throw fail(404, "Tournament not found");
  if (t.status !== "open" || (t.deadline && t.deadline < new Date()))
    throw fail(400, "Registration is closed for this tournament");
  if (t.entries.some((e) => String(e.memberId) === String(member._id)))
    throw fail(409, "You are already registered");
  if (t.maxEntries && t.entries.length >= t.maxEntries)
    throw fail(400, "This tournament is full");
  const category = String(req.body.category || "").slice(0, 60);
  if (t.categories.length && !t.categories.includes(category))
    throw fail(400, "Choose a category");
  // entry fee: a pending invoice, paid by UPI screenshot or at the desk, exactly like a membership
  let invoice = null;
  if (t.entryFee > 0)
    invoice = await createInvoice({
      tenantId: member.tenantId,
      branchId: member.branchId,
      memberId: member._id,
      items: [
        {
          kind: "other",
          description: `${t.title} entry fee`,
          quantity: 1,
          unitPrice: t.entryFee,
          gstPercent: 0,
        },
      ],
      payNow: 0,
      userId: member.userId,
    });
  t.entries.push({
    memberId: member._id,
    name: member.name,
    phone: member.phone,
    category,
    note: String(req.body.note || "").slice(0, 300),
    invoiceId: invoice?._id,
  });
  await t.save();
  const upi = invoice ? await links.upiOf(member.tenantId) : null;
  res.status(201).json({
    success: true,
    invoice,
    upiUri: upi
      ? links.upiUri(upi, invoice.totalAmount, `Invoice ${invoice.invoiceNumber}`)
      : null,
  });
});

module.exports = {
  tournaments,
  registerTournament,
  claimProof,
  claimUpi,
  addFeedback,
  grantAccess,
  provisionLogin,
  revokeAccess,
  overview,
  invoices,
  plans,
  addMeasurement,
  myBookings,
  visits,
  sessions,
  book,
  classBookPaid,
  cancelBooking,
  announcements,
  payInfo,
  changeOptions,
  changePlan,
  renewOptions,
  renewPlan,
};
