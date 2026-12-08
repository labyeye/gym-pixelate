// Website form endpoint: any origin may POST, nothing can be read. Needs an X-API-Key from /api/api-keys.
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");
const asyncHandler = require("express-async-handler");
const Tenant = require("../models/Tenant");
const FormResponse = require("../models/FormResponse");

const router = express.Router();
router.use(cors({ methods: ["POST"], allowedHeaders: ["Content-Type", "X-API-Key"] }));
router.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false }));
router.use(express.json({ limit: "20kb" }));

router.post(
  "/leads",
  asyncHandler(async (req, res) => {
    const raw = req.headers["x-api-key"] || "";
    const keyHash = crypto.createHash("sha256").update(raw).digest("hex");
    const tenant = raw && (await Tenant.findOne({ apiKeys: { $elemMatch: { keyHash, active: true } } }));
    if (!tenant) {
      res.status(401);
      throw new Error("Invalid or revoked API key");
    }
    const key = tenant.apiKeys.find((k) => k.keyHash === keyHash && k.active);

    const body = req.body || {};
    const text = (k) => (typeof body[k] === "string" || typeof body[k] === "number" ? String(body[k]).trim() : "");
    const data = { tenantId: tenant._id, source: key.name.slice(0, 80), name: text("name"), phone: text("phone") };
    for (const f of [{ key: "name", label: "Name", required: true }, { key: "phone", label: "Phone", required: true }, ...key.fields]) {
      if (f.required && !text(f.key)) {
        res.status(400);
        throw new Error(`'${f.label}' is required`);
      }
    }
    // only the fields this key was configured with
    for (const f of key.fields) if (text(f.key)) data[f.key] = text(f.key);

    try {
      await FormResponse.create(data);
    } catch (e) {
      if (e.name === "ValidationError") res.status(400);
      throw e;
    }
    Tenant.updateOne({ _id: tenant._id, "apiKeys.keyHash": keyHash }, { $set: { "apiKeys.$.lastUsedAt": new Date() } }).catch(() => {});
    res.status(201).json({ success: true, message: "Your enquiry has been submitted successfully." });
  }),
);

module.exports = router;
