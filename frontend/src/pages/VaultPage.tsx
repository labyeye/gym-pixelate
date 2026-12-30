import { useEffect, useRef, useState } from "react";
import { useConfirm } from "@/components/ui/Notification";
import {
  Download,
  FileCheck2,
  FileX2,
  FolderOpen,
  Lock,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { request } from "@/services/api";
import { gym } from "@/services/gymApi";
import {
  Btn,
  Field,
  Modal,
  Panel,
  StatCard,
  fmtDate,
  inputCls,
  titleCase,
} from "@/components/gym/kit";
import { ContentSkeleton } from "@/components/ui/content-skeleton";

const API = import.meta.env.VITE_API_URL;
// the vault is for trainers and staff only
const CATS = [
  "id_proof",
  "govt_id",
  "license",
  "agreement",
  "medical",
  "insurance",
  "other",
];
const kb = (n = 0) =>
  n > 1048576
    ? `${(n / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;

/** Encrypted document vault: nothing is listed or opened until a one-time code (WhatsApp/email) unlocks a 10-minute pass. */
export default function VaultPage() {
  const { confirm } = useConfirm();
  // pass lives in memory only: a refresh locks the vault again
  const [pass, setPass] = useState("");
  const [left, setLeft] = useState(0);
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState("");
  const [docs, setDocs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [cat, setCat] = useState("");
  const [title, setTitle] = useState("");
  const [upCat, setUpCat] = useState("other");
  const [who, setWho] = useState("");
  const [upOpen, setUpOpen] = useState(false);
  const [person, setPerson] = useState("");
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const H = { "X-Vault-Pass": pass };
  const lock = (m = "") => {
    setPass("");
    setDocs([]);
    setOtp("");
    setMsg(m);
  };
  const call = async <T,>(fn: () => Promise<T>) => {
    try {
      return await fn();
    } catch (e: any) {
      if (e?.status === 423) lock("Vault locked again. Request a new code.");
      else setMsg(e?.message || "Something went wrong");
      return undefined;
    }
  };

  useEffect(() => {
    if (!pass) return;
    const end = Date.now() + 600000;
    const t = setInterval(() => {
      const s = Math.round((end - Date.now()) / 1000);
      if (s <= 0) lock("Vault locked after 10 minutes.");
      else setLeft(s);
    }, 1000);
    return () => clearInterval(t);
  }, [pass]);

  const load = async (p = pass, c = cat) => {
    const r = await call(() =>
      request<any>(`/vault${c ? `?category=${c}` : ""}`, {
        headers: { "X-Vault-Pass": p },
      }),
    );
    if (r) setDocs(r.data);
    setLoading(false);
  };
  useEffect(() => {
    if (pass) load();
  }, [pass, cat]); // eslint-disable-line

  useEffect(() => {
    if (!pass) return;
    gym.users
      .list()
      .then((u: any) =>
        setUsers(
          (u?.data || []).filter(
            (x: any) => x.role !== "gym_owner" && x.role !== "member",
          ),
        ),
      )
      .catch(() => {});
  }, [pass]);

  const sendCode = async () => {
    setBusy(true);
    setMsg("");
    const r = await call(() => request<any>("/vault/otp", { method: "POST" }));
    if (r) setSent(r.via);
    setBusy(false);
  };
  const unlock = async () => {
    setBusy(true);
    setMsg("");
    const r = await call(() =>
      request<any>("/vault/unlock", {
        method: "POST",
        body: JSON.stringify({ otp }),
      }),
    );
    if (r) {
      setPass(r.pass);
      setLeft(600);
      setOtp("");
    }
    setBusy(false);
  };
  const add = async () => {
    const f = fileRef.current?.files?.[0];
    if (!f) return setMsg("Choose a file first");
    const fd = new FormData();
    if (!who) return setMsg("Choose the trainer / staff member");
    fd.append("userId", who);
    fd.append("file", f);
    fd.append("title", title || f.name);
    fd.append("category", upCat);
    setBusy(true);
    setMsg("");
    const r = await call(() =>
      request<any>("/vault", { method: "POST", body: fd, headers: H }),
    );
    if (r) {
      setTitle("");
      setWho("");
      setUpOpen(false);
      if (fileRef.current) fileRef.current.value = "";
      load();
    }
    setBusy(false);
  };
  const view = async (d: any) => {
    // fetch with the pass header, then open the decrypted bytes as a blob (never a plain URL)
    const res = await fetch(`${API}/vault/${d._id}/file`, {
      credentials: "include",
      headers: {
        ...H,
        Authorization: `Bearer ${sessionStorage.getItem("_aft") || ""}`,
        "X-Requested-With": "XMLHttpRequest",
      },
    });
    if (res.status === 423)
      return lock("Vault locked again. Request a new code.");
    if (!res.ok) return setMsg("Could not open this file");
    const url = URL.createObjectURL(await res.blob());
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const del = async (d: any) => {
    if (
      !(await confirm({
        title: `Delete "${d.title}"?`,
        message: "This cannot be undone.",
        confirmText: "Delete",
        tone: "danger",
      }))
    )
      return;
    await call(() =>
      request<any>(`/vault/${d._id}`, { method: "DELETE", headers: H }),
    );
    load();
  };

  if (!pass)
    return (
      <AppLayout title="Document Vault">
        <div className="max-w-md mx-auto mt-10">
          <Panel title="Vault is locked" right={<Lock className="w-4 h-4" />}>
            <p className="text-sm text-black/60 mb-4">
              Documents are stored encrypted. Get a one-time code on your
              verified WhatsApp number (or email) to open the vault for 10
              minutes.
            </p>
            {!sent ? (
              <Btn onClick={sendCode} disabled={busy}>
                {busy ? "Sending…" : "Send code"}
              </Btn>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-bold text-black/60">
                  Code sent by {sent}. Valid 10 minutes.
                </p>
                <input
                  className={
                    inputCls + " tracking-[0.5em] text-center font-black"
                  }
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••••"
                />
                <div className="flex gap-2">
                  <Btn onClick={unlock} disabled={busy || otp.length !== 6}>
                    Unlock
                  </Btn>
                  <button
                    className="text-xs font-black uppercase underline"
                    onClick={sendCode}
                    disabled={busy}
                  >
                    Resend
                  </button>
                </div>
              </div>
            )}
            {msg && (
              <p className="text-xs font-bold text-red-600 mt-3">{msg}</p>
            )}
          </Panel>
        </div>
      </AppLayout>
    );

  const shown = docs.filter(
    (d) =>
      d.userId &&
      (!person || d.userId._id === person) &&
      (!search || d.title.toLowerCase().includes(search.toLowerCase())),
  );
  const withDocs = new Set(docs.filter((d) => d.userId).map((d) => d.userId._id));

  return (
    <AppLayout title="Document Vault">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-bold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#00C48C]" /> Unlocked ·{" "}
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left
        </p>
        <button
          className="text-xs font-black uppercase underline"
          onClick={() => lock()}
        >
          Lock now
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-5 max-w-xl">
        <StatCard
          label="Have documents"
          value={withDocs.size}
          icon={FileCheck2}
          color="#00C48C"
        />
        <StatCard
          label="Missing documents"
          value={Math.max(0, users.length - withDocs.size)}
          icon={FileX2}
          color="#EF4444"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap gap-2">
          <select
            className={inputCls + " font-bold !w-auto"}
            value={person}
            onChange={(e) => setPerson(e.target.value)}
          >
            <option value="">All trainers &amp; staff</option>
            {users.map((u) => (
              <option key={u._id} value={u._id}>
                {u.name} ({titleCase(u.role)})
              </option>
            ))}
          </select>
          <select
            className={inputCls + " font-bold !w-auto"}
            value={cat}
            onChange={(e) => setCat(e.target.value)}
          >
            <option value="">All types</option>
            {CATS.map((c) => (
              <option key={c} value={c}>
                {titleCase(c)}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2 border-2 border-black bg-white px-3 py-2">
            <Search className="w-4 h-4 shrink-0 text-black/50" />
            <input
              className="bg-transparent text-sm outline-none font-medium"
              placeholder="Search by name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <Btn onClick={() => setUpOpen(true)}>
          <Upload className="w-4 h-4" /> Upload document
        </Btn>
      </div>

      {loading ? (
        <ContentSkeleton className="border-2 bg-white" />
      ) : shown.length === 0 ? (
        <div className="border-2 bg-white p-12 flex flex-col items-center">
          <FolderOpen className="w-12 h-12 text-black/20 mb-3" />
          <p className="font-bold">No documents found</p>
          <p className="text-sm text-black/50 mt-1">
            Upload documents for your trainers and staff
          </p>
        </div>
      ) : (
        <div className="border-2 bg-white overflow-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b-2 border-black bg-[#024BAB]/5 text-left text-xs uppercase tracking-wider">
                {["Document", "Type", "Person", "Size", "Uploaded", ""].map(
                  (h) => (
                    <th key={h} className="px-4 py-3 font-bold">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {shown.map((d) => (
                <tr
                  key={d._id}
                  className="border-b border-black/10 hover:bg-[#024BAB]/5"
                >
                  <td className="px-4 py-3 font-semibold">{d.title}</td>
                  <td className="px-4 py-3">
                    <span className="border-2 border-[#024BAB] text-[#024BAB] text-[10px] font-bold px-2 py-0.5">
                      {titleCase(d.category)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium">
                    {d.userId.name}
                    <p className="text-[10px] text-black/50">
                      {titleCase(d.userId.role)}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-black/60">
                    {kb(d.size)}
                  </td>
                  <td className="px-4 py-3 text-xs text-black/60">
                    {fmtDate(d.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => view(d)}
                        className="flex items-center gap-1 text-xs font-bold border-2 border-black px-2 py-1 hover:bg-[#024BAB] hover:text-white"
                      >
                        <Download className="w-3 h-3" /> Open
                      </button>
                      <button
                        title="Delete"
                        onClick={() => del(d)}
                        className="border-2 border-red-500 text-red-500 px-2 py-1 hover:bg-red-500 hover:text-white"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {msg && <p className="text-xs font-bold text-red-600 mt-2">{msg}</p>}

      <Modal
        open={upOpen}
        title="Upload document"
        onClose={() => setUpOpen(false)}
        footer={
          <Btn onClick={add} disabled={busy}>
            <Upload className="w-4 h-4" /> {busy ? "Encrypting…" : "Upload"}
          </Btn>
        }
      >
        <div className="space-y-3">
          <Field label="Trainer / staff member" required>
            <select
              className={inputCls + " font-bold"}
              value={who}
              onChange={(e) => setWho(e.target.value)}
            >
              <option value="">Select...</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({titleCase(u.role)})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Document type" required>
            <select
              className={inputCls + " font-bold"}
              value={upCat}
              onChange={(e) => setUpCat(e.target.value)}
            >
              {CATS.map((c) => (
                <option key={c} value={c}>
                  {titleCase(c)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Title">
            <input
              className={inputCls}
              placeholder="e.g. Aadhaar card"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field
            label="File"
            required
            hint="PDF, JPG, PNG or WebP, up to 10 MB. Encrypted before it is saved."
          >
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              className={inputCls}
            />
          </Field>
        </div>
      </Modal>
    </AppLayout>
  );
}
