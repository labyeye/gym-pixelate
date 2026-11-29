import { useEffect, useRef, useState } from "react";
import {
  Download,
  Upload,
  Loader2,
  FileSpreadsheet,
  FileText,
  Plus,
  ChevronDown,
} from "lucide-react";
import { Modal } from "@/components/gym/kit";
import { downloadSheet, readRows } from "@/lib/spreadsheet";
import { exportTablePdf } from "@/lib/exportPdf";
import { useNotify } from "@/components/ui/Notification";
import { cn } from "@/lib/utils";

export interface XCol<T = any> {
  header: string;
  value: (row: T) => string | number | null | undefined;
}

interface Props<T> {
  name: string;
  cols: XCol<T>[];
  /** rows to export (current list) — or fetch the full set on click */
  rows?: T[];
  fetchRows?: () => Promise<T[]>;
  /** import: template headers + one example row + a saver called per sheet row (header-keyed object) */
  importTemplate?: { headers: string[]; example: (string | number)[] };
  onImportRow?: (row: Record<string, any>) => Promise<any>;
  onImported?: () => void;
  /** the page's "Add …" action; with an importer it becomes an Add ▾ menu: Manually / From Excel */
  add?: { label: string; onClick: () => void };
}

const btn =
  "flex items-center gap-1.5 px-3 py-2 bg-white text-blue-700 font-medium uppercase text-xs tracking-widest border-2 border-black whitespace-nowrap disabled:opacity-50";
const stamp = () => new Date().toISOString().slice(0, 10);

