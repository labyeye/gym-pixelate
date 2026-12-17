const express = require("express");
const asyncHandler = require("express-async-handler");
const Tournament = require("../models/Tournament");
const Invoice = require("../models/Invoice");
const { protect } = require("../middleware/auth");
const { fail } = require("../utils/gym");

const router = express.Router();
router.use(protect);
const STAFF = ["gym_owner", "branch_manager", "receptionist"];
const MANAGE = ["gym_owner", "branch_manager"];
const only = (roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ success: false, message: "Not allowed" });
const FIELDS = ["title", "sport", "date", "venue", "description", "entryFee", "deadline", "maxEntries", "categories", "status"];
const pick = (b) => Object.fromEntries(FIELDS.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));

router.get(
  "/",
  only(STAFF),
  asyncHandler(async (req, res) => {
    const data = await Tournament.find({ tenantId: req.user.tenantId }).sort("-date").lean();
    const ids = data.flatMap((t) => t.entries.map((e) => e.invoiceId).filter(Boolean));
    const inv = new Map(
      (await Invoice.find({ _id: { $in: ids } }).select("status totalAmount paidAmount invoiceNumber").lean()).map((i) => [String(i._id), i]),
    );
    for (const t of data)
      for (const e of t.entries) e.invoice = inv.get(String(e.invoiceId)) || null;
    res.json({ success: true, data });
  }),
);
// latest registrations across all tournaments (owner dashboard)
router.get(
  "/recent",
  only(STAFF),
  asyncHandler(async (req, res) => {
    const ts = await Tournament.find({ tenantId: req.user.tenantId }).select("title entries").lean();
    const rows = ts
      .flatMap((t) => t.entries.map((e) => ({ ...e, tournament: t.title, tournamentId: t._id })))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 8);
    res.json({ success: true, data: rows, total: ts.reduce((s, t) => s + t.entries.length, 0) });
  }),
);
router.post(
  "/",
  only(MANAGE),
  asyncHandler(async (req, res) => {
    const t = await Tournament.create({ ...pick(req.body), tenantId: req.user.tenantId });
    res.status(201).json({ success: true, data: t });
  }),
);
router.put(
  "/:id",
  only(MANAGE),
  asyncHandler(async (req, res) => {
    const t = await Tournament.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.user.tenantId },
      { $set: pick(req.body) },
      { new: true, runValidators: true },
    );
    if (!t) throw fail(404, "Tournament not found");
    res.json({ success: true, data: t });
  }),
);
router.delete(
  "/:id",
  only(MANAGE),
  asyncHandler(async (req, res) => {
    await Tournament.deleteOne({ _id: req.params.id, tenantId: req.user.tenantId });
    res.json({ success: true });
  }),
);
router.delete(
  "/:id/entries/:entryId",
  only(MANAGE),
  asyncHandler(async (req, res) => {
    const t = await Tournament.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.user.tenantId },
      { $pull: { entries: { _id: req.params.entryId } } },
    ).lean();
    // void the entry-fee bill if nothing was paid on it
    const gone = t?.entries.find((e) => String(e._id) === req.params.entryId);
    if (gone?.invoiceId)
      await Invoice.updateOne(
        { _id: gone.invoiceId, tenantId: req.user.tenantId, status: "pending", paidAmount: 0 },
        { $set: { status: "cancelled" } },
      );
    res.json({ success: true });
  }),
);

module.exports = router;
