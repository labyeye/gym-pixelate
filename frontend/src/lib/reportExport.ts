import { downloadSheet } from "@/lib/spreadsheet";

// Same Print / CSV / Excel trio as NestHR, NestLeads and NestAcademy reports.
// Print windows are same-origin and the login token lives in localStorage, so every
// interpolated value is escaped and the document gets a CSP that forbids scripts.
const CSP =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'\">";

const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export interface ReportSpec {
  title: string;
  period?: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
  company?: string;
  filename: string; // without extension
  page?: PageSize;
}

export type PageSize = "A4 portrait" | "A4 landscape" | "A3 landscape";
// usable print width in px (page minus 12mm margins, 96dpi)
const PAGE_PX: Record<PageSize, number> = {
  "A4 portrait": 700,
  "A4 landscape": 1030,
  "A3 landscape": 1490,
};

/** Rough printed width of the table: each column ~ its longest cell (capped) at 11px Arial + padding. */
export function estimateWidth(headers: string[], rows: ReportSpec["rows"]) {
  const sample = rows.slice(0, 200);
  return headers.reduce((w, h, c) => {
    const longest = Math.max(
      h.length * 1.1,
      ...sample.map((r) => String(r[c] ?? "").length),
    );
    return w + Math.min(longest, 40) * 6.2 + 20;
  }, 0);
}

/** Smallest page the table fits on, or null when it is too wide even for A3 landscape. */
export function suggestPage(
  headers: string[],
  rows: ReportSpec["rows"],
): PageSize | null {
  const w = estimateWidth(headers, rows);
  return (
    (Object.keys(PAGE_PX) as PageSize[]).find((p) => w <= PAGE_PX[p]) ?? null
  );
}

export function exportCSV({ headers, rows, filename }: ReportSpec) {
  void downloadSheet(filename, [headers, ...rows], "csv");
}

export function exportXLSX({ headers, rows, filename }: ReportSpec) {
  void downloadSheet(filename, [headers, ...rows], "xlsx", "Report");
}

export function printReport({
  title,
  period = "",
  headers,
  rows,
  company,
  page = "A4 landscape",
}: ReportSpec) {
  const tooWide = estimateWidth(headers, rows) > PAGE_PX[page];
  const win = window.open("", "_blank");
  if (!win) return;
  const now = new Date()
    .toLocaleString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
    .replace(/\//g, "-");
  const th = headers
    .map(
      (h) =>
        `<th style="background:#024BAB;color:#fff;padding:8px 10px;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.5px;white-space:nowrap">${esc(h)}</th>`,
    )
    .join("");
  const tr = rows
    .map(
      (r, i) =>
        `<tr style="background:${i % 2 ? "#F8FAFF" : "#fff"}">${r
          .map(
            (c) =>
              `<td style="padding:7px 10px;border-bottom:1px solid #E5E7EB;font-size:11px;white-space:nowrap">${esc(c)}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("");
  const name = esc(company || "NestGym");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8">${CSP}<title>${esc(title)}</title>
<style>
@page{size:${page};margin:15mm 12mm 18mm}
${tooWide ? "td,th{white-space:normal!important;font-size:9px!important;padding:5px 6px!important}" : ""}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Arial,sans-serif;font-size:12px;color:#111}
.hd{display:flex;justify-content:space-between;align-items:center;gap:16px;border-bottom:3px solid #024BAB;padding-bottom:12px;margin-bottom:14px}
.co{font-size:17px;font-weight:700;color:#024BAB}.sub{font-size:9px;color:#9CA3AF;margin-top:2px}
.ti{text-align:center;font-size:15px;font-weight:700}.pe{font-size:11px;color:#6B7280;font-weight:400;margin-top:3px}
.gen{text-align:right;font-size:11px;font-weight:700}.gen small{display:block;font-size:8px;color:#9CA3AF;text-transform:uppercase;font-weight:400}
.stat{border-left:3px solid #024BAB;padding:4px 10px;margin-bottom:12px;display:inline-block}
.stat b{display:block;font-size:16px;color:#024BAB}.stat span{font-size:9px;color:#9CA3AF;text-transform:uppercase}
table{border-collapse:collapse;width:100%}thead{display:table-header-group}tr{page-break-inside:avoid}
.ft{margin-top:14px;border-top:1px solid #E5E7EB;padding-top:6px;display:flex;justify-content:space-between;font-size:9px;color:#9CA3AF}
</style></head><body>
<div class="hd"><div><div class="co">${name}</div><div class="sub">Gym Management System</div></div>
<div class="ti">${esc(title)}<div class="pe">${esc(period)}</div></div>
<div class="gen"><small>Report generated</small>${esc(now)}</div></div>
<div class="stat"><b>${rows.length}</b><span>Total records</span></div>
<table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>
<div class="ft"><span>${name} — Confidential Report</span><span>${esc(title)}${period ? " · " + esc(period) : ""}</span></div>
</body></html>`;
  win.document.write(html);
  win.document.close();
  setTimeout(() => win.print(), 500);
}
