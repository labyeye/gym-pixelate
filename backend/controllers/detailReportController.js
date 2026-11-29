const asyncHandler = require("express-async-handler");
const mongoose = require("mongoose");
const Invoice = require("../models/Invoice");
const Member = require("../models/Member");
const Membership = require("../models/Membership");
const Expense = require("../models/Expense");
const Product = require("../models/Product");
const Purchase = require("../models/Purchase");
const PTPackage = require("../models/PTPackage");
const Locker = require("../models/Locker");
const User = require("../models/User");
const { r2, addDays, istDayStart, istDay, DAY } = require("../utils/gym");

/*
 * Detailed (row-level) reports. Each one returns { columns: [{key,label,type}], rows: [{key: value}] };
 * the page lets the user pick columns and print portrait / landscape. type: text | date | datetime | money | num.
 * ?from&to (IST days) and ?branchId like the other reports.
 */
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const scope = (req) => ({
  ...(req.user.tenantId && { tenantId: oid(req.user.tenantId) }),
  ...(req.query.branchId && { branchId: oid(req.query.branchId) }),
});
const range = (req) => {
  const to = req.query.to ? istDay(req.query.to, true) : new Date();
  const from = req.query.from
    ? istDay(req.query.from)
    : istDayStart(addDays(to, -29));
  return { from, to };
};
const C = (key, label, type = "text") => ({ key, label, type });
const names = async (ids) =>
  Object.fromEntries(
    (
      await User.find({ _id: { $in: ids.filter(Boolean) } })
        .select("name")
        .lean()
    ).map((u) => [String(u._id), u.name]),
  );
const memberMap = async (ids) =>
  Object.fromEntries(
    (
      await Member.find({ _id: { $in: ids.filter(Boolean) } })
        .select("name memberCode phone")
        .lean()
    ).map((m) => [String(m._id), m]),
  );
const age = (dob) =>
  dob ? Math.floor((Date.now() - new Date(dob)) / (365.25 * DAY)) : "";
const LIMIT = 5000; // ponytail: hard row cap per report, paginate if a gym ever outgrows it

