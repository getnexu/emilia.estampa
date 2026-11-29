/* Medición de anuncios con consentimiento · hecho por GetNexus (getnexus.cl)
 *
 * El píxel de Meta y Google (Ads o GA4) se cargan SOLO si su ID está configurado Y la persona acepta
 * en el aviso de cookies. Con los ID vacíos no se carga nada de terceros y el aviso no aparece.
 * Vercel Web Analytics sigue midiendo visitas sin cookies, como siempre.
 *
 * Configuración (antes de este script):
 *   <script>window.GN_MEDICION = { metaPixel: '', google: '', privacidad: '/privacidad', color: '#5E3691' };</script>
 *     metaPixel  ID del píxel de Meta (Administrador de eventos), p. ej. '1234567890123456'
 *     google     ID de Google Ads ('AW-…') o de Google Analytics 4 ('G-…')
 *
 * Eventos (nombres estándar de Meta): Contact al abrir WhatsApp (enlaces y ventanas), y los que la página
 * avise con window.gnAnuncio('Lead' | 'Schedule' | 'AddToCart' | …, { valor }).
 * Para revisar el diseño del aviso sin ID: agrega ?probar-cookies a la dirección.
 */
(function () {
  var C = window.GN_MEDICION || {};
  var CLAVE = 'gn-cookies'; // 'si' | 'no'
  var probar = /[?&]probar-cookies\b/.test(location.search);
  var terceros = !!(C.metaPixel || C.google);
  var activos = false, cola = [];

  function leer() { try { return localStorage.getItem(CLAVE); } catch (e) { return null; } }
  function guardar(v) { try { v == null ? localStorage.removeItem(CLAVE) : localStorage.setItem(CLAVE, v); } catch (e) {} }
  function cargar(src) { var s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s); }

  function activar() {
    if (activos || !terceros) return;
    activos = true;
    if (C.metaPixel) {
      var f = window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
      if (!window._fbq) window._fbq = f;
      f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
      cargar('https://connect.facebook.net/en_US/fbevents.js');
      fbq('init', C.metaPixel); fbq('track', 'PageView');
    }
    if (C.google) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { dataLayer.push(arguments); };
      cargar('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(C.google));
      gtag('js', new Date()); gtag('config', C.google);
    }
    cola.splice(0).forEach(function (e) { enviar(e[0], e[1]); });
  }

  function enviar(evento, datos) {
    datos = datos || {};
    var extra = datos.valor ? { value: datos.valor, currency: 'CLP' } : {};
    if (window.fbq) fbq('track', evento, extra);
    if (window.gtag) gtag('event', evento, extra);
  }

  // Lo que la página quiera medir. Antes de aceptar queda en espera (se pierde si la persona rechaza).
  window.gnAnuncio = function (evento, datos) {
    if (!evento || !terceros) return;
    if (activos) enviar(evento, datos); else if (cola.length < 20) cola.push([evento, datos]);
  };

  // WhatsApp: clics en enlaces y ventanas abiertas por código.
  var ultimo = 0;
  function contacto() { var t = Date.now(); if (t - ultimo > 1500) { ultimo = t; window.gnAnuncio('Contact'); } }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="wa.me/"], a[href*="api.whatsapp.com"]');
    if (a) contacto();
    var pref = e.target.closest && e.target.closest('[data-cookies-preferencias]');
    if (pref) { e.preventDefault(); guardar(null); aviso(true); }
  }, true);
  var abrir = window.open;
  window.open = function (url) {
    try { if (/wa\.me\/|api\.whatsapp\.com/.test(String(url))) contacto(); } catch (e) {}
    return abrir.apply(window, arguments);
  };

  // ── Aviso ──
  function estilos() {
    if (document.getElementById('gn-cookies-css')) return;
    var c = C.color || '#111827';
    var st = document.createElement('style'); st.id = 'gn-cookies-css';
    st.textContent = '.gn-cookies{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:560px;margin:0 auto;'
      + 'display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;padding:14px 16px;border-radius:16px;background:#fff;color:#1f2937;'
      + 'box-shadow:0 18px 50px rgba(0,0,0,.22);font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;border:1px solid rgba(0,0,0,.08)}'
      + '.gn-cookies p{margin:0;flex:1 1 260px}.gn-cookies a{color:' + c + ';font-weight:600}'
      + '.gn-cookies div{display:flex;gap:8px;margin-left:auto}'
      + '.gn-cookies button{font:inherit;font-weight:600;height:40px;padding:0 16px;border-radius:999px;cursor:pointer;border:1px solid rgba(0,0,0,.15);background:#fff;color:#1f2937}'
      + '.gn-cookies button[data-c="si"]{background:' + c + ';border-color:' + c + ';color:#fff}'
      + '@media (max-width:480px){.gn-cookies div{width:100%}.gn-cookies button{flex:1}}';
    document.head.appendChild(st);
  }
  function aviso(forzar) {
    if ((!terceros && !probar) || document.querySelector('.gn-cookies')) return;
    if (!forzar && leer() != null && !probar) return;
    estilos();
    var el = document.createElement('div');
    el.className = 'gn-cookies'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Cookies');
    el.innerHTML = '<p>Usamos cookies de Meta y Google para saber si nuestros anuncios funcionan. Solo se activan si aceptas. '
      + '<a href="' + (C.privacidad || '/privacidad') + '#cookies">Más información</a></p>'
      + '<div><button type="button" data-c="no">Rechazar</button><button type="button" data-c="si">Aceptar</button></div>';
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]'); if (!b) return;
      guardar(b.dataset.c); el.remove();
      if (b.dataset.c === 'si') activar(); else { cola = []; if (activos) location.reload(); }
    });
    document.body.appendChild(el);
  }

  if (leer() === 'si') activar();
  // No tapa la portada al entrar: aparece al bajar un poco o a los 10 s.
  function iniciar() {
    if ((leer() != null && !probar) || (!terceros && !probar)) return;
    var listo = false;
    function mostrar() { if (listo) return; listo = true; removeEventListener('scroll', alBajar); aviso(); }
    function alBajar() { if (scrollY > innerHeight * 0.5) mostrar(); }
    addEventListener('scroll', alBajar, { passive: true }); setTimeout(mostrar, probar ? 800 : 10000);
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', iniciar) : iniciar();
})();
