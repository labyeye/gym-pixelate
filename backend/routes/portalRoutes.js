const express = require("express");
const router = express.Router();
const c = require("../controllers/portalController");
const { protect } = require("../middleware/auth");

const Setting = require("../models/Setting");

// Member-only area. `protect` already refuses members everywhere else; each handler re-checks role === "member".
router.use(protect);

// classes / workout & diet are opt-in modules (Settings > Modules): off until the owner switches them on
const needModule = (key) => async (req, res, next) => {
  const s = await Setting.findOne({}).select("modules").lean();
  if (s?.modules?.[key] === true) return next();
  res.status(403).json({
    success: false,
    message: "This feature is not enabled by your gym",
  });
};

router.get("/overview", c.overview);
router.get("/invoices", c.invoices);
router.get("/plans", c.plans); // workout/diet blanked inside when the module is off; measurements stay
router.post("/measurements", c.addMeasurement);
router.post("/feedback", c.addFeedback);
router.use("/classes", needModule("classes"));
router.get("/classes/sessions", c.sessions);
router.get("/classes/mine", c.myBookings);
router.post("/classes/book", c.book);
router.post("/classes/book-paid", c.classBookPaid);
router.post("/classes/bookings/:id/cancel", c.cancelBooking);
router.get("/tournaments", needModule("tournaments"), c.tournaments);
router.post("/tournaments/:id/register", needModule("tournaments"), c.registerTournament);
router.get("/visits", needModule("memberAttendance"), c.visits);
router.get("/announcements", c.announcements);
router.get("/membership/change-options", c.changeOptions);
router.post("/membership/change", c.changePlan);
router.get("/membership/renew-options", c.renewOptions);
router.post("/membership/renew", c.renewPlan);
router.get("/invoices/:id/pay", c.payInfo);
// member sends a payment screenshot + amount; the owner confirms it
const up = require("./uploadRoutes");
router.post(
  "/invoices/:id/claim",
  (req, res, next) =>
    up.upload.single("file")(req, res, (e) =>
      e ? res.status(400).json({ success: false, message: e.message }) : next(),
    ),
  up.verifySignature,
  c.claimProof,
);
router.post("/invoices/:id/utr", c.claimUpi);

module.exports = router;
