import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Clock,
  Download,
  FolderOpen,
  IndianRupee,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  ScanFace,
  User,
  Users,
  Briefcase,
  Mail,
  Phone,
  Megaphone,
  CheckCircle2,
  ChevronRight,
} from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { useAuth } from "@/contexts/AuthContext";
import { gym } from "@/services/gymApi";
import { request } from "@/services/api";
import { cn } from "@/lib/utils";
import { useNotify } from "@/components/ui/Notification";
import { Btn, Pill, fmtDate, inr, titleCase } from "@/components/gym/kit";
import { downloadPdf } from "@/components/gym/printInvoice";
import FaceCapture from "@/components/attendance/FaceCapture";
import {
  EssCards,
  InfoCard,
  InfoRow,
  NoticeList,
  ProfileBanner,
  ProfileTabs,
  StatTiles,
} from "@/components/gym/EssKit";
import { ContentSkeleton } from "@/components/ui/content-skeleton";

// "My Profile": what every staff login (trainer, receptionist, accountant, manager) lands on, laid out like
// NestHR's employee page: banner + photo + three stat chips, then tabs.
type Tab = "overview" | "attendance" | "leaves" | "salary" | "documents" | "clients";

const getPos = () =>
  new Promise<{ lat: number; lng: number; accuracy: number }>((res, rej) =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          (p) =>
            res({
              lat: p.coords.latitude,
              lng: p.coords.longitude,
              accuracy: p.coords.accuracy,
            }),
          () => rej(new Error("Allow location access to check in")),
          { enableHighAccuracy: true, timeout: 15000 },
        )
      : rej(new Error("Location is not supported on this device")),
  );

const Info = ({ label, value }: { label: string; value?: string | number | null }) =>
  value ? (
    <div className="border-b border-black/10 py-2.5 flex justify-between gap-4">
      <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <span className="text-sm font-bold text-black text-right">{value}</span>
    </div>
  ) : null;

const Box = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="border-2 border-black bg-white mb-5">
    <div className="px-4 py-2.5 border-b-2 border-black bg-[#024BAB]/5 text-xs font-bold uppercase tracking-wider">
      {title}
    </div>
    <div className="p-4">{children}</div>
  </div>
);

