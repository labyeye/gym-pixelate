const mongoose = require("mongoose");

// A gym-run event (powerlifting meet, arm-wrestling, fitness challenge...). Members register from their portal.
const entrySchema = new mongoose.Schema(
  {
    memberId: { type: mongoose.Schema.Types.ObjectId, ref: "Member", required: true },
    name: String,
    phone: String,
    category: { type: String, trim: true, maxlength: 60 }, // e.g. "Men 74 kg"
    note: { type: String, trim: true, maxlength: 300 },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice" }, // entry fee bill, paid like a membership
  },
  { timestamps: true },
);
const schema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    sport: { type: String, trim: true, maxlength: 60 },
    date: { type: Date, required: true },
    venue: { type: String, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 1000 },
    entryFee: { type: Number, default: 0, min: 0 }, // collected by the gym at the desk
    deadline: Date, // last day to register
    maxEntries: { type: Number, default: 0, min: 0 }, // 0 = no cap
    categories: [{ type: String, trim: true, maxlength: 60 }],
    status: { type: String, enum: ["open", "closed"], default: "open" },
    entries: [entrySchema],
  },
  { timestamps: true },
);

module.exports = mongoose.models.Tournament || mongoose.model("Tournament", schema);
