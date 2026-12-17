import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

const PIE = ["#024BAB", "#FA731C", "#00C48C", "#A855F7", "#EF4444", "#14B8A6"];
import {
  Dumbbell,
  BadgeCheck,
  BadgeX,
  Boxes,
  Cake,
  CalendarClock,
  Clock3,
  IndianRupee,
  Loader2,
  Megaphone,
  Receipt,
  RefreshCw,
  Snowflake,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { dashboardService } from "@/services/dashboardService";
import { gym } from "@/services/gymApi";
import { useAuth } from "@/contexts/AuthContext";
import { AnimatedNumber } from "@/components/motion/AnimatedNumber";
import { FadeIn } from "@/components/motion/FadeIn";
import { Panel, StatCard, fmtDate, inr, titleCase } from "@/components/gym/kit";
import RangeChartPanel from "@/components/gym/RangeChartPanel";
import { moduleOn } from "@/config/modules";

const NbTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border-2 border-black px-3 py-2 text-xs">
      {label && <p className="font-bold mb-1">{label}</p>}
      {payload.map((p: any) => (
        <p key={p.name} className="font-bold">
          {p.name}: {p.name === "Revenue" ? inr(p.value) : p.value}
        </p>
      ))}
    </div>
  );
};

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs font-black uppercase tracking-widest text-black/30 py-4 text-center">
    {children}
  </p>
);

const MiniList = ({
  rows,
  empty,
}: {
  rows: { id: any; a: string; b: string; c: string }[];
  empty: string;
}) =>
  rows.length === 0 ? (
    <Empty>{empty}</Empty>
  ) : (
    <ul className="nb-list divide-y divide-black/10">
      {rows.map((r) => (
        <li
          key={r.id}
          className="py-2 flex items-center justify-between gap-2 text-sm"
        >
          <div className="min-w-0">
            <p className="font-black truncate">{r.a}</p>
            <p className="text-xs text-black/50 truncate">{r.b}</p>
          </div>
          <span className="font-black whitespace-nowrap">{r.c}</span>
        </li>
      ))}
    </ul>
  );

