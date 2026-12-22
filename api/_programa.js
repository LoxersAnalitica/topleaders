// Lo que comparten la lista de espera (lista.js) y la solicitud de plaza (aplicar.js).
const { kommo, findContactByEmail, leadsOfContactInPipeline, addNote } = require("./_kommo");

// Etapas de Kommo del pipeline «Top Leaders · Guía» para quien viene por el programa (creadas el 22/12/2026).
const ETAPA = {
  guia: process.env.KOMMO_STATUS_GUIA,
  lista: process.env.KOMMO_STATUS_LISTA || "116276196",
  solicitud: process.env.KOMMO_STATUS_SOLICITUD || "116276204"
};

const limpiar = b => ({
  email: String(b.email || "").trim().toLowerCase(),
  nombre: String(b.nombre || "").trim().slice(0, 80),
  tel: String(b.telefono || "").replace(/[^\d+]/g, "").slice(0, 20),
  o: b.origen || {}
});
const valido = d => d.nombre && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email);
const origen = o => `Origen: ${o.utm_source || "-"} / ${o.utm_medium || "-"} / ${o.utm_campaign || "-"} / ${o.utm_content || "-"}`;

// Cada recorrido tiene su etapa y sus emails: "Lista de espera" y
// "Solicitud de plaza". Quien ya tenía un lead en la guía o en la lista
// pasa a la nueva; si va más adelante (llamada agendada, etc.), solo se le añaden etiquetas y nota.
// NUNCA en "Guía descargada": al entrar ahí saltan los emails de la guía.
async function guardarEnKommo({ email, nombre, tel, etapa, titulo, etiquetas, nota }) {
  const P = process.env.KOMMO_PIPELINE_ID, S = etapa;
  if (!process.env.KOMMO_TOKEN || !P) throw new Error("Kommo sin configurar");
  const nuevas = etiquetas.map(name => ({ name }));
  const contact = await findContactByEmail(email);
  // findContactByEmail puede devolver un parecido: solo vale si el email coincide.
  const mismo = contact && (contact.custom_fields_values || []).some(f => f.field_code === "EMAIL" && f.values.some(v => String(v.value).toLowerCase() === email));
  if (mismo) {
    const prev = (await leadsOfContactInPipeline(contact, P)).pop();
    if (prev) {
      const previas = [ETAPA.guia, ETAPA.lista];
      const mover = S && String(prev.status_id) !== String(S) && previas.includes(String(prev.status_id));
      const tags = (prev._embedded && prev._embedded.tags || []).map(t => ({ id: t.id }));
      await kommo(`/leads/${prev.id}`, { method: "PATCH", body: JSON.stringify({ ...(mover ? { status_id: Number(S) } : {}), _embedded: { tags: [...tags, ...nuevas] } }) });
      await addNote(prev.id, nota);
      return true;
    }
  }
  if (!S) throw new Error("falta el id de la etapa de Kommo");
  const creado = await kommo("/leads/complex", {
    method: "POST",
    body: JSON.stringify([{
      name: `${titulo} · ${nombre}`,
      pipeline_id: Number(P), status_id: Number(S),
      _embedded: {
        contacts: [mismo ? { id: contact.id } : {
          first_name: nombre,
          custom_fields_values: [
            { field_code: "EMAIL", values: [{ value: email, enum_code: "WORK" }] },
            ...(tel ? [{ field_code: "PHONE", values: [{ value: tel, enum_code: "WORK" }] }] : [])
          ]
        }],
        tags: nuevas
      }
    }])
  });
  const id = creado && creado[0] && creado[0].id;
  if (!id) return false;
  await addNote(id, nota);
  return true;
}

// Alta en una lista de Brevo enviando su formulario público (sin captcha). Mismo método que _brevo.js.
async function altaEnBrevo(url, { email, nombre }, extra = {}) {
  if (!url) throw new Error("falta la dirección del formulario de Brevo");
  const r = await fetch(url + "?isAjax=1", {
    method: "POST",
    signal: AbortSignal.timeout(5000),
    headers: { Accept: "application/json" },
    body: new URLSearchParams({ EMAIL: email, NOMBRE: nombre.split(/\s+/)[0], ...extra, email_address_check: "", locale: "es" })
  });
  const j = await r.json().catch(() => null);
  if (r.ok && j && j.success === true) return true;
  throw new Error(`Brevo ${r.status}`);
}

const falla = donde => e => { console.error(donde, e); return false; };

module.exports = { ETAPA, limpiar, valido, origen, guardarEnKommo, altaEnBrevo, falla };
