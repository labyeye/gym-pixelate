// NestGym side of the CRM reports (utils/crmReports.js, utils/crmBilling.js, utils/usageInsights.js).
const m = (name) => require(`../models/${name}`);
const User = m("User");
const Tenant = m("Tenant");
const Subscription = m("Subscription");

// Which records count as using a feature. `auto` marks what happens by itself (reminders, website forms): it is shown,
// but does not make a client "active". `at` is the date field to count on (default createdAt).
const features = [
  { key: "members", label: "Members added", unit: "members", model: m("Member") },
  { key: "memberships", label: "Memberships sold", unit: "memberships", model: m("Membership") },
  { key: "invoices", label: "Bills and receipts", unit: "bills", model: m("Invoice") },
  { key: "attendance", label: "Member attendance", unit: "check-ins", model: m("MemberAttendance") },
  { key: "staffAttendance", label: "Staff attendance", unit: "entries", model: m("StaffAttendance") },
  { key: "staffLeave", label: "Staff leave", unit: "requests", model: m("StaffLeave") },
  { key: "expenses", label: "Expenses", unit: "entries", model: m("Expense") },
  { key: "workouts", label: "Workout plans", unit: "plans", model: m("WorkoutPlan") },
  { key: "diets", label: "Diet plans", unit: "plans", model: m("DietPlan") },
  { key: "measurements", label: "Body measurements", unit: "entries", model: m("BodyMeasurement") },
  { key: "pt", label: "Personal training", unit: "packages", model: m("PTPackage") },
  { key: "classes", label: "Class bookings", unit: "bookings", model: m("ClassBooking") },
  { key: "purchases", label: "Stock purchases", unit: "purchases", model: m("Purchase") },
  { key: "equipment", label: "Equipment", unit: "items", model: m("Equipment") },
  { key: "lockers", label: "Lockers", unit: "lockers", model: m("Locker") },
  { key: "documents", label: "Document vault", unit: "uploads", model: m("VaultDocument") },
  { key: "tournaments", label: "Tournaments", unit: "tournaments", model: m("Tournament") },
  { key: "announcements", label: "Announcements", unit: "posts", model: m("Announcement") },
  { key: "forms", label: "Website form enquiries", unit: "enquiries", model: m("FormResponse"), auto: true },
  { key: "messages", label: "WhatsApp messages", unit: "messages", model: m("NotificationLog"), match: { status: "sent" }, auto: true },
];

// "free" = a plan that was switched on without an online payment, for example by us from the CRM.
const accounts = async () => {
  const [tenants, subs] = await Promise.all([
    Tenant.find().select("name email phone plan customPlanName planExpiresAt status limits.staff createdAt ownerUser").populate("ownerUser", "name email phone lastLogin").lean(),
    Subscription.find().select("tenant invoices.status invoices.amount").lean(),
  ]);
  const paid = new Set(subs.filter((s) => s.invoices?.some((i) => i.status === "paid" && i.amount > 0)).map((s) => String(s.tenant)));
  return tenants.map((t) => ({
    id: String(t._id),
    name: t.name,
    createdAt: t.createdAt,
    email: t.ownerUser?.email || t.email,
    phone: t.ownerUser?.phone || t.phone,
    contact: t.ownerUser?.name,
    adminLastLogin: t.ownerUser?.lastLogin,
    city: undefined,
    state: undefined,
    industry: undefined,
    status: t.status,
    planName: t.customPlanName || t.plan,
    planStatus: t.status,
    plan: !t.plan || t.plan === "trial" ? "trial" : paid.has(String(t._id)) ? "paid" : "free",
    renewal: t.planExpiresAt,
    seats: t.limits?.staff,
  }));
};

// Who a WhatsApp-credit bill is made out to.
const billTo = async (ids) => {
  const [tenants, settings] = await Promise.all([
    Tenant.find({ _id: { $in: ids } }).select("name email phone ownerUser").populate("ownerUser", "email phone").lean(),
    m("Setting").find({ tenantId: { $in: ids } }).lean(),
  ]);
  const setting = new Map(settings.map((s) => [String(s.tenantId), s]));
  return new Map(tenants.map((t) => {
    const s = setting.get(String(t._id)) || {};
    return [String(t._id), { name: s.companyName || t.name, email: t.email || t.ownerUser?.email, phone: t.phone || t.ownerUser?.phone, address: s.companyAddress, state: s.companyState, gstNumber: s.companyGST, panNumber: s.companyPAN }];
  }));
};

module.exports = {
  product: "NestGym",
  User,
  orgField: "tenantId",
  hideRoles: ["member"], // members have logins too; they are the gym's customers, not its team
  features,
  records: features.filter((f) => ["members", "memberships", "invoices", "attendance", "messages"].includes(f.key)),
  main: { step: "Added members", model: m("Member") },
  accounts,
  CreditTopup: m("CreditTopup"),
  billTo,
};
