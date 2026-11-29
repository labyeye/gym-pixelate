const Setting = require("../models/Setting");
const Tenant = require("../models/Tenant");
const Member = require("../models/Member");
const Membership = require("../models/Membership");
const User = require("../models/User");
const NotificationLog = require("../models/NotificationLog");
const { runWithTenant } = require("./tenantScope");
const { parsePhone } = require("./phone");
const { sendTemplate } = require("./waTemplates");

/*
 * Event WhatsApp messages to members (templates in waTemplates.js):
 *   membership sold  -> membershipActivated (first plan) / membershipRenewed   switch: reminders.membership
 *   freeze / resume  -> frozen / resumed                                        switch: reminders.freeze
 *   announcement     -> announcement, to the announcement's audience            only when "Send on WhatsApp" is ticked
 * Switches are ON unless the gym turns them off; the master WhatsApp switch and member opt-out always win.
 * Fire-and-forget: never throws into the request that triggered it.
 */
const fmt = (d) =>
  new Date(d).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

async function gymContext(tenantId) {
  const s = await Setting.findOne({ tenantId }).lean();
  const gym =
    s?.companyName ||
    (await Tenant.findById(tenantId).select("name").lean())?.name ||
    "your gym";
  return { s, gym };
}

// One message to one member, deduped by refKey. Returns "sent" | "skip" | "failed"; throws only NO_CREDITS.
async function toMember(tenantId, member, kind, values, refKey) {
  const phone =
    member &&
    member.whatsappOptIn !== false &&
    !member.erasedAt &&
    parsePhone(member.phone);
  if (!phone) return "skip";
  try {
    await NotificationLog.create({
      tenantId,
      memberId: member._id,
      kind,
      refKey,
    });
  } catch (e) {
    if (e.code === 11000) return "skip";
    throw e;
  }
  try {
    await sendTemplate(
      kind,
      phone.e164,
      { name: member.name, ...values },
      { tenantId },
    );
    await NotificationLog.updateOne({ tenantId, refKey }, { status: "sent" });
    return "sent";
  } catch (err) {
    if (err.code === "NO_CREDITS") {
      await NotificationLog.deleteOne({ tenantId, refKey });
      throw err;
    }
    await NotificationLog.updateOne(
      { tenantId, refKey },
      { status: "failed", error: String(err.message).slice(0, 300) },
    );
    return "failed";
  }
}

const quiet = (label, p) =>
  p.catch((e) => console.warn(`[wa ${label}]`, e.message));

function membershipSold(tenantId, membershipId) {
  return quiet(
    "membership",
    runWithTenant(tenantId, async () => {
      const { s, gym } = await gymContext(tenantId);
      if (
        !s ||
        s.whatsappEnabled === false ||
        s.reminders?.membership === false
      )
        return;
      const ms = await Membership.findById(membershipId);
      if (!ms) return;
      const member = await Member.findById(ms.memberId).select(
        "name phone whatsappOptIn erasedAt",
      );
      // first plan ever for this member = welcome; any later plan = renewal
      const earlier = await Membership.exists({
        tenantId,
        memberId: ms.memberId,
        _id: { $ne: ms._id },
      });
      await toMember(
        tenantId,
        member,
        earlier ? "membershipRenewed" : "membershipActivated",
        {
          gym,
          plan: ms.planName,
          start: fmt(ms.startDate),
          end: fmt(ms.endDate),
        },
        `membership:${ms._id}`,
      );
    }),
  );
}

function membershipFrozen(tenantId, ms, days, resumeOn) {
  return quiet(
    "freeze",
    runWithTenant(tenantId, async () => {
      const { s, gym } = await gymContext(tenantId);
      if (!s || s.whatsappEnabled === false || s.reminders?.freeze === false)
        return;
      const member = await Member.findById(ms.memberId).select(
        "name phone whatsappOptIn erasedAt",
      );
      await toMember(
        tenantId,
        member,
        "frozen",
        { gym, days, resume: fmt(resumeOn) },
        `frozen:${ms._id}:${ms.freezeHistory?.length || 0}`,
      );
    }),
  );
}

function membershipResumed(tenantId, ms) {
  return quiet(
    "resume",
    runWithTenant(tenantId, async () => {
      const { s, gym } = await gymContext(tenantId);
      if (!s || s.whatsappEnabled === false || s.reminders?.freeze === false)
        return;
      if (ms.status !== "active") return;
      const member = await Member.findById(ms.memberId).select(
        "name phone whatsappOptIn erasedAt",
      );
      await toMember(
        tenantId,
        member,
        "resumed",
        { gym, end: fmt(ms.endDate) },
        `resumed:${ms._id}:${ms.freezeHistory?.length || 0}`,
      );
    }),
  );
}

// ponytail: sends in a loop on the API process; move to a queue if gyms grow past a few thousand members.
function announcement(tenantId, a) {
  return quiet(
    "announcement",
    runWithTenant(tenantId, async () => {
      if (!a.sendWhatsApp || a.whatsappSentAt) return;
      const { s, gym } = await gymContext(tenantId);
      if (!s || s.whatsappEnabled === false) return;
      const values = { gym, title: a.title, message: a.body || a.title };
      const now = new Date();
      let people;
      if (a.audience === "staff") {
        people = await User.find({
          tenantId,
          status: { $ne: "inactive" },
          role: { $nin: ["super_admin", "member"] },
          phone: { $exists: true, $ne: "" },
        }).select("name phone");
      } else {
        const msQ = {
          tenantId,
          status: { $in: ["active", "frozen"] },
          endDate: { $gt: now },
        };
        if (a.audience === "expiring")
          msQ.endDate = {
            $gt: now,
            $lte: new Date(now.getTime() + 7 * 86400000),
          };
        const filter =
          a.audience === "all"
            ? { tenantId, status: "active", erasedAt: { $exists: false } }
            : {
                tenantId,
                _id: { $in: await Membership.distinct("memberId", msQ) },
              };
        if (a.branchId) filter.branchId = a.branchId;
        people = await Member.find(filter).select(
          "name phone whatsappOptIn erasedAt",
        );
      }
      await require("../models/Announcement").updateOne(
        { _id: a._id },
        { $set: { whatsappSentAt: now } },
      );
      const out = { sent: 0, skip: 0, failed: 0 };
      for (const p of people) {
        try {
          out[
            await toMember(
              tenantId,
              p,
              "announcement",
              values,
              `announcement:${a._id}:${p._id}`,
            )
          ]++;
        } catch (e) {
          if (e.code === "NO_CREDITS") break; // stop: the rest go out on the next "Send on WhatsApp"
          out.failed++;
        }
      }
      await require("../models/Announcement").updateOne(
        { _id: a._id },
        { $set: { whatsappStats: out } },
      );
    }),
  );
}

module.exports = {
  membershipSold,
  membershipFrozen,
  membershipResumed,
  announcement,
};
