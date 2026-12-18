// ============================================================
//  CONFIGURACIÓN PÚBLICA — lo único que hay que tocar
//  (las claves privadas de Kommo van en Vercel, no aquí)
// ============================================================
window.TL_CONFIG = {
  // PostHog (analítica propia: embudos, grabaciones de sesión, mapas de calor, test A/B)
  // Crea el proyecto en https://eu.posthog.com y pega aquí la "Project API key" (empieza por phc_)
  POSTHOG_KEY: "phc_D8Hb6Bqw3b77audS9KAbH24vSCRh3T6w7oGHD3eZ2rah",
  POSTHOG_HOST: "https://eu.i.posthog.com",

  // Píxel de Meta (opcional, para optimizar anuncios a "Lead" y "Schedule")
  META_PIXEL_ID: "",

  // Cal.com: el enlace de tu evento de 30 min, sin https://cal.com/
  // Ejemplo: "pedro-castro/sesion-captacion"
  CAL_LINK: "pedro-pablo-castro-escudero-cqe8om/llamada-1-a-1-con-pedro-top-leaders",

  // Vídeo de la página de gracias (VSL). Déjalo vacío hasta que lo tengamos.
  // Puede ser un .mp4 subido a /video/ o un enlace de YouTube/Vimeo embebido.
  VSL_URL: "",

  // WhatsApp de respaldo (sin + ni espacios)
  WHATSAPP: "34648847599",

  // Titulares del test A/B. El anuncio puede forzar uno con ?h=a, ?h=b o ?h=c
  TITULARES: {
    a: {
      h1: "Las 50 objeciones que te hacen perder exclusivas <span>y qué responder a cada una</span>",
      sub: "La guía gratuita para profesionales inmobiliarios que quieren firmar en exclusiva sin presionar al propietario y sin bajar honorarios."
    },
    b: {
      h1: "Deja de oír «me lo tengo que pensar» <span>cuando pides la exclusiva</span>",
      sub: "Las 50 objeciones más frecuentes de los propietarios en España, por qué aparecen y la respuesta exacta para cada una."
    },
    c: {
      h1: "Capta en exclusiva <span>sin bajar honorarios ni presionar</span>",
      sub: "Guía gratuita: el método de 6 pasos y las respuestas a las 50 objeciones que más exclusivas cuestan."
    }
  }
};