export function ExportImport<T>(p: Props<T>) {
  const notify = useNotify();
  const [busy, setBusy] = useState<"" | "export" | "import">("");
  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  // columns left out of the export, remembered per list (same idea as ReportActions)
  const storeKey = `nestgym-export-cols:${p.name}`;
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storeKey) || "[]");
    } catch {
      return [];
    }
  });
  useEffect(
    () => localStorage.setItem(storeKey, JSON.stringify(hidden)),
    [storeKey, hidden],
  );
  const [fmt, setFmt] = useState<"xlsx" | "csv" | "pdf">("xlsx");
  const cols = p.cols.filter((c) => !hidden.includes(c.header));
  const toggleCol = (h: string) =>
    setHidden((x) => (x.includes(h) ? x.filter((y) => y !== h) : [...x, h]));

  const doExport = async (ext: "xlsx" | "csv" | "pdf") => {
    if (!cols.length) return notify.error("Pick at least one column");
    setOpen(false);
    try {
      setBusy("export");
      const rows = p.fetchRows ? await p.fetchRows() : p.rows || [];
      if (!rows.length) return notify.error("Nothing to export");
      const aoa = [
        cols.map((c) => c.header),
        ...rows.map((r) => cols.map((c) => c.value(r) ?? "")),
      ];
      if (ext === "pdf")
        exportTablePdf(p.name, aoa[0] as string[], aoa.slice(1) as any);
      else await downloadSheet(`${p.name}_${stamp()}`, aoa, ext, p.name);
    } catch (e: any) {
      notify.error("Export failed", e.message);
    } finally {
      setBusy("");
    }
  };

  const template = () => {
    if (!p.importTemplate) return;
    void downloadSheet(
      `${p.name}_template`,
      [p.importTemplate.headers, p.importTemplate.example],
      "xlsx",
      "Template",
    );
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !p.onImportRow) return;
    setImportOpen(false);
    try {
      setBusy("import");
      const rows = await readRows(f);
      let ok = 0;
      const errs: string[] = [];
      // ponytail: sequential per-row save — fine for a few hundred rows; add a bulk endpoint if sheets get big
      for (let i = 0; i < rows.length; i++) {
        try {
          await p.onImportRow(rows[i]);
          ok++;
        } catch (err: any) {
          errs.push(`Row ${i + 2}: ${err.message}`);
        }
      }
      if (ok) p.onImported?.();
      if (errs.length)
        notify.error(
          `Imported ${ok}, ${errs.length} failed`,
          errs.slice(0, 3).join(" · "),
        );
      else notify.success(`Imported ${ok} row${ok === 1 ? "" : "s"}`);
    } catch (err: any) {
      notify.error("Import failed", err.message);
    } finally {
      setBusy("");
    }
  };

  const item =
    "w-full px-3 py-2 text-xs font-medium uppercase tracking-wider text-left cursor-pointer hover:bg-muted/50";
  return (
    <>
      <div className="relative">
        <button
          type="button"
          className={btn}
          disabled={!!busy}
          onClick={() => setOpen(true)}
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}{" "}
          Export <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
      <Modal
        open={open}
        title={`Export ${p.name}`}
        subtitle="Choose a format and the columns to include"
        onClose={() => setOpen(false)}
        footer={
          <button
            type="button"
            className="px-4 py-2 bg-[#024BAB] text-white text-sm font-bold border-2 border-black disabled:opacity-50"
            disabled={!cols.length}
            onClick={() => doExport(fmt)}
          >
            Export {cols.length} column{cols.length === 1 ? "" : "s"}
          </button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2" role="radiogroup">
            {(
              [
                ["xlsx", "Excel", FileSpreadsheet, "text-emerald-700"],
                ["pdf", "PDF", FileText, "text-[#EF4444]"],
                ["csv", "CSV", FileText, "text-blue-700"],
              ] as const
            ).map(([id, label, Icon, color]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={fmt === id}
                onClick={() => setFmt(id)}
                className={cn(
                  "flex items-center justify-center gap-2 py-3 border-2 border-black text-sm font-bold bg-white",
                  color,
                  fmt === id
                    ? "border-r-[4px] border-b-[4px] ring-2 ring-[#024BAB]"
                    : "opacity-70",
                )}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-black uppercase tracking-widest">
                Columns ({cols.length}/{p.cols.length})
              </p>
              <div className="flex gap-3 text-xs font-bold">
                <button className="underline" onClick={() => setHidden([])}>
                  Select all
                </button>
                <button
                  className="underline"
                  onClick={() => setHidden(p.cols.map((c) => c.header))}
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 max-h-72 overflow-y-auto border-2 border-black p-3">
              {p.cols.map((c) => (
                <label
                  key={c.header}
                  className="flex items-center gap-2 text-sm cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={!hidden.includes(c.header)}
                    onChange={() => toggleCol(c.header)}
                  />
                  {c.header}
                </label>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">
              Exports everything matching your current filters. Your column
              choice is remembered for next time.
            </p>
          </div>
        </div>
      </Modal>
      {p.onImportRow && (
        <>
          {!p.add && (
            <button
              type="button"
              className={cn(btn)}
              disabled={!!busy}
              onClick={() => setImportOpen(true)}
            >
              <Upload className="w-4 h-4" /> Import
            </button>
          )}
          <Modal
            open={importOpen}
            title="Import from Excel"
            subtitle="Upload a filled .xlsx or .csv sheet"
            onClose={() => setImportOpen(false)}
          >
            <div className="space-y-3">
              {p.importTemplate && (
                <button
                  type="button"
                  className={cn(btn, "w-full justify-center")}
                  onClick={template}
                >
                  <FileSpreadsheet className="w-4 h-4" /> Download template
                </button>
              )}
              <button
                type="button"
                className="w-full flex items-center justify-center gap-2 px-4 py-6 bg-[#024BAB] text-white text-sm font-bold border-2 border-black"
                onClick={() => file.current?.click()}
              >
                <Upload className="w-4 h-4" /> Upload file (.xlsx / .csv)
              </button>
            </div>
          </Modal>
          <input
            ref={file}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={onFile}
          />
        </>
      )}
      {p.add && !p.onImportRow && (
        <button
          type="button"
          className="flex items-center gap-1.5 px-3 py-2 bg-white text-green-600 font-medium uppercase text-xs tracking-widest border-2 border-black whitespace-nowrap"
          onClick={p.add.onClick}
        >
          <Plus className="w-3.5 h-3.5" /> {p.add.label}
        </button>
      )}
      {p.add && p.onImportRow && (
        <div className="relative">
          <button
            type="button"
            className="flex items-center gap-1.5 px-3 py-2 bg-white text-green-600 font-medium uppercase text-xs tracking-widest border-2 border-black whitespace-nowrap"
            onClick={() => setAddOpen((o) => !o)}
          >
            <Plus className="w-3.5 h-3.5" /> {p.add.label}{" "}
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          {addOpen && (
            <div
              className="absolute left-0 mt-1 w-52 bg-white border-2 border-black z-30"
              onMouseLeave={() => setAddOpen(false)}
            >
              <button
                className={cn(item, "flex items-center gap-2 text-green-700")}
                onClick={() => {
                  setAddOpen(false);
                  p.add!.onClick();
                }}
              >
                <Plus className="w-3.5 h-3.5" /> Add manually
              </button>
              <button
                className={cn(item, "flex items-center gap-2 text-emerald-700")}
                onClick={() => {
                  setAddOpen(false);
                  setImportOpen(true);
                }}
              >
                <FileText className="w-3.5 h-3.5" /> Import Excel / CSV
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
