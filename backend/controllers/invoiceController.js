const asyncHandler = require("express-async-handler");
const Invoice = require("../models/Invoice");
const Membership = require("../models/Membership");
const Product = require("../models/Product");
const Setting = require("../models/Setting");
const logActivity = require("../utils/activityLogger");
const {
  fail,
  createInvoice,
  recordPayment,
  refundPayment,
  r2,
  istDay,
} = require("../utils/gym");

const log = (req, action, inv, description) =>
  logActivity({
    user: req.user,
    action,
    module: "Invoice",
    description,
    targetId: inv._id,
    ip: req.ip,
  });
// What an invoice was for, shown as the payment "type" in the apps.
const TYPE_KINDS = {
  membership: ["membership", "admission"],
  product: ["product"],
  pt: ["pt_package"],
  other: ["other", "locker", "class"],
};
const typeOf = (items = []) => {
  const k = new Set(items.map((x) => x.kind));
  return k.has("membership") || k.has("admission")
    ? "membership"
    : k.has("product")
      ? "product"
      : k.has("pt_package")
        ? "pt"
        : "other";
};

const MEMBER_FIELDS = "name email phone memberCode photo";

// Product lines carry the product's current photo so the app can show what was sold.
const withProductPhotos = async (docs) => {
  const list = docs.map((d) => {
    const o = d.toObject ? d.toObject() : d;
    return { ...o, type: typeOf(o.items) };
  });
  const ids = [
    ...new Set(
      list.flatMap((i) =>
        (i.items || [])
          .filter((x) => x.kind === "product" && x.refId)
          .map((x) => String(x.refId)),
      ),
    ),
  ];
  if (!ids.length) return list;
  const photos = new Map(
    (
      await Product.find({ _id: { $in: ids } })
        .select("photo")
        .lean()
    ).map((p) => [String(p._id), p.photo]),
  );
  for (const i of list)
    for (const x of i.items || [])
      if (x.kind === "product") x.photo = photos.get(String(x.refId)) || "";
  return list;
};

