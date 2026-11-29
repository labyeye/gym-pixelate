import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CheckCircle2, Dumbbell, Loader2, XCircle } from "lucide-react";
import { request } from "@/services/api";
import { fmtDate, inr } from "@/components/gym/kit";
import UpiPay from "@/components/gym/UpiPay";
import { payWithCashfree } from "@/lib/cashfree";

// Public page behind the WhatsApp payment link: no login, the token in the URL is the credential.
const post = (t: string, p: string) =>
  request<any>(`/pay/${encodeURIComponent(t)}${p}`, { method: "POST" });
const get = (t: string, p = "") =>
  request<any>(`/pay/${encodeURIComponent(t)}${p}`);
export default function PayPage() {
  const { token = "" } = useParams();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const [paying, setPaying] = useState(false);
  // Online (Cashfree): checkout modal, then the server checks with Cashfree and books it.
  const payOnline = async () => {
    setErr("");
    setPaying(true);
    try {
      const o = (await post(token, "/online")).data;
      if ((await payWithCashfree(o)) === "cancelled") return;
      const v = (await post(token, "/online/verify")).data;
      if (v.status === "pending")
        setErr(
          "Payment is processing. This page updates once your bank confirms it.",
        );
      await load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setPaying(false);
    }
  };
  const load = () =>
    get(token)
      .then((r) => setD(r.data))
      .catch((e) => setErr(e.message));
  useEffect(() => {
    load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [token]);

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-background flex items-center justify-center p-5">
      <div className="w-full max-w-sm border-2 border-black bg-white nb-shadow p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 bg-[#024BAB] border-2 border-black flex items-center justify-center">
            <Dumbbell className="w-5 h-5 text-white" />
          </div>
          <span className="font-display font-bold text-xl">
            {d?.gymName || "NestGym"}
          </span>
        </div>
        {children}
      </div>
    </div>
  );

  if (!d && !err)
    return shell(
      <div className="flex justify-center py-8">
        <Loader2 className="w-7 h-7 animate-spin text-[#024BAB]" />
      </div>,
    );
  if (!d)
    return shell(
      <div className="text-center">
        <XCircle className="w-10 h-10 mx-auto text-[#EF4444]" />
        <p className="font-black mt-2">{err}</p>
      </div>,
    );

  const settled = d.status === "paid" || d.status === "settled";
  return shell(
    <>
      <p className="text-[10px] font-black uppercase tracking-widest text-black/50">
        Fee payment
      </p>
      <p className="font-black text-lg">{d.memberName}</p>
      <p className="text-xs font-bold text-black/50 mb-4">
        Invoice {d.invoiceNumber}
        {d.description ? ` · ${d.description}` : ""}
      </p>

      {settled ? (
        <div className="border-2 border-black bg-[#00C48C]/20 p-4 text-center">
          <CheckCircle2 className="w-9 h-9 mx-auto text-[#00A070]" />
          <p className="font-black mt-1">
            {d.status === "settled" ? "Nothing is due" : "Payment received"}
          </p>
          <p className="text-xs font-bold">
            {d.paidAt ? `Paid on ${fmtDate(d.paidAt)}. ` : ""}Thank you!
          </p>
        </div>
      ) : d.status === "expired" ? (
        <div className="border-2 border-black bg-[#EF4444]/10 p-4 text-center">
          <p className="font-black">This payment link has expired</p>
          <p className="text-xs font-bold">
            Please ask {d.gymName} for a new one.
          </p>
        </div>
      ) : (
        <>
          <div className="border-2 border-black bg-[#024BAB]/5 p-4 mb-4">
            <p className="text-[10px] font-black uppercase tracking-widest">
              Amount due
            </p>
            <p className="text-3xl font-black">{inr(d.amount, 2)}</p>
            <p className="text-xs font-bold text-black/50">
              Link valid till {fmtDate(d.expiresAt)}
            </p>
          </div>
          {d.online && (
            <div className="mb-5 space-y-2">
              <button
                onClick={payOnline}
                disabled={paying}
                className="nb-btn w-full bg-[#024BAB] text-white py-3 font-black uppercase flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {paying && <Loader2 className="w-4 h-4 animate-spin" />}
                Pay {inr(d.pay?.total ?? d.amount, 2)} online
              </button>
              <p className="text-[11px] font-bold text-black/40 text-center">
                {d.pay?.fee > 0
                  ? `Fee ${inr(d.amount, 2)} + convenience fee ${inr(d.pay.fee, 2)}. `
                  : ""}
                UPI · cards · netbanking. Marked paid instantly.
              </p>
              {err && (
                <p className="text-xs font-bold text-[#EF4444] text-center">
                  {err}
                </p>
              )}
              {d.upiUri && (
                <p className="text-[10px] font-black uppercase tracking-widest text-black/40 text-center pt-3">
                  or pay to the gym's UPI ID
                </p>
              )}
            </div>
          )}
          {d.upiUri ? (
            <UpiPay
              uri={d.upiUri}
              upiId={d.upiId}
              gymName={d.gymName}
              onUtr={(utr) =>
                request<any>(`/pay/${encodeURIComponent(token)}/utr`, {
                  method: "POST",
                  body: JSON.stringify({ utr }),
                })
              }
            />
          ) : d.online ? null : (
            <p className="text-sm font-bold text-center">
              Please pay at the {d.gymName} front desk.
            </p>
          )}
        </>
      )}
    </>,
  );
}
