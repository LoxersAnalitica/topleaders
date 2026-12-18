// POST /api/cal  -> webhook de Cal.com. Al reservar, mueve el lead a "Llamada agendada"
// (o lo crea ahí si llega directo a la agenda) y deja la fecha en una nota.
// En Cal.com: Settings > Developer > Webhooks > URL https://TU-DOMINIO/api/cal
// con el mismo "secret" que pongas en la variable CAL_WEBHOOK_SECRET de Vercel.
const crypto = require("crypto");
const { kommo, findContactByEmail, leadsOfContactInPipeline, addNote, readRaw } = require("./_kommo");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).end();
  const raw = await readRaw(req);
  const secret = process.env.CAL_WEBHOOK_SECRET;
  if (secret) {
    const sig = req.headers["x-cal-signature-256"] || "";
    const mine = crypto.createHmac("sha256", secret).update(raw).digest("hex");
    if (sig.length !== mine.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(mine))) return res.status(401).end();
  }
  let body = {}; try { body = JSON.parse(raw); } catch {}
  const ev = body.triggerEvent, p = body.payload || {};
  if (!["BOOKING_CREATED", "BOOKING_RESCHEDULED", "BOOKING_CANCELLED"].includes(ev)) return res.json({ ok: true, ignorado: ev });

  const att = (p.attendees || [])[0] || {};
  const email = String(att.email || "").toLowerCase();
  const cuando = p.startTime ? new Date(p.startTime).toLocaleString("es-ES", { timeZone: "Europe/Madrid", dateStyle: "full", timeStyle: "short" }) : "-";
  const P = process.env.KOMMO_PIPELINE_ID, S = process.env.KOMMO_STATUS_LLAMADA;

  try {
    const contact = await findContactByEmail(email);
    let lead = contact ? (await leadsOfContactInPipeline(contact, P))[0] : null;
    if (ev === "BOOKING_CANCELLED") {
      if (lead) await addNote(lead.id, `❌ Ha cancelado la sesión del ${cuando}.`);
      return res.json({ ok: true });
    }
    if (lead) {
      await kommo(`/leads/${lead.id}`, { method: "PATCH", body: JSON.stringify({ status_id: Number(S) }) });
    } else {
      const created = await kommo("/leads/complex", { method: "POST", body: JSON.stringify([{
        name: `Sesión 1:1 · ${att.name || email}`, pipeline_id: Number(P), status_id: Number(S),
        _embedded: { contacts: [contact ? { id: contact.id } : { first_name: att.name || email, custom_fields_values: [{ field_code: "EMAIL", values: [{ value: email, enum_code: "WORK" }] }] }], tags: [{ name: "agenda-directa" }] }
      }]) });
      lead = { id: created[0].id };
    }
    const resp = (p.responses && Object.entries(p.responses).map(([k, v]) => `${k}: ${v && v.value != null ? v.value : v}`).join("\n")) || "";
    await addNote(lead.id, `📅 ${ev === "BOOKING_RESCHEDULED" ? "Sesión movida" : "Sesión 1:1 reservada"}: ${cuando}\n${p.location ? "Lugar: " + p.location + "\n" : ""}${resp}`);
    return res.json({ ok: true, lead: lead.id });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false });
  }
};
