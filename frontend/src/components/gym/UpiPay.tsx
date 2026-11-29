import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Smartphone } from "lucide-react";

// Pay by UPI straight to the gym: QR for a second phone, upi:// button for this phone. No gateway, so
// the gym marks the invoice paid once the money shows in its bank / UPI app.
export default function UpiPay({
  uri,
  upiId,
  gymName,
}: {
  uri: string;
  upiId?: string | null;
  gymName?: string;
}) {
  const [qr, setQr] = useState("");
  useEffect(() => {
    QRCode.toDataURL(uri, { margin: 1, width: 220 }).then(setQr, () => setQr(""));
  }, [uri]);
  return (
    <div className="space-y-3 text-center">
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
            {" "}· UPI ID <span className="font-mono">{upiId}</span>
          </>
        ) : null}
      </p>
      <a
        href={uri}
        className="nb-btn w-full bg-[#00A070] text-white py-3 font-black uppercase flex items-center justify-center gap-2"
      >
        <Smartphone className="w-4 h-4" /> Pay with UPI app
      </a>
      <p className="text-[11px] font-bold text-black/40">
        After paying, send the payment screenshot to {gymName || "the gym"}.
        It is marked paid once they confirm it.
      </p>
    </div>
  );
}
