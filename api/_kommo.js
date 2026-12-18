// Utilidades compartidas para hablar con Kommo (API v4).
// Variables de entorno en Vercel:
//   KOMMO_SUBDOMAIN   -> la parte antes de .kommo.com (ej. "tornalitica")
//   KOMMO_TOKEN       -> token de larga duración de una integración privada
//   KOMMO_PIPELINE_ID -> id del pipeline "Top Leaders"
//   KOMMO_STATUS_GUIA -> id de la etapa "Guía descargada"
//   KOMMO_STATUS_LLAMADA -> id de la etapa "Llamada agendada"
const base = () => `https://${process.env.KOMMO_SUBDOMAIN}.kommo.com/api/v4`;

async function kommo(path, opts = {}) {
  const r = await fetch(base() + path, {
    ...opts,
    headers: { Authorization: `Bearer ${process.env.KOMMO_TOKEN}`, "Content-Type": "application/json", ...(opts.headers || {}) }
  });
  if (r.status === 204) return null;
  const txt = await r.text();
  if (!r.ok) throw new Error(`Kommo ${r.status} ${path}: ${txt.slice(0, 400)}`);
  return txt ? JSON.parse(txt) : null;
}

async function findContactByEmail(email) {
  if (!email) return null;
  const res = await kommo(`/contacts?query=${encodeURIComponent(email)}&with=leads`);
  const list = res && res._embedded && res._embedded.contacts || [];
  return list.find(c => (c.custom_fields_values || []).some(f => f.field_code === "EMAIL" && f.values.some(v => String(v.value).toLowerCase() === email))) || list[0] || null;
}

async function leadsOfContactInPipeline(contact, pipelineId) {
  const ids = (contact && contact._embedded && contact._embedded.leads || []).map(l => l.id);
  const out = [];
  for (const id of ids.slice(-10)) {
    const l = await kommo(`/leads/${id}`);
    if (l && String(l.pipeline_id) === String(pipelineId)) out.push(l);
  }
  return out;
}

async function addNote(leadId, text) {
  return kommo(`/leads/${leadId}/notes`, { method: "POST", body: JSON.stringify([{ note_type: "common", params: { text } }]) });
}

async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const raw = await readRaw(req);
  try { return JSON.parse(raw || "{}"); } catch { return {}; }
}
function readRaw(req) {
  return new Promise((ok, ko) => { let s = ""; req.on("data", c => s += c); req.on("end", () => ok(s)); req.on("error", ko); });
}

module.exports = { kommo, findContactByEmail, leadsOfContactInPipeline, addNote, readJson, readRaw };
