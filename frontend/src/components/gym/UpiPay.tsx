import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CheckCircle2, Loader2, Smartphone } from "lucide-react";

// Pay by UPI straight to the gym: QR for a second phone, upi:// button for this phone. After paying the member
// uploads the screenshot (onProof; the UTR is read off it) or types the UTR (onUtr). Either way the payment
// waits until the gym verifies it against their UPI statement.
export default function UpiPay({
  uri,
  upiId,
  gymName,
  onUtr,
  amountDue,
  onProof,
}: {
  amountDue?: number;
  onProof?: (amount: number, file: File, utr: string) => Promise<unknown>;
  uri: string;
  upiId?: string | null;
  gymName?: string;
  onUtr?: (utr: string) => Promise<unknown>;
}) {
  const [qr, setQr] = useState("");
  const [utr, setUtr] = useState("");
  const [amt, setAmt] = useState(amountDue ? String(amountDue) : "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    QRCode.toDataURL(uri, { margin: 1, width: 220 }).then(setQr, () =>
      setQr(""),
    );
  }, [uri]);

  const submit = async () => {
    if (!onUtr && !onProof) return;
    setErr("");
    setBusy(true);
    try {
      if (onProof) await onProof(Number(amt), file!, utr.replace(/\s/g, ""));
      else await onUtr!(utr.replace(/\s/g, ""));
      setDone(true);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <div className="border-2 border-black bg-[#00C48C]/20 p-4 text-center">
        <CheckCircle2 className="w-9 h-9 mx-auto text-[#00A070]" />
        <p className="font-black mt-1">Sent for verification</p>
        <p className="text-xs font-bold">
          The gym checks it against their UPI statement. Your receipt comes on
          WhatsApp once it is verified.
        </p>
      </div>
    );

  return (
    <div className="space-y-3 text-center">
      <p className="text-[10px] font-black uppercase tracking-widest text-black/50">
        Step 1 · Pay
      </p>
      {qr && (
        <img
          src={qr}
          alt="UPI QR code"
          className="mx-auto border-2 border-black w-44 h-44"
        />
      )}
      <p className="text-xs font-bold text-black/60">
        Scan with GPay, PhonePe, Paytm or any UPI app
        {upiId ? (
          <>
            {" "}
            · UPI ID <span className="font-mono">{upiId}</span>
          </>
        ) : null}
      </p>
      <a
        href={uri}
        className="nb-btn w-full bg-[#00A070] text-white py-3 font-black uppercase flex items-center justify-center gap-2"
      >
        <Smartphone className="w-4 h-4" /> Pay with UPI app
      </a>
      {onProof ? (
        <div className="text-left space-y-2 pt-2">
          <p className="text-[10px] font-black uppercase tracking-widest text-black/50 text-center">
            Step 2 · Send proof
          </p>
          <label className="text-xs font-bold block">
            Payment screenshot (the "Payment successful" screen)
            <input
              type="file"
              accept="image/*"
              className="border-2 border-black w-full px-3 py-2 text-sm mt-1"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
          <label className="text-xs font-bold block">
            Amount you paid (₹)
            <input
              type="number"
              className="border-2 border-black w-full px-3 py-2.5 text-sm mt-1"
              value={amt}
              onChange={(e) => setAmt(e.target.value)}
            />
          </label>
          <label className="text-xs font-bold block">
            12-digit UTR (optional, we read it from the screenshot)
            <input
              inputMode="numeric"
              maxLength={14}
              className="border-2 border-black w-full px-3 py-2.5 text-sm font-mono mt-1"
              placeholder="e.g. 412345678901"
              value={utr}
              onChange={(e) => setUtr(e.target.value.replace(/[^\d ]/g, ""))}
            />
          </label>
          {err && <p className="text-xs font-bold text-[#EF4444]">{err}</p>}
          <button
            onClick={submit}
            disabled={
              busy ||
              !file ||
              !(Number(amt) > 0) ||
              ![0, 12].includes(utr.replace(/\s/g, "").length)
            }
            className="nb-btn w-full bg-[#024BAB] text-white py-3 font-black uppercase flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} I have paid
          </button>
        </div>
      ) : onUtr ? (
        <div className="text-left space-y-2 pt-2">
          <p className="text-[10px] font-black uppercase tracking-widest text-black/50 text-center">
            Step 2 · Confirm
          </p>
          <label className="text-xs font-bold block">
            12-digit UTR / UPI reference (shown in your UPI app after paying)
            <input
              inputMode="numeric"
              maxLength={14}
              className="border-2 border-black w-full px-3 py-2.5 text-sm font-mono mt-1"
              placeholder="e.g. 412345678901"
              value={utr}
              onChange={(e) => setUtr(e.target.value.replace(/[^\d ]/g, ""))}
            />
          </label>
          {err && <p className="text-xs font-bold text-[#EF4444]">{err}</p>}
          <button
            onClick={submit}
            disabled={busy || utr.replace(/\s/g, "").length !== 12}
            className="nb-btn w-full bg-[#024BAB] text-white py-3 font-black uppercase flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} I have paid
          </button>
        </div>
      ) : (
        <p className="text-[11px] font-bold text-black/40">
          After paying, send the payment screenshot to {gymName || "the gym"}.
        </p>
      )}
    </div>
  );
}
