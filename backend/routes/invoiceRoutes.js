const express = require("express");
const router = express.Router();
const c = require("../controllers/invoiceController");
const { protect } = require("../middleware/auth");
const { checkPermission } = require("../middleware/checkPermission");

router.use(protect);

router
  .route("/")
  .get(checkPermission("Invoices", "read"), c.getInvoices)
  .post(checkPermission("Invoices", "create"), c.createInvoice);

router.get("/:id/pdf", checkPermission("Invoices", "read"), c.getInvoicePdf);
router.post(
  "/:id/send-receipt",
  checkPermission("Invoices", "create"),
  c.resendReceipt,
);
router.post(
  "/:id/payments",
  checkPermission("Invoices", "create"),
  c.addPayment,
);
// owner's UPI app / bank statement (kept in memory, never stored): verifies members' waiting UPI payments
const statementUpload = require("multer")({
  storage: require("multer").memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    /\.(xlsx|xls|csv|pdf)$/i.test(file.originalname)
      ? cb(null, true)
      : cb(new Error("Upload the statement as Excel (.xlsx / .xls), CSV or PDF")),
}).single("file");
router.post(
  "/claims/statement",
  checkPermission("Invoices", "create"),
  (req, res, next) =>
    statementUpload(req, res, (e) =>
      e ? res.status(400).json({ success: false, message: e.message }) : next(),
    ),
  c.importStatement,
);
router.post(
  "/:id/claim",
  checkPermission("Invoices", "create"),
  c.decideClaim,
);
router.post("/:id/refund", checkPermission("Invoices", "delete"), c.refund);
router.post(
  "/:id/cancel",
  checkPermission("Invoices", "delete"),
  c.cancelInvoice,
);

router
  .route("/:id")
  .get(checkPermission("Invoices", "read"), c.getInvoice)
  .put(checkPermission("Invoices", "update"), c.updateInvoice)
  .delete(checkPermission("Invoices", "delete"), c.deleteInvoice);

module.exports = router;
