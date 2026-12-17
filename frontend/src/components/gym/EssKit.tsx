// NestHR employee-page building blocks, shared by the staff "My Profile" page and the member portal.
import { cn } from "@/lib/utils";

type Icon = React.ComponentType<{ className?: string }>;

/** Blue cover + big photo + name/status + stat chips (NestHR EmployeeDashboard header). */
export function ProfileBanner({
  avatar,
  name,
  status,
  statusOk,
  subtitle,
  code,
  chips,
}: {
  avatar?: string;
  name: string;
  status?: string;
  statusOk?: boolean;
  subtitle?: string;
  code?: string;
  chips: { label: string; value: React.ReactNode; icon: Icon; color: string }[];
}) {
  return (
    <div className="border-2 border-black mb-6 overflow-hidden">
      <div className="bg-[#024BAB] h-28 relative">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage:
              "repeating-linear-gradient(45deg,#fff 0,#fff 1px,transparent 0,transparent 50%)",
            backgroundSize: "12px 12px",
          }}
        />
      </div>
      <div className="bg-white px-6 pb-5">
        <div className="flex flex-col sm:flex-row gap-4 -mt-10">
          <div className="w-32 h-32 border-4 border-white bg-[#024BAB] flex items-center justify-center text-3xl font-bold text-white overflow-hidden shadow-lg shrink-0">
            {avatar ? (
              <img src={avatar} alt="" className="w-full h-full object-cover" />
            ) : (
              <span>{name?.[0]?.toUpperCase()}</span>
            )}
          </div>
          <div className="flex-1 min-w-0 pb-2 sm:mt-12">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-display font-bold text-black">{name}</h1>
              {status && (
                <span
                  className={cn(
                    "text-[10px] font-bold uppercase border-2 px-2 py-0.5",
                    statusOk
                      ? "bg-[#00C48C]/10 text-[#00C48C] border-[#00C48C]"
                      : "bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]",
                  )}
                >
                  {status}
                </span>
              )}
              <div className="sm:ml-auto flex flex-wrap gap-2">
                {chips.map(({ label, value, color, icon: I }) => (
                  <div
                    key={label}
                    className="border-2 border-black px-3 py-1.5 text-center bg-white min-w-[90px] flex flex-col items-center gap-0.5"
                  >
                    <I className={cn("w-3.5 h-3.5 mt-0.5", color)} />
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {label}
                    </p>
                    <p className={cn("text-sm font-bold", color)}>{value}</p>
                  </div>
                ))}
              </div>
            </div>
            {subtitle && (
              <p className="text-sm text-muted-foreground font-medium mt-1">{subtitle}</p>
            )}
            {code && <p className="text-xs font-mono text-gray-400 mt-0.5">{code}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Tab strip under the banner. */
export function ProfileTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: T; label: string; icon: Icon }[];
  value: T;
  onChange: (t: T) => void;
}) {
  return (
    <div className="flex border-2 border-black bg-white mb-6 overflow-x-auto">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            "flex items-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all border-r-2 border-black last:border-r-0 flex-1 justify-center",
            value === t.id ? "bg-[#024BAB] text-white" : "bg-white text-black hover:bg-[#024BAB]/5",
          )}
        >
          <t.icon className="w-3.5 h-3.5" />
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Card with a solid blue title bar ("Personal Information", "Work Information"). */
export function InfoCard({
  title,
  icon: I,
  children,
  right,
  soft,
}: {
  title: string;
  icon: Icon;
  children: React.ReactNode;
  right?: React.ReactNode;
  /** light title bar instead of the solid blue one */
  soft?: boolean;
}) {
  return (
    <div className="border-2 border-black bg-white overflow-hidden">
      <div
        className={cn(
          "px-4 py-3 flex items-center gap-2",
          soft ? "bg-[#024BAB]/5 border-b-2 border-black" : "bg-[#024BAB]",
        )}
      >
        <I className={cn("w-4 h-4", soft ? "text-[#024BAB]" : "text-white")} />
        <p
          className={cn(
            "text-xs font-bold uppercase tracking-wider flex-1",
            soft ? "text-black" : "text-white",
          )}
        >
          {title}
        </p>
        {right}
      </div>
      {children}
    </div>
  );
}

export function InfoRow({
  label,
  value,
  icon: I,
}: {
  label: string;
  value?: React.ReactNode;
  icon?: Icon;
}) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-black/10 last:border-0">
      {I && <I className="w-3.5 h-3.5 text-gray-400 mt-0.5 shrink-0" />}
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-0.5">
          {label}
        </p>
        <p className="text-sm font-semibold text-black break-words">{value || "—"}</p>
      </div>
    </div>
  );
}

/** Icon + label + value + hint, three in a row (Today's shift / Approvals / Pending salary). */
export function EssCards({
  items,
}: {
  items: { label: string; value: React.ReactNode; sub?: string; icon: Icon; color: string; onClick?: () => void }[];
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {items.map(({ label, value, sub, icon: I, color, onClick }) => (
        <button
          key={label}
          type="button"
          onClick={onClick}
          disabled={!onClick}
          className="nb-rise border-2 border-black bg-white p-4 flex items-center gap-3 text-left enabled:hover:bg-[#F8FAFF]"
        >
          <I className={cn("w-8 h-8 shrink-0", color)} />
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase text-muted-foreground">{label}</p>
            <p className="text-sm font-bold text-black truncate">{value}</p>
            {sub && <p className="text-xs text-muted-foreground truncate">{sub}</p>}
          </div>
        </button>
      ))}
    </div>
  );
}

/** Coloured bar + big number tiles (Present days / Absent days / Attendance %). */
export function StatTiles({
  items,
}: {
  items: { label: string; value: React.ReactNode; color: string }[];
}) {
  return (
    <div
      className={cn(
        "grid gap-4",
        items.length >= 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3",
      )}
    >
      {items.map(({ label, value, color }) => (
        <div key={label} className="nb-rise border-2 border-black bg-white p-4">
          <div className="w-2 h-8 mb-3" style={{ background: color }} />
          <p className="text-xs font-bold uppercase text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold mt-1 tabular-nums" style={{ color }}>
            {value}
          </p>
        </div>
      ))}
    </div>
  );
}

/** Notice list used on both dashboards. */
export function NoticeList({ items }: { items: any[] }) {
  if (!items?.length)
    return <p className="p-4 text-xs font-bold uppercase text-black/40">Nothing new</p>;
  return (
    <div className="p-4 space-y-3">
      {items.map((a) => (
        <div key={a._id} className="border-b border-black/5 last:border-b-0 pb-3 last:pb-0">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-sm text-black">
              {a.pinned && "📌 "}
              {a.title}
            </h4>
            <span className="text-[10px] font-mono text-muted-foreground shrink-0">
              {new Date(a.publishAt || a.createdAt).toLocaleDateString("en-IN")}
            </span>
          </div>
          {a.body && (
            <p className="text-xs text-muted-foreground mt-1 whitespace-pre-wrap">{a.body}</p>
          )}
        </div>
      ))}
    </div>
  );
}
