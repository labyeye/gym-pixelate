/*
 * WhatsApp templates on Meta vs utils/waTemplates.js (the only place template names/text live).
 * Run on the server (needs WHATSAPP_PLATFORM_ACCESS_TOKEN in .env):
 *
 *   node scripts/wa-templates.js           list: every template in code + its status on Meta
 *   node scripts/wa-templates.js create    submit every template that's missing on Meta for approval
 *
 * WABA id: env WHATSAPP_PLATFORM_WABA_ID if set, else read from the access token.
 */
require("dotenv").config();
const { TEMPLATES, LANG } = require("../utils/waTemplates");
const API = "https://graph.facebook.com/v20.0";
const token = process.env.WHATSAPP_PLATFORM_ACCESS_TOKEN;
const auth = { Authorization: `Bearer ${token}` };

async function call(path, opts = {}) {
  const r = await fetch(path.startsWith("http") ? path : `${API}${path}`, {
    ...opts,
    headers: { ...auth, ...(opts.headers || {}) },
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error.error_user_msg || j.error.message);
  return j;
}

async function tokenInfo() {
  const d = (await call(`/debug_token?input_token=${token}`)).data || {};
  const scope = (d.granular_scopes || []).find(
    (s) => s.scope === "whatsapp_business_management",
  );
  return {
    appId: d.app_id,
    waba: process.env.WHATSAPP_PLATFORM_WABA_ID || scope?.target_ids?.[0],
  };
}

// A one-page sample PDF, only used as the example for the receipt's DOCUMENT header.
function samplePdf() {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    null,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const text = "BT /F1 16 Tf 40 110 Td (NestGym payment receipt) Tj ET";
  objs[3] = `<< /Length ${text.length} >>\nstream\n${text}\nendstream`;
  let pdf = "%PDF-1.4\n";
  const offs = [];
  objs.forEach((o, i) => {
    offs.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  pdf += offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

// Meta wants an uploaded sample (resumable upload handle) for media headers.
async function uploadSample(appId) {
  const buf = samplePdf();
  const s = await call(
    `/${appId}/uploads?file_name=receipt.pdf&file_length=${buf.length}&file_type=application/pdf`,
    { method: "POST" },
  );
  const r = await fetch(`${API}/${s.id}`, {
    method: "POST",
    headers: { Authorization: `OAuth ${token}`, file_offset: "0" },
    body: buf,
  });
  const j = await r.json();
  if (!j.h) throw new Error(j.error?.message || "Sample upload failed");
  return j.h;
}

function payload(t, headerHandle) {
  const components = [];
  if (t.header === "DOCUMENT")
    components.push({
      type: "HEADER",
      format: "DOCUMENT",
      example: { header_handle: [headerHandle] },
    });
  components.push({
    type: "BODY",
    text: t.body,
    example: { body_text: [t.example] },
  });
  components.push({ type: "FOOTER", text: "Powered by NestGym" });
  return {
    name: t.name,
    language: LANG,
    category: t.category,
    allow_category_change: true,
    components,
  };
}

async function listOnMeta(waba) {
  const all = [];
  let url = `/${waba}/message_templates?fields=name,status,category,language,rejected_reason&limit=100`;
  while (url) {
    const j = await call(url);
    all.push(...j.data);
    url = j.paging?.next || null;
  }
  return all;
}

(async () => {
  if (!token) throw new Error("WHATSAPP_PLATFORM_ACCESS_TOKEN is not set");
  const { appId, waba } = await tokenInfo();
  if (!waba)
    throw new Error(
      "Set WHATSAPP_PLATFORM_WABA_ID (could not read it from the token)",
    );
  const meta = await listOnMeta(waba);
  const find = (name) =>
    meta.find((m) => m.name === name && m.language === LANG);

  if (process.argv[2] === "create") {
    let handle = null;
    for (const [kind, t] of Object.entries(TEMPLATES)) {
      if (find(t.name)) {
        console.log(`exists   ${t.name}`);
        continue;
      }
      try {
        if (t.header === "DOCUMENT" && !handle)
          handle = await uploadSample(appId);
        const r = await call(`/${waba}/message_templates`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload(t, handle)),
        });
        console.log(
          `created  ${t.name}  (${r.status || "PENDING"}, ${r.category || t.category}) [${kind}]`,
        );
      } catch (e) {
        console.log(`FAILED   ${t.name}: ${e.message}`);
      }
    }
    console.log(
      "\nApproval usually takes minutes to a few hours. Run without 'create' to check.",
    );
    return;
  }

  console.log(
    `WABA ${waba}\n\nTemplates NestGym sends (utils/waTemplates.js):`,
  );
  for (const [kind, t] of Object.entries(TEMPLATES)) {
    const m = find(t.name);
    console.log(
      `  ${(m ? m.status : "MISSING").padEnd(9)} ${t.name.padEnd(32)} ${kind}` +
        (m?.rejected_reason && m.rejected_reason !== "NONE"
          ? `  (${m.rejected_reason})`
          : ""),
    );
  }
  const ours = new Set(Object.values(TEMPLATES).map((t) => t.name));
  const other = meta.filter((m) => !ours.has(m.name));
  if (other.length) {
    console.log(
      "\nOther templates on this account (not used by NestGym code):",
    );
    for (const m of other)
      console.log(
        `  ${m.status.padEnd(9)} ${m.name} [${m.language}, ${m.category}]`,
      );
  }
  if (Object.values(TEMPLATES).some((t) => !find(t.name)))
    console.log("\nMissing ones: run  node scripts/wa-templates.js create");
})().catch((e) => {
  console.error("Failed:", e.message);
  process.exit(1);
});
