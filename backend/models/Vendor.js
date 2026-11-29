const mongoose = require("mongoose");

// Suppliers the gym buys equipment from. Equipment.vendor stores the vendor's name (kept as text so old records still work).
const vendorSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Tenant",
      required: true,
    },
    name: { type: String, required: true, trim: true },
    photo: { type: String },
    contactPerson: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    gstin: { type: String, trim: true, uppercase: true },
    address: { type: String, trim: true },
    notes: { type: String, trim: true },
    category: {
      type: String,
      enum: [
        "equipment",
        "supplements",
        "cleaning",
        "repair_service",
        "merchandise",
        "other",
      ],
      default: "equipment",
    },
    whatsapp: { type: String, trim: true },
    serviceContactName: { type: String, trim: true },
    serviceContactPhone: { type: String, trim: true },
    city: { type: String, trim: true },
    pincode: { type: String, trim: true },
    rating: { type: Number, min: 1, max: 5 },
    isActive: { type: Boolean, default: true },
    // bank details: only money roles can read or change these (enforced in routes/gymRoutes.js)
    bankAccountName: { type: String, trim: true },
    bankAccountNo: { type: String, trim: true },
    bankIfsc: { type: String, trim: true, uppercase: true },
    upiId: { type: String, trim: true },
  },
  { timestamps: true },
);
vendorSchema.index(
  { tenantId: 1, name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

module.exports = mongoose.model("Vendor", vendorSchema);
