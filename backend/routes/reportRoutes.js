const express = require("express");
const router = express.Router();
const c = require("../controllers/reportController");
const { protect } = require("../middleware/auth");
const { checkPermission } = require("../middleware/checkPermission");

router.use(protect);
const read = checkPermission("Reports", "read");

router.get(
  "/analytics",
  read,
  require("../controllers/analyticsController").analytics,
);
router.get("/overview", read, c.overview);
router.get("/dues", read, c.dues);
router.get("/renewals", read, c.renewals);
router.get("/birthdays", read, c.birthdays);
router.get("/gst", read, c.gstRegister);
router.get("/insights", read, c.insights);
router.get("/transactions", read, c.transactions);
router.get("/new-members", read, c.newMembers);
router.get("/custom/meta", read, c.customMeta);
router.get("/custom", read, c.custom);
const d = require("../controllers/detailReportController");
router.get("/detail", read, d.list);
router.get("/detail/:key", read, d.run);

module.exports = router;
