// Member online payments: just the gym's UPI ID. Members get a QR / pay button; staff mark invoices paid.
export default function UpiSettings({
  profile,
  setProfile,
}: {
  profile: any;
  setProfile: (p: any) => void;
}) {
  const set = (k: string, v: any) => setProfile({ ...profile, [k]: v });
  return (
    <div className="sm:col-span-2 border-2 border-black p-3 space-y-3 bg-[#024BAB]/5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest">
            Member online payments (UPI)
          </p>
          <p className="text-xs font-bold text-black/60">
            Members pay dues and class fees to your UPI ID from GPay, PhonePe,
            Paytm. No gateway or KYC needed. Mark the invoice paid once the
            money reaches you.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm font-bold">
          <input
            type="checkbox"
            checked={!!profile.onlinePaymentsEnabled}
            onChange={(e) => set("onlinePaymentsEnabled", e.target.checked)}
          />
          Accept UPI payments
        </label>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="space-y-1 block">
          <span className="text-xs font-bold">UPI ID</span>
          <input
            className="border-2 w-full px-3 py-2.5 text-sm"
            placeholder="gymname@okaxis"
            value={profile.upiId ?? ""}
            onChange={(e) => set("upiId", e.target.value.trim())}
          />
        </label>
        <label className="space-y-1 block">
          <span className="text-xs font-bold">Name shown to members</span>
          <input
            className="border-2 w-full px-3 py-2.5 text-sm"
            placeholder={profile.companyName || "Gym name"}
            value={profile.upiName ?? ""}
            onChange={(e) => set("upiName", e.target.value)}
          />
        </label>
      </div>
    </div>
  );
}
