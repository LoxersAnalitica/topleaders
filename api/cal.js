// POST /api/cal  -> webhook de Cal.com. Mueve el lead por el embudo de Kommo sin tocar nada a mano:
//   BOOKING_CREATED / RESCHEDULED      -> "Llamada agendada" (+ nota, fecha y tarea para Pedro al acabar)
//   BOOKING_CANCELLED                  -> "Cancelada"
//   AFTER_GUESTS_CAL_VIDEO_NO_SHOW     -> "No se presentó" (solo con Cal Video)
//   BOOKING_NO_SHOW_UPDATED (noShow)   -> "No se presentó" (al marcarlo en Cal.com > Reservas)
//   MEETING_ENDED                      -> "Llamada realizada" (solo con Cal Video y si seguía agendada)
// Nunca mueve hacia atrás un lead que ya está en Llamada realizada, Pendiente de pago, ganado o perdido.
// En Cal.com: Settings > Developer > Webhooks > URL https://TU-DOMINIO/api/cal
// con el mismo "secret" que la variable CAL_WEBHOOK_SECRET de Vercel.
const crypto = require("crypto");
const { kommo, findContactByEmail, leadsOfContactInPipeline, addNote, readRaw } = require("./_kommo");
const { marcarLlamada } = require("./_brevo");

const ST = {
  agendada: () => Number(process.env.KOMMO_STATUS_LLAMADA || 116062108),
  noShow: () => Number(process.env.KOMMO_STATUS_NOSHOW || 116064788),
  cancelada: () => Number(process.env.KOMMO_STATUS_CANCELADA || 116064796),
  realizada: () => Number(process.env.KOMMO_STATUS_REALIZADA || 116062116),
  pendiente: () => Number(process.env.KOMMO_STATUS_PENDIENTE || 116064804)
};
const F_UID = 1394449, F_FECHA = 1394451; // campos "TL · Reserva Cal.com" y "TL · Fecha llamada"
const CERRADAS = () => [ST.realizada(), ST.pendiente(), 142, 143];

const fmt = d => new Date(d).toLocaleString("es-ES", { timeZone: "Europe/Madrid", dateStyle: "full", timeStyle: "short" });

async function leadByUid(uid, P) {
  if (!uid) return null;
  const r = await kommo(`/leads?query=${encodeURIComponent(uid)}&filter[pipeline_id]=${P}`);
  return (r && r._embedded && r._embedded.leads || [])[0] || null;
}
async function moveTo(lead, status, extra = {}) {
  await kommo(`/leads/${lead.id}`, { method: "PATCH", body: JSON.stringify({ status_id: status, ...extra }) });
}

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
  const VALID = ["BOOKING_CREATED", "BOOKING_RESCHEDULED", "BOOKING_CANCELLED", "BOOKING_NO_SHOW_UPDATED", "AFTER_GUESTS_CAL_VIDEO_NO_SHOW", "MEETING_ENDED"];
  if (!VALID.includes(ev)) return res.json({ ok: true, ignorado: ev });

  const P = Number(process.env.KOMMO_PIPELINE_ID);
  const att = (p.attendees || [])[0] || {};
  const email = String(att.email || "").toLowerCase();
  const uid = p.uid || p.bookingUid || (p.booking && p.booking.uid) || "";
  const cuando = p.startTime ? fmt(p.startTime) : "-";

  let salida = null;

  try {
    const contact = email ? await findContactByEmail(email) : null;
    let lead = contact ? (await leadsOfContactInPipeline(contact, P))[0] : null;
    // Al reservar se corta la secuencia de emails, solo a quien ya era lead. En paralelo, para no retrasar Kommo.
    if (ev === "BOOKING_CREATED" && lead) salida = marcarLlamada(email).catch(e => console.error(e));
    if (!lead) lead = await leadByUid(uid, P);
    const cerrada = lead && CERRADAS().includes(Number(lead.status_id));

    if (ev === "BOOKING_CANCELLED") {
      if (!lead) return res.json({ ok: true, sinLead: true });
      if (!cerrada) await moveTo(lead, ST.cancelada());
      await addNote(lead.id, `❌ Ha cancelado la sesión del ${cuando}.${p.cancellationReason ? "\nMotivo: " + p.cancellationReason : ""}`);
      return res.json({ ok: true, lead: lead.id });
    }

    if (ev === "BOOKING_NO_SHOW_UPDATED" || ev === "AFTER_GUESTS_CAL_VIDEO_NO_SHOW") {
      if (!lead) return res.json({ ok: true, sinLead: true });
      const noShow = ev === "AFTER_GUESTS_CAL_VIDEO_NO_SHOW" || (p.attendees || []).some(a => a.noShow === true);
      if (noShow && !cerrada) {
        await moveTo(lead, ST.noShow());
        await addNote(lead.id, "🚫 No se presentó a la sesión 1:1.");
      } else if (!noShow && Number(lead.status_id) === ST.noShow()) {
        await moveTo(lead, ST.realizada());
        await addNote(lead.id, "✅ Se desmarcó el «no presentado»: pasa a Llamada realizada.");
      }
      return res.json({ ok: true, lead: lead.id });
    }

    if (ev === "MEETING_ENDED") {
      if (lead && Number(lead.status_id) === ST.agendada()) {
        await moveTo(lead, ST.realizada());
        await addNote(lead.id, "✅ Sesión 1:1 realizada (videollamada terminada).");
      }
      return res.json({ ok: true, lead: lead && lead.id });
    }

    // BOOKING_CREATED / BOOKING_RESCHEDULED
    const fields = { custom_fields_values: [
      { field_id: F_UID, values: [{ value: uid || "-" }] },
      ...(p.startTime ? [{ field_id: F_FECHA, values: [{ value: Math.floor(new Date(p.startTime) / 1000) }] }] : [])
    ] };
    if (lead) {
      await moveTo(lead, ST.agendada(), fields);
    } else {
      const created = await kommo("/leads/complex", { method: "POST", body: JSON.stringify([{
        name: `Sesión 1:1 · ${att.name || email}`, pipeline_id: P, status_id: ST.agendada(), ...fields,
        _embedded: { contacts: [contact ? { id: contact.id } : { first_name: att.name || email, custom_fields_values: [{ field_code: "EMAIL", values: [{ value: email, enum_code: "WORK" }] }] }], tags: [{ name: "agenda-directa" }] }
      }]) });
      lead = { id: created[0].id, responsible_user_id: null };
    }
    const resp = (p.responses && Object.entries(p.responses)
      .filter(([k]) => !["name", "email", "location", "rescheduleReason", "guests"].includes(k))
      .map(([k, v]) => `${k}: ${v && v.value != null ? v.value : v}`).join("\n")) || "";
    await addNote(lead.id, `📅 ${ev === "BOOKING_RESCHEDULED" ? "Sesión movida" : "Sesión 1:1 reservada"}: ${cuando}\n${p.location ? "Lugar: " + p.location + "\n" : ""}${resp}`);
    if (p.endTime) {
      const full = lead.responsible_user_id ? lead : await kommo(`/leads/${lead.id}`);
      await kommo("/tasks", { method: "POST", body: JSON.stringify([{
        entity_id: lead.id, entity_type: "leads", task_type_id: 1,
        responsible_user_id: full && full.responsible_user_id || undefined,
        complete_till: Math.floor(new Date(p.endTime) / 1000) + 15 * 60,
        text: `Resultado de la sesión 1:1 con ${att.name || email}: muévelo a Pendiente de pago, Logrado o Perdido.`
      }]) });
    }
    return res.json({ ok: true, lead: lead.id });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false });
  } finally {
    await salida;
  }
};
