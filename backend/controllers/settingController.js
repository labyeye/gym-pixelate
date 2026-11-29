const asyncHandler = require("express-async-handler");
const Setting = require("../models/Setting");
const { invalidatePermissionsCache } = require("../middleware/checkPermission");
const { clearPolicyCache } = require("../utils/twoFaPolicy");
const { encrypt } = require("../utils/encryption");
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

// razorpayKeySecret (plain, write-only) -> razorpayKeySecretEnc; a client can never set the encrypted field directly
const prepare = (body) => {
  const {
    razorpayKeySecret,
    razorpayKeySecretEnc,
    razorpayWebhookSecret,
    razorpayWebhookSecretEnc,
    ...rest
  } = body || {};
  if (razorpayKeySecret)
    rest.razorpayKeySecretEnc = encrypt(String(razorpayKeySecret).trim());
  if (razorpayWebhookSecret)
    rest.razorpayWebhookSecretEnc = encrypt(
      String(razorpayWebhookSecret).trim(),
    );
  return rest;
};
const safe = (doc) => {
  const o = doc.toObject ? doc.toObject() : { ...doc };
  delete o.razorpayKeySecretEnc;
  delete o.razorpayWebhookSecretEnc;
  return o;
};

// cheque / standard receipt look: only known keys, short strings, a real hex colour
const sanitizeReceiptDesign = (d) => {
  const str = (v, n) => String(v ?? "").slice(0, n);
  return {
    style: ["cheque", "designed", "slip"].includes(d?.style) ? d.style : "standard",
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

  const saved = await Setting.findOne(tenantFilter).select(
    "+razorpayKeySecretEnc +razorpayWebhookSecretEnc",
  );
  res.json({
    success: true,
    data: {
      ...safe(setting),
      razorpaySecretSaved: !!saved?.razorpayKeySecretEnc,
      razorpayWebhookSecretSaved: !!saved?.razorpayWebhookSecretEnc,
    },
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
  let setting = await Setting.findOne(tenantFilter);

  if (!setting) {
    setting = await Setting.create({ ...prepare(req.body), ...tenantFilter });
  } else {
    setting = await Setting.findOneAndUpdate(tenantFilter, prepare(req.body), {
      new: true,
      runValidators: true,
    });
  }

  invalidatePermissionsCache(req.user.tenantId);
  clearPolicyCache(req.user.tenantId);

  const saved = await Setting.findOne(tenantFilter).select(
    "+razorpayKeySecretEnc +razorpayWebhookSecretEnc",
  );
  res.json({
    success: true,
    data: {
      ...safe(setting),
      razorpaySecretSaved: !!saved?.razorpayKeySecretEnc,
      razorpayWebhookSecretSaved: !!saved?.razorpayWebhookSecretEnc,
    },
  });
});

module.exports = {
  getSettings,
  updateSettings,
};