export default function MyProfilePage() {
  const { user } = useAuth();
  const notify = useNotify();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("overview");
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [cam, setCam] = useState<null | "in" | "out">(null);
  const pending = useRef<any>(null);
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ["my-profile", month],
    queryFn: () => request<any>(`/staff-attendance/profile-me?month=${month}`),
  });
  const me = useQuery({
    queryKey: ["staff-me"],
    queryFn: () => gym.staffHr.me(),
    enabled: !!q.data?.data?.attendanceOn,
  });
  const leaves = useQuery({
    queryKey: ["my-leaves"],
    queryFn: () => gym.staffHr.leaves(),
    enabled: !!q.data?.data?.attendanceOn,
  });
  const allow = useQuery({
    queryKey: ["my-allowance"],
    queryFn: () => gym.staffHr.allowance(),
    enabled: !!q.data?.data?.attendanceOn,
  });

  const d = q.data?.data;
  const p = d?.profile;
  const rules = me.data?.data?.geo || {};
  const today = me.data?.data?.today;

  const finishPunch = async (dir: "in" | "out", photo: Blob | null) => {
    setBusy(true);
    try {
      await (dir === "in"
        ? gym.staffHr.checkIn(pending.current || {}, photo)
        : gym.staffHr.checkOut(pending.current || {}, photo));
      notify.success(dir === "in" ? "Checked in" : "Checked out");
      qc.invalidateQueries({ queryKey: ["staff-me"] });
      qc.invalidateQueries({ queryKey: ["my-profile"] });
    } catch (e: any) {
      notify.error("Failed", e.message);
    } finally {
      setBusy(false);
      pending.current = null;
    }
  };
  const punch = async (dir: "in" | "out") => {
    try {
      pending.current = rules.enabled ? await getPos() : {};
    } catch (e: any) {
      return notify.error("Failed", e.message);
    }
    if (rules.requireFace) return setCam(dir);
    finishPunch(dir, null);
  };

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: "overview", label: "Overview", icon: User },
    ...(d?.attendanceOn ? [{ id: "attendance" as Tab, label: "Attendance", icon: Clock }] : []),
    ...(d?.attendanceOn ? [{ id: "leaves" as Tab, label: "Leaves", icon: Calendar }] : []),
    { id: "salary", label: "Salary", icon: IndianRupee },
    ...(p?.trainer ? [{ id: "clients" as Tab, label: "My clients", icon: Users }] : []),
    { id: "documents", label: "Documents", icon: FolderOpen },
  ];

  if (q.isLoading)
    return (
      <AppLayout title="My Profile">
        <ContentSkeleton rows={3} />
      </AppLayout>
    );
  if (!d)
    return (
      <AppLayout title="My Profile">
        <p className="text-sm font-bold text-red-600">Could not load your profile.</p>
      </AppLayout>
    );

  const pendingLeaves = (leaves.data?.data || []).filter((l: any) => l.status === "pending").length;
  const bal: any = allow.data?.data?.balance;
  const leaveLeft = bal
    ? Object.values(bal).reduce((n: number, v: any) => n + (Number(v?.left) || 0), 0)
    : null;
  const chips = [
    { label: "Monthly salary", value: inr(p.monthlySalary), icon: IndianRupee, color: "text-[#024BAB]" },
    { label: "Joined", value: fmtDate(p.joinedOn), icon: Calendar, color: "text-black" },
    ...(d.attendanceOn
      ? [{ label: "Attendance", value: `${d.summary.percent}%`, icon: Clock, color: "text-[#00C48C]" }]
      : []),
  ];

  return (
    <AppLayout title="My Profile">
      <ProfileBanner
        avatar={p.avatar}
        name={p.name}
        status={p.status}
        statusOk={p.status === "active"}
        subtitle={`${titleCase(p.role)}${p.branch ? ` · ${p.branch}` : ""}`}
        code={p.employeeId}
        chips={chips}
      />
      <ProfileTabs<Tab> tabs={tabs} value={tab} onChange={setTab} />

      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="space-y-5">
            <InfoCard title="Personal Information" icon={User}>
              <div className="p-4">
                <InfoRow label="Full name" value={p.name} icon={User} />
                <InfoRow label="Email" value={p.email} icon={Mail} />
                <InfoRow label="Phone" value={p.phone} icon={Phone} />
                <InfoRow label="Gender" value={titleCase(p.gender)} />
                <InfoRow label="Date of birth" value={p.dob ? fmtDate(p.dob) : ""} icon={Calendar} />
                <InfoRow label="Blood group" value={p.bloodGroup} />
                <InfoRow label="Address" value={p.address} icon={MapPin} />
                <InfoRow
                  label="Emergency contact"
                  value={
                    p.emergencyContact?.name
                      ? `${p.emergencyContact.name} (${p.emergencyContact.relation || "—"}) ${p.emergencyContact.phone || ""}`
                      : ""
                  }
                  icon={Phone}
                />
              </div>
            </InfoCard>
            <InfoCard title="Work Information" icon={Briefcase}>
              <div className="p-4">
                <InfoRow label="Staff ID" value={p.employeeId} />
                <InfoRow label="Role" value={titleCase(p.role)} icon={Briefcase} />
                <InfoRow label="Branch" value={p.branch} icon={MapPin} />
                <InfoRow label="Joined" value={fmtDate(p.joinedOn)} icon={Calendar} />
                <InfoRow
                  label="Shift"
                  value={p.shift.start ? `${p.shift.start} – ${p.shift.end}` : p.trainer?.shift}
                  icon={Clock}
                />
                {p.trainer && (
                  <>
                    <InfoRow label="Specialisations" value={p.trainer.specializations.join(", ")} />
                    <InfoRow label="Certifications" value={p.trainer.certifications.join(", ")} />
                    <InfoRow
                      label="Experience"
                      value={p.trainer.experienceYears ? `${p.trainer.experienceYears} years` : ""}
                    />
                    <InfoRow label="Max clients" value={p.trainer.maxClients} />
                  </>
                )}
                <div className="pt-3">
                  <Link to="/settings" className="inline-flex items-center gap-2 text-xs font-bold text-[#024BAB]">
                    <Lock className="w-3.5 h-3.5" /> Password &amp; security
                  </Link>
                </div>
              </div>
            </InfoCard>
          </div>

          <div className="lg:col-span-2 space-y-5">
            <EssCards
              items={[
                {
                  label: "Today's shift",
                  value: p.shift.start ? `${p.shift.start} – ${p.shift.end}` : p.trainer?.shift ? titleCase(p.trainer.shift) : "General",
                  sub: d.attendanceOn
                    ? today?.checkIn
                      ? `In ${today.checkIn}${today.checkOut ? ` · out ${today.checkOut}` : ""}`
                      : "Not checked in yet"
                    : "Attendance is off",
                  icon: Clock,
                  color: "text-[#024BAB]",
                  onClick: d.attendanceOn ? () => setTab("attendance") : undefined,
                },
                d.attendanceOn
                  ? {
                      label: "Leave requests",
                      value: pendingLeaves ? `${pendingLeaves} Pending` : "All clear",
                      sub: leaveLeft != null ? `${leaveLeft} days left this year` : "Apply from Leaves",
                      icon: CheckCircle2,
                      color: "text-[#FA731C]",
                      onClick: () => setTab("leaves"),
                    }
                  : {
                      label: p.trainer ? "My clients" : "Role",
                      value: p.trainer ? String(d.clients?.length || 0) : titleCase(p.role),
                      sub: p.trainer ? "Assigned to you" : p.branch || "",
                      icon: Users,
                      color: "text-[#FA731C]",
                      onClick: p.trainer ? () => setTab("clients") : undefined,
                    },
                {
                  label: "This month's pay",
                  value: d.salary ? inr(d.salary.total) : "Not set",
                  sub: d.salary ? `${d.salary.payableDays} of ${d.salary.daysInMonth} days payable` : "Payroll is off",
                  icon: IndianRupee,
                  color: "text-[#00C48C]",
                  onClick: () => setTab("salary"),
                },
              ]}
            />

            {(d.announcements || []).length > 0 && (
              <InfoCard title="Gym Announcements" icon={Megaphone}>
                <NoticeList items={d.announcements} />
              </InfoCard>
            )}

            {d.attendanceOn && (
              <StatTiles
                items={[
                  { label: "Present days", value: d.summary.present + d.summary.late + d.summary.halfDays, color: "#00C48C" },
                  { label: "Absent days", value: d.summary.absent, color: "#EF4444" },
                  { label: "Late", value: d.summary.late, color: "#FA731C" },
                  { label: "Attendance %", value: `${d.summary.percent}%`, color: "#024BAB" },
                ]}
              />
            )}

            {d.attendanceOn && d.records.length > 0 && (
              <InfoCard title="Recent Attendance" icon={Clock} soft>
                <div className="overflow-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-black bg-[#024BAB]/5">
                        {["Date", "Status", "Check in", "Check out", "Hours"].map((h) => (
                          <th key={h} className="px-4 py-2 text-left text-[10px] font-bold uppercase tracking-wider">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {d.records
                        .slice()
                        .reverse()
                        .slice(0, 7)
                        .map((r: any, i: number) => (
                          <tr key={r.date} className={cn("border-b border-black/10", i % 2 && "bg-[#F8FAFF]")}>
                            <td className="px-4 py-2.5 text-xs font-medium">{fmtDate(r.date)}</td>
                            <td className="px-4 py-2.5">
                              <Pill value={r.status} />
                            </td>
                            <td className="px-4 py-2.5 text-xs">{r.checkIn || "—"}</td>
                            <td className="px-4 py-2.5 text-xs">{r.checkOut || "—"}</td>
                            <td className="px-4 py-2.5 text-xs font-medium">{r.hours ? `${r.hours.toFixed(1)}h` : "—"}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </InfoCard>
            )}

            {d.attendanceOn && (leaves.data?.data || []).length > 0 && (
              <InfoCard
                title="Recent Leaves"
                icon={Calendar}
                soft
                right={
                  <button
                    onClick={() => setTab("leaves")}
                    className="text-[10px] font-bold text-[#024BAB] flex items-center gap-1"
                  >
                    View all <ChevronRight className="w-3 h-3" />
                  </button>
                }
              >
                <div className="divide-y divide-black/10">
                  {(leaves.data?.data || []).slice(0, 3).map((l: any) => (
                    <div key={l._id} className="flex items-center justify-between px-4 py-3">
                      <div>
                        <p className="text-sm font-bold text-black">{titleCase(l.leaveType)} leave</p>
                        <p className="text-xs text-muted-foreground">
                          {fmtDate(l.startDate)} → {fmtDate(l.endDate)}
                        </p>
                      </div>
                      <Pill value={l.status} />
                    </div>
                  ))}
                </div>
              </InfoCard>
            )}
          </div>
        </div>
      )}

      {tab === "attendance" && (
        <>
          <Box title="Today">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex-1 min-w-[200px]">
                <p className="text-sm font-bold">
                  {today?.checkIn
                    ? `In at ${today.checkIn}${today.checkOut ? ` · out at ${today.checkOut}` : ""}`
                    : "Not checked in yet"}
                </p>
                <div className="flex gap-3 mt-1 text-xs text-muted-foreground font-bold">
                  {rules.enabled && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" /> Inside gym area
                    </span>
                  )}
                  {rules.requireFace && (
                    <span className="inline-flex items-center gap-1">
                      <ScanFace className="w-3.5 h-3.5" /> Selfie check
                    </span>
                  )}
                </div>
              </div>
              <Btn busy={busy} disabled={!!today?.checkIn} onClick={() => punch("in")}>
                <LogIn className="w-4 h-4" /> Check in
              </Btn>
              <Btn light busy={busy} disabled={!today?.checkIn || !!today?.checkOut} onClick={() => punch("out")}>
                <LogOut className="w-4 h-4" /> Check out
              </Btn>
            </div>
          </Box>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-5">
            {[
              ["Present", d.summary.present],
              ["Late", d.summary.late],
              ["Half days", d.summary.halfDays],
              ["Leave", d.summary.leave],
              ["Absent", d.summary.absent],
            ].map(([l, v]) => (
              <div key={l as string} className="border-2 border-black bg-white p-3 text-center">
                <p className="text-2xl font-bold tabular-nums">{v}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{l}</p>
              </div>
            ))}
          </div>
          <Box title="This month">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="border-2 border-black px-3 py-1.5 text-sm font-bold mb-3"
            />
            {d.records.length === 0 ? (
              <p className="text-sm text-muted-foreground">No attendance marked this month.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="py-1">Date</th>
                    <th>In</th>
                    <th>Out</th>
                    <th>Hours</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.records.map((r: any) => (
                    <tr key={r.date} className="border-t border-black/10">
                      <td className="py-2 font-bold">{fmtDate(r.date)}</td>
                      <td>{r.checkIn || "—"}</td>
                      <td>{r.checkOut || "—"}</td>
                      <td>{r.hours ? r.hours.toFixed(1) : "—"}</td>
                      <td>
                        <Pill value={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Box>
        </>
      )}

      {tab === "leaves" && (
        <>
          <Box title="Balance this year">
            <div className="flex flex-wrap gap-6">
              {Object.entries(allow.data?.data?.balance || {}).map(([k, v]: any) => (
                <div key={k}>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{titleCase(k)}</p>
                  <p className="text-xl font-bold tabular-nums">
                    {v.left} <span className="text-xs text-muted-foreground">of {v.total} left</span>
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <Link to="/leave">
                <Btn>Apply for leave</Btn>
              </Link>
            </div>
          </Box>
          <Box title="My requests">
            {(leaves.data?.data || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No leave requests yet.</p>
            ) : (
              (leaves.data?.data || []).map((l: any) => (
                <div key={l._id} className="flex items-center justify-between border-t border-black/10 first:border-0 py-2.5">
                  <div>
                    <p className="text-sm font-bold">
                      {fmtDate(l.startDate)} – {fmtDate(l.endDate)}
                    </p>
                    <p className="text-xs text-muted-foreground">{titleCase(l.leaveType)}{l.reason ? ` · ${l.reason}` : ""}</p>
                  </div>
                  <Pill value={l.status} />
                </div>
              ))
            )}
          </Box>
        </>
      )}

      {tab === "salary" && (
        <Box title="Salary">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="border-2 border-black px-3 py-1.5 text-sm font-bold mb-4"
          />
          {!d.salary ? (
            <p className="text-sm text-muted-foreground">
              Salary details appear here once payroll is switched on for your gym.
            </p>
          ) : (
            <>
              <Info label="Monthly salary" value={inr(d.salary.monthlySalary)} />
              <Info label="Payable days" value={`${d.salary.payableDays} of ${d.salary.daysInMonth}`} />
              <Info label="Base pay" value={inr(d.salary.basePay)} />
              {d.salary.commission > 0 && (
                <Info label={`PT commission (${d.salary.ptSessions} sessions)`} value={inr(d.salary.commission)} />
              )}
              <div className="flex justify-between py-3 text-lg font-black">
                <span>Total</span>
                <span>{inr(d.salary.total)}</span>
              </div>
              <Btn
                onClick={() =>
                  downloadPdf(
                    `/staff-attendance/profile-me/slip?month=${month}`,
                    `Salary_${month}.pdf`,
                  ).catch((e: any) => notify.error("Slip failed", e.message))
                }
              >
                <Download className="w-4 h-4" /> Download salary slip
              </Btn>
            </>
          )}
          <p className="text-xs text-muted-foreground mt-3">
            Days not yet marked are unpaid until your manager marks them.
          </p>
        </Box>
      )}

      {tab === "clients" && (
        <Box title={`Assigned clients (${d.clients?.length || 0})`}>
          {(d.clients || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No clients assigned to you yet.</p>
          ) : (
            (d.clients || []).map((c: any) => (
              <div key={c._id} className="flex items-center gap-3 border-t border-black/10 first:border-0 py-2.5">
                <div className="w-9 h-9 border-2 border-black bg-[#024BAB] text-white flex items-center justify-center text-sm font-bold overflow-hidden">
                  {c.photo ? <img src={c.photo} alt="" className="w-full h-full object-cover" /> : c.name?.[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{c.memberCode} · {c.phone}</p>
                </div>
                <Link to={`/members/${c._id}`} className="text-xs font-bold text-[#024BAB]">
                  Open
                </Link>
              </div>
            ))
          )}
        </Box>
      )}

      {tab === "documents" && (
        <Box title="My documents">
          {(d.documents || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No documents filed under your name.</p>
          ) : (
            d.documents.map((x: any) => (
              <div key={x._id} className="flex items-center justify-between border-t border-black/10 first:border-0 py-2.5">
                <div>
                  <p className="text-sm font-bold">{x.title}</p>
                  <p className="text-xs text-muted-foreground">{titleCase(x.category)} · {fmtDate(x.createdAt)}</p>
                </div>
              </div>
            ))
          )}
        </Box>
      )}

      {cam && (
        <FaceCapture
          title={cam === "in" ? "Selfie to check in" : "Selfie to check out"}
          onDone={(photo) => {
            const dir = cam;
            setCam(null);
            if (photo) finishPunch(dir, photo);
          }}
        />
      )}
    </AppLayout>
  );
}
