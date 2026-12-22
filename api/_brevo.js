// Email marketing con Brevo, sin clave de API: el alta se hace enviando los datos a dos formularios
// públicos de Brevo (Brevo > Marketing > Formularios). Cada formulario mete el contacto en su lista:
//   "Web - Guía (alta)"      -> lista "TL · Guía" (3): dispara la secuencia de emails
//   "Web - Llamada agendada" -> lista "TL · Llamada agendada" (4): corta la secuencia
// Si se borran o rehacen los formularios en Brevo, hay que cambiar aquí sus direcciones.
// No activar reCAPTCHA en ellos: el alta desde el servidor dejaría de funcionar.
const BASE = "https://28de3882.sibforms.com/v2/serve/";
const FORM_GUIA = BASE + "MUIFAIAw5VK_B3-wpU4gdZ8JLkqD6PB75W_JFM1bzBVjiPKzWQXZ3Ho86TFdMsqBV-c51vHx0uS0xX7z6oWR1SiY74TGXXtGxNTW1oESBSFnu9yk0muAkTmwDe9pNCMhj20OsIskklGl0vP-0ROuVfMBumhuITmo9yWF_1gMCJ5nIy_2clul1QfMPiobq04jtqKvzN88lqrXQR2BbA==";
const FORM_LLAMADA = BASE + "MUIFADCftbzPz0QCAAbscXuAXdx3NmV4zce9Ovd586Cie5n_m4WA5ObLAoccs0tMw5IuSmgCaTIKHpFJrn02jWyx8NT1ydx_ASyBYkwPU679U0v7u3w3lXTeGiFPfxRn_A2kd2vFidCYZI3Abc9bMvXPcSJc-l9XEVO_cT-3NLLP4HI1W0wapOXHiPO-5S4qUj4vAYI4M6EwWhfZsA==";

async function enviar(url, campos) {
  const r = await fetch(url + "?isAjax=1", {
    method: "POST",
    signal: AbortSignal.timeout(5000),
    headers: { Accept: "application/json" },
    body: new URLSearchParams({ ...campos, email_address_check: "", locale: "es" })
  });
  const texto = await r.text();
  let j = null; try { j = JSON.parse(texto); } catch {}
  if (r.ok && j && j.success === true) return true;
  throw new Error(`Brevo ${r.status}: ${texto.slice(0, 300)}`);
}

// Alta en la lista de la guía. Solo se llama con la casilla de privacidad marcada.
async function altaGuia({ email, nombre, perfil }) {
  return enviar(FORM_GUIA, { EMAIL: email, NOMBRE: nombre.split(/\s+/)[0], ...(perfil ? { PERFIL: perfil } : {}) });
}

// Al reservar la sesión entra en la lista "Llamada agendada", que saca al contacto de la secuencia.
// El formulario crea el contacto si no existe, y reservar no es aceptar comunicaciones:
// llamar solo con quien ya era lead (lo comprueba cal.js).
async function marcarLlamada(email) {
  if (!email) return false;
  return enviar(FORM_LLAMADA, { EMAIL: email });
}

module.exports = { altaGuia, marcarLlamada };
