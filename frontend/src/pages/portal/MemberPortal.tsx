import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Apple,
  CalendarDays,
  CreditCard,
  Dumbbell,
  Home,
  LineChart,
  Loader2,
  LogOut,
  Megaphone,
  Plus,
  Trophy,
  Menu,
  Settings,
  Activity,
  X,
  Calendar,
  Clock,
  IndianRupee,
  Mail,
  MapPin,
  Phone,
  User,
  UserCheck,
  Scale,
} from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import {
  EssCards,
  InfoCard,
  InfoRow,
  NoticeList,
  ProfileBanner,
  StatTiles,
} from "@/components/gym/EssKit";
import { request } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { useNotify, useConfirm } from "@/components/ui/Notification";
import {
  Btn,
  Modal,
  Panel,
  Pill,
  TextInput,
  daysFromNow,
  fmtDate,
  fmtDateTime,
  inr,
  titleCase,
} from "@/components/gym/kit";
import { cn } from "@/lib/utils";
import UpiPay from "@/components/gym/UpiPay";
import logoLong from "@/assets/images/logo_long.png";

const get = (u: string) => request<any>(`/portal${u}`);
const post = (u: string, b: any = {}) =>
  request<any>(`/portal${u}`, { method: "POST", body: JSON.stringify(b) });

const TABS = [
  { id: "home", label: "Dashboard", icon: Home, group: "Overview" },
  { id: "membership", label: "My Membership", icon: Dumbbell, group: "My Gym" },
  { id: "pay", label: "Bills & Payments", icon: CreditCard, group: "My Gym" },
  { id: "classes", label: "Classes", icon: CalendarDays, group: "My Gym" },
  { id: "plans", label: "Workout & Diet", icon: Apple, group: "My Gym" },
  { id: "progress", label: "Body Progress", icon: LineChart, group: "My Gym" },
  { id: "visits", label: "My Visits", icon: Activity, group: "My Gym" },
  { id: "tournaments", label: "Tournaments", icon: Trophy, group: "My Gym" },
  { id: "news", label: "Announcements", icon: Megaphone, group: "Updates" },
  { id: "settings", label: "Settings", icon: Settings, group: "Account" },
];

