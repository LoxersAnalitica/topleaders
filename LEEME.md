# Landing Top Leaders Real Estate — puesta en marcha

Embudo: **anuncio / reel → landing (formulario) → página de gracias (vídeo + agenda Cal.com) → sesión 1:1 → programa 1.000 € → si no, kit 97 €**

```
index.html          Landing con formulario (titular variable a/b/c)
gracias.html        Página de gracias: vídeo (cuando exista) + agenda + descarga directa
privacidad.html     Texto legal base — RELLENAR los [CORCHETES]
config.js           ← lo único público que se toca (PostHog, píxel, Cal.com, vídeo, titulares)
tl.js               Analítica y titulares (no tocar)
api/lead.js         Crea el lead en Kommo, etapa "Guía descargada"
api/cal.js          Webhook de Cal.com: mueve el lead a "Llamada agendada"
guia-50-objeciones.pdf   La guía (enlace /llamada dentro del PDF → /gracias#agenda)
```

## 1. Subir a Vercel (10 min)
1. En la terminal, dentro de esta carpeta: `npx vercel` → crea el proyecto con el nombre **topleaders-realestate**.
   Si ese subdominio está cogido, dime cuál te da Vercel y regenero el PDF con el enlace nuevo
   (el PDF apunta a `https://topleaders-realestate.vercel.app/llamada`).
2. `npx vercel --prod` para publicar.

## 2. Kommo: pipeline exclusivo
Crea un pipeline **«Top Leaders · Guía»** con estas etapas:
1. Guía descargada
2. Contactado (WhatsApp)
3. Llamada agendada
4. Llamada hecha
5. Programa 1.000 € (ganado)
6. Kit 97 € (ganado)
7. No encaja (perdido)

Después: *Ajustes → Integraciones → Crear integración privada* → copia el **token de larga duración**.
Para sacar los ids del pipeline y las etapas pásame el token o abre `https://TUSUBDOMINIO.kommo.com/api/v4/leads/pipelines` con la sesión iniciada.

Variables de entorno en Vercel (*Project → Settings → Environment Variables*):

| Variable | Valor |
|---|---|
| KOMMO_SUBDOMAIN | lo que va antes de `.kommo.com` |
| KOMMO_TOKEN | token de larga duración |
| KOMMO_PIPELINE_ID | id del pipeline nuevo |
| KOMMO_STATUS_GUIA | id de la etapa «Guía descargada» |
| KOMMO_STATUS_LLAMADA | id de la etapa «Llamada agendada» |
| CAL_WEBHOOK_SECRET | una frase secreta cualquiera (la misma que en Cal.com) |

Sin token la web funciona igual (el lead llega a /gracias), pero no entra en Kommo.

### Automatizaciones en Kommo (Salesbot / embudo digital de la etapa «Guía descargada»)
- **Al entrar:** email con el enlace a la guía (no adjunto, para que no pese ni caiga en spam) + WhatsApp con el mismo enlace.
  Enlace: `https://topleaders-realestate.vercel.app/guia-50-objeciones.pdf`
- **A las 24 h** si sigue en «Guía descargada»: WhatsApp ofreciendo la sesión 1:1 → `…vercel.app/sesion`
- **A las 48 h** si sigue igual: segundo mensaje, más directo, con 2 huecos concretos.
- Ojo: por WhatsApp Business API, los mensajes fuera de la ventana de 24 h necesitan **plantilla aprobada**. Hay que dar de alta las plantillas antes de lanzar.

## 3. Cal.com
1. Crea el evento «Sesión de captación 1:1» de 30 min (Google Meet o Zoom), con 2–3 preguntas: zona, captaciones al mes, % en exclusiva.
2. Pon su enlace en `config.js` → `CAL_LINK` (ej. `pedro-castro/sesion-captacion`).
3. *Settings → Developer → Webhooks* → URL `https://topleaders-realestate.vercel.app/api/cal`, eventos *Booking created / rescheduled / cancelled*, secret = `CAL_WEBHOOK_SECRET`.

Mientras `CAL_LINK` esté vacío, la página de gracias muestra un botón de WhatsApp para reservar.

## 4. Analítica propia (PostHog, gratis)
1. Crea cuenta en **eu.posthog.com** → copia la *Project API key* (`phc_…`) en `config.js` → `POSTHOG_KEY`.
2. Activa *Session replay* y *Heatmaps* en los ajustes del proyecto.
3. **Test de titulares:** *Experiments → New* con feature flag **`titular`** y variantes `a`, `b`, `c`. Métrica: evento `lead_enviado`.
4. Embudo recomendado (*Insights → Funnel*): `$pageview` (landing) → `form_start` → `lead_enviado` → `gracias_vista` → `llamada_reservada`.

Eventos que se registran: `form_start`, `form_error`, `lead_enviado`, `gracias_vista`, `cta_*`, `scroll_25/50/75/100`, `vsl_play`, `vsl_25…100`, `descarga_directa`, `llamada_reservada`.
Cada evento lleva el titular visto, y el lead se identifica por email, así que puedes ver la grabación de la sesión de cada persona que descarga.

## 5. Anuncios
- URL del anuncio: `https://topleaders-realestate.vercel.app/?h=b&utm_source=meta&utm_medium=paid&utm_campaign=guia&utm_content=NOMBRE_CREATIVIDAD`
- `?h=` fuerza el titular para que cuadre con el ángulo del anuncio. Sin `?h=`, decide el test A/B.
- Píxel: pon el id en `config.js` → `META_PIXEL_ID`. Se envía `Lead` al rellenar el formulario y `Schedule` al reservar la sesión.
- Las UTM llegan a la nota del lead en Kommo y como etiqueta `camp:…`.

## 6. Vídeo de la página de gracias
Cuando grabes el vídeo, lo edito y lo subimos a `/video/vsl.mp4` (o a YouTube oculto). Después se pone la ruta en `config.js` → `VSL_URL`.
