const mongoose = require("mongoose");

// One submission of the gym's website form (or one added by the desk).
const formResponseSchema = new mongoose.Schema(
  {
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    email: { type: String, trim: true, maxlength: 200 },
    company: { type: String, trim: true, maxlength: 200 },
    requirement: { type: String, trim: true, maxlength: 1000 },
    budget: { type: String, trim: true, maxlength: 100 },
    location: { type: String, trim: true, maxlength: 200 },
    product: { type: String, trim: true, maxlength: 200 },
    source: { type: String, trim: true, maxlength: 80, default: "Manual" },
    status: { type: String, enum: ["new", "contacted", "joined", "not_interested"], default: "new" },
    notes: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true },
);
formResponseSchema.index({ tenantId: 1, createdAt: -1 });

module.exports = mongoose.models.FormResponse || mongoose.model("FormResponse", formResponseSchema);
