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
  res.status(403).json({ success: false, message: "This feature is not enabled by your gym" });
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
router.post("/classes/pay-order", c.classPayOrder);
router.post("/classes/pay-verify", c.classPayVerify);
router.post("/classes/bookings/:id/cancel", c.cancelBooking);
router.get("/announcements", c.announcements);
router.get("/membership/change-options", c.changeOptions);
router.post("/membership/change", c.changePlan);
router.get("/membership/renew-options", c.renewOptions);
router.post("/membership/renew", c.renewPlan);
router.post("/invoices/:id/pay", c.createPayOrder);
router.post("/invoices/:id/verify", c.verifyPayment);

module.exports = router;
