const asyncHandler = require("express-async-handler");
const Setting = require("../models/Setting");
const { invalidatePermissionsCache } = require("../middleware/checkPermission");
const { clearPolicyCache } = require("../utils/twoFaPolicy");
const { sanitizeInvoiceTemplate } = require("../utils/invoiceTemplate");
const { sanitizeIdCardTemplate } = require("../utils/idCardTemplate");

// keep in sync with frontend/src/config/modules.ts
const MODULE_KEYS = [
  "pos",
  "personalTraining",
  "classes",
  "workoutDiet",
  "lockers",
  "coupons",
  "expenses",
  "equipment",
  "announcements",
  "vault",
  "tournaments",
  "staffAttendance",
  "trainerAttendance",
  "memberAttendance",
];
const sanitizeModules = (m) =>
  Object.fromEntries(
    MODULE_KEYS.filter((k) => m && typeof m[k] === "boolean").map((k) => [
      k,
      m[k],
    ]),
  );

// Old gateway fields (removed from the schema) can still sit in Mongo: never send them out.
// settlement is only written by utils/feeCollect.js (POST /settings/settlement), never by PUT /settings.
const LEGACY =
  /^(razorpay|cashfree|phonepe|payu|paymentGateway|gatewaySandbox|settlement)/;
const safe = (doc) => {
  const o = doc.toObject ? doc.toObject() : { ...doc };
  for (const k of Object.keys(o)) if (LEGACY.test(k)) delete o[k];
  return o;
};

// cheque / standard receipt look: only known keys, short strings, a real hex colour
const sanitizeReceiptDesign = (d) => {
  const str = (v, n) => String(v ?? "").slice(0, n);
  return {
    style: ["cheque", "designed", "slip"].includes(d?.style)
      ? d.style
      : "standard",
    accent: /^#[0-9a-f]{6}$/i.test(d?.accent) ? d.accent : "#024BAB",
    signatory: str(d?.signatory, 60),
    note: str(d?.note, 200),
    showWords: d?.showWords !== false,
    showCrossing: d?.showCrossing !== false,
    showLogo: d?.showLogo !== false,
  };
};

const getSettings = asyncHandler(async (req, res) => {
  const tenantFilter = { tenantId: req.user.tenantId || null };
  let setting = await Setting.findOne(tenantFilter);

  if (!setting) {
    setting = await Setting.create(tenantFilter);
  }

  res.json({
    success: true,
    data: safe(setting),
  });
});

const updateSettings = asyncHandler(async (req, res) => {
  const tenantFilter = { tenantId: req.user.tenantId || null };
  if (req.body && "modules" in req.body)
    req.body.modules = sanitizeModules(req.body.modules);
  for (const k of ["idCardTemplate", "trainerIdCardTemplate"]) {
    if (req.body && req.body[k] != null) {
      try {
        req.body[k] = sanitizeIdCardTemplate(req.body[k]);
      } catch (err) {
        res.status(400);
        throw err;
      }
    }
  }
  if (req.body && req.body.receiptDesign != null)
    req.body.receiptDesign = sanitizeReceiptDesign(req.body.receiptDesign);
  for (const f of [
    "invoiceTemplate",
    "receiptTemplate",
    "workoutTemplate",
    "dietTemplate",
  ]) {
    if (req.body && req.body[f] != null) {
      try {
        req.body[f] = sanitizeInvoiceTemplate(req.body[f]);
      } catch (err) {
        res.status(err.statusCode || 400);
        throw err;
      }
    }
  }
  if (req.body && req.body.attendanceGeo != null) {
    const g = req.body.attendanceGeo;
    const num = (v, lo, hi) =>
      v !== "" &&
      v !== null &&
      v !== undefined &&
      Number(v) >= lo &&
      Number(v) <= hi
        ? Number(v)
        : null;
    req.body.attendanceGeo = {
      enabled: !!g.enabled,
      requireFace: !!g.requireFace,
      lat: num(g.lat, -90, 90),
      lng: num(g.lng, -180, 180),
      radiusMeters: Math.min(5000, Math.max(20, Number(g.radiusMeters) || 200)),
    };
  }
  const body = { ...(req.body || {}) };
  for (const k of Object.keys(body)) if (LEGACY.test(k)) delete body[k];
  if (body.upiId != null) {
    body.upiId = String(body.upiId).trim();
    if (
      body.upiId &&
      !/^[\w.-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(body.upiId)
    ) {
      res.status(400);
      throw new Error("Enter a valid UPI ID, like gymname@okaxis");
    }
  }
  let setting = await Setting.findOne(tenantFilter);

  if (!setting) {
    setting = await Setting.create({ ...body, ...tenantFilter });
  } else {
    setting = await Setting.findOneAndUpdate(tenantFilter, body, {
      new: true,
      runValidators: true,
    });
  }

  invalidatePermissionsCache(req.user.tenantId);
  clearPolicyCache(req.user.tenantId);

  res.json({
    success: true,
    data: safe(setting),
  });
});

module.exports = {
  getSettings,
  updateSettings,
};
