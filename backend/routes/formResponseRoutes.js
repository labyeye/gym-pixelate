const express = require("express");
const asyncHandler = require("express-async-handler");
const { protect, authorize } = require("../middleware/auth");
const FormResponse = require("../models/FormResponse");

const router = express.Router();
router.use(protect, authorize("super_admin", "gym_owner", "branch_manager", "receptionist"));

const FIELDS = ["name", "phone", "email", "company", "requirement", "budget", "location", "product", "status", "notes"];
const pick = (b) => Object.fromEntries(FIELDS.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
const found = (res, doc) => {
  if (!doc) {
    res.status(404);
    throw new Error("Response not found");
  }
  return doc;
};

// tenantId is forced onto find/update/delete by utils/tenantScope
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit) || 25));
    const filter = { tenantId: req.user.tenantId };
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.q) {
      const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: rx }, { phone: rx }, { email: rx }];
    }
    const [data, total] = await Promise.all([
      FormResponse.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      FormResponse.countDocuments(filter),
    ]);
    res.json({ success: true, count: data.length, total, page, pages: Math.ceil(total / limit) || 1, data });
  }),
);
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const data = await FormResponse.create({ ...pick(req.body), tenantId: req.user.tenantId });
    res.status(201).json({ success: true, data });
  }),
);
router.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const data = await FormResponse.findOneAndUpdate({ _id: req.params.id }, pick(req.body), { new: true, runValidators: true });
    res.json({ success: true, data: found(res, data) });
  }),
);
router.delete(
  "/:id",
  authorize("super_admin", "gym_owner", "branch_manager"),
  asyncHandler(async (req, res) => {
    found(res, await FormResponse.findOneAndDelete({ _id: req.params.id }));
    res.json({ success: true, message: "Deleted" });
  }),
);

module.exports = router;
