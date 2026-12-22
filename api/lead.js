// POST /api/lead  -> manda el lead a dos sitios a la vez, Kommo y Brevo. Si uno falla, el otro sigue.
// Brevo: alta en la lista de la guía (ver _brevo.js). Kommo: crea (o reutiliza) el contacto y abre un lead en el pipeline de Top Leaders,
// etapa "Guía descargada". Las automatizaciones de Kommo (email + WhatsApp + seguimiento 24/48 h)
// se disparan al entrar el lead en esa etapa.
const { kommo, findContactByEmail, leadsOfContactInPipeline, addNote, readJson } = require("./_kommo");
const { altaGuia } = require("./_brevo");
const { ETAPA } = require("./_programa");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const b = await readJson(req);
  const email = String(b.email || "").trim().toLowerCase();
  const nombre = String(b.nombre || "").trim().slice(0, 80);
  const tel = String(b.telefono || "").replace(/[^\d+]/g, "").slice(0, 20);
  const perfil = String(b.perfil || "").slice(0, 60);
  const o = b.origen || {};
  if (!email || !nombre) return res.status(400).json({ ok: false, error: "faltan datos" });

  const [k, m] = await Promise.all([
    aKommo({ email, nombre, tel, perfil, o, titular: b.titular }).catch(e => { console.error(e); return { ok: false }; }),
    altaGuia({ email, nombre, perfil }).catch(e => { console.error(e); return false; })
  ]);
  return res.status(200).json({ ...k, brevo: m }); // aunque falle algo, el usuario sigue a /gracias
};

async function aKommo({ email, nombre, tel, perfil, o, titular }) {
  const P = process.env.KOMMO_PIPELINE_ID, S = process.env.KOMMO_STATUS_GUIA;
  if (!process.env.KOMMO_TOKEN) { console.log("LEAD (Kommo sin configurar)", { nombre, email, tel, perfil, o }); return { ok: true, kommo: false }; }

  const tags = [{ name: "guia-50-objeciones" }, { name: perfil || "sin-perfil" }];
  if (o.utm_campaign) tags.push({ name: "camp:" + o.utm_campaign });
  if (titular) tags.push({ name: "titular:" + titular });

  const contact = await findContactByEmail(email);
  if (contact) {
    const prev = await leadsOfContactInPipeline(contact, P);
    if (prev.length) { // ya estaba: no duplicamos, dejamos nota
      // Si solo estaba en la lista de espera, pasa a "Guía descargada" para que Kommo le mande la guía.
      if (String(prev[0].status_id) === ETAPA.lista)
        await kommo(`/leads/${prev[0].id}`, { method: "PATCH", body: JSON.stringify({ status_id: Number(S) }) });
      await addNote(prev[0].id, `Ha vuelto a descargar la guía (${new Date().toLocaleString("es-ES", { timeZone: "Europe/Madrid" })}).`);
      return { ok: true, lead: prev[0].id, repetido: true };
    }
  }
  const contactPart = contact ? { id: contact.id } : {
    first_name: nombre,
    custom_fields_values: [
      { field_code: "EMAIL", values: [{ value: email, enum_code: "WORK" }] },
      ...(tel ? [{ field_code: "PHONE", values: [{ value: tel, enum_code: "WORK" }] }] : [])
    ]
  };
  const created = await kommo("/leads/complex", {
    method: "POST",
    body: JSON.stringify([{
      name: `Guía 50 objeciones · ${nombre}`,
      pipeline_id: Number(P), status_id: Number(S),
      _embedded: { contacts: [contactPart], tags }
    }])
  });
  const leadId = created && created[0] && created[0].id;
  const lines = [
    `Perfil: ${perfil || "-"}`, `WhatsApp: ${tel || "-"}`, `Titular visto: ${titular || "-"}`,
    `Origen: ${o.utm_source || "-"} / ${o.utm_medium || "-"} / ${o.utm_campaign || "-"} / ${o.utm_content || "-"}`,
    o.referrer ? `Referrer: ${o.referrer}` : null
  ].filter(Boolean);
  if (leadId) await addNote(leadId, lines.join("\n"));
  return { ok: true, lead: leadId };
}
