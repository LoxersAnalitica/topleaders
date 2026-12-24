// POST /api/aplicar  -> solicitud de plaza en el programa (página /aplicar).
// Kommo es lo que cuenta: ahí lee Pedro las respuestas antes de la llamada. Si Kommo falla, se pide reintentar.
// Brevo: formulario "Web - Solicitud de plaza" (sin captcha ni correo de confirmación; no borrarlo), lista "TL · Solicitud de plaza" (9):
// dispara los correos de la solicitud según ENCAJA (Sí/No) y evita el de "hoy se cierra" a quien ya ha solicitado.
// Al reservar en Cal.com, api/cal.js pasa el lead a "Llamada agendada".
const { readJson } = require("./_kommo");
const { ETAPA, limpiar, valido, origen, guardarEnKommo, altaEnBrevo, falla } = require("./_programa");

const FORM_SOLICITUD = "https://28de3882.sibforms.com/v2/serve/MUIFADpi-NH84NwqQdPhO8zZGrBnqzxHxw9YNTg1BmY3-1xlUuNUF1qMwIN_w2KlAntMDzIo0YmmBzozGvcW4ZONGxRPDrT6Yh7oIoJV4SQcZLK8GqRBoHDVdtlLbJEp-38bJRa-RDxcOFU8qelhkpAf6-cWt8UnksfPqhGvrCjR6kqUguD6-MXkxd8Lmm8MYBWgTXozzjIsZZ-MMA==";

const PREGUNTAS = {
  perfil: "Perfil", pais: "País", captaciones: "Captaciones al mes", exclusivas: "En exclusiva",
  freno: "Qué le frena", inversion: "Invertiría al menos 500 €", tiempo: "3 horas a la semana"
};

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const b = await readJson(req), d = limpiar(b), r = b.respuestas || {};
  if (!valido(d) || b.acepta !== true || !r.inversion || !r.tiempo) return res.status(400).json({ ok: false, error: "faltan datos" });

  const apto = r.inversion !== "Ahora no" && r.tiempo === "Sí";
  const lineas = Object.keys(PREGUNTAS).map(k => `${PREGUNTAS[k]}: ${String(r[k] || "-").slice(0, 600)}`);
  const [kommo, brevo] = await Promise.all([
    guardarEnKommo({
      ...d, etapa: ETAPA.solicitud, titulo: "Solicitud de plaza", etiquetas: ["programa-enero-2027", apto ? "solicitud-encaja" : "solicitud-no-encaja"],
      nota: [apto ? "📝 Solicita plaza en el programa. Ha visto el calendario." : "📝 Solicita plaza, pero ahora no encaja. No ha visto el calendario.", ...lineas, `WhatsApp: ${d.tel || "-"}`, origen(d.o)].join("\n")
    }).catch(falla("APLICAR kommo")),
    altaEnBrevo(FORM_SOLICITUD, d, { ENCAJA: apto ? "Sí" : "No" }).catch(falla("APLICAR brevo"))
  ]);
  return res.status(kommo ? 200 : 502).json({ ok: kommo, apto, brevo });
};
