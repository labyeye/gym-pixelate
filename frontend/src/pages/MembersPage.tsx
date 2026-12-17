import { fetchAllPages } from "@/lib/fetchAll";
import FaceCapture from "@/components/attendance/FaceCapture";
import PasswordChecklist from "@/components/PasswordChecklist";
import { PASSWORD_RULES } from "@/lib/passwordRules";
import { moduleOn } from "@/config/modules";
import { useAuth } from "@/contexts/AuthContext";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  Eye,
  IdCard,
  Pencil,
  ScanFace,
  Plus,
  Trash2,
  ShoppingBag,
  UserCheck,
  Users,
} from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { gym } from "@/services/gymApi";
import { useNotify, useConfirm } from "@/components/ui/Notification";
import { usePermission } from "@/hooks/usePermission";
import {
  PhoneField,
  ActionButton,
  Btn,
  DataTable,
  Field,
  Modal,
  Pager,
  Pill,
  RowActions,
  SearchBox,
  SelectInput,
  Td,
  TextArea,
  TextInput,
  Toolbar,
  Tr,
  daysFromNow,
  fmtDate,
  inputCls,
  inr,
  toInputDate,
} from "@/components/gym/kit";
import { PhotoUpload } from "@/components/gym/PhotoUpload";
import { useTrainers, usePlans } from "@/components/gym/pickers";
import { ExportImport } from "@/components/gym/ExportImport";
import { PrintIdCardDialog } from "@/components/idcard/PrintIdCardDialog";
import { SellMembershipModal } from "@/components/gym/SellMembershipModal";

const GOALS = [
  "weight_loss",
  "muscle_gain",
  "strength",
  "endurance",
  "flexibility",
  "general_fitness",
  "rehab",
  "sports",
];
const SOURCES = [
  "walk_in",
  "referral",
  "instagram",
  "facebook",
  "google",
  "website",
  "whatsapp",
  "poster",
  "corporate",
  "other",
];
const CONDITIONS = [
  "Diabetes",
  "Hypertension",
  "Heart condition",
  "Asthma",
  "Thyroid",
  "PCOS",
  "Back pain",
  "Knee issue",
  "Epilepsy",
];
const TABS = ["Basic", "Health (PAR-Q)", "Fitness & Source", "Emergency & ID"];

const get = (o: any, path: string) =>
  path.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
const set = (o: any, path: string, v: any) => {
  const keys = path.split(".");
  const next = { ...o };
  let cur = next;
  keys.slice(0, -1).forEach((k) => {
    cur[k] = { ...(cur[k] || {}) };
    cur = cur[k];
  });
  cur[keys[keys.length - 1]] = v;
  return next;
};
const EMPTY = {
  photo: "",
  name: "",
  phone: "",
  altPhone: "",
  email: "",
  password: "",
  gender: "",
  dob: "",
  anniversary: "",
  occupation: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  health: {
    bloodGroup: "",
    conditions: [] as string[],
    injuries: "",
    allergies: "",
    medications: "",
    pregnant: false,
    doctorClearance: false,
  },
  fitness: {
    goal: "",
    level: "",
    heightCm: "",
    startWeightKg: "",
    targetWeightKg: "",
    preferredSlot: "",
  },
  source: "walk_in",
  trainerId: "",
  referrerCode: "",
  emergencyContact: { name: "", phone: "", relation: "" },
  idProof: { type: "", number: "" },
  notes: "",
  acceptDeclaration: false,
};

