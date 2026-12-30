import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Trophy, Users } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { request } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import { useConfirm, useNotify } from "@/components/ui/Notification";
import {
  Btn,
  Modal,
  Panel,
  TextArea,
  TextInput,
  fmtDate,
  inr,
} from "@/components/gym/kit";
import { ContentSkeleton } from "@/components/ui/content-skeleton";

const EMPTY = {
  title: "",
  sport: "",
  date: "",
  venue: "",
  description: "",
  entryFee: "",
  deadline: "",
  maxEntries: "",
  categories: "",
  status: "open",
};
const day = (d?: string) => (d ? String(d).slice(0, 10) : "");

/** Gym events: the owner creates them, members register from their portal, entries are listed here. */
export default function TournamentsPage() {
  const { user } = useAuth();
  const manage = ["gym_owner", "branch_manager"].includes(user?.role || "");
  const qc = useQueryClient();
  const notify = useNotify();
  const { confirm } = useConfirm();
  const [form, setForm] = useState<any>(null);
  const [view, setView] = useState<any>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["tournaments"],
    queryFn: () => request<any>("/tournaments"),
  });
  const rows: any[] = data?.data || [];
  const refresh = () => qc.invalidateQueries({ queryKey: ["tournaments"] });
  const set = (k: string) => (e: any) =>
    setForm((f: any) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    const body = {
      ...form,
      entryFee: Number(form.entryFee) || 0,
      maxEntries: Number(form.maxEntries) || 0,
      deadline: form.deadline || null,
      categories: String(form.categories)
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean),
    };
    try {
      await request(`/tournaments${form._id ? `/${form._id}` : ""}`, {
        method: form._id ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      setForm(null);
      refresh();
    } catch (e: any) {
      notify.error("Could not save", e.message);
    }
  };
  const del = async (t: any) => {
    if (
      !(await confirm({
        title: `Delete "${t.title}"?`,
        message: "All its registrations are deleted too.",
        confirmText: "Delete",
        tone: "danger",
      }))
    )
      return;
    await request(`/tournaments/${t._id}`, { method: "DELETE" });
    setView(null);
    refresh();
  };
  const removeEntry = async (t: any, e: any) => {
    await request(`/tournaments/${t._id}/entries/${e._id}`, { method: "DELETE" });
    setView((v: any) => v && { ...v, entries: v.entries.filter((x: any) => x._id !== e._id) });
    refresh();
  };
  const live = view && rows.find((r) => r._id === view._id);

  return (
    <AppLayout title="Tournaments">
      <div className="flex items-center justify-between gap-3 mb-4">
        <p className="text-sm font-bold text-black/60">
          Run events at your gym. Members register from their portal.
        </p>
        {manage && (
          <Btn onClick={() => setForm({ ...EMPTY })}>
            <Plus className="w-4 h-4" /> New tournament
          </Btn>
        )}
      </div>

      {isLoading ? (
        <ContentSkeleton className="border-2 bg-white" />
      ) : rows.length === 0 ? (
        <div className="border-2 bg-white p-12 flex flex-col items-center">
          <Trophy className="w-12 h-12 text-black/20 mb-3" />
          <p className="font-bold">No tournaments yet</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {rows.map((t) => (
            <Panel
              key={t._id}
              title={t.title}
              right={
                <span className="nb-badge nb-tag-orange">{t.status}</span>
              }
            >
              <p className="text-sm font-bold">
                {fmtDate(t.date)}
                {t.venue ? ` · ${t.venue}` : ""}
              </p>
              <p className="text-xs text-black/60 mt-1">
                {t.sport || "Open event"} ·{" "}
                {t.entryFee ? `Fee ${inr(t.entryFee)}` : "Free entry"}
                {t.deadline ? ` · Register by ${fmtDate(t.deadline)}` : ""}
              </p>
              <div className="flex gap-2 mt-3">
                <Btn light onClick={() => setView(t)}>
                  <Users className="w-4 h-4" /> {t.entries.length} registered
                </Btn>
                {manage && (
                  <Btn
                    light
                    onClick={() =>
                      setForm({
                        ...t,
                        date: day(t.date),
                        deadline: day(t.deadline),
                        categories: (t.categories || []).join(", "),
                        entryFee: t.entryFee || "",
                        maxEntries: t.maxEntries || "",
                      })
                    }
                  >
                    Edit
                  </Btn>
                )}
              </div>
            </Panel>
          ))}
        </div>
      )}

      <Modal
        open={!!form}
        title={form?._id ? "Edit tournament" : "New tournament"}
        onClose={() => setForm(null)}
        footer={<Btn onClick={save}>Save</Btn>}
      >
        {form && (
          <div className="grid sm:grid-cols-2 gap-4">
            <TextInput label="Title" required value={form.title} onChange={set("title")} />
            <TextInput label="Sport / type" placeholder="Powerlifting, arm wrestling..." value={form.sport} onChange={set("sport")} />
            <TextInput label="Date" type="date" required value={form.date} onChange={set("date")} />
            <TextInput label="Register by" type="date" value={form.deadline} onChange={set("deadline")} />
            <TextInput label="Venue" value={form.venue} onChange={set("venue")} />
            <TextInput label="Entry fee (₹)" type="number" hint="Billed as an invoice when a member registers" value={form.entryFee} onChange={set("entryFee")} />
            <TextInput label="Max entries" type="number" hint="Empty = no limit" value={form.maxEntries} onChange={set("maxEntries")} />
            <TextInput label="Categories" hint="Comma separated, e.g. Men 74 kg, Women 60 kg" value={form.categories} onChange={set("categories")} />
            <TextArea className="sm:col-span-2" label="Details" value={form.description} onChange={set("description")} />
            <label className="text-sm font-bold flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.status === "closed"}
                onChange={(e) => setForm((f: any) => ({ ...f, status: e.target.checked ? "closed" : "open" }))}
              />
              Close registration
            </label>
          </div>
        )}
      </Modal>

      <Modal
        open={!!live}
        wide
        title={live ? `${live.title}: registrations` : ""}
        onClose={() => setView(null)}
        footer={
          manage && live ? (
            <Btn light onClick={() => del(live)}>
              <Trash2 className="w-4 h-4" /> Delete tournament
            </Btn>
          ) : undefined
        }
      >
        {live && live.entries.length === 0 && (
          <p className="text-sm font-bold text-black/50">Nobody has registered yet.</p>
        )}
        {live && live.entries.length > 0 && (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase border-b-2 border-black">
                <th className="py-2">Member</th>
                <th>Phone</th>
                <th>Category</th>
                <th>Fee</th>
                <th>Note</th>
                <th>Registered</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {live.entries.map((e: any) => (
                <tr key={e._id} className="border-b border-black/10">
                  <td className="py-2 font-bold">{e.name}</td>
                  <td>{e.phone}</td>
                  <td>{e.category || "—"}</td>
                  <td className="text-xs font-bold">
                    {!e.invoice ? (
                      "—"
                    ) : e.invoice.status === "paid" ? (
                      <span className="text-[#00A070]">Paid</span>
                    ) : (
                      <a className="text-red-600 underline" href="/invoices">
                        Due {inr(e.invoice.totalAmount - e.invoice.paidAmount)}
                      </a>
                    )}
                  </td>
                  <td className="max-w-[160px] truncate">{e.note}</td>
                  <td>{fmtDate(e.createdAt)}</td>
                  <td>
                    {manage && (
                      <button title="Remove" onClick={() => removeEntry(live, e)}>
                        <Trash2 className="w-4 h-4 text-red-600" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Modal>
    </AppLayout>
  );
}
