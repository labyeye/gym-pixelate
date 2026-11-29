const mongoose = require("mongoose");
const { uploadedPhoto } = require("../utils/uploadedPhoto");

const settingSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      required: true,
      default: "NestGym",
    },
    companyAddress: {
      type: String,
      default: "",
    },
    companyPhone: {
      type: String,
      default: "",
    },
    companyEmail: {
      type: String,
      default: "",
    },
    companyGST: {
      type: String,
      default: "",
    },
    companyPAN: {
      type: String,
      default: "",
    },
    gymTiming: {
      open: { type: String, default: "06:00" },
      close: { type: String, default: "22:00" },
    },
    invoicePrefix: {
      type: String,
      default: "INV",
    },
    invoiceFooter: {
      type: String,
      default: "Thank you for training with us!",
    },
    logoUrl: {
      type: String,
      default: "",
      validate: [uploadedPhoto, "Photos must be uploaded, not linked"],
    },
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      default: null,
    },

    // members can pay online via the gym's UPI ID (needs upiId below)
    onlinePaymentsEnabled: { type: Boolean, default: false },
    // owners/managers must turn on two-factor before they can use the app
    require2fa: { type: Boolean, default: false },
    // rupees credited to a member's wallet when someone they referred buys their first plan (0 = off)
    referralReward: { type: Number, default: 0, min: 0 },
    // master switch for every WhatsApp message NestGym sends to members for this gym (reminders and fee payment links)
    whatsappEnabled: { type: Boolean, default: true },
    // automatic WhatsApp reminders to members (utils/reminders.js); all off until the owner turns them on
    // (paymentLink = the monthly "pay your fee" link, which has always been on)
    reminders: {
      paymentLink: { type: Boolean, default: true },
      expiring: { type: Boolean, default: false },
      expired: { type: Boolean, default: false },
      birthday: { type: Boolean, default: false },
      anniversary: { type: Boolean, default: false },
      // staff attendance & leave messages (utils/staffHr.js)
      staffCheckin: { type: Boolean, default: false },
      staffLeave: { type: Boolean, default: false },
      staffAbsent: { type: Boolean, default: false },
      memberCheckin: { type: Boolean, default: false },
      // PDF payment receipt sent on WhatsApp after every payment (utils/receiptSend.js)
      receipt: { type: Boolean, default: true },
      // plan bought / renewed confirmation, and freeze / resume (utils/memberEvents.js); on unless turned off
      membership: { type: Boolean, default: true },
      freeze: { type: Boolean, default: true },
    },
    // attendance rules: GPS fence around the gym for self check-in (lat/lng null = record the location but don't restrict it),
    // and whether a self check-in also needs a matching selfie
    attendanceGeo: {
      enabled: { type: Boolean, default: false },
      requireFace: { type: Boolean, default: false },
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      radiusMeters: { type: Number, default: 200 },
    },
    // yearly leave days per type for trainers / staff (Leave page); missing types use the defaults in staffLeaveController
    leaveAllowance: { type: mongoose.Schema.Types.Mixed, default: null },
    // wipe personal data of members whose last membership ended this many months ago (0 = never)
    retentionMonths: { type: Number, default: 0, min: 0, max: 120 },
    // members pay straight into the gym's UPI ID (QR / upi:// link); staff mark the invoice paid. No gateway.
    upiId: {
      type: String,
      default: "",
      trim: true,
      match: [
        /^$|^[\w.-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/,
        "Enter a valid UPI ID, like gymname@okaxis",
      ],
    },
    upiName: { type: String, default: "", trim: true, maxlength: 60 },
    // Cashfree Easy Split vendor the member payments settle to (utils/feeCollect.js). Only last 4 digits kept here.
    settlement: {
      vendorId: String,
      status: String, // Cashfree vendor status: ACTIVE when payouts work
      holder: String,
      bankLast4: String,
      ifsc: String,
      panLast4: String,
      remarks: String,
      updatedAt: Date,
    },

    permissions: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    // optional modules the owner switched off in Settings > Modules, e.g. { pos: false }; a missing key means ON (attendance keys: OFF)
    modules: { type: mongoose.Schema.Types.Mixed, default: {} },

    // invoice layout from the Invoice Designer (validated by utils/invoiceTemplate.js); null = the classic layout
    invoiceTemplate: { type: mongoose.Schema.Types.Mixed, default: null },

    // block-designer layouts for member receipts and workout / diet charts (same shape + validation as invoiceTemplate)
    receiptTemplate: { type: mongoose.Schema.Types.Mixed, default: null },
    workoutTemplate: { type: mongoose.Schema.Types.Mixed, default: null },
    dietTemplate: { type: mongoose.Schema.Types.Mixed, default: null },

    // member receipt look (cheque-style or standard), sanitised in settingController
    receiptDesign: { type: mongoose.Schema.Types.Mixed, default: null },
    // member ID-card design (front/back elements); validated by utils/idCardTemplate.js
    idCardTemplate: { type: mongoose.Schema.Types.Mixed, default: null },
    trainerIdCardTemplate: { type: mongoose.Schema.Types.Mixed, default: null },

    // printed on the invoice: bank details, website, state, terms
    companyWebsite: { type: String, default: "" },
    companyState: { type: String, default: "" },
    companyStateCode: { type: String, default: "" },
    bankName: { type: String, default: "" },
    bankAccountName: { type: String, default: "" },
    bankAccountNumber: { type: String, default: "" },
    bankIFSC: { type: String, default: "" },
    bankBranch: { type: String, default: "" },
    bankAccountType: { type: String, default: "" },
    invoiceTerms: { type: [String], default: [] },
  },
  {
    timestamps: true,
  },
);

module.exports = mongoose.model("Setting", settingSchema);