export default function DashboardPage() {
  const { user, tenant, modules } = useAuth();
  const manager = !!user && ["gym_owner", "branch_manager"].includes(user.role);
  const money =
    !!user && ["gym_owner", "branch_manager", "accountant"].includes(user.role);
  const desk =
    !!user &&
    ["gym_owner", "branch_manager", "receptionist"].includes(user.role);

  const { data: s, isLoading } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: () => dashboardService.getSummary(),
    refetchInterval: 60_000,
  });
  const { data: c } = useQuery({
    queryKey: ["dashboard-charts"],
    queryFn: () => dashboardService.getCharts(),
  });
  const renew = useQuery({
    queryKey: ["dash-renewals"],
    queryFn: () => gym.reports.renewals({ days: 7, includeLapsed: "false" }),
    enabled: desk,
  });
  const dues = useQuery({
    queryKey: ["dash-dues"],
    queryFn: () => gym.reports.dues(),
    enabled: money,
  });
  const bday = useQuery({
    queryKey: ["dash-bday"],
    queryFn: () => gym.reports.birthdays(),
    enabled: desk,
  });
  const ann = useQuery({
    queryKey: ["dash-ann"],
    queryFn: () => gym.announcements.active(),
  });
  const log = useQuery({
    queryKey: ["dash-activity"],
    queryFn: () =>
      import("@/services/api").then((m) => m.request<any>("/activity?limit=8")),
    enabled: manager,
    retry: false,
  });

  const tour = useQuery({
    queryKey: ["dash-tournaments"],
    queryFn: () =>
      import("@/services/api").then((m) => m.request<any>("/tournaments/recent")),
    enabled: desk && moduleOn(modules, "tournaments"),
    retry: false,
  });

  const st = s?.data || {};
  const ch = c?.data || {};
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Date().getDate();
  const todaysBirthdays = (bday.data?.data || []).filter(
    (m: any) => m.day === today,
  );

  if (isLoading)
    return (
      <AppLayout title="Dashboard">
        <div className="flex h-[70vh] items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#024BAB]" />
        </div>
      </AppLayout>
    );

  return (
    <AppLayout title="Dashboard">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h2 className="font-display font-bold text-2xl text-black">
            {greeting}, {user?.name?.split(" ")[0]} 👋
          </h2>
          <p className="text-sm font-medium text-muted-foreground mt-0.5">
            Here's what's happening at your gym today
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/members">
            <button className="border-2 bg-[#024BAB] text-white px-4 py-2 text-sm flex items-center gap-1.5">
              <Users className="w-4 h-4" /> Members
            </button>
          </Link>
          <Link to="/trainers">
            <button className="border-2 bg-[#FA731C] text-white px-4 py-2 text-sm flex items-center gap-1.5">
              <Dumbbell className="w-4 h-4" /> Trainers
            </button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        {[
          money && {
            label: "Collected this month",
            n: st.monthlyRevenue || 0,
            prefix: "₹",
            icon: Wallet,
            color: "#00C48C",
            sub: `${inr(st.todayRevenue)} today`,
          },
          {
            label: "Active members",
            n: st.activeMemberships ?? 0,
            icon: BadgeCheck,
            color: "#024BAB",
            sub: `${st.newMembersThisMonth ?? 0} joined this month`,
          },
          {
            label: "Renewals (7 days)",
            n: st.pendingRenewals ?? 0,
            icon: Clock3,
            color: "#FA731C",
            sub: `${st.expiredMemberships ?? 0} expired`,
          },
          money &&
            moduleOn(modules, "pos") && {
              label: "POS sales this month",
              n: ch.posByMonth?.at(-1)?.revenue || 0,
              prefix: "₹",
              icon: Boxes,
              color: "#FA731C",
              sub: `${inr(ch.posByDay?.at(-1)?.revenue || 0)} today`,
            },
          money && {
            label: "Dues this month",
            n: st.duesThisMonth || 0,
            prefix: "₹",
            icon: Receipt,
            color: st.duesThisMonth > 0 ? "#EF4444" : "#14B8A6",
            sub: "from invoices raised this month",
          },
          money && {
            label: "Expenses this month",
            n: st.expensesThisMonth || 0,
            prefix: "₹",
            icon: Wallet,
            color: "#A855F7",
            sub: "recorded in Reports",
          },
          (moduleOn(modules, "trainerAttendance") ||
            moduleOn(modules, "personalTraining")) && {
            label: "Total trainers",
            n: st.activeTrainers ?? 0,
            icon: Dumbbell,
            color: "#024BAB",
            sub: "active",
          },
          {
            label: "Expired memberships",
            n: st.expiredMemberships ?? 0,
            icon: BadgeX,
            color: "#EF4444",
            sub: "need renewal",
          },
          (moduleOn(modules, "trainerAttendance") ||
            moduleOn(modules, "staffAttendance")) && {
            label: "Trainer / staff attendance",
            n: st.attendanceToday ?? 0,
            icon: Users,
            color: "#00C48C",
            sub: "present today",
          },
        ]
          .filter(Boolean)
          .map((c: any, i) => (
            <FadeIn key={c.label} delay={i * 0.05}>
              <StatCard
                label={c.label}
                value={<AnimatedNumber value={c.n} prefix={c.prefix} />}
                icon={c.icon}
                color={c.color}
                sub={c.sub}
              />
            </FadeIn>
          ))}
      </div>

      {(() => {
        const showPos = (money || desk) && moduleOn(modules, "pos");
        const cols = 1 + (money ? 1 : 0) + (showPos ? 1 : 0);
        const grid = `grid grid-cols-1 ${cols === 3 ? "lg:grid-cols-3" : cols === 2 ? "lg:grid-cols-2" : ""} gap-4 mb-4`;
        return (
          <>
            <div className={grid}>
              {money && (
                <RangeChartPanel
                  title="Collections"
                  seriesName="Collected"
                  color="#024BAB"
                  money
                  daily={(ch.revenueByDay || []).map((d: any) => ({
                    key: d.date,
                    value: d.revenue,
                  }))}
                  monthly={(ch.revenueByMonth || []).map((d: any) => ({
                    key: d.month,
                    value: d.revenue,
                  }))}
                />
              )}
              {showPos && (
                <RangeChartPanel
                  title="Shop / POS revenue"
                  seriesName="POS sales"
                  color="#FA731C"
                  money
                  daily={(ch.posByDay || []).map((d: any) => ({
                    key: d.date,
                    value: d.revenue,
                  }))}
                  monthly={(ch.posByMonth || []).map((d: any) => ({
                    key: d.month,
                    value: d.revenue,
                  }))}
                />
              )}
              <RangeChartPanel
                title="New memberships"
                seriesName="New"
                color="#00C48C"
                daily={(ch.membersByDay || []).map((d: any) => ({
                  key: d.date,
                  value: d.count,
                }))}
                monthly={(ch.membershipGrowth || []).map((d: any) => ({
                  key: d.month,
                  value: d.newMemberships,
                }))}
              />
            </div>
            <div className={grid}>
              {money && (
                <Panel title="Recent collections">
                  <MiniList
                    empty="No payments yet"
                    rows={(st.recentCollections || []).map(
                      (r: any, i: number) => ({
                        id: i,
                        a: r.name || "Walk-in",
                        b: `${titleCase(r.method || "")} · ${fmtDate(r.at)}`,
                        c: inr(r.amount),
                      }),
                    )}
                  />
                </Panel>
              )}
              {showPos && (
                <Panel title="Recent shop / POS sales">
                  <MiniList
                    empty="No sales yet"
                    rows={(st.recentPos || []).map((r: any) => ({
                      id: r._id,
                      a: r.name || "Walk-in",
                      b: `${r.number || ""} · ${fmtDate(r.at)}`,
                      c: inr(r.amount),
                    }))}
                  />
                </Panel>
              )}
              <Panel title="Recent memberships sold">
                <MiniList
                  empty="No memberships yet"
                  rows={(st.recentMemberships || []).map((r: any) => ({
                    id: r._id,
                    a: r.memberId?.name || "—",
                    b: `${r.planName} · ${fmtDate(r.createdAt)}`,
                    c: money ? inr(r.totalAmount) : "",
                  }))}
                />
              </Panel>
            </div>
          </>
        );
      })()}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <Panel title="Plan popularity">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip content={<NbTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Pie
                  data={st.planMix || []}
                  dataKey="members"
                  nameKey="plan"
                  innerRadius="45%"
                  outerRadius="80%"
                  stroke="#0A0A0A"
                  strokeWidth={2}
                  animationDuration={900}
                >
                  {(st.planMix || []).map((p: any, i: number) => (
                    <Cell key={p.plan} fill={PIE[i % PIE.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        {desk && (
          <Panel
            title="Renew this week"
            right={
              <Link
                to="/reports"
                className="text-[11px] font-black uppercase underline"
              >
                All
              </Link>
            }
          >
            {(renew.data?.data || []).length === 0 ? (
              <Empty>Nobody expiring</Empty>
            ) : (
              <ul className="nb-list divide-y divide-black/10">
                {(renew.data?.data || []).slice(0, 6).map((r: any) => (
                  <li
                    key={r.membershipId}
                    className="py-2 flex items-center justify-between gap-2 text-sm"
                  >
                    <Link
                      to={`/members/${r.member._id}`}
                      className="font-black truncate hover:underline"
                    >
                      {r.member.name}
                    </Link>
                    <span
                      className={`nb-badge ${r.daysLeft <= 2 ? "nb-tag-red" : "nb-tag-orange"}`}
                    >
                      {r.daysLeft <= 0 ? "today" : `${r.daysLeft}d`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>

      {desk && moduleOn(modules, "tournaments") && (
        <Panel
          title={`Tournament registrations (${tour.data?.total ?? 0})`}
          right={
            <Link to="/tournaments" className="text-[11px] font-black uppercase underline">
              All
            </Link>
          }
        >
          <MiniList
            empty="No registrations yet"
            rows={(tour.data?.data || []).map((r: any) => ({
              id: r._id,
              a: r.name,
              b: `${r.tournament}${r.category ? ` · ${r.category}` : ""}`,
              c: fmtDate(r.createdAt),
            }))}
          />
        </Panel>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mt-4">
        <Panel title="Announcements" right={<Megaphone className="w-4 h-4" />}>
          {(ann.data?.data || []).length === 0 ? (
            <Empty>Nothing posted</Empty>
          ) : (
            <ul className="space-y-2">
              {(ann.data?.data || []).slice(0, 4).map((a: any) => (
                <li key={a._id} className="border-l-4 border-[#FA731C] pl-2">
                  <p className="font-black text-sm">
                    {a.pinned && "📌 "}
                    {a.title}
                  </p>
                  <p className="text-xs text-black/60 line-clamp-2">{a.body}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Birthdays today" right={<Cake className="w-4 h-4" />}>
          {todaysBirthdays.length === 0 ? (
            <Empty>None today</Empty>
          ) : (
            <ul className="space-y-1.5">
              {todaysBirthdays.map((m: any) => (
                <li
                  key={m._id}
                  className="text-sm font-bold flex justify-between"
                >
                  <span>🎂 {m.name}</span>
                  <span className="text-black/50">{m.phone}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        {manager && (
          <Panel
            title="Recent activity"
            right={<CalendarClock className="w-4 h-4" />}
          >
            {(log.data?.data || []).length === 0 ? (
              <Empty>No activity yet</Empty>
            ) : (
              <ul className="nb-list space-y-1.5">
                {(log.data?.data || []).slice(0, 8).map((a: any) => (
                  <li key={a._id} className="text-xs">
                    <b>{a.userName}</b>{" "}
                    <span className="text-black/60">{a.description}</span>{" "}
                    <span className="text-black/30">
                      · {fmtDate(a.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>
    </AppLayout>
  );
}
