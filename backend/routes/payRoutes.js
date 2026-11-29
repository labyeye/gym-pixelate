const express = require("express");
const rateLimit = require("express-rate-limit");
const asyncHandler = require("express-async-handler");
const links = require("../utils/paymentLinks");
const { fail } = require("../utils/gym");
const router = express.Router();

// Public (the link token is the credential), so keep it tight.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many attempts, please try again later.",
  },
});
router.use(limiter);

router.get(
  "/:token",
  asyncHandler(async (req, res) => {
    const data = await links.details(req.params.token);
    if (!data) throw fail(404, "Payment link not found");
    res.json({ success: true, data });
  }),
);
router.post(
  "/:token/utr",
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: await links.claimLink(req.params.token, req.body?.utr),
    });
  }),
);
// Online (Cashfree, settles to the gym's bank): start, then confirm when the checkout closes.
const fee = require("../utils/feeCollect");
const loadOpen = async (token) => {
  const link = await require("../models/PaymentLink").findOne({
    token: String(token),
  });
  if (!link || String(token).length < 20)
    throw fail(404, "Payment link not found");
  if (link.status === "expired" || link.expiresAt < new Date())
    throw fail(410, "This payment link has expired");
  return link;
};
router.post(
  "/:token/online",
  asyncHandler(async (req, res) => {
    const link = await loadOpen(req.params.token);
    res.json({ success: true, data: await fee.startLinkPayment(link) });
  }),
);
router.post(
  "/:token/online/verify",
  asyncHandler(async (req, res) => {
    const link = await loadOpen(req.params.token).catch(() => null);
    if (!link?.orderId) throw fail(400, "No online payment was started");
    res.json({ success: true, data: await fee.settleOrder(link.orderId) });
  }),
);
module.exports = router;
