import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { request } from "@/services/api";

// "Get paid online": the gym's bank account for Cashfree settlements (backend utils/feeCollect.js).
// Members then pay by UPI / card on the pay link and the money lands here automatically. Hidden until switched on.
const STATUS: Record<string, [string, string]> = {
  ACTIVE: ["Active: members can pay online", "bg-[#00C48C]/20"],
  NOT_STARTED: ["Not set up", "bg-black/5"],
  BANK_VALIDATION_FAILED: [
    "Bank details failed. Check and save again",
    "bg-[#EF4444]/15",
  ],
  BENE_CREATION_FAILED: [
    "Bank details failed. Check and save again",
    "bg-[#EF4444]/15",
  ],
  ACTION_REQUIRED: ["Cashfree needs more details", "bg-[#FA731C]/15"],
};

export default function SettlementPanel({ isOwner }: { isOwner: boolean }) {
  const [s, setS] = useState<any>(null);
  const [f, setF] = useState<any>({ accountType: "BUSINESS" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = () =>
    request<any>("/settings/settlement").then(
      (r) => setS(r.data),
      () => setS(null),
    );
  useEffect(() => {
    load();
  }, []);
  if (!s?.enabled) return null;

  const save = async () => {
    setErr("");
    setBusy(true);
    try {
      const r = await request<any>("/settings/settlement", {
        method: "POST",
        body: JSON.stringify(f),
      });
      setS(r.data);
      setF({ accountType: f.accountType });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const [label, tone] = STATUS[s.status] || [
    "Verifying your bank details (usually within a day)",
    "bg-[#024BAB]/10",
  ];
  const field = (k: string, l: string, ph: string) => (
    <label key={k} className="space-y-1 block">
      <span className="text-xs font-bold">{l}</span>
      <input
        className="border-2 w-full px-3 py-2.5 text-sm"
        placeholder={ph}
        value={f[k] ?? ""}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="sm:col-span-2 border-2 border-black p-3 space-y-3 bg-[#00C48C]/5">
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest">
          Get paid online (automatic)
        </p>
        <p className="text-xs font-bold text-black/60">
          Members pay by UPI, card or netbanking from their pay link. Payments
          are marked paid automatically and the money is sent to your bank
          account. Fill this once.
        </p>
      </div>
      <div
        className={`border-2 border-black px-3 py-2 text-sm font-bold ${tone}`}
      >
        {label}
        {s.bankLast4 && (
          <span className="font-normal">
            {" "}
            · {s.holder} · A/c ••••{s.bankLast4} · {s.ifsc}
          </span>
        )}
        {s.remarks && <p className="text-xs font-normal">{s.remarks}</p>}
      </div>
      {isOwner ? (
        <>
          <div className="grid sm:grid-cols-2 gap-3">
            {field(
              "accountHolder",
              "Account holder name (as in bank)",
              "Gym name or your name",
            )}
            {field("accountNumber", "Bank account number", "123456789012")}
            {field("ifsc", "IFSC", "SBIN0001234")}
            {field("pan", "PAN (business or owner)", "ABCDE1234F")}
            {field("email", "Email", "owner@gym.com")}
            {field("phone", "Mobile", "9876543210")}
            <label className="space-y-1 block">
              <span className="text-xs font-bold">Account type</span>
              <select
                className="border-2 w-full px-3 py-2.5 text-sm bg-white"
                value={f.accountType}
                onChange={(e) => setF({ ...f, accountType: e.target.value })}
              >
                <option value="BUSINESS">Business / firm</option>
                <option value="INDIVIDUAL">Individual (proprietor)</option>
              </select>
            </label>
          </div>
          {err && <p className="text-xs font-bold text-[#EF4444]">{err}</p>}
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="nb-btn bg-[#00A070] text-white px-4 py-2.5 font-black uppercase text-sm flex items-center gap-2 disabled:opacity-60"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {s.bankLast4 ? "Update bank details" : "Save & verify"}
          </button>
        </>
      ) : (
        <p className="text-xs font-bold text-black/50">
          Only the gym owner can change these.
        </p>
      )}
    </div>
  );
}