const getInvoices = asyncHandler(async (req, res) => {
  const {
    branchId,
    memberId,
    status,
    from,
    to,
    search,
    excludeKinds,
    type,
    membershipId,
    page = 1,
    limit = 50,
  } = req.query;
  const query = {};
  if (req.user.tenantId) query.tenantId = req.user.tenantId;
  if (branchId) query.branchId = branchId;
  if (memberId) query.memberId = memberId;
  if (membershipId) query.membershipId = membershipId;
  // e.g. excludeKinds=membership,admission keeps plan sales out of the billing list
  if (TYPE_KINDS[type]) query["items.kind"] = { $in: TYPE_KINDS[type] };
  else if (excludeKinds)
    query["items.kind"] = { $nin: String(excludeKinds).split(",") };
  if (status) query.status = status;
  if (search)
    query.invoiceNumber = {
      $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      $options: "i",
    };
  if (from || to) {
    query.issuedAt = {};
    if (from) query.issuedAt.$gte = istDay(from);
    if (to) query.issuedAt.$lte = istDay(to, true);
  }
  // headline numbers for the same scope as the list, so the cards always match the table
  const scope = { ...query };
  for (const k of ["status", "issuedAt", "invoiceNumber"]) delete scope[k];
  const ist = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });
  const sumPaid = (from) =>
    Invoice.aggregate([
      {
        $match: {
          ...scope,
          status: { $ne: "cancelled" },
          issuedAt: { $gte: from },
        },
      },
      { $group: { _id: null, total: { $sum: "$paidAmount" } } },
    ]);
  const [todayAgg, monthAgg, dueAgg] = await Promise.all([
    sumPaid(istDay(ist)),
    sumPaid(istDay(`${ist.slice(0, 7)}-01`)),
    Invoice.aggregate([
      { $match: { ...scope, status: { $in: ["pending", "partial"] } } },
      {
        $group: {
          _id: null,
          due: { $sum: { $subtract: ["$totalAmount", "$paidAmount"] } },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const [invoices, total, due] = await Promise.all([
    Invoice.find(query)
      .populate("memberId", MEMBER_FIELDS)
      .sort("-issuedAt")
      .skip(skip)
      .limit(parseInt(limit)),
    Invoice.countDocuments(query),
    Invoice.aggregate([
      { $match: { ...query, status: { $in: ["pending", "partial"] } } },
      {
        $group: {
          _id: null,
          due: { $sum: { $subtract: ["$totalAmount", "$paidAmount"] } },
        },
      },
    ]),
  ]);
  res.json({
    success: true,
    count: invoices.length,
    total,
    totalDue: r2(due[0]?.due || 0),
    summary: {
      today: r2(todayAgg[0]?.total || 0),
      month: r2(monthAgg[0]?.total || 0),
      dues: r2(dueAgg[0]?.due || 0),
      duesCount: dueAgg[0]?.count || 0,
    },
    page: parseInt(page),
    pages: Math.ceil(total / parseInt(limit)),
    data: await withProductPhotos(invoices),
  });
});

const getInvoice = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id).populate(
    "memberId",
    `${MEMBER_FIELDS} address city state`,
  );
  if (!invoice) throw fail(404, "Invoice not found");
  const company = await Setting.findOne({ tenantId: invoice.tenantId }).lean();
  res.json({
    success: true,
    data: (await withProductPhotos([invoice]))[0],
    company: company && {
      name: company.companyName,
      address: company.companyAddress,
      phone: company.companyPhone,
      email: company.companyEmail,
      gst: company.companyGST,
      footer: company.invoiceFooter,
      logoUrl: company.logoUrl,
      pan: company.companyPAN,
      website: company.companyWebsite,
      state: company.companyState,
      stateCode: company.companyStateCode,
      bank: {
        name: company.bankName,
        accountName: company.bankAccountName,
        accountNo: company.bankAccountNumber,
        ifsc: company.bankIFSC,
        branch: company.bankBranch,
        type: company.bankAccountType,
      },
      terms: company.invoiceTerms,
      template: company.invoiceTemplate,
      receiptTemplate: company.receiptTemplate,
      receiptDesign: company.receiptDesign,
    },
  });
});

// Manual / POS-style invoice with line items, discount, coupon and an optional first payment.
const createInvoiceHandler = asyncHandler(async (req, res) => {
  const b = req.body;
  if (!b.branchId) throw fail(400, "branchId is required");
  let items = b.items;
  if (!items?.length && b.amount !== undefined) {
    // legacy payload {amount, gstAmount}: one line, GST derived from the amounts
    const pct = Number(b.amount)
      ? Math.round(((Number(b.gstAmount) || 0) / Number(b.amount)) * 10000) /
        100
      : 0;
    items = [
      {
        kind: "other",
        description: b.description || "Gym services",
        unitPrice: Number(b.amount),
        gstPercent: pct,
      },
    ];
  }
  for (const i of items || []) {
    if (!i.description || !(Number(i.unitPrice) >= 0))
      throw fail(400, "Every line item needs a description and a price");
    i.unitPrice = Number(i.unitPrice);
    i.quantity = i.quantity === undefined ? 1 : Number(i.quantity);
    if (!(i.quantity > 0))
      throw fail(400, "Quantity must be greater than zero");
  }
  // legacy callers sent no payNow and meant "paid in full" unless status was pending
  const payFull = b.payNow === undefined && b.status !== "pending";
  const out = await createInvoice({
    tenantId: req.user.tenantId,
    branchId: b.branchId,
    memberId: b.memberId || null,
    membershipId: b.membershipId || null,
    items,
    discount: b.discount,
    couponCode: b.couponCode,
    payNow: Number(b.payNow) || 0,
    payFull,
    method: b.paymentMethod || b.method,
    reference: b.reference,
    dueDate: b.dueDate,
    userId: req.user._id,
    notes: b.notes,
    idempotencyKey: b.idempotencyKey,
  });
  log(req, "CREATE", out, `Created invoice ${out.invoiceNumber}`);
  res.status(201).json({ success: true, data: out });
});

const addPayment = asyncHandler(async (req, res) => {
  const { amount, method, reference, idempotencyKey, note } = req.body;
  const inv = await recordPayment(req.user.tenantId, req.params.id, {
    amount: Number(amount),
    method,
    reference,
    idempotencyKey,
    note,
    userId: req.user._id,
  });
  logActivity({
    user: req.user,
    action: "PAYMENT",
    module: "Invoice",
    description: `Collected ₹${amount} on ${inv.invoiceNumber}`,
    targetId: inv._id,
    ip: req.ip,
  });
  res.json({ success: true, data: inv });
});

// Owner confirms (books the amount the member claimed) or rejects a member's payment screenshot.
const decideClaim = asyncHandler(async (req, res) => {
  const Invoice = require("../models/Invoice");
  const inv = await Invoice.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (inv?.paymentClaim?.status !== "submitted")
    throw fail(404, "No payment screenshot waiting on this invoice");
  if (req.body.accept) {
    const out = await require("../utils/paymentLinks").verifyClaim(
      req.user.tenantId,
      inv,
      { userId: req.user._id, how: "Member UPI payment confirmed by owner" },
    );
    return res.json({ success: true, data: out });
  }
  inv.paymentClaim.status = "rejected";
  await inv.save();
  res.json({ success: true, data: inv });
});

// Owner uploads their UPI app / bank statement export: waiting member claims whose UTR + amount are in it get booked.
const importStatement = asyncHandler(async (req, res) => {
  if (!req.file) throw fail(400, "Choose the statement file (Excel, CSV or PDF)");
  const rows = await require("../utils/paymentOcr").readStatement(
    req.file.buffer,
    req.file.originalname,
    String(req.body.password || ""),
  );
  if (!rows.length)
    throw fail(
      422,
      "No UPI transactions (12-digit UTR numbers) found in this file. Export the full statement from your UPI app or bank.",
    );
  const out = await require("../utils/paymentLinks").matchStatement(
    req.user.tenantId,
    rows,
    { userId: req.user._id },
  );
  logActivity({
    user: req.user,
    action: "PAYMENT",
    module: "Invoice",
    description: `Imported UPI statement: ${out.verified.length} payment(s) verified, ${out.mismatched.length} to check`,
    ip: req.ip,
  });
  res.json({ success: true, data: out });
});

const refund = asyncHandler(async (req, res) => {
  const { amount, method, reference, note } = req.body;
  const inv = await refundPayment(req.user.tenantId, req.params.id, {
    amount: Number(amount),
    method,
    reference,
    note,
    userId: req.user._id,
  });
  logActivity({
    user: req.user,
    action: "REFUND",
    module: "Invoice",
    description: `Refunded ₹${amount} on ${inv.invoiceNumber}`,
    targetId: inv._id,
    ip: req.ip,
  });
  res.json({ success: true, data: inv });
});

// Money is never edited in place; only notes / due date. Void instead of delete once anything was paid.
const updateInvoice = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw fail(404, "Invoice not found");
  if (req.body.notes !== undefined) invoice.notes = req.body.notes;
  if (req.body.dueDate !== undefined)
    invoice.dueDate = req.body.dueDate || undefined;
  await invoice.save();
  log(req, "UPDATE", invoice, `Updated invoice ${invoice.invoiceNumber}`);
  res.json({ success: true, data: invoice });
});

