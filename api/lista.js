// POST /api/lista  -> lista de espera del programa (página /lista). Guarda en Kommo y en Brevo a la vez.
// Brevo: formulario "Web - Lista de espera" (sin captcha ni correo de confirmación; no borrarlo), que mete en la lista "TL · Lista de espera" (6).
// Responde ok si al menos uno de los dos lo ha guardado; si no, la página pide reintentar.
const { readJson } = require("./_kommo");
const { ETAPA, limpiar, valido, origen, guardarEnKommo, altaEnBrevo, falla } = require("./_programa");

const FORM_LISTA = "https://28de3882.sibforms.com/v2/serve/MUIFACqYkAajyx-EtBjYiPVDuSxoDGoSElQ4-0tXYnKPFNfYrpCyaGgcvzqX2DGVsYZhhwJcsZvYZMMRMNv9rQjG3pdxaVYWmvke-o-E7BtQBeS11qh0FmK9WOjO9Whjg3rZRyW0BNIgGhbKG_KHe_lZ5soHXGMLslmXYGLh8Q3Cx2b1DUOnKy389blF7_A9tmJb9WL91g_JTJkeww==";

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const b = await readJson(req), d = limpiar(b);
  if (!valido(d) || b.acepta !== true) return res.status(400).json({ ok: false, error: "faltan datos" });

  const [kommo, brevo] = await Promise.all([
    guardarEnKommo({
      ...d, etapa: ETAPA.lista, titulo: "Lista de espera", etiquetas: ["lista-espera-enero-2027"],
      nota: `Se ha apuntado a la lista de espera del programa.\nWhatsApp: ${d.tel || "-"}\n${origen(d.o)}`
    }).catch(falla("LISTA kommo")),
    altaEnBrevo(FORM_LISTA, d).catch(falla("LISTA brevo"))
  ]);
  return res.status(kommo || brevo ? 200 : 502).json({ ok: kommo || brevo, kommo, brevo });
};