export default function MembersPage() {
  const navigate = useNavigate();
  const notify = useNotify();
  const { confirm } = useConfirm();
  const qc = useQueryClient();
  const { can } = usePermission();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [fl, setFl] = useState<Record<string, string>>({});
  const plans = usePlans(false);
  const salePlans = usePlans(true);
  const [planId, setPlanId] = useState("");
  const [payNow, setPayNow] = useState("");
  const [payMethod, setPayMethod] = useState("cash");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<any>(null); // "new" | member
  const [form, setForm] = useState<any>(EMPTY);
  const [tab, setTab] = useState(0);
  const [saving, setSaving] = useState(false);
  const [sell, setSell] = useState<any>(null);
  const { modules } = useAuth();
  const [faceFor, setFaceFor] = useState<any>(null);
  const [idPrint, setIdPrint] = useState<any[] | null>(null);
  const trainers = useTrainers();

  const params = useMemo(
    () => ({ page, limit: 25, search, status, ...fl }),
    [page, search, status, fl],
  );
  const { data, isLoading } = useQuery({
    queryKey: ["members", params],
    queryFn: () => gym.members.list(params),
  });
  const members: any[] = data?.data || [];

  const expiringSoon = members.filter(
    (m) =>
      m.currentMembership?.status === "active" &&
      daysFromNow(m.currentMembership.endDate) <= 7,
  ).length;
  const withDues = members.filter(
    (m) => (m.currentMembership?.due || 0) > 0,
  ).length;
  const lapsed = members.filter(
    (m) => !m.currentMembership || m.currentMembership.status === "expired",
  ).length;

  const openNew = () => {
    setForm(EMPTY);
    setPlanId("");
    setPayNow("");
    setPayMethod("cash");
    setTab(0);
    setEditing("new");
  };
  const openEdit = (m: any) => {
    const f = JSON.parse(
      JSON.stringify({
        ...EMPTY,
        ...m,
        health: { ...EMPTY.health, ...m.health },
        fitness: { ...EMPTY.fitness, ...m.fitness },
        emergencyContact: { ...EMPTY.emergencyContact, ...m.emergencyContact },
        idProof: { ...EMPTY.idProof, ...m.idProof },
      }),
    );
    f.dob = toInputDate(m.dob);
    f.anniversary = toInputDate(m.anniversary);
    setForm(f);
    setTab(0);
    setEditing(m);
  };
  const bind = (path: string) => ({
    value: get(form, path) ?? "",
    onChange: (e: any) =>
      setForm((f: any) => set(f, path, e?.target ? e.target.value : e)),
  });

  const plan = salePlans.find((p: any) => p._id === planId);
  const planTotal = plan
    ? Math.round(
        (plan.price +
          (plan.priceIncludesGst
            ? 0
            : (plan.price * (plan.gstPercent || 0)) / 100)) *
          100,
      ) / 100
    : 0;
  const months = (d: number) =>
    d >= 30
      ? `${Math.round(d / 30)} month${Math.round(d / 30) > 1 ? "s" : ""}`
      : `${d} days`;
  const tabs = editing === "new" ? [...TABS, "Membership plan"] : TABS;

  const save = async () => {
    const isNew = editing === "new";
    const missing = [
      !form.name.trim() && "Name",
      !form.phone.trim() && "Mobile",
      !form.email.trim() && "Email",
      !form.gender && "Gender",
      !form.dob && "Date of birth",
      !form.photo && "Photo (used for face entry)",
      isNew &&
        !PASSWORD_RULES.every((r) => r.test(form.password)) &&
        "A valid password",
    ].filter(Boolean);
    if (missing.length) {
      setTab(0);
      return notify.error("Required", missing.join(", "));
    }
    const body = JSON.parse(JSON.stringify(form));
    if (!isNew) delete body.password;
    for (const k of ["heightCm", "startWeightKg", "targetWeightKg"])
      body.fitness[k] =
        body.fitness[k] === "" ? undefined : Number(body.fitness[k]);
    if (!body.dob) delete body.dob;
    if (!body.anniversary) delete body.anniversary;
    if (!body.trainerId || editing !== "new") delete body.trainerId; // trainer is picked only when adding; change later from Trainers
    if (!body.idProof.type) delete body.idProof;
    try {
      setSaving(true);
      if (editing === "new") {
        const created: any = await gym.members.create(body);
        if (created?.faceWarning) notify.error("Face", created.faceWarning);
        if (created?.loginError)
          notify.error("Portal login not created", created.loginError);
        if (planId) {
          try {
            const memberId = created?.data?._id;
            const pay = payNow === "" ? planTotal : Number(payNow);
            await gym.memberships.create({
              memberId,
              planId,
              payNow: pay,
              method: payMethod,
              idempotencyKey: `${memberId}-${planId}-${Date.now()}`,
            });
          } catch (e: any) {
            notify.error("Member added, but the plan was not sold", e.message);
          }
        }
      } else {
        const r: any = await gym.members.update(editing._id, body);
        if (r?.faceWarning) notify.error("Face", r.faceWarning);
      }
      notify.success(
        editing === "new" ? "Member added" : "Member updated",
        form.name,
      );
      qc.invalidateQueries({ queryKey: ["memberships"] });
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["members"] });
    } catch (e: any) {
      notify.error("Save failed", e.message);
    } finally {
      setSaving(false);
    }
  };

  const removeMember = async (m: any) => {
    if (
      !(await confirm({
        title: `Delete ${m.name}?`,
        message: "Members with invoices or plans are marked inactive instead.",
        confirmText: "Delete",
        tone: "danger",
      }))
    )
      return;
    try {
      const r: any = await gym.members.remove(m._id);
      notify.success(
        r.deactivated ? "Marked inactive (has history)" : "Member deleted",
        m.name,
      );
      qc.invalidateQueries({ queryKey: ["members"] });
    } catch (e: any) {
      notify.error("Delete failed", e.message);
    }
  };

  const toggleCondition = (c: string) =>
    setForm((f: any) => {
      const cur: string[] = f.health.conditions || [];
      return set(
        f,
        "health.conditions",
        cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c],
      );
    });

  return (
    <AppLayout title="Members">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="font-display font-bold text-2xl text-black">Members</h1>
        <div className="flex flex-wrap items-center gap-2">
          <ExportImport
            name="members"
            fetchRows={() =>
              fetchAllPages((pg) => gym.members.list({ ...params, ...pg }))
            }
            cols={[
              { header: "Member ID", value: (m: any) => m.memberCode },
              { header: "Name", value: (m: any) => m.name },
              { header: "Phone", value: (m: any) => m.phone },
              { header: "Email", value: (m: any) => m.email },
              { header: "Gender", value: (m: any) => m.gender },
              { header: "DOB", value: (m: any) => toInputDate(m.dob) },
              { header: "Goal", value: (m: any) => m.fitness?.goal },
              { header: "Source", value: (m: any) => m.source },
              {
                header: "Plan",
                value: (m: any) => m.currentMembership?.planName,
              },
              {
                header: "Plan status",
                value: (m: any) => m.currentMembership?.status,
              },
              {
                header: "Valid till",
                value: (m: any) => toInputDate(m.currentMembership?.endDate),
              },
              {
                header: "Dues",
                value: (m: any) => m.currentMembership?.due || 0,
              },
              { header: "Status", value: (m: any) => m.status },
            ]}
            importTemplate={{
              headers: [
                "Name",
                "Phone",
                "Email",
                "Gender",
                "DOB",
                "City",
                "Goal",
                "Source",
              ],
              example: [
                "Rahul Sharma",
                "9876543210",
                "rahul@example.com",
                "male",
                "1995-04-21",
                "Patna",
                "weight_loss",
                "walk_in",
              ],
            }}
            onImportRow={(r) => {
              const name = String(r.Name || "").trim();
              const phone = String(r.Phone || "").trim();
              if (!name || !phone)
                throw new Error("Name and Phone are required");
              return gym.members.create({
                name,
                phone,
                email: r.Email || undefined,
                gender: String(r.Gender || "male").toLowerCase(),
                dob: r.DOB ? new Date(r.DOB).toISOString() : undefined,
                city: r.City || undefined,
                fitness: { goal: r.Goal || undefined },
                source: r.Source || "walk_in",
              });
            }}
            onImported={() => qc.invalidateQueries({ queryKey: ["members"] })}
            add={
              can("Members", "create")
                ? { label: "Add member", onClick: openNew }
                : undefined
            }
          />
        </div>
      </div>

      <p className="text-xs font-bold text-muted-foreground mb-3">
        {data?.total ?? members.length} members
        {expiringSoon ? ` · ${expiringSoon} expiring this week` : ""}
        {withDues ? ` · ${withDues} with dues` : ""}
        {lapsed ? ` · ${lapsed} without active plan` : ""}
      </p>
      <Toolbar>
        <SearchBox
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Name, phone or member ID…"
        />
        {(
          [
            [
              "planStatus",
              "Plan status",
              ["active", "expiring", "expired", "dues", "none"],
            ],
          ] as [string, string, string[]][]
        ).map(([k, label, opts]) => (
          <select
            key={k}
            className={inputCls + " sm:w-40 font-bold"}
            value={k === "status" ? status : fl[k] || ""}
            onChange={(e) => {
              if (k === "status") setStatus(e.target.value);
              else setFl((f) => ({ ...f, [k]: e.target.value }));
              setPage(1);
            }}
          >
            <option value="">{label}: all</option>
            {opts.map((o) => (
              <option key={o} value={o}>
                {o.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        ))}
        <select
          className={inputCls + " sm:w-40 font-bold"}
          value={fl.plan || ""}
          onChange={(e) => {
            setFl((f) => ({ ...f, plan: e.target.value }));
            setPage(1);
          }}
        >
          <option value="">Plan: all</option>
          {plans.map((pl: any) => (
            <option key={pl._id} value={pl.name}>
              {pl.name}
            </option>
          ))}
        </select>
      </Toolbar>

      {/* Mobile cards */}
      <div className="grid grid-cols-1 gap-3 sm:hidden">
        {!isLoading && members.length === 0 && (
          <div className="border-2 border-black bg-white p-12 flex flex-col items-center">
            <Users className="w-12 h-12 text-muted-foreground/30 mb-3" />
            <p className="font-bold">No members found</p>
          </div>
        )}
        {members.map((m) => {
          const c = m.currentMembership;
          const left = c ? daysFromNow(c.endDate) : null;
          return (
            <div
              key={m._id}
              className="border-2 border-black bg-white p-4 active:bg-[#024BAB]/5"
              onClick={() => navigate(`/members/${m._id}`)}
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 border-2 border-black shrink-0 overflow-hidden bg-[#024BAB] flex items-center justify-center text-sm font-bold text-white rounded-full">
                  {m.photo ? (
                    <img
                      src={m.photo}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    m.name[0]?.toUpperCase()
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-black truncate">{m.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {m.memberCode}
                  </p>
                </div>
                <Pill value={m.status} />
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mb-3">
                <div className="truncate">
                  <span className="text-muted-foreground">Plan: </span>
                  <span className="font-bold">{c?.planName || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Phone: </span>
                  <span className="font-bold">{m.phone}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div className="bg-[#F8FAFF] border border-black/10 px-3 py-2">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">
                    Valid till
                  </p>
                  <p
                    className={
                      "text-sm font-bold " +
                      (left == null
                        ? "text-muted-foreground"
                        : left < 0
                          ? "text-red-600"
                          : left <= 7
                            ? "text-[#FA731C]"
                            : "text-[#00C48C]")
                    }
                  >
                    {c
                      ? `${fmtDate(c.endDate)} · ${left! < 0 ? `${-left!}d ago` : `${left}d`}`
                      : "—"}
                  </p>
                </div>
                <div className="bg-[#F8FAFF] border border-black/10 px-3 py-2">
                  <p className="text-[10px] font-bold uppercase text-muted-foreground">
                    Dues
                  </p>
                  <p
                    className={
                      "text-sm font-bold " +
                      (c?.due > 0 ? "text-[#EF4444]" : "text-muted-foreground")
                    }
                  >
                    {c?.due > 0 ? inr(c.due) : "—"}
                  </p>
                </div>
              </div>
              <div
                className="flex items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  onClick={() => navigate(`/members/${m._id}`)}
                  className="flex-1 flex items-center justify-center gap-1.5 border-2 border-black py-2 text-xs font-bold bg-white"
                >
                  <Eye className="w-3.5 h-3.5" /> View
                </button>
                {can("Memberships", "create") && (
                  <button
                    onClick={() => setSell(m)}
                    className="flex-1 flex items-center justify-center gap-1.5 border-2 border-black py-2 text-xs font-bold bg-[#024BAB] text-white"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />{" "}
                    {c ? "Renew" : "Sell"}
                  </button>
                )}
                <button
                  onClick={() => setIdPrint([m])}
                  className="p-2 border-2 border-black bg-white"
                  title="Print ID card"
                >
                  <IdCard className="w-3.5 h-3.5 text-[#024BAB]" />
                </button>
                {can("Members", "delete") && (
                  <button
                    onClick={() => removeMember(m)}
                    className="p-2 border-2 border-black bg-white"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-600" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="hidden sm:block">
        <DataTable
          head={[
            "Member ID",
            "Member",
            "Contact",
            "Plan",
            "Plan status",
            "Valid till",
            "Status",
            "Actions",
          ]}
          loading={isLoading}
          empty={members.length === 0}
        >
          {members.map((m, i) => {
            const c = m.currentMembership;
            const left = c ? daysFromNow(c.endDate) : null;
            return (
              <Tr
                key={m._id}
                i={i}
                onClick={() => navigate(`/members/${m._id}`)}
              >
                <Td className="text-xs font-bold whitespace-nowrap">
                  {m.memberCode}
                </Td>
                <Td>
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 border border-black bg-[#024BAB] text-white flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden rounded-full">
                      {m.photo ? (
                        <img
                          src={m.photo}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        m.name[0]?.toUpperCase()
                      )}
                    </div>
                    <p className="font-bold truncate">{m.name}</p>
                  </div>
                </Td>
                <Td>
                  <p className="font-medium">{m.phone}</p>
                  <p className="text-xs text-black/50">{m.email}</p>
                </Td>
                <Td className="font-medium">
                  {c ? (
                    c.planName
                  ) : (
                    <span className="text-black/30">No plan</span>
                  )}
                </Td>
                <Td>{c ? <Pill value={c.status} /> : "—"}</Td>
                <Td className="text-xs">
                  {c ? (
                    <div>
                      <p className="font-medium">{fmtDate(c.endDate)}</p>
                      <p
                        className={
                          left! < 0
                            ? "font-bold text-red-600"
                            : left! <= 7
                              ? "font-bold text-[#FA731C]"
                              : "text-black/50"
                        }
                      >
                        {left! < 0 ? `${-left!}d ago` : `${left}d left`}
                      </p>
                    </div>
                  ) : (
                    "—"
                  )}
                </Td>
                <Td>
                  <Pill value={m.status} />
                </Td>
                <Td>
                  <RowActions>
                    <ActionButton
                      label="Open profile"
                      icon={Eye}
                      to={`/members/${m._id}`}
                    />
                    <ActionButton
                      label="Print ID card"
                      icon={IdCard}
                      onClick={() => setIdPrint([m])}
                    />
                    {moduleOn(modules, "memberAttendance") &&
                      can("Members", "update") && (
                        <ActionButton
                          label="Register face (gate entry)"
                          icon={ScanFace}
                          onClick={() => setFaceFor(m)}
                        />
                      )}
                    {can("Members", "update") && (
                      <ActionButton
                        label="Edit"
                        icon={Pencil}
                        onClick={() => openEdit(m)}
                      />
                    )}
                    {can("Members", "delete") && (
                      <ActionButton
                        label="Delete"
                        icon={Trash2}
                        tone="danger"
                        onClick={() => removeMember(m)}
                      />
                    )}
                  </RowActions>
                </Td>
              </Tr>
            );
          })}
        </DataTable>
      </div>
      <Pager page={page} pages={data?.pages || 1} onPage={setPage} />

      {faceFor && (
        <FaceCapture
          title={`Register face: ${faceFor.name}`}
          onDone={async (photo) => {
            const m = faceFor;
            setFaceFor(null);
            if (!photo) return;
            try {
              await gym.attendance.enroll("member", { id: m._id }, photo);
              notify.success("Face registered");
            } catch (e: any) {
              notify.error("Failed", e.message);
            }
          }}
        />
      )}

      {idPrint && (
        <PrintIdCardDialog
          employees={idPrint}
          onClose={() => setIdPrint(null)}
        />
      )}

      <SellMembershipModal
        open={!!sell}
        member={sell}
        onClose={() => setSell(null)}
        mode="sell"
      />

      <Modal
        open={!!editing}
        wide
        title={editing === "new" ? "Add member" : `Edit ${editing?.name || ""}`}
        subtitle={
          editing !== "new"
            ? editing?.memberCode
            : "A member code is generated automatically"
        }
        onClose={() => setEditing(null)}
        tabs={tabs}
        tab={tab}
        onTab={setTab}
        footer={
          <>
            {tab > 0 && (
              <Btn light onClick={() => setTab(tab - 1)}>
                Previous
              </Btn>
            )}
            <Btn light onClick={() => setEditing(null)}>
              Cancel
            </Btn>
            {tab < tabs.length - 1 ? (
              <Btn onClick={() => setTab(tab + 1)}>Next</Btn>
            ) : (
              <Btn busy={saving} onClick={save}>
                Save member
              </Btn>
            )}
          </>
        }
      >
        {tab === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-3">
              <PhotoUpload
                value={form.photo || ""}
                name={form.name || ""}
                onChange={(url) => setForm((f: any) => ({ ...f, photo: url }))}
                hint="Required. A clear face photo: it is also used to register the face for gate entry."
              />
            </div>
            <TextInput label="Full name" required {...bind("name")} />
            <PhoneField label="Mobile" required {...bind("phone")} />
            <PhoneField label="Alternate mobile" {...bind("altPhone")} />
            <TextInput
              label="Email (login ID)"
              type="email"
              required
              {...bind("email")}
            />
            {editing === "new" && (
              <div>
                <TextInput
                  label="Password (app login)"
                  required
                  autoComplete="off"
                  {...bind("password")}
                />
                {form.password && (
                  <PasswordChecklist password={form.password} />
                )}
              </div>
            )}
            <SelectInput
              label="Gender"
              required
              placeholder="Select"
              options={["male", "female", "other"]}
              {...bind("gender")}
            />
            <TextInput
              label="Date of birth"
              type="date"
              required
              {...bind("dob")}
            />
            <TextInput
              label="Marriage anniversary"
              type="date"
              {...bind("anniversary")}
            />
            <TextInput label="Occupation" {...bind("occupation")} />
            <TextArea
              className="sm:col-span-2"
              label="Address"
              {...bind("address")}
            />
            <TextInput label="Pincode" {...bind("pincode")} />
            <TextInput label="City" {...bind("city")} />
            <TextInput label="State" {...bind("state")} />
          </div>
        )}
        {tab === 1 && (
          <div className="space-y-4">
            <p className="text-xs font-bold text-black/60 border-2 border-black bg-[#FA731C]/10 p-2">
              Health screen before the first workout — trainers see this on the
              member profile.
            </p>
            <Field label="Medical conditions">
              <div className="flex flex-wrap gap-2">
                {CONDITIONS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => toggleCondition(c)}
                    className={`nb-badge ${form.health.conditions.includes(c) ? "nb-tag-red" : "nb-tag-white"}`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <SelectInput
                label="Blood group"
                placeholder="Unknown"
                options={["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]}
                {...bind("health.bloodGroup")}
              />
              <TextInput label="Allergies" {...bind("health.allergies")} />
              <TextInput label="Medications" {...bind("health.medications")} />
              <TextInput
                label="Past injuries / surgeries"
                {...bind("health.injuries")}
              />
            </div>
            <div className="flex flex-wrap gap-3">
              {form.gender === "female" && (
                <label className="flex items-center gap-2 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={form.health.pregnant}
                    onChange={(e) =>
                      setForm((f: any) =>
                        set(f, "health.pregnant", e.target.checked),
                      )
                    }
                  />{" "}
                  Pregnant / postnatal
                </label>
              )}
              <label className="flex items-center gap-2 text-sm font-bold">
                <input
                  type="checkbox"
                  checked={form.health.doctorClearance}
                  onChange={(e) =>
                    setForm((f: any) =>
                      set(f, "health.doctorClearance", e.target.checked),
                    )
                  }
                />{" "}
                Has doctor's clearance
              </label>
            </div>
            {editing === "new" && (
              <label className="flex items-start gap-2 text-sm font-bold border-2 border-black p-3">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={form.acceptDeclaration}
                  onChange={(e) =>
                    setForm((f: any) => ({
                      ...f,
                      acceptDeclaration: e.target.checked,
                    }))
                  }
                />{" "}
                <span className="text-red-500">*</span> Member confirms the
                health details are correct and accepts the gym's liability
                waiver.
              </label>
            )}
          </div>
        )}
        {tab === 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectInput
              label="Primary goal"
              placeholder="—"
              options={GOALS}
              {...bind("fitness.goal")}
            />
            <SelectInput
              label="Experience"
              placeholder="—"
              options={["beginner", "intermediate", "advanced"]}
              {...bind("fitness.level")}
            />
            <TextInput
              label="Height (cm)"
              type="number"
              {...bind("fitness.heightCm")}
            />
            <TextInput
              label="Starting weight (kg)"
              type="number"
              step="0.1"
              {...bind("fitness.startWeightKg")}
            />
            <TextInput
              label="Target weight (kg)"
              type="number"
              step="0.1"
              {...bind("fitness.targetWeightKg")}
            />
            <SelectInput
              label="Preferred slot"
              placeholder="—"
              options={[
                "early_morning",
                "morning",
                "afternoon",
                "evening",
                "night",
              ]}
              {...bind("fitness.preferredSlot")}
            />
            <SelectInput
              label="How did they find us?"
              options={SOURCES}
              {...bind("source")}
            />
            {editing === "new" && (
              <SelectInput
                label="Trainer (optional)"
                placeholder="No trainer"
                options={trainers}
                {...bind("trainerId")}
              />
            )}
            {editing === "new" && (
              <TextInput
                label="Referred by (member code)"
                placeholder="GYM-00042"
                {...bind("referrerCode")}
              />
            )}
            <TextArea
              className="sm:col-span-2"
              label="Notes"
              {...bind("notes")}
            />
          </div>
        )}
        {tab === 3 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextInput
              label="Emergency contact name"
              {...bind("emergencyContact.name")}
            />
            <PhoneField
              label="Emergency contact phone"
              {...bind("emergencyContact.phone")}
            />
            <TextInput
              label="Relation"
              {...bind("emergencyContact.relation")}
            />
            <span />
            <SelectInput
              label="ID proof"
              placeholder="None"
              options={[
                "aadhaar",
                "pan",
                "driving_license",
                "passport",
                "voter_id",
                "other",
              ]}
              {...bind("idProof.type")}
            />
            <TextInput label="ID number" {...bind("idProof.number")} />
          </div>
        )}
        {tab === 4 && editing === "new" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <p className="sm:col-span-2 text-sm text-black/60">
              Pick the plan this member is taking and its duration. Leave it
              empty to add the member now and sell a plan later.
            </p>
            <div className="sm:col-span-2">
              <SelectInput
                label="Membership plan"
                placeholder="No plan yet"
                options={salePlans.map((p: any) => ({
                  value: p._id,
                  label: `${p.name} — ${months(p.durationDays)} · ₹${p.price}`,
                }))}
                value={planId}
                onChange={(e: any) => {
                  setPlanId(e?.target ? e.target.value : e);
                  setPayNow("");
                }}
              />
            </div>
            {plan && (
              <>
                <div className="sm:col-span-2 border-2 border-black bg-[#EFF6FF] p-3 text-sm">
                  <p className="flex justify-between">
                    <span>Duration</span>
                    <b>
                      {plan.durationDays} days ({months(plan.durationDays)})
                    </b>
                  </p>
                  <p className="flex justify-between">
                    <span>Total with GST</span>
                    <b>₹{planTotal}</b>
                  </p>
                  {!!plan.admissionFee && (
                    <p className="text-xs text-black/60 mt-1">
                      Joining fee of ₹{plan.admissionFee} is added automatically
                      for new members.
                    </p>
                  )}
                </div>
                <TextInput
                  label="Collect now (₹)"
                  type="number"
                  placeholder={String(planTotal)}
                  value={payNow}
                  onChange={(e: any) => setPayNow(e.target.value)}
                />
                <SelectInput
                  label="Payment method"
                  options={[
                    "cash",
                    "upi",
                    "card",
                    "online",
                    "bank_transfer",
                    "cheque",
                  ]}
                  value={payMethod}
                  onChange={(e: any) =>
                    setPayMethod(e?.target ? e.target.value : e)
                  }
                />
              </>
            )}
          </div>
        )}
      </Modal>
    </AppLayout>
  );
}