const cancelInvoice = asyncHandler(async (req, res) => {
  const inv = await Invoice.findOneAndUpdate(
    { _id: req.params.id, status: "pending", paidAmount: { $lte: 0 } },
    { $set: { status: "cancelled" } },
    { new: true },
  );
  if (!inv)
    throw fail(
      409,
      "Only an unpaid invoice can be voided. Refund payments first.",
    );
  if (inv.membershipId)
    await Membership.updateOne(
      { _id: inv.membershipId, paidAmount: 0 },
      {
        $set: {
          status: "cancelled",
          cancelReason: "Invoice voided",
          cancelledAt: new Date(),
        },
      },
    );
  log(req, "CANCEL", inv, `Voided invoice ${inv.invoiceNumber}`);
  res.json({ success: true, data: inv });
});

const deleteInvoice = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw fail(404, "Invoice not found");
  if (invoice.paidAmount > 0 || invoice.payments.length)
    throw fail(
      409,
      "An invoice with payments can't be deleted. Void or refund it instead.",
    );
  await Invoice.deleteOne({ _id: invoice._id });
  log(req, "DELETE", invoice, `Deleted invoice ${invoice.invoiceNumber}`);
  res.json({ success: true, message: "Invoice deleted successfully" });
});

// Receipt PDF for the "Download receipt" button (tenant-scoped by the Invoice plugin)
const getInvoicePdf = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id)
    .populate("memberId", "name memberCode phone")
    .populate("membershipId", "startDate endDate");
  if (!invoice) throw fail(404, "Invoice not found");
  const setting = await Setting.findOne({ tenantId: invoice.tenantId }).lean();
  const member =
    invoice.memberId && invoice.memberId.name ? invoice.memberId : null;
  const pdf = await require("../utils/receiptPdf").buildReceiptPdf({
    invoice,
    member,
    setting,
  });
  const fname = String(invoice.invoiceNumber).replace(/[^\w-]/g, "_");
  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="Receipt_${fname}.pdf"`,
  });
  res.send(pdf);
});

// "Send receipt on WhatsApp" again: the same PDF receipt + approved template, on demand.
const resendReceipt = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id).select(
    "_id tenantId invoiceNumber",
  );
  if (!invoice) throw fail(404, "Invoice not found");
  const r = await require("../utils/receiptSend").sendReceipt(
    invoice.tenantId,
    invoice._id,
    { manual: true },
  );
  if (r.status !== "sent") throw fail(400, r.reason || "Receipt was not sent");
  log(
    req,
    "UPDATE",
    invoice,
    `Sent receipt ${invoice.invoiceNumber} on WhatsApp`,
  );
  res.json({ success: true, message: "Receipt sent on WhatsApp" });
});

module.exports = {
  resendReceipt,
  getInvoices,
  getInvoice,
  createInvoice: createInvoiceHandler,
  addPayment,
  refund,
  decideClaim,
  importStatement,
  updateInvoice,
  cancelInvoice,
  deleteInvoice,
  getInvoicePdf,
};
