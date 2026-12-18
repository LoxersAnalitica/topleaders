// POST /api/lead  -> crea (o reutiliza) el contacto y abre un lead en el pipeline de Top Leaders,
// etapa "Guía descargada". Las automatizaciones de Kommo (email + WhatsApp + seguimiento 24/48 h)
// se disparan al entrar el lead en esa etapa.
const { kommo, findContactByEmail, leadsOfContactInPipeline, addNote, readJson } = require("./_kommo");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const b = await readJson(req);
  const email = String(b.email || "").trim().toLowerCase();
  const nombre = String(b.nombre || "").trim().slice(0, 80);
  const tel = String(b.telefono || "").replace(/[^\d+]/g, "").slice(0, 20);
  const perfil = String(b.perfil || "").slice(0, 60);
  const o = b.origen || {};
  if (!email || !nombre) return res.status(400).json({ ok: false, error: "faltan datos" });

  const P = process.env.KOMMO_PIPELINE_ID, S = process.env.KOMMO_STATUS_GUIA;
  if (!process.env.KOMMO_TOKEN) { console.log("LEAD (Kommo sin configurar)", { nombre, email, tel, perfil, o }); return res.json({ ok: true, kommo: false }); }

  try {
    const tags = [{ name: "guia-50-objeciones" }, { name: perfil || "sin-perfil" }];
    if (o.utm_campaign) tags.push({ name: "camp:" + o.utm_campaign });
    if (b.titular) tags.push({ name: "titular:" + b.titular });

    const contact = await findContactByEmail(email);
    if (contact) {
      const prev = await leadsOfContactInPipeline(contact, P);
      if (prev.length) { // ya estaba: no duplicamos, dejamos nota
        await addNote(prev[0].id, `Ha vuelto a descargar la guía (${new Date().toLocaleString("es-ES", { timeZone: "Europe/Madrid" })}).`);
        return res.json({ ok: true, lead: prev[0].id, repetido: true });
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
      `Perfil: ${perfil || "-"}`, `WhatsApp: ${tel || "-"}`, `Titular visto: ${b.titular || "-"}`,
      `Origen: ${o.utm_source || "-"} / ${o.utm_medium || "-"} / ${o.utm_campaign || "-"} / ${o.utm_content || "-"}`,
      o.referrer ? `Referrer: ${o.referrer}` : null
    ].filter(Boolean);
    if (leadId) await addNote(leadId, lines.join("\n"));
    return res.json({ ok: true, lead: leadId });
  } catch (e) {
    console.error(e);
    return res.status(200).json({ ok: false }); // el usuario sigue a /gracias igualmente
  }
};
