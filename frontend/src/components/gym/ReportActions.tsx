import { useEffect, useState } from "react";
import { Columns3, Download, Printer } from "lucide-react";
import { Btn } from "@/components/gym/kit";
import {
  exportCSV,
  exportXLSX,
  printReport,
  suggestPage,
  type PageSize,
  type ReportSpec,
} from "@/lib/reportExport";

const PAGES: PageSize[] = ["A4 portrait", "A4 landscape", "A3 landscape"];

/**
 * Print / CSV / Excel for any report, with a column picker. The chosen columns are remembered per report
 * (localStorage) and the page size is suggested from how wide the picked columns print.
 */
export function ReportActions({
  spec,
  children,
}: {
  spec: ReportSpec;
  /** optional: render the on-screen table from the picked columns */
  children?: (picked: ReportSpec) => React.ReactNode;
}) {
  const storeKey = `nestgym-report-cols:${spec.filename.split("_")[0]}`;
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storeKey) || "[]");
    } catch {
      return [];
    }
  });
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<PageSize | "">("");
  useEffect(
    () => localStorage.setItem(storeKey, JSON.stringify(hidden)),
    [storeKey, hidden],
  );

  const keep = spec.headers.map((h) => !hidden.includes(h));
  const picked: ReportSpec = {
    ...spec,
    headers: spec.headers.filter((_, i) => keep[i]),
    rows: spec.rows.map((r) => r.filter((_, i) => keep[i])),
  };
  const suggested = suggestPage(picked.headers, picked.rows);
  const usePage = (page || suggested || "A3 landscape") as PageSize;
  const toggle = (h: string) =>
    setHidden((x) => (x.includes(h) ? x.filter((y) => y !== h) : [...x, h]));

  return (
    <div className="mb-4">
      <div className="flex flex-wrap gap-2 justify-end items-center">
        <Btn light onClick={() => setOpen((o) => !o)}>
          <Columns3 className="w-4 h-4" /> Columns ({picked.headers.length}/
          {spec.headers.length})
        </Btn>
        <select
          className="border-2 border-black px-2 py-2 text-xs font-bold bg-white"
          value={page}
          onChange={(e) => setPage(e.target.value as PageSize | "")}
          title="Page size for printing / PDF"
        >
          <option value="">Auto ({suggested || "A3 landscape"})</option>
          {PAGES.map((p) => (
            <option key={p} value={p}>
              {p}
              {p === suggested ? " (suggested)" : ""}
            </option>
          ))}
        </select>
        <Btn light onClick={() => printReport({ ...picked, page: usePage })}>
          <Printer className="w-4 h-4" /> Print / PDF
        </Btn>
        <Btn light onClick={() => exportCSV(picked)}>
          <Download className="w-4 h-4" /> CSV
        </Btn>
        <Btn light onClick={() => exportXLSX(picked)}>
          <Download className="w-4 h-4" /> Excel
        </Btn>
      </div>
      <p className="text-[11px] font-bold text-right mt-1 text-black/60">
        {suggested
          ? `${picked.headers.length} columns fit on ${suggested}${suggested !== "A4 portrait" ? " — print in landscape" : ""}.`
          : `${picked.headers.length} columns are too wide even for A3 landscape — untick a few, or it prints in small wrapped text.`}
        {page &&
        suggested &&
        page !== suggested &&
        PAGES.indexOf(page) < PAGES.indexOf(suggested)
          ? ` ${page} will be cramped.`
          : ""}
      </p>
      {open && (
        <div className="border-2 border-black bg-white p-3 mt-2">
          <div className="flex gap-3 mb-2 text-xs font-bold">
            <button className="underline" onClick={() => setHidden([])}>
              Select all
            </button>
            <button
              className="underline"
              onClick={() => setHidden(spec.headers.slice(1))}
            >
              Only first
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-1">
            {spec.headers.map((h) => (
              <label
                key={h}
                className="flex items-center gap-2 text-sm cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={!hidden.includes(h)}
                  onChange={() => toggle(h)}
                />
                {h}
              </label>
            ))}
          </div>
        </div>
      )}
      {children && <div className="mt-4">{children(picked)}</div>}
    </div>
  );
}
