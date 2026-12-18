// Analítica, titulares variables y UTMs. No hace falta tocar este archivo.
(function () {
  var C = window.TL_CONFIG || {};
  var qs = new URLSearchParams(location.search);

  // --- UTMs y origen: se guardan para mandarlos a Kommo con el lead
  var KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "h"];
  var store = {};
  try { store = JSON.parse(sessionStorage.getItem("tl_src") || "{}"); } catch (e) {}
  KEYS.forEach(function (k) { if (qs.get(k)) store[k] = qs.get(k); });
  if (!store.landing) store.landing = location.pathname;
  if (!store.referrer && document.referrer) store.referrer = document.referrer;
  try { sessionStorage.setItem("tl_src", JSON.stringify(store)); } catch (e) {}
  window.TL_SRC = store;

  // --- PostHog
  if (C.POSTHOG_KEY) {
    !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once identify alias reset getFeatureFlag isFeatureEnabled onFeatureFlags setPersonProperties".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
    posthog.init(C.POSTHOG_KEY, {
      api_host: C.POSTHOG_HOST || "https://eu.i.posthog.com",
      person_profiles: "identified_only",
      capture_pageview: true,
      capture_pageleave: true,
      enable_heatmaps: true,
      session_recording: { maskAllInputs: true }
    });
  }

  // --- Píxel de Meta
  if (C.META_PIXEL_ID) {
    !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");
    fbq("init", C.META_PIXEL_ID);
    fbq("track", "PageView");
  }

  // --- Evento único para todo
  window.tlTrack = function (name, props) {
    props = Object.assign({}, props || {}, { titular: window.TL_TITULAR || null });
    try { if (window.posthog && posthog.capture) posthog.capture(name, props); } catch (e) {}
  };
  window.tlPixel = function (ev, props, id) {
    try { if (window.fbq) fbq("track", ev, props || {}, id ? { eventID: id } : undefined); } catch (e) {}
  };

  // --- Titular: ?h= del anuncio > test A/B de PostHog > "a"
  window.tlTitular = function (apply) {
    var T = C.TITULARES || {};
    var forced = (qs.get("h") || store.h || "").toLowerCase();
    function done(v) {
      if (!T[v]) v = "a";
      window.TL_TITULAR = v;
      try { if (window.posthog && posthog.register) posthog.register({ titular: v }); } catch (e) {}
      apply(T[v], v);
    }
    if (forced) return done(forced);
    if (C.POSTHOG_KEY && window.posthog && posthog.onFeatureFlags) {
      var settled = false;
      var timer = setTimeout(function () { if (!settled) { settled = true; done("a"); } }, 700);
      posthog.onFeatureFlags(function () {
        if (settled) return; settled = true; clearTimeout(timer);
        done(String(posthog.getFeatureFlag("titular") || "a"));
      });
    } else done("a");
  };

  // --- Profundidad de scroll (25/50/75/100)
  var marks = {};
  window.addEventListener("scroll", function () {
    var h = document.documentElement;
    var pct = Math.round((h.scrollTop + innerHeight) / h.scrollHeight * 100);
    [25, 50, 75, 100].forEach(function (m) { if (pct >= m && !marks[m]) { marks[m] = 1; tlTrack("scroll_" + m); } });
  }, { passive: true });

  // --- Cualquier elemento con data-track="nombre" registra el clic
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-track]");
    if (el) tlTrack(el.getAttribute("data-track"));
  });
})();