const REPORTS = {
  // every member with current plan, dues and profile
  members: {
    label: "Member Register",
    dated: false,
    columns: [
      C("memberCode", "Code"),
      C("name", "Name"),
      C("phone", "Phone"),
      C("email", "Email"),
      C("gender", "Gender"),
      C("dob", "DOB", "date"),
      C("age", "Age", "num"),
      C("joinedOn", "Joined", "date"),
      C("source", "Source"),
      C("city", "City"),
      C("occupation", "Occupation"),
      C("goal", "Goal"),
      C("level", "Level"),
      C("slot", "Pref. slot"),
      C("plan", "Current plan"),
      C("planStart", "Plan start", "date"),
      C("planEnd", "Plan end", "date"),
      C("daysLeft", "Days left", "num"),
      C("due", "Due", "money"),
      C("wallet", "Wallet", "money"),
      C("status", "Status"),
    ],
    async rows(req) {
      const m = scope(req);
      const q = { ...m, deletedAt: null };
      if (req.query.status) q.status = req.query.status;
      const members = await Member.find(q)
        .select(
          "memberCode name phone email gender dob joinedOn createdAt source city occupation fitness walletBalance status",
        )
        .sort("name")
        .limit(LIMIT)
        .lean();
      const ids = members.map((x) => x._id);
      const [ms, dues] = await Promise.all([
        Membership.find({
          memberId: { $in: ids },
          status: { $in: ["active", "frozen"] },
        })
          .select("memberId planName startDate endDate")
          .sort("endDate")
          .lean(),
        Invoice.aggregate([
          {
            $match: {
              ...m,
              memberId: { $in: ids },
              status: { $in: ["pending", "partial"] },
            },
          },
          {
            $group: {
              _id: "$memberId",
              due: { $sum: { $subtract: ["$totalAmount", "$paidAmount"] } },
            },
          },
        ]),
      ]);
      const cur = Object.fromEntries(ms.map((x) => [String(x.memberId), x]));
      const due = Object.fromEntries(dues.map((d) => [String(d._id), d.due]));
      return members.map((x) => {
        const p = cur[String(x._id)];
        return {
          memberCode: x.memberCode,
          name: x.name,
          phone: x.phone,
          email: x.email,
          gender: x.gender,
          dob: x.dob,
          age: age(x.dob),
          joinedOn: x.joinedOn || x.createdAt,
          source: x.source,
          city: x.city,
          occupation: x.occupation,
          goal: x.fitness?.goal,
          level: x.fitness?.level,
          slot: x.fitness?.preferredSlot,
          plan: p?.planName || "",
          planStart: p?.startDate,
          planEnd: p?.endDate,
          daysLeft: p
            ? Math.ceil((new Date(p.endDate) - Date.now()) / DAY)
            : "",
          due: r2(due[String(x._id)] || 0),
          wallet: x.walletBalance || 0,
          status: x.status,
        };
      });
    },
  },

  memberships: {
    label: "Membership Sales",
    columns: [
      C("date", "Sold on", "date"),
      C("memberCode", "Code"),
      C("member", "Member"),
      C("phone", "Phone"),
      C("plan", "Plan"),
      C("type", "New / Renewal"),
      C("start", "Start", "date"),
      C("end", "End", "date"),
      C("price", "Price", "money"),
      C("admission", "Admission", "money"),
      C("discount", "Discount", "money"),
      C("coupon", "Coupon"),
      C("gst", "GST", "money"),
      C("total", "Total", "money"),
      C("paid", "Paid", "money"),
      C("balance", "Balance", "money"),
      C("status", "Status"),
      C("soldBy", "Sold by"),
    ],
    async rows(req) {
      const { from, to } = range(req);
      const list = await Membership.find({
        ...scope(req),
        createdAt: { $gte: from, $lte: to },
      })
        .sort("createdAt")
        .limit(LIMIT)
        .lean();
      const [mm, nn] = await Promise.all([
        memberMap(list.map((x) => x.memberId)),
        names(list.map((x) => x.soldBy)),
      ]);
      return list.map((x) => {
        const mem = mm[String(x.memberId)] || {};
        return {
          date: x.createdAt,
          memberCode: mem.memberCode,
          member: mem.name,
          phone: mem.phone,
          plan: x.planName,
          type: x.isRenewal ? "Renewal" : "New",
          start: x.startDate,
          end: x.endDate,
          price: x.price,
          admission: x.admissionFee || 0,
          discount: x.discount || 0,
          coupon: x.couponCode || "",
          gst: x.gstAmount,
          total: x.totalAmount,
          paid: x.paidAmount,
          balance: r2(x.totalAmount - x.paidAmount),
          status: x.status,
          soldBy: nn[String(x.soldBy)] || "",
        };
      });
    },
  },

  expired: {
    label: "Expired & Not Renewed",
    columns: [
      C("memberCode", "Code"),
      C("member", "Member"),
      C("phone", "Phone"),
      C("plan", "Last plan"),
      C("start", "Start", "date"),
      C("end", "Expired on", "date"),
      C("daysSince", "Days since", "num"),
      C("paid", "Last paid", "money"),
      C("due", "Due", "money"),
    ],
    async rows(req) {
      const { from, to } = range(req);
      const m = scope(req);
      const ended = await Membership.find({
        ...m,
        endDate: { $gte: from, $lte: to },
        status: { $ne: "cancelled" },
      })
        .sort("endDate")
        .limit(LIMIT)
        .lean();
      const ids = ended.map((x) => x.memberId);
      const renewed = new Set(
        (
          await Membership.find({
            memberId: { $in: ids },
            endDate: { $gt: new Date() },
            status: { $in: ["active", "frozen", "upcoming"] },
          })
            .select("memberId")
            .lean()
        ).map((x) => String(x.memberId)),
      );
      const dues = Object.fromEntries(
        (
          await Invoice.aggregate([
            {
              $match: {
                ...m,
                memberId: { $in: ids },
                status: { $in: ["pending", "partial"] },
              },
            },
            {
              $group: {
                _id: "$memberId",
                due: { $sum: { $subtract: ["$totalAmount", "$paidAmount"] } },
              },
            },
          ])
        ).map((d) => [String(d._id), d.due]),
      );
      const mm = await memberMap(ids);
      const seen = new Set();
      return ended
        .filter(
          (x) =>
            !renewed.has(String(x.memberId)) &&
            new Date(x.endDate) < new Date(),
        )
        .reverse() // latest expiry per member
        .filter(
          (x) => !seen.has(String(x.memberId)) && seen.add(String(x.memberId)),
        )
        .map((x) => {
          const mem = mm[String(x.memberId)] || {};
          return {
            memberCode: mem.memberCode,
            member: mem.name,
            phone: mem.phone,
            plan: x.planName,
            start: x.startDate,
            end: x.endDate,
            daysSince: Math.floor((Date.now() - new Date(x.endDate)) / DAY),
            paid: x.paidAmount,
            due: r2(dues[String(x.memberId)] || 0),
          };
        });
    },
  },

  invoices: {
    label: "Invoice Register",
    columns: [
      C("number", "Invoice"),
      C("date", "Date", "date"),
      C("memberCode", "Code"),
      C("member", "Member"),
      C("phone", "Phone"),
      C("items", "Items"),
      C("kinds", "Type"),
      C("subtotal", "Taxable", "money"),
      C("discount", "Discount", "money"),
      C("coupon", "Coupon"),
      C("gst", "GST", "money"),
      C("total", "Total", "money"),
      C("paid", "Paid", "money"),
      C("balance", "Balance", "money"),
      C("method", "Method"),
      C("status", "Status"),
      C("dueDate", "Due date", "date"),
      C("createdBy", "Created by"),
    ],
    async rows(req) {
      const { from, to } = range(req);
      const q = { ...scope(req), issuedAt: { $gte: from, $lte: to } };
      if (req.query.status) q.status = req.query.status;
      const list = await Invoice.find(q).sort("issuedAt").limit(LIMIT).lean();
      const [mm, nn] = await Promise.all([
        memberMap(list.map((x) => x.memberId)),
        names(list.map((x) => x.createdBy)),
      ]);
      return list.map((x) => {
        const mem = mm[String(x.memberId)] || {};
        return {
          number: x.invoiceNumber,
          date: x.issuedAt,
          memberCode: mem.memberCode || "",
          member: mem.name || "Walk-in",
          phone: mem.phone || "",
          items: x.items
            .map(
              (i) =>
                `${i.description}${i.quantity > 1 ? ` x${i.quantity}` : ""}`,
            )
            .join(", "),
          kinds: [...new Set(x.items.map((i) => i.kind))].join(", "),
          subtotal: x.amount,
          discount: x.discount || 0,
          coupon: x.couponCode || "",
          gst: x.gstAmount,
          total: x.totalAmount,
          paid: x.paidAmount,
          balance: r2(x.totalAmount - x.paidAmount),
          method: x.paymentMethod || "",
          status: x.status,
          dueDate: x.dueDate,
          createdBy: nn[String(x.createdBy)] || "",
        };
      });
    },
  },

  payments: {
    label: "Payment Collection Register",
    columns: [
      C("at", "Date & time", "datetime"),
      C("invoice", "Invoice"),
      C("memberCode", "Code"),
      C("member", "Member"),
      C("phone", "Phone"),
      C("for", "For"),
      C("method", "Method"),
      C("reference", "Reference"),
      C("type", "Type"),
      C("amount", "Amount", "money"),
      C("receivedBy", "Received by"),
    ],
    async rows(req) {
      const { from, to } = range(req);
      const list = await Invoice.find({
        ...scope(req),
        status: { $ne: "cancelled" },
        "payments.paidAt": { $gte: from, $lte: to },
      })
        .select("invoiceNumber memberId items payments")
        .lean();
      const pays = list.flatMap((i) =>
        i.payments
          .filter(
            (p) =>
              p.paidAt >= from &&
              p.paidAt <= to &&
              (!req.query.method || p.method === req.query.method),
          )
          .map((p) => ({ i, p })),
      );
      const [mm, nn] = await Promise.all([
        memberMap(list.map((x) => x.memberId)),
        names(pays.map((x) => x.p.receivedBy)),
      ]);
      return pays
        .sort((a, b) => a.p.paidAt - b.p.paidAt)
        .slice(0, LIMIT)
        .map(({ i, p }) => {
          const mem = mm[String(i.memberId)] || {};
          return {
            at: p.paidAt,
            invoice: i.invoiceNumber,
            memberCode: mem.memberCode || "",
            member: mem.name || "Walk-in",
            phone: mem.phone || "",
            for: [...new Set(i.items.map((x) => x.kind))].join(", "),
            method: p.method,
            reference: p.reference || "",
            type: p.type === "refund" || p.amount < 0 ? "Refund" : "Payment",
            amount: p.amount,
            receivedBy: nn[String(p.receivedBy)] || "",
          };
        });
    },
  },

  expenses: {
    label: "Expense Register",
    columns: [
      C("date", "Date", "date"),
      C("category", "Category"),
      C("vendor", "Vendor"),
      C("description", "Description"),
      C("method", "Method"),
      C("amount", "Amount", "money"),
      C("recordedBy", "Recorded by"),
    ],
    async rows(req) {
      const { from, to } = range(req);
      const list = await Expense.find({
        ...scope(req),
        paidOn: { $gte: from, $lte: to },
      })
        .sort("paidOn")
        .limit(LIMIT)
        .lean();
      const nn = await names(list.map((x) => x.recordedBy));
      return list.map((x) => ({
        date: x.paidOn,
        category: x.category,
        vendor: x.vendor || "",
        description: x.description || "",
        method: x.method,
        amount: x.amount,
        recordedBy: nn[String(x.recordedBy)] || "",
      }));
    },
  },

  posItems: {
    label: "Shop Sales (item-wise)",
    columns: [
      C("date", "Date", "datetime"),
      C("invoice", "Invoice"),
      C("member", "Customer"),
      C("phone", "Phone"),
      C("product", "Product"),
      C("sku", "SKU"),
      C("category", "Category"),
      C("qty", "Qty", "num"),
      C("rate", "Rate", "money"),
      C("gstPercent", "GST %", "num"),
      C("amount", "Amount (ex GST)", "money"),
      C("gst", "GST", "money"),
      C("total", "Total", "money"),
      C("cost", "Cost", "money"),
      C("margin", "Margin", "money"),
      C("method", "Method"),
    ],
    async rows(req) {
      const { from, to } = range(req);
      const list = await Invoice.find({
        ...scope(req),
        status: { $ne: "cancelled" },
        "items.kind": "product",
        issuedAt: { $gte: from, $lte: to },
      })
        .sort("issuedAt")
        .limit(LIMIT)
        .lean();
      const lines = list.flatMap((i) =>
        i.items.filter((x) => x.kind === "product").map((x) => ({ i, x })),
      );
      const [mm, prods] = await Promise.all([
        memberMap(list.map((x) => x.memberId)),
        Product.find({ _id: { $in: lines.map((l) => l.x.refId) } })
          .select("sku category costPrice")
          .lean(),
      ]);
      const pp = Object.fromEntries(prods.map((p) => [String(p._id), p]));
      return lines.map(({ i, x }) => {
        const mem = mm[String(i.memberId)] || {};
        const p = pp[String(x.refId)] || {};
        const amount = r2(x.quantity * x.unitPrice);
        const cost = r2(x.quantity * (p.costPrice || 0));
        return {
          date: i.issuedAt,
          invoice: i.invoiceNumber,
          member: mem.name || "Walk-in",
          phone: mem.phone || "",
          product: x.description,
          sku: p.sku || "",
          category: p.category || "",
          qty: x.quantity,
          rate: x.unitPrice,
          gstPercent: x.gstPercent || 0,
          amount,
          gst: r2((amount * (x.gstPercent || 0)) / 100),
          total: r2(amount * (1 + (x.gstPercent || 0) / 100)),
          cost,
          margin: r2(amount - cost),
          method: i.paymentMethod || "",
        };
      });
    },
  },

  stock: {
    label: "Stock & Inventory",
    columns: [
      C("sku", "SKU"),
      C("name", "Product"),
      C("category", "Category"),
      C("vendor", "Vendor"),
      C("price", "Sale price", "money"),
      C("cost", "Cost price", "money"),
      C("gstPercent", "GST %", "num"),
      C("stock", "In stock", "num"),
      C("reorder", "Reorder at", "num"),
      C("soldQty", "Sold (period)", "num"),
      C("soldValue", "Sales (period)", "money"),
      C("stockCost", "Stock value (cost)", "money"),
      C("stockRetail", "Stock value (sale)", "money"),
      C("state", "Status"),
    ],
    async rows(req) {
      const { from, to } = range(req);
      const m = scope(req);
      const [prods, sold] = await Promise.all([
        Product.find({ ...m, isActive: true })
          .sort("name")
          .lean(),
        Invoice.aggregate([
          {
            $match: {
              ...m,
              status: { $ne: "cancelled" },
              issuedAt: { $gte: from, $lte: to },
            },
          },
          { $unwind: "$items" },
          { $match: { "items.kind": "product" } },
          {
            $group: {
              _id: "$items.refId",
              qty: { $sum: "$items.quantity" },
              value: {
                $sum: { $multiply: ["$items.quantity", "$items.unitPrice"] },
              },
            },
          },
        ]),
      ]);
      const s = Object.fromEntries(sold.map((x) => [String(x._id), x]));
      return prods.map((p) => ({
        sku: p.sku || "",
        name: p.name,
        category: p.category,
        vendor: p.vendor || "",
        price: p.price,
        cost: p.costPrice,
        gstPercent: p.gstPercent,
        stock: p.stock,
        reorder: p.reorderLevel,
        soldQty: s[String(p._id)]?.qty || 0,
        soldValue: r2(s[String(p._id)]?.value || 0),
        stockCost: r2(p.stock * (p.costPrice || 0)),
        stockRetail: r2(p.stock * p.price),
        state:
          p.stock <= 0
            ? "Out of stock"
            : p.stock <= p.reorderLevel
              ? "Low"
              : "OK",
      }));
    },
  },

  purchases: {
    label: "Purchase Register",
    columns: [
      C("date", "Ordered", "date"),
      C("po", "PO no."),
      C("grn", "GRN no."),
      C("received", "Received", "date"),
      C("vendor", "Vendor"),
      C("vendorPhone", "Vendor phone"),
      C("bill", "Bill no."),
      C("billDate", "Bill date", "date"),
      C("items", "Items"),
      C("qty", "Total qty", "num"),
      C("subtotal", "Subtotal", "money"),
      C("gst", "GST", "money"),
      C("total", "Total", "money"),
      C("paid", "Paid", "money"),
      C("balance", "Balance", "money"),
      C("status", "Status"),
    ],
    async rows(req) {
      const { from, to } = range(req);
      const list = await Purchase.find({
        ...scope(req),
        createdAt: { $gte: from, $lte: to },
      })
        .sort("createdAt")
        .limit(LIMIT)
        .lean();
      return list.map((x) => ({
        date: x.createdAt,
        po: x.poNumber,
        grn: x.grnNumber || "",
        received: x.receivedOn,
        vendor: x.vendor,
        vendorPhone: x.vendorPhone || "",
        bill: x.billNumber || "",
        billDate: x.billDate,
        items: x.items.map((i) => `${i.name} x${i.quantity}`).join(", "),
        qty: x.items.reduce((a, i) => a + i.quantity, 0),
        subtotal: x.subtotal,
        gst: x.gst,
        total: x.total,
        paid: x.paidAmount,
        balance: r2(x.total - x.paidAmount),
        status: x.status,
      }));
    },
  },

  pt: {
    label: "Personal Training Packages",
    module: "personalTraining",
    columns: [
      C("date", "Sold on", "date"),
      C("member", "Member"),
      C("phone", "Phone"),
      C("trainer", "Trainer"),
      C("name", "Package"),
      C("total", "Sessions", "num"),
      C("done", "Completed", "num"),
      C("missed", "Missed", "num"),
      C("left", "Left", "num"),
      C("rate", "Per session", "money"),
      C("amount", "Amount", "money"),
      C("paid", "Paid", "money"),
      C("balance", "Balance", "money"),
      C("commission", "Commission %", "num"),
      C("validTill", "Valid till", "date"),
      C("status", "Status"),
    ],
    async rows(req) {
      const { from, to } = range(req);
      const list = await PTPackage.find({
        ...scope(req),
        createdAt: { $gte: from, $lte: to },
      })
        .sort("createdAt")
        .limit(LIMIT)
        .lean();
      const [mm, nn] = await Promise.all([
        memberMap(list.map((x) => x.memberId)),
        names(list.map((x) => x.trainerId)),
      ]);
      return list.map((x) => {
        const mem = mm[String(x.memberId)] || {};
        const done = (x.sessions || []).filter(
          (s) => s.status === "completed",
        ).length;
        const missed = (x.sessions || []).filter(
          (s) => s.status === "missed",
        ).length;
        return {
          date: x.createdAt,
          member: mem.name,
          phone: mem.phone,
          trainer: nn[String(x.trainerId)] || "",
          name: x.name,
          total: x.totalSessions,
          done,
          missed,
          left: Math.max(0, x.totalSessions - done - missed),
          rate: x.pricePerSession,
          amount: x.totalAmount,
          paid: x.paidAmount,
          balance: r2((x.totalAmount || 0) - (x.paidAmount || 0)),
          commission: x.commissionPercent || 0,
          validTill: x.validTill,
          status: x.status,
        };
      });
    },
  },

  lockers: {
    label: "Locker Register",
    module: "lockers",
    dated: false,
    columns: [
      C("number", "Locker"),
      C("zone", "Zone"),
      C("status", "Status"),
      C("member", "Member"),
      C("phone", "Phone"),
      C("assignedOn", "Assigned", "date"),
      C("validTill", "Valid till", "date"),
      C("rent", "Monthly rent", "money"),
      C("deposit", "Deposit", "money"),
    ],
    async rows(req) {
      const list = await Locker.find(scope(req)).sort("number").lean();
      const mm = await memberMap(list.map((x) => x.memberId));
      return list.map((x) => {
        const mem = mm[String(x.memberId)] || {};
        return {
          number: x.number,
          zone: x.zone || "",
          status: x.status,
          member: mem.name || "",
          phone: mem.phone || "",
          assignedOn: x.assignedOn,
          validTill: x.validTill,
          rent: x.monthlyRent || 0,
          deposit: x.deposit || 0,
        };
      });
    },
  },
};

const list = (req, res) =>
  res.json({
    success: true,
    data: Object.entries(REPORTS).map(([key, r]) => ({
      key,
      label: r.label,
      dated: r.dated !== false,
      module: r.module,
    })),
  });

const run = asyncHandler(async (req, res) => {
  const r = REPORTS[req.params.key];
  if (!r) {
    res.status(404);
    throw new Error("Unknown report");
  }
  const rows = await r.rows(req);
  res.json({
    success: true,
    title: r.label,
    columns: r.columns,
    rows,
    capped: rows.length >= LIMIT,
  });
});

module.exports = { list, run, REPORTS };