export default function MemberPortal() {
  const { logout } = useAuth();
  const notify = useNotify();
  const { confirm, prompt: askText } = useConfirm();
  const qc = useQueryClient();
  const [tab, setTab] = useState("home");
  const [paying, setPaying] = useState("");
  const [log, setLog] = useState<any>(null);
  const [menu, setMenu] = useState(false);

  const ov = useQuery({ queryKey: ["p-ov"], queryFn: () => get("/overview") });
  // classes / workout & diet tabs only when the gym switched those modules on
  const mods = ov.data?.data?.modules;
  const tabs = TABS.filter(
    (t) =>
      (t.id !== "classes" || mods?.classes) &&
      (t.id !== "plans" || mods?.workoutDiet) &&
      (t.id !== "visits" || mods?.memberAttendance) &&
      (t.id !== "tournaments" || mods?.tournaments),
  );
  const visits = useQuery({
    queryKey: ["p-visits"],
    queryFn: () => get("/visits"),
    enabled: tab === "visits" && !!mods?.memberAttendance,
  });
  const tours = useQuery({
    queryKey: ["p-tours"],
    queryFn: () => get("/tournaments"),
    enabled: (tab === "home" || tab === "tournaments") && !!mods?.tournaments,
  });
  const inv = useQuery({
    queryKey: ["p-inv"],
    queryFn: () => get("/invoices"),
    enabled: tab === "pay",
  });
  const ses = useQuery({
    queryKey: ["p-ses"],
    queryFn: () => get("/classes/sessions?days=7"),
    enabled: tab === "classes",
  });
  const mine = useQuery({
    queryKey: ["p-mine"],
    queryFn: () => get("/classes/mine"),
    enabled: tab === "classes",
  });
  const plans = useQuery({
    queryKey: ["p-plans"],
    queryFn: () => get("/plans"),
    enabled: tab === "plans" || tab === "progress",
  });
  const chg = useQuery({
    queryKey: ["p-change"],
    queryFn: () => get("/membership/change-options"),
    enabled: tab === "membership",
  });
  const [changing, setChanging] = useState("");
  const ren = useQuery({
    queryKey: ["p-renew"],
    queryFn: () => get("/membership/renew-options"),
    enabled: tab === "membership",
  });
  const renewPlan = async (opt: any) => {
    if (
      !(await confirm({
        title: `Renew with ${opt.name}?`,
        message: `Total ₹${opt.total}.`,
        confirmText: "Renew",
      }))
    )
      return;
    try {
      setChanging(opt._id);
      await post("/membership/renew", { planId: opt._id });
      notify.success(
        "Membership renewed",
        `Pay ₹${opt.total} from the Bills tab to finish.`,
      );
      refresh();
      setTab("pay");
    } catch (e: any) {
      notify.error("Could not renew", e.message);
    } finally {
      setChanging("");
    }
  };
  const changePlan = async (opt: any) => {
    if (
      !(await confirm({
        title: `Switch to ${opt.name}?`,
        message: `You pay ₹${opt.payable} more (what you already paid is credited).`,
        confirmText: "Switch",
      }))
    )
      return;
    try {
      setChanging(opt._id);
      await post("/membership/change", { planId: opt._id });
      notify.success(
        "Plan changed",
        `Pay the ₹${opt.payable} balance from the Bills tab.`,
      );
      refresh();
      setTab("pay");
    } catch (e: any) {
      notify.error("Could not change plan", e.message);
    } finally {
      setChanging("");
    }
  };
  const ann = useQuery({
    queryKey: ["p-ann"],
    queryFn: () => get("/announcements"),
    enabled: tab === "home" || tab === "news",
  });

  const o = ov.data?.data;
  const refresh = () => qc.invalidateQueries();

  // UPI straight to the gym: show QR / pay button; the desk marks it paid once the money lands
  const [upi, setUpi] = useState<any>(null);
  const payOnline = async (invoice: any) => {
    try {
      setPaying(invoice._id);
      const d = (await get(`/invoices/${invoice._id}/pay`)).data;
      // online (Cashfree) runs on the public pay page; otherwise UPI QR here
      if (d.payUrl) return void (window.location.href = d.payUrl);
      setUpi({ ...d, invoiceId: invoice._id });
    } catch (e: any) {
      notify.error("Could not start payment", e.message);
    } finally {
      setPaying("");
    }
  };

  const book = async (s: any) => {
    try {
      const r = await post("/classes/book", {
        classId: s.classId,
        sessionDate: s.sessionDate,
      });
      notify.success(r.waitlisted ? "Added to waitlist" : "Booked!", s.name);
      refresh();
    } catch (e: any) {
      notify.error("Could not book", e.message);
    }
  };
  // paid drop-in: book now, the fee is added to Bills and paid by UPI (or at the desk)
  const payClass = async (s: any) => {
    try {
      setPaying(s.classId + s.sessionDate);
      const r = await post("/classes/book-paid", {
        classId: s.classId,
        sessionDate: s.sessionDate,
      });
      notify.success(
        r.waitlisted ? "Added to waitlist" : "Booked!",
        `Pay ${inr(r.invoice.totalAmount)} from Bills or at the desk.`,
      );
      refresh();
      if (r.upiUri)
        setUpi({
          upiUri: r.upiUri,
          invoiceId: r.invoice._id,
          upiId: o?.gym?.upiId,
          amount: r.invoice.totalAmount,
          invoiceNumber: r.invoice.invoiceNumber,
        });
    } catch (e: any) {
      notify.error("Could not book", e.message);
    } finally {
      setPaying("");
    }
  };
  const cancel = async (id: string) => {
    try {
      await post(`/classes/bookings/${id}/cancel`);
      notify.success("Booking cancelled");
      refresh();
    } catch (e: any) {
      notify.error("Failed", e.message);
    }
  };

  if (ov.isLoading)
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#024BAB]" />
      </div>
    );
  if (ov.error)
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="font-black">{(ov.error as any).message}</p>
        <Btn onClick={logout}>Sign out</Btn>
      </div>
    );

  const m = o.access.membership;
  const left = m ? daysFromNow(m.endDate) : null;
  const monthVisits = o.report?.visitsThisMonth ?? 0;
  const me = o.member;
  const openTours = (tours.data?.data || []).filter(
    (t: any) => t.status === "open" && !t.registered,
  ).length;
  const ptLeft = (o.pt || []).reduce(
    (n: number, p: any) =>
      n +
      p.totalSessions -
      p.sessions.filter((x: any) => ["completed", "missed"].includes(x.status)).length,
    0,
  );
  const dueInvoices = (inv.data?.data || []).filter((i: any) =>
    ["pending", "partial"].includes(i.status),
  );

  return (
    <div className="min-h-screen bg-background pb-20 lg:pb-0 lg:pl-60">
      {menu && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setMenu(false)} />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-60 bg-white border-r-2 border-black flex flex-col transition-transform lg:translate-x-0",
          menu ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="h-16 px-4 flex items-center border-b-2 border-black shrink-0">
          <img src={logoLong} alt="NestGym" className="h-12 w-auto max-w-[11rem] object-contain" />
          <button className="ml-auto lg:hidden p-1" onClick={() => setMenu(false)}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
          {["Overview", "My Gym", "Updates", "Account"].map((g) => {
            const items = tabs.filter((t) => t.group === g);
            return items.length ? (
              <div key={g}>
                <p className="px-3 mb-1 text-[10px] font-bold uppercase tracking-widest text-gray-400">{g}</p>
                <div className="space-y-0.5">
                  {items.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        setTab(t.id);
                        setMenu(false);
                      }}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2.5 text-sm font-semibold border-2",
                        tab === t.id
                          ? "bg-[#024BAB] border-black text-white"
                          : "border-transparent hover:bg-[#024BAB]/10 hover:border-black",
                      )}
                    >
                      <t.icon className="w-[18px] h-[18px] shrink-0" />
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null;
          })}
        </nav>
        <div className="border-t-2 border-black px-3 py-3">
          <p className="text-xs font-bold truncate">{o.member.name}</p>
          <p className="text-[10px] text-black/50 mb-2">{o.member.memberCode}</p>
          <button onClick={logout} className="flex items-center gap-2 text-xs font-semibold hover:text-red-600">
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </aside>

      <AppHeader
        title={tabs.find((t) => t.id === tab)?.label || "Dashboard"}
        onMenuOpen={() => setMenu(true)}
      />

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-4">
        {tab === "home" && (
          <>
            <ProfileBanner
              avatar={me.photo}
              name={me.name}
              status={o.access.allowed ? "active" : m ? m.status : "no plan"}
              statusOk={o.access.allowed}
              subtitle={`Member${me.branch ? ` · ${me.branch}` : ""} · ${o.gym.name || "Your gym"}`}
              code={me.memberCode}
              chips={[
                {
                  label: left !== null && left < 0 ? "Expired" : "Days left",
                  value: m ? String(Math.abs(left!)) : "—",
                  icon: Dumbbell,
                  color: o.access.allowed ? "text-[#00C48C]" : "text-[#EF4444]",
                },
                {
                  label: "To pay",
                  value: inr(o.due),
                  icon: IndianRupee,
                  color: o.due > 0 ? "text-[#EF4444]" : "text-[#024BAB]",
                },
                { label: "Joined", value: fmtDate(me.joinedOn), icon: Calendar, color: "text-black" },
              ]}
            />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="space-y-5">
                <InfoCard title="My Membership" icon={Dumbbell}>
                  <div className="p-4">
                    <InfoRow label="Plan" value={m?.planName || "No active plan"} icon={Dumbbell} />
                    <InfoRow label="Valid" value={m ? `${fmtDate(m.startDate)} → ${fmtDate(m.endDate)}` : ""} icon={Calendar} />
                    <InfoRow label="Status" value={titleCase(m?.status || "inactive")} />
                    <InfoRow
                      label="Trainer"
                      value={o.trainers.map((t: any) => t.trainerId?.name).filter(Boolean).join(", ")}
                      icon={UserCheck}
                    />
                    {o.locker && (
                      <InfoRow label="Locker" value={`#${o.locker.number} · till ${fmtDate(o.locker.validTill)}`} />
                    )}
                    <InfoRow label="Member ID" value={me.memberCode} />
                  </div>
                </InfoCard>
                <InfoCard title="Personal Information" icon={User}>
                  <div className="p-4">
                    <InfoRow label="Full name" value={me.name} icon={User} />
                    <InfoRow label="Phone" value={me.phone} icon={Phone} />
                    <InfoRow label="Email" value={me.email} icon={Mail} />
                    <InfoRow label="Gender" value={titleCase(me.gender || "")} />
                    <InfoRow label="Date of birth" value={me.dob ? fmtDate(me.dob) : ""} icon={Calendar} />
                    <InfoRow label="Blood group" value={me.bloodGroup} />
                    <InfoRow label="Address" value={me.address} icon={MapPin} />
                    <InfoRow
                      label="Emergency contact"
                      value={
                        me.emergencyContact
                          ? `${me.emergencyContact.name} (${me.emergencyContact.relation || "—"}) ${me.emergencyContact.phone || ""}`
                          : ""
                      }
                      icon={Phone}
                    />
                  </div>
                </InfoCard>
              </div>

              <div className="lg:col-span-2 space-y-5">
                <EssCards
                  items={[
                    {
                      label: "Gym timing",
                      value: o.gym.timing || "Ask the desk",
                      sub: o.gym.phone ? `Desk ${o.gym.phone}` : o.gym.address || "",
                      icon: Clock,
                      color: "text-[#024BAB]",
                    },
                    {
                      label: "Bills",
                      value: o.due > 0 ? `${inr(o.due)} due` : "All paid",
                      sub: o.due > 0 ? "Tap to pay" : "Nothing pending",
                      icon: CreditCard,
                      color: o.due > 0 ? "text-[#EF4444]" : "text-[#00C48C]",
                      onClick: () => setTab("pay"),
                    },
                    {
                      label: "My trainer",
                      value: o.trainers[0]?.trainerId?.name || "Not assigned",
                      sub: o.trainers[0]?.trainerId?.phone || "Ask the desk to assign one",
                      icon: UserCheck,
                      color: "text-[#FA731C]",
                      onClick: () => setTab("membership"),
                    },
                  ]}
                />

                {(() => {
                  const tiles = [
                    { label: left !== null && left < 0 ? "Days expired" : "Days left", value: m ? Math.abs(left!) : 0, color: o.access.allowed ? "#00C48C" : "#EF4444" },
                    ...(mods?.memberAttendance ? [{ label: "Visits this month", value: monthVisits, color: "#024BAB" }] : []),
                    ...(o.pt.length > 0 ? [{ label: "PT sessions left", value: ptLeft, color: "#A855F7" }] : []),
                    ...(o.report?.latestWeightKg ? [{ label: "Weight (kg)", value: o.report.latestWeightKg, color: "#FA731C" }] : []),
                    ...(mods?.tournaments ? [{ label: "Open tournaments", value: openTours, color: "#FA731C" }] : []),
                  ];
                  return <StatTiles items={tiles.slice(0, 4)} />;
                })()}

                {(!o.access.allowed || (o.access.warnings || []).length > 0) && (
                  <div className={cn("nb-rise border-2 border-black p-4", o.access.allowed ? "bg-[#FA731C]/10" : "bg-[#EF4444]/10")}>
                    <p className="text-sm font-bold">
                      {o.access.allowed ? (o.access.warnings || []).join(" · ") : o.access.reason}
                    </p>
                    <button onClick={() => setTab("membership")} className="text-xs font-bold text-[#024BAB] mt-1">
                      Renew or change plan →
                    </button>
                  </div>
                )}

                {(me.fitness?.goal || me.fitness?.startWeightKg || o.report?.latestWeightKg) && (
                  <InfoCard title="Fitness" icon={Scale} soft>
                    <div className="p-4 grid sm:grid-cols-2 gap-x-6">
                      <InfoRow label="Goal" value={titleCase(me.fitness?.goal || "")} />
                      <InfoRow label="Level" value={titleCase(me.fitness?.level || "")} />
                      <InfoRow label="Start weight" value={me.fitness?.startWeightKg ? `${me.fitness.startWeightKg} kg` : ""} />
                      <InfoRow label="Target weight" value={me.fitness?.targetWeightKg ? `${me.fitness.targetWeightKg} kg` : ""} />
                      <InfoRow
                        label="Latest weight"
                        value={o.report?.latestWeightKg ? `${o.report.latestWeightKg} kg · ${fmtDate(o.report.weighedOn)}` : ""}
                      />
                      <InfoRow label="Height" value={me.fitness?.heightCm ? `${me.fitness.heightCm} cm` : ""} />
                    </div>
                  </InfoCard>
                )}

                <InfoCard title="Gym Announcements" icon={Megaphone}>
                  <NoticeList items={ann.data?.data || []} />
                </InfoCard>
              </div>
            </div>
          </>
        )}

        {tab === "membership" && (
          <>
            <div
              className={cn(
                "nb-rise border-2 border-black p-4",
                o.access.allowed ? "bg-[#00C48C]/20" : "bg-[#EF4444]/15",
              )}
            >
              <p className="text-[10px] font-black uppercase tracking-widest">
                Membership
              </p>
              <p className="text-xl font-black">
                {m?.planName || "No active plan"}
              </p>
              {m && (
                <p className="text-sm font-bold">
                  {fmtDate(m.startDate)} → {fmtDate(m.endDate)} ·{" "}
                  {left! < 0
                    ? `expired ${-left!} days ago`
                    : `${left} days left`}
                </p>
              )}
              {!o.access.allowed && (
                <p className="text-sm font-bold text-red-700 mt-1">
                  {o.access.reason}
                </p>
              )}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {(o.access.warnings || []).map((w: string) => (
                  <span key={w} className="nb-badge nb-tag-orange">
                    {w}
                  </span>
                ))}
              </div>
            </div>
            {ren.data?.data?.canRenew && (
              <Panel title="Renew your membership">
                <p className="text-xs text-black/60 mb-3">
                  {ren.data.data.lastPlan
                    ? `Your ${ren.data.data.lastPlan} plan ended on ${fmtDate(ren.data.data.expiredOn)}. `
                    : ""}
                  Pick a plan to start again today.
                </p>
                <div className="space-y-2">
                  {ren.data.data.options.map((opt: any) => (
                    <div
                      key={opt._id}
                      className="border-2 border-black p-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-black">
                          {opt.name}{" "}
                          {opt.last && (
                            <span className="nb-badge nb-tag-orange ml-1">
                              Your last plan
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-black/60">
                          {opt.durationDays} days
                        </p>
                      </div>
                      <Btn
                        busy={changing === opt._id}
                        onClick={() => renewPlan(opt)}
                      >
                        Renew · {inr(opt.total)}
                      </Btn>
                    </div>
                  ))}
                </div>
              </Panel>
            )}
            {chg.data?.data?.canChange &&
              (chg.data.data.options || []).length > 0 && (
                <Panel title="Change your plan">
                  <p className="text-xs text-black/60 mb-3">
                    Within 24 hours of buying you can switch to a higher plan
                    and pay only the difference (until{" "}
                    {fmtDateTime(chg.data.data.windowEndsAt)}).
                  </p>
                  <div className="space-y-2">
                    {chg.data.data.options.map((opt: any) => (
                      <div
                        key={opt._id}
                        className="border-2 border-black p-3 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-black">{opt.name}</p>
                          <p className="text-xs text-black/60">
                            {opt.durationDays} days · {inr(opt.newTotal)} −{" "}
                            {inr(opt.credit)} already paid
                          </p>
                        </div>
                        <Btn
                          busy={changing === opt._id}
                          onClick={() => changePlan(opt)}
                        >
                          Pay {inr(opt.payable)} more
                        </Btn>
                      </div>
                    ))}
                  </div>
                </Panel>
              )}
            {chg.data?.data &&
              !chg.data.data.canChange &&
              chg.data.data.reason &&
              o.access.allowed && (
                <p className="text-xs font-bold text-black/50">
                  {chg.data.data.reason}
                </p>
              )}
            {o.trainers.length > 0 && (
              <Panel title="Your trainer">
                {o.trainers.map((t: any) => (
                  <p key={t._id} className="font-bold">
                    {t.trainerId?.name}{" "}
                    <span className="text-black/50 text-xs">
                      {t.trainerId?.phone}
                    </span>
                  </p>
                ))}
              </Panel>
            )}
            {o.pt.length > 0 && (
              <Panel title="Personal training">
                {o.pt.map((p: any) => {
                  const used = p.sessions.filter((s: any) =>
                    ["completed", "missed"].includes(s.status),
                  ).length;
                  const next = p.sessions
                    .filter((s: any) => s.status === "scheduled")
                    .sort(
                      (a: any, b: any) =>
                        +new Date(a.scheduledAt) - +new Date(b.scheduledAt),
                    )[0];
                  return (
                    <p key={p._id} className="text-sm font-bold">
                      {p.name}: {p.totalSessions - used} of {p.totalSessions}{" "}
                      sessions left
                      {next ? ` · next ${fmtDateTime(next.scheduledAt)}` : ""}
                    </p>
                  );
                })}
              </Panel>
            )}
            {o.locker && (
              <Panel title="Locker">
                <p className="font-bold">
                  #{o.locker.number} · till {fmtDate(o.locker.validTill)}
                </p>
              </Panel>
            )}
          </>
        )}

        {tab === "tournaments" && (
          <>
                          <Panel title="Tournaments">
                {(tours.data?.data || []).length === 0 ? (
                  <p className="text-xs font-bold text-black/40 uppercase">
                    No upcoming tournaments
                  </p>
                ) : (
                  <ul className="divide-y divide-black/10 text-sm">
                    {tours.data.data.map((t: any) => (
                      <li key={t._id} className="py-2 flex justify-between gap-2 items-center">
                        <div className="min-w-0">
                          <p className="font-black truncate">{t.title}</p>
                          <p className="text-xs text-black/60">
                            {new Date(t.date).toLocaleDateString("en-IN")}
                            {t.venue ? ` · ${t.venue}` : ""}
                            {t.entryFee ? ` · Fee ₹${t.entryFee}` : ""}
                          </p>
                        </div>
                        {t.registered ? (
                          <span className="nb-badge nb-tag-green">Registered</span>
                        ) : t.status === "open" ? (
                          <Btn
                            onClick={async () => {
                              const category = t.categories?.length
                                ? window.prompt(`Category: ${t.categories.join(", ")}`) || ""
                                : "";
                              if (t.categories?.length && !category) return;
                              try {
                                const r = await post(`/tournaments/${t._id}/register`, { category });
                                notify.success("Registered");
                                tours.refetch();
                                if (r.invoice && r.upiUri)
                                  setUpi({
                                    upiUri: r.upiUri,
                                    invoiceId: r.invoice._id,
                                    upiId: o?.gym?.upiId,
                                    amount: r.invoice.totalAmount,
                                    invoiceNumber: r.invoice.invoiceNumber,
                                  });
                              } catch (e: any) {
                                notify.error("Could not register", e.message);
                              }
                            }}
                          >
                            Register
                          </Btn>
                        ) : (
                          <span className="nb-badge">Closed</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
          </>
        )}

        {tab === "visits" && (
          <>
                          <Panel title="My gym visits">
                {(visits.data?.data || []).length === 0 ? (
                  <p className="text-xs font-bold text-black/40 uppercase">
                    No visits yet
                  </p>
                ) : (
                  <ul className="divide-y divide-black/10 text-sm max-h-60 overflow-auto">
                    {visits.data.data.map((v: any) => (
                      <li key={v._id} className="py-1.5 flex justify-between">
                        <b>{new Date(v.date).toLocaleDateString("en-IN")}</b>
                        <span>
                          {v.checkIn || "—"} – {v.checkOut || "—"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
          </>
        )}

        {tab === "news" && (
          <>
            <Panel
              title="Announcements"
              right={<Megaphone className="w-4 h-4" />}
            >
              {(ann.data?.data || []).length === 0 ? (
                <p className="text-xs font-bold uppercase text-black/40">
                  Nothing new
                </p>
              ) : (
                <ul className="space-y-2">
                  {ann.data.data.map((a: any) => (
                    <li
                      key={a._id}
                      className="border-l-4 border-[#FA731C] pl-2"
                    >
                      <p className="font-black text-sm">
                        {a.pinned && "📌 "}
                        {a.title}
                      </p>
                      <p className="text-xs text-black/60">{a.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </>
        )}

        {tab === "settings" && (
          <>
            <Panel title="My profile">
              <div className="p-3 text-sm space-y-1 font-bold">
                <p>{o.member.name}</p>
                <p className="text-black/60">{o.member.memberCode} · {o.member.phone}</p>
                <p className="text-black/60">{o.gym.name}{o.gym.timing ? ` · ${o.gym.timing}` : ""}</p>
                {o.gym.address && <p className="text-black/60 text-xs">{o.gym.address}</p>}
              </div>
            </Panel>
            <Panel title="Change password">
              <form
                className="p-3 space-y-3"
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  try {
                    await request<any>("/auth/change-password", {
                      method: "PUT",
                      body: JSON.stringify({
                        currentPassword: f.get("currentPassword"),
                        newPassword: f.get("newPassword"),
                      }),
                    });
                    notify.success("Password changed");
                    e.currentTarget.reset();
                  } catch (er: any) {
                    notify.error("Could not change password", er.message);
                  }
                }}
              >
                <TextInput label="Current password" name="currentPassword" type="password" required />
                <TextInput label="New password" name="newPassword" type="password" required hint="8+ characters with upper, lower, number and symbol" />
                <Btn type="submit">Update password</Btn>
              </form>
            </Panel>
            <Panel title="How likely are you to recommend us?">
              <div className="p-3 flex flex-wrap gap-1.5">
                {Array.from({ length: 11 }, (_, n) => (
                  <button
                    key={n}
                    className="w-9 h-9 border-2 border-black font-black text-sm hover:bg-[#FA731C] hover:text-white"
                    onClick={async () => {
                      const comment = await askText({
                        title: `You rated us ${n}/10`,
                        label: "Anything we could do better? (optional)",
                        placeholder: "Your feedback",
                        confirmText: "Send",
                        cancelText: "Skip",
                        required: false,
                      });
                      try {
                        await post("/feedback", {
                          score: n,
                          comment: comment || "",
                        });
                        notify.success("Thanks for the feedback!");
                      } catch (e: any) {
                        notify.error("Feedback", e.message);
                      }
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </Panel>
            <Btn light onClick={logout}>
              <LogOut className="w-4 h-4" /> Sign out
            </Btn>
          </>
        )}

        {tab === "pay" && (
          <>
            {(inv.data?.data || []).length === 0 && !inv.isLoading && (
              <p className="text-center font-black uppercase text-black/30 py-10">
                No bills yet
              </p>
            )}
            {(inv.data?.data || []).map((i: any) => (
              <div key={i._id} className="nb-card nb-rise p-4">
                <div className="flex justify-between gap-2">
                  <p className="font-black">{i.invoiceNumber}</p>
                  <Pill value={i.status} />
                </div>
                <p className="text-xs font-bold text-black/50">
                  {fmtDate(i.issuedAt)} · {i.items?.[0]?.description}
                </p>
                <div className="flex justify-between items-end mt-2">
                  <div>
                    <p className="text-xs font-bold text-black/50">
                      Total {inr(i.totalAmount, 2)} · paid{" "}
                      {inr(i.paidAmount, 2)}
                    </p>
                    {i.balance > 0 && (
                      <p className="text-lg font-black text-red-600">
                        Due {inr(i.balance, 2)}
                      </p>
                    )}
                  </div>
                  {["pending", "partial"].includes(i.status) &&
                    (i.paymentClaim?.status === "submitted" ? (
                      <span className="text-right text-xs font-black uppercase text-[#FA731C]">
                        Under verification
                        {i.paymentClaim.utr && (
                          <span className="block font-mono font-bold normal-case text-black/50">
                            UTR {i.paymentClaim.utr}
                          </span>
                        )}
                      </span>
                    ) : o.gym.onlinePayments ? (
                      <Btn
                        color="#00A070"
                        busy={paying === i._id}
                        onClick={() => payOnline(i)}
                      >
                        <CreditCard className="w-4 h-4" />{" "}
                        {i.paymentClaim?.status === "rejected"
                          ? "Not received, pay again"
                          : "Pay by UPI"}
                      </Btn>
                    ) : (
                      <span className="text-xs font-black uppercase text-black/40">
                        Pay at desk
                      </span>
                    ))}
                </div>
              </div>
            ))}
            {dueInvoices.length > 0 && !o.gym.onlinePayments && (
              <p className="text-xs font-bold text-black/50 text-center">
                Online payment isn't enabled at your gym yet.
              </p>
            )}
          </>
        )}

        {tab === "classes" && (
          <>
            <Panel title="My bookings">
              {(mine.data?.data || []).length === 0 ? (
                <p className="text-xs font-bold uppercase text-black/40">
                  No upcoming bookings
                </p>
              ) : (
                <ul className="divide-y divide-black/10">
                  {mine.data.data.map((b: any) => (
                    <li
                      key={b._id}
                      className="py-2 flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-black">{b.classId?.name}</p>
                        <p className="text-xs font-bold text-black/50">
                          {fmtDateTime(b.sessionDate)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Pill value={b.status} />
                        <Btn
                          light
                          className="!py-1 !px-2 text-xs"
                          onClick={() => cancel(b._id)}
                        >
                          Cancel
                        </Btn>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <h3 className="text-xs font-black uppercase tracking-widest">
              This week
            </h3>
            {(ses.data?.data || []).map((s: any) => (
              <div
                key={s.classId + s.sessionDate}
                className="nb-card nb-rise p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-black truncate">{s.name}</p>
                  <p className="text-xs font-bold text-black/50">
                    {fmtDateTime(s.sessionDate)} · {s.durationMin} min
                    {s.trainer ? ` · ${s.trainer}` : ""}
                  </p>
                  <p className="text-[10px] font-black uppercase text-black/40">
                    {s.seatsLeft} seats left
                    {s.price > 0
                      ? ` · ₹${s.price} drop-in`
                      : " · included in plan"}
                  </p>
                </div>
                {s.price > 0 ? (
                  <Btn
                    className="!py-1.5 !px-3 text-xs"
                    color="#00A070"
                    busy={paying === s.classId + s.sessionDate}
                    disabled={!s.hasMembership}
                    onClick={() => payClass(s)}
                  >
                    {`${s.seatsLeft ? "Book" : "Waitlist"} · ₹${s.price}`}
                  </Btn>
                ) : (
                  <Btn
                    className="!py-1.5 !px-3 text-xs"
                    color={s.seatsLeft ? "#024BAB" : "#FA731C"}
                    onClick={() => book(s)}
                  >
                    {s.seatsLeft ? "Book" : "Waitlist"}
                  </Btn>
                )}
              </div>
            ))}
            {!ses.isLoading && (ses.data?.data || []).length === 0 && (
              <p className="text-center font-black uppercase text-black/30 py-8">
                No classes scheduled
              </p>
            )}
          </>
        )}

        {tab === "plans" && (
          <>
            {plans.data?.data?.workout ? (
              <Panel title={`Workout — ${plans.data.data.workout.name}`}>
                <p className="text-xs font-bold text-black/50 mb-2">
                  {titleCase(plans.data.data.workout.goal)} ·{" "}
                  {plans.data.data.workout.weeks} weeks
                  {plans.data.data.workout.trainerId
                    ? ` · by ${plans.data.data.workout.trainerId.name}`
                    : ""}
                </p>
                {plans.data.data.workout.days.map((d: any) => (
                  <div key={d.label} className="mb-3">
                    <p className="font-black">
                      {d.label}{" "}
                      <span className="text-black/50 text-xs">{d.focus}</span>
                    </p>
                    <ul className="text-sm">
                      {d.exercises.map((e: any, i: number) => (
                        <li
                          key={i}
                          className="flex justify-between border-b border-black/10 py-1"
                        >
                          <span className="font-bold">{e.name}</span>
                          <span className="text-black/60">
                            {e.sets} × {e.reps}
                            {e.weightKg ? ` @ ${e.weightKg} kg` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </Panel>
            ) : (
              <Panel title="Workout">
                <p className="text-xs font-bold uppercase text-black/40">
                  Your trainer hasn't assigned a plan yet
                </p>
              </Panel>
            )}
            {plans.data?.data?.diet ? (
              <Panel title={`Diet — ${plans.data.data.diet.name}`}>
                <p className="text-xs font-bold text-black/50 mb-2">
                  {plans.data.data.diet.targetCalories ?? "—"} kcal ·{" "}
                  {plans.data.data.diet.targetProteinG ?? "—"} g protein ·{" "}
                  {plans.data.data.diet.waterLitres} L water
                </p>
                <ul className="text-sm">
                  {plans.data.data.diet.meals.map((x: any, i: number) => (
                    <li key={i} className="border-b border-black/10 py-1">
                      <b>{titleCase(x.slot)}</b> — {x.items}
                    </li>
                  ))}
                </ul>
                {plans.data.data.diet.avoid && (
                  <p className="text-xs font-bold mt-2 text-red-700">
                    Avoid: {plans.data.data.diet.avoid}
                  </p>
                )}
              </Panel>
            ) : (
              <Panel title="Diet" right={<Apple className="w-4 h-4" />}>
                <p className="text-xs font-bold uppercase text-black/40">
                  No diet plan yet
                </p>
              </Panel>
            )}
          </>
        )}

        {tab === "progress" && (
          <>
            <div className="flex justify-end">
              <Btn
                onClick={() =>
                  setLog({
                    weightKg: "",
                    bodyFatPct: "",
                    waistCm: "",
                    notes: "",
                  })
                }
              >
                <Plus className="w-4 h-4" /> Log today
              </Btn>
            </div>
            {(plans.data?.data?.measurements || []).length === 0 ? (
              <p className="text-center font-black uppercase text-black/30 py-8">
                No check-ins yet — log your weight to start tracking
              </p>
            ) : (
              <div className="space-y-2">
                {plans.data.data.measurements.map((x: any) => (
                  <div
                    key={x._id}
                    className="nb-card p-3 flex justify-between text-sm"
                  >
                    <span className="font-black">{fmtDate(x.measuredAt)}</span>
                    <span className="font-bold">
                      {x.weightKg ? `${x.weightKg} kg` : ""}{" "}
                      {x.bmi ? `· BMI ${x.bmi}` : ""}{" "}
                      {x.bodyFatPct ? `· ${x.bodyFatPct}% fat` : ""}{" "}
                      {x.waistCm ? `· waist ${x.waistCm}` : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t-2 border-black bg-white flex">
        {tabs.slice(0, 4).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "flex-1 flex flex-col items-center gap-0.5 py-2 text-[10px] font-black uppercase tracking-wider border-r border-black/10",
              tab === t.id ? "bg-[#FA731C] text-white" : "",
            )}
          >
            <t.icon className="w-5 h-5" />
            {t.label.split(" ")[0]}
          </button>
        ))}
        <button
          onClick={() => setMenu(true)}
          className="flex-1 flex flex-col items-center gap-0.5 py-2 text-[10px] font-black uppercase tracking-wider"
        >
          <Menu className="w-5 h-5" />
          More
        </button>
      </nav>

      <Modal
        open={!!upi}
        title={upi ? `Pay ${inr(upi.amount)}` : ""}
        subtitle={
          upi?.invoiceNumber ? `Invoice ${upi.invoiceNumber}` : undefined
        }
        onClose={() => setUpi(null)}
      >
        {upi && (
          <UpiPay
            uri={upi.upiUri}
            upiId={upi.upiId}
            gymName={o?.gym?.name}
            amountDue={upi.amount}
            onProof={async (amount, file, utr) => {
              const fd = new FormData();
              fd.append("amount", String(amount));
              fd.append("file", file);
              if (utr) fd.append("utr", utr);
              await request<any>(`/portal/invoices/${upi.invoiceId}/claim`, {
                method: "POST",
                body: fd,
              });
              refresh();
            }}
          />
        )}
      </Modal>
      <Modal
        open={!!log}
        title="Log a check-in"
        onClose={() => setLog(null)}
        footer={
          <>
            <Btn light onClick={() => setLog(null)}>
              Cancel
            </Btn>
            <Btn
              onClick={async () => {
                try {
                  await post("/measurements", log);
                  notify.success("Saved");
                  setLog(null);
                  refresh();
                } catch (e: any) {
                  notify.error("Could not save", e.message);
                }
              }}
            >
              Save
            </Btn>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4">
          <TextInput
            label="Weight (kg)"
            type="number"
            step="0.1"
            value={log?.weightKg ?? ""}
            onChange={(e: any) => setLog({ ...log, weightKg: e.target.value })}
          />
          <TextInput
            label="Body fat (%)"
            type="number"
            step="0.1"
            value={log?.bodyFatPct ?? ""}
            onChange={(e: any) =>
              setLog({ ...log, bodyFatPct: e.target.value })
            }
          />
          <TextInput
            label="Waist (cm)"
            type="number"
            value={log?.waistCm ?? ""}
            onChange={(e: any) => setLog({ ...log, waistCm: e.target.value })}
          />
          <TextInput
            label="Note"
            value={log?.notes ?? ""}
            onChange={(e: any) => setLog({ ...log, notes: e.target.value })}
          />
        </div>
      </Modal>
    </div>
  );
}
