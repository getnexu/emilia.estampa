/* Vercel Web Analytics + medición de contactos: se agrega justo antes de </head> en cada página ya generada en public/.
   La medición escucha los clics de toda la página (no cambia ningún botón):
     · whatsapp      → cualquier enlace a wa.me (con el lugar: menu, hero, flotante, catalogo, pie, …)
     · enviar_pedido → el enlace de WhatsApp que lleva el pedido armado («Quiero coordinar este pedido»)
     · agregar       → «Personalizar y agregar»
     · instagram     → enlaces al perfil de Instagram
   Cada evento va a Vercel Analytics (si el plan lo admite) y a /api/evento (totales por mes en la base de datos). */
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'public');
const ANALYTICS = '<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>\n<script defer src="/_vercel/insights/script.js"></script>\n';
const MEDICION = `<script>
(function () {
  function lugar(el) {
    if (el.closest('[role="dialog"]')) return 'mi-pedido';
    if (el.closest('header, nav')) return 'menu';
    if (el.closest('footer')) return 'pie';
    for (var x = el; x && x !== document.body; x = x.parentElement) {
      var cs = getComputedStyle(x);
      if (cs.position === 'fixed' || cs.position === 'sticky') return 'flotante';
    }
    if (el.closest('.ee-hero3')) return 'hero';
    if (el.closest('.ee-ficha')) return 'ficha-producto';
    if (el.closest('.ee-contacto')) return 'contacto';
    var s = el.closest('section');
    if (s) {
      if (s.id) return s.id;
      if (s.getAttribute('aria-label')) return s.getAttribute('aria-label');
      var t = (s.innerText || '').trim().split('\\n')[0];
      if (t) return t.split(/\\s+/).slice(0, 3).join('-');
    }
    return 'pagina';
  }
  function enviar(n, datos) {
    datos = datos || {};
    try { window.va && window.va('event', { name: n, data: datos }); } catch (e) {}
    try { if (window.gnAnuncio) { if (n === 'enviar_pedido') window.gnAnuncio('Lead', { valor: datos.total }); else if (n === 'agregar') window.gnAnuncio('AddToCart'); } } catch (e) {}
    try {
      var cuerpo = JSON.stringify({ n: n, lugar: datos.lugar });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/evento', cuerpo);
      else fetch('/api/evento', { method: 'POST', body: cuerpo, keepalive: true });
    } catch (e) {}
  }
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('a, button');
    if (!el) return;
    var href = el.getAttribute('href') || '';
    var texto = (el.innerText || el.getAttribute('aria-label') || '').trim();
    if (/wa\\.me\\//.test(href)) {
      var msg = '';
      try { msg = decodeURIComponent((href.split('text=')[1] || '').replace(/\\+/g, ' ')); } catch (err) {}
      if (/coordinar este pedido/i.test(msg)) {
        var total = (msg.match(/Total: \\$([0-9.]+)/) || [])[1];
        enviar('enviar_pedido', { lugar: lugar(el), total: total ? Number(total.replace(/\\./g, '')) : undefined });
      } else enviar('whatsapp', { lugar: lugar(el) });
    } else if (/instagram\\.com\\//.test(href)) enviar('instagram', { lugar: lugar(el) });
    /* Solo cuenta el botón de la ficha del producto: el de las tarjetas solo abre la ficha. */
    else if (/^personalizar y agregar$/i.test(texto) && el.closest('.ee-ficha')) enviar('agregar', { lugar: lugar(el) });
  }, true);
})();
</script>
`;

/* Aviso de cookies y píxeles de anuncios (solo con ID configurado y si la persona acepta) + enlace a la política en el pie. */
const COOKIES = `<script>window.GN_MEDICION = { metaPixel: '1150478710689668', google: '', privacidad: '/privacidad', color: '#9E3560' };</script>
<script defer src="/js/consentimiento.js"></script>
<script>
(function () {
  var n = 0, t = setInterval(function () {
    var f = document.querySelector('footer');
    if (f && !f.querySelector('.ee-privacidad')) {
      var p = document.createElement('p');
      p.className = 'ee-privacidad';
      p.style.cssText = 'margin:12px 0 0;text-align:center;font-size:13px';
      p.innerHTML = '<a href="/privacidad" style="color:inherit;text-decoration:underline">Privacidad y cookies</a>';
      f.appendChild(p);
    }
    if ((f && f.querySelector('.ee-privacidad')) || ++n > 40) clearInterval(t);
  }, 250);
})();
</script>
`;

const paginas = fs.readdirSync(OUT).filter(f => f.endsWith('.html'));
for (const rel of paginas) {
  const f = path.join(OUT, rel), html = fs.readFileSync(f, 'utf8');
  if (html.split('</head>').length !== 2) { console.error(rel + ': no tiene un único </head>.'); process.exit(1); }
  const extra = (rel === 'index.html' || rel === 'ig.html') ? MEDICION + COOKIES : '';
  fs.writeFileSync(f, html.replace('</head>', () => ANALYTICS + extra + '</head>'));
}
console.log('Web Analytics en:', paginas.join(', '), '· medición de contactos y aviso de cookies en index.html e ig.html');
