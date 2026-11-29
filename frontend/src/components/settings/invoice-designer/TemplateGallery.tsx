import { useMemo, useState } from "react";
import { X } from "lucide-react";
import type { InvoiceCompany } from "@/components/pdf/InvoicePDFDocument";
import {
  PAGE_SIZES,
  PRESETS,
  pageDims,
  type InvoiceTemplate,
  type PageKey,
} from "@/lib/invoiceTemplate";
import { cn } from "@/lib/utils";
import { DesignerCanvas } from "./DesignerCanvas";

const THUMB = 200; // px width of a preview card
const noop = () => {};

/**
 * Canva-style starting point: pick a paper size, see every design in that size as a live
 * preview with your own company details, click one to load it into the editor (undoable).
 */
export function TemplateGallery({
  current,
  company,
  logo,
  sample,
  prepare,
  onPick,
  onClose,
}: {
  current: PageKey;
  company: InvoiceCompany;
  logo?: string;
  sample: any;
  /** turns a raw preset into this document kind's wording (receipt / invoice / …) */
  prepare: (t: InvoiceTemplate) => InvoiceTemplate;
  onPick: (t: InvoiceTemplate) => void;
  onClose: () => void;
}) {
  const [page, setPage] = useState<PageKey>(current);
  const list = useMemo(
    () =>
      Object.entries(PRESETS)
        .filter(([, p]) => p.page === page)
        .map(([key, p]) => ({ key, style: p.style, tpl: prepare(p.build()) })),
    [page, prepare],
  );
  const dims = pageDims({ page });
  // the canvas draws the page at min(320, paper width x 1.4) px; shrink that into the card
  const pagePx = Math.min(320, dims.w * 1.4);
  const canvasW = pagePx + 8;
  const scale = THUMB / pagePx;
  const thumbH = (THUMB * dims.h) / dims.w;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border-2 border-black w-full max-w-6xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-5 py-3 border-b-2 border-black">
          <h3 className="font-black text-lg">Templates</h3>
          <p className="text-xs text-black/50">
            Pick a paper size, then a design. You can change everything after.
          </p>
          <button
            onClick={onClose}
            className="ml-auto border-2 border-black p-1 hover:bg-gray-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5 px-5 py-3 border-b-2 border-black">
          {(Object.keys(PAGE_SIZES) as PageKey[]).map((k) => (
            <button
              key={k}
              onClick={() => setPage(k)}
              className={cn(
                "border-2 border-black px-3 py-1.5 text-xs font-bold",
                page === k
                  ? "bg-[#024BAB] text-white"
                  : "bg-white hover:bg-[#FFDE00]/40",
              )}
            >
              {PAGE_SIZES[k].label}
            </button>
          ))}
        </div>
        <div className="overflow-y-auto p-5 bg-[#f3f4f6]">
          <div
            className="grid gap-5"
            style={{
              gridTemplateColumns: `repeat(auto-fill, minmax(${THUMB + 16}px, 1fr))`,
            }}
          >
            {list.map((t) => (
              <button
                key={t.key}
                onClick={() => onPick(t.tpl)}
                className="group flex flex-col items-center gap-2 text-left"
                title={`Use ${t.style}`}
              >
                <div
                  className="relative overflow-hidden border-2 border-black/20 group-hover:border-[#024BAB] group-hover:shadow-lg bg-white transition"
                  style={{ width: THUMB, height: Math.min(thumbH, 340) }}
                >
                  <div
                    className="pointer-events-none absolute top-0 left-0 origin-top-left"
                    style={{
                      width: canvasW,
                      transform: `scale(${scale})`,
                      marginLeft: -4 * scale,
                    }}
                  >
                    <DesignerCanvas
                      template={t.tpl}
                      company={company}
                      logo={logo}
                      sample={sample}
                      selection={null}
                      onSelect={noop}
                      onFloatChange={noop}
                      onBlockProps={noop}
                    />
                  </div>
                </div>
                <span className="text-xs font-bold">{t.style}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
