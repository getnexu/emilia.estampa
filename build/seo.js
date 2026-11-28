/* EMILIA ESTAMPA — lo que necesita Google (y las vistas previas al compartir el link).
   Corre después de build.js y antes de analytics.js, sobre public/:
     · index.html trae texto real desde el primer byte: dentro de #root va el catálogo en HTML (categorías,
       productos con precio, cómo pedir, entregas, preguntas y contacto). React lo reemplaza al cargar.
     · título y descripción con los productos, URL canónica, Open Graph / Twitter (imagen 1200×630),
       datos de negocio local (JSON-LD), favicon e ícono para iPhone, lang es-CL.
     · robots.txt (sin el panel) y sitemap.xml.
   El catálogo se lee de la base de datos (lo publicado desde el panel); si no hay conexión, del inventario base. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const sharp = require('sharp');

const OUT = path.join(__dirname, '..', 'public');
const SITIO = 'https://www.emiliaestampa.cl';
const WHATSAPP = '56922575539';
const INSTAGRAM = 'https://www.instagram.com/emilia.estampa/';
const TITULO = 'Agendas, tazas y chapitas personalizadas en Santiago | Emilia Estampa';
const DESCRIPCION = 'Agendas, cuadernos, tazas, botellas, chapitas, stickers y recuerdos personalizados, hechos por encargo en Renca, Santiago. Arma tu pedido y lo coordinamos por WhatsApp.';
const H1 = 'Productos personalizados en Renca, Santiago';
/* Títulos de cada categoría con las palabras que la gente busca. */
const TITULOS_CAT = {
  papeleria: 'Agendas, cuadernos y planners personalizados',
  emprendimiento: 'Para emprendedores: tarjetas, stickers y cuadros QR',
  sublimacion: 'Tazas, botellas y poleras personalizadas',
  box: 'Box de regalo personalizados',
  souvenir: 'Chapitas, llaveros y recuerdos para eventos',
};

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CLP = n => '$' + Number(n).toLocaleString('es-CL');

function inventarioBase() {
  const f = fs.readdirSync(path.join(OUT, 'a')).find(x => x.startsWith('da29b89c') && x.endsWith('.js'));
  if (!f) throw new Error('No se encontró el inventario base (da29b89c).');
  const win = { location: { protocol: 'file:' } }; win.window = win;
  try { vm.runInContext(fs.readFileSync(path.join(OUT, 'a', f), 'utf8'), vm.createContext(win)); } catch (e) { /* el resto del archivo necesita el navegador */ }
  if (!win.EE_CATALOGO || !Array.isArray(win.EE_CATALOGO.productos)) throw new Error('El inventario base no tiene productos.');
  return win.EE_CATALOGO;
}

async function catalogoPublicado() {
  try {
    const { redis, hayBD } = require('../api/_bd.js');
    if (!hayBD()) return null;
    const raw = await Promise.race([redis(['GET', 'ee:catalogo']), new Promise((_, n) => setTimeout(() => n(new Error('tiempo')), 8000))]);
    const d = raw ? JSON.parse(raw) : null;
    return d && Array.isArray(d.productos) && d.productos.length ? d : null;
  } catch (e) { console.log('SEO: sin base de datos (' + e.message + '), se usa el inventario base.'); return null; }
}

const precioDesde = p => {
  const ps = [p.precio, ...(p.opciones || []).map(o => o.precio)].filter(x => x != null);
  return ps.length ? Math.min(...ps) : null;
};

(async () => {
  const base = inventarioBase();
  const publicado = await catalogoPublicado();
  const remoto = publicado && publicado.productos;
  const productos = (remoto || base.productos).filter(p => !p.oculto && precioDesde(p) != null);
  console.log('SEO: catálogo', remoto ? 'publicado desde el panel' : 'base', '·', productos.length, 'productos con precio');

  /* ---------- Texto real dentro de #root ---------- */
  const grupos = base.categorias.map(c => ({ c, items: productos.filter(p => p.cat === c.id) })).filter(g => g.items.length);
  const item = p => {
    const desde = precioDesde(p), unidad = (p.opciones && p.opciones.length ? p.opciones.find(o => o.precio === desde) || p : p).unidad || p.unidad;
    return '<li><h3>' + esc(p.nombre) + (p.formato ? ' <small>' + esc(p.formato) + '</small>' : '') + '</h3>' +
      (p.desc ? '<p>' + esc(String(p.desc).replace(/\s*\n\s*/g, ' · ').replace(/^•\s*/, '')) + '</p>' : '') +
      '<p class="ee-ssr__precio">' + (p.opciones && p.opciones.length > 1 ? 'Desde ' : '') + CLP(desde) + (unidad ? ' · ' + esc(unidad) : '') + '</p></li>';
  };
  const faq = (base.faq || []).slice(0, 8).map(q => '<dt>' + esc(q.q) + '</dt><dd>' + esc(q.a) + '</dd>').join('');
  const contenido = '<main class="ee-ssr">' +
    '<header class="ee-ssr__top"><p class="ee-ssr__marca">Emilia Estampa</p><h1>' + esc(H1) + '</h1>' +
    '<p>Agendas, cuadernos, tazas, botellas, poleras, chapitas, stickers, recuerdos y box de regalo personalizados con tu nombre, foto o diseño. ' +
    'Emprendimiento familiar que trabaja por encargo: eliges tus productos, nos cuentas cómo los quieres y coordinamos el pedido por WhatsApp.</p>' +
    '<p><a href="https://wa.me/' + WHATSAPP + '">Escríbenos por WhatsApp: +56 9 2257 5539</a></p></header>' +
    '<div class="ee-ssr__mas">' +
    grupos.map(g => '<section><h2>' + esc(TITULOS_CAT[g.c.id] || g.c.nombre) + '</h2><ul>' + g.items.map(item).join('') + '</ul></section>').join('') +
    '<section><h2>Cómo pedir</h2><ol><li>Elige tus productos en el catálogo.</li><li>Cuéntanos el nombre, la foto o el diseño que quieres.</li>' +
    '<li>Envía tu pedido por WhatsApp y coordinamos fecha y entrega.</li><li>Pagas el 100 % y apruebas una prueba del diseño antes de producir.</li></ol></section>' +
    '<section><h2>Entregas</h2><ul><li>Retiro en Renca, coordinado por WhatsApp.</li><li>Despacho en la Región Metropolitana de lunes a jueves por ' + CLP(base.envioRM || 3500) + '.</li>' +
    '<li>Envío a regiones por pagar con Starken o Blue Express.</li></ul></section>' +
    (faq ? '<section><h2>Preguntas frecuentes</h2><dl>' + faq + '</dl></section>' : '') +
    '<section><h2>Contacto</h2><p>WhatsApp: <a href="https://wa.me/' + WHATSAPP + '">+56 9 2257 5539</a> · Instagram: <a href="' + INSTAGRAM + '">@emilia.estampa</a></p>' +
    '<p>Pedidos de lunes a viernes hasta las 21:00.</p></section></div></main>';
  /* Se ve igual que la portada mientras carga (fondo ciruela, título y texto); el resto queda bajo el primer pantallazo. */
  const estilos = '<style>.ee-ssr{min-height:100vh;padding:clamp(48px,10vh,96px) clamp(20px,6vw,64px);background:var(--wash-noche,#4E1730);color:var(--crema-100,#FFF8EC);font:400 1rem/1.6 var(--font-ui,system-ui,sans-serif)}' +
    '.ee-ssr__top{max-width:560px;display:grid;gap:16px;min-height:calc(100vh - 160px);align-content:center}.ee-ssr__marca{margin:0;font:400 2rem/1 var(--font-script,cursive);color:var(--rosa-300,#EFB4CB)}' +
    '.ee-ssr h1{margin:0;font:300 clamp(2rem,6vw,3.6rem)/1.05 var(--font-display,Georgia,serif);color:var(--crema-50,#FFFDF8)}.ee-ssr a{color:var(--rosa-300,#EFB4CB)}' +
    '.ee-ssr__mas{max-width:820px;display:grid;gap:32px;padding-top:48px}.ee-ssr h2{font:400 1.8rem/1.1 var(--font-display,Georgia,serif);margin:0 0 12px;color:var(--crema-50,#FFFDF8)}.ee-ssr h3,.ee-ssr dt{color:var(--crema-50,#FFFDF8)}' +
    '.ee-ssr ul,.ee-ssr ol{margin:0;padding-left:1.2em;display:grid;gap:12px}.ee-ssr h3{font:500 1.1rem/1.3 var(--font-ui,system-ui,sans-serif);margin:0}.ee-ssr li p{margin:2px 0 0}.ee-ssr dd{margin:0 0 12px}</style>';

  /* ---------- Cabecera ---------- */
  const f = path.join(OUT, 'index.html');
  let html = fs.readFileSync(f, 'utf8');
  const una = (a, b) => { if (html.split(a).length !== 2) throw new Error('SEO: no se encontró una sola vez: ' + a.slice(0, 60)); html = html.replace(a, () => b); };
  una('<html lang="es">', '<html lang="es-CL">');
  html = html.replace(/<title>[^<]*<\/title>/, () => '<title>' + esc(TITULO) + '</title>');
  html = html.replace(/<meta name="description" content="[^"]*">/, () => '<meta name="description" content="' + esc(DESCRIPCION) + '">');
  const fotoOG = SITIO + '/og-emilia-estampa.jpg';
  const negocio = {
    '@context': 'https://schema.org', '@type': 'Store', '@id': SITIO + '/#tienda', name: 'Emilia Estampa',
    description: DESCRIPCION, url: SITIO + '/', image: fotoOG, logo: SITIO + '/logo-emilia-estampa.png',
    telephone: '+56922575539', priceRange: '$$', currenciesAccepted: 'CLP',
    address: { '@type': 'PostalAddress', addressLocality: 'Renca', addressRegion: 'Región Metropolitana', addressCountry: 'CL' },
    areaServed: [{ '@type': 'AdministrativeArea', name: 'Región Metropolitana de Santiago' }, { '@type': 'Country', name: 'Chile' }],
    sameAs: [INSTAGRAM],
    contactPoint: { '@type': 'ContactPoint', telephone: '+56922575539', contactType: 'sales', availableLanguage: 'es', url: 'https://wa.me/' + WHATSAPP },
    hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Productos personalizados', itemListElement: grupos.map(g => ({
      '@type': 'OfferCatalog', name: g.c.nombre, itemListElement: g.items.map(p => ({
        '@type': 'Offer', priceCurrency: 'CLP', price: precioDesde(p), itemOffered: { '@type': 'Product', name: p.nombre, description: p.desc ? String(p.desc).replace(/\s*\n\s*/g, ' ') : undefined } })) })) },
  };
  const cabecera = '<link rel="canonical" href="' + SITIO + '/">\n' +
    '<meta name="theme-color" content="#4E1730">\n' +
    '<link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png">\n<link rel="icon" href="/favicon.ico" sizes="any">\n' +
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n' +
    '<meta property="og:type" content="website">\n<meta property="og:locale" content="es_CL">\n<meta property="og:site_name" content="Emilia Estampa">\n' +
    '<meta property="og:title" content="Emilia Estampa · Productos personalizados">\n<meta property="og:description" content="' + esc(DESCRIPCION) + '">\n' +
    '<meta property="og:url" content="' + SITIO + '/">\n<meta property="og:image" content="' + fotoOG + '">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n' +
    '<meta property="og:image:alt" content="Logo de Emilia Estampa junto a agendas, botellas y tazas personalizadas">\n' +
    '<meta name="twitter:card" content="summary_large_image">\n' +
    '<script type="application/ld+json">' + JSON.stringify(negocio).replace(/</g, '\\u003c') + '</script>\n' + estilos + '\n';
  una('</head>', cabecera + '</head>');
  una('<div id="root"></div>', '<div id="root">' + contenido + '</div>');
  fs.writeFileSync(f, html);

  /* ---------- Íconos e imagen para compartir ---------- */
  const logo = fs.readFileSync(path.join(OUT, 'logo-emilia-estampa.png'));
  const cuadro = n => sharp(logo).resize(n, n, { fit: 'contain', background: { r: 253, g: 243, b: 247, alpha: 1 } }).flatten({ background: '#FDF3F7' });
  fs.writeFileSync(path.join(OUT, 'favicon-48.png'), await cuadro(48).png().toBuffer());
  fs.writeFileSync(path.join(OUT, 'apple-touch-icon.png'), await cuadro(180).png().toBuffer());
  /* favicon.ico con una imagen PNG de 32 px adentro (formato ICO válido para navegadores y Google). */
  const png32 = await cuadro(32).png().toBuffer();
  const ico = Buffer.alloc(22); ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
  ico.writeUInt8(32, 6); ico.writeUInt8(32, 7); ico.writeUInt8(0, 8); ico.writeUInt8(0, 9); ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12);
  ico.writeUInt32LE(png32.length, 14); ico.writeUInt32LE(22, 18);
  fs.writeFileSync(path.join(OUT, 'favicon.ico'), Buffer.concat([ico, png32]));

  const dirImg = path.join(OUT, 'img'), fotos = fs.readdirSync(dirImg);
  const elegir = pre => { const x = fotos.find(n => n.startsWith(pre)); return x ? path.join(dirImg, x) : null; };
  const tarjetas = ['agenda-foto-', 'botella-tumbler-', 'tazas-foto-'].map(elegir).filter(Boolean);
  const esquinas = (w, h) => Buffer.from('<svg width="' + w + '" height="' + h + '"><rect width="' + w + '" height="' + h + '" rx="22" ry="22"/></svg>');
  const capas = [{ input: await sharp(logo).resize(500, 500, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(), left: 40, top: 65 }];
  for (let i = 0; i < tarjetas.length; i++) {
    const t = await sharp(tarjetas[i]).resize(190, 300, { fit: 'cover' }).composite([{ input: esquinas(190, 300), blend: 'dest-in' }]).png().toBuffer();
    capas.push({ input: t, left: 580 + i * 205, top: 165 });
  }
  const og = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#FDF3F7' } }).composite(capas).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  fs.writeFileSync(path.join(OUT, 'og-emilia-estampa.jpg'), og);

  /* ---------- robots.txt y sitemap.xml ---------- */
  fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /panel\nDisallow: /resenas-admin\nDisallow: /api/\n\nSitemap: ' + SITIO + '/sitemap.xml\n');
  const hoy = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    '  <url><loc>' + SITIO + '/</loc><lastmod>' + hoy + '</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n' +
    '  <url><loc>' + SITIO + '/privacidad</loc><lastmod>2026-11-29</lastmod></url>\n</urlset>\n');
  /* Marca qué versión del catálogo quedó en esta publicación: /api/actualizar-google la compara cada día. */
  if (publicado && process.env.VERCEL_ENV === 'production') {
    try { const { redis } = require('../api/_bd.js'); await redis(['SET', 'ee:seo:fecha', String(publicado.fecha || '')]); console.log('SEO: versión del catálogo publicada', publicado.fecha); }
    catch (e) { console.log('SEO: no se pudo guardar la versión del catálogo (' + e.message + ')'); }
  }
  console.log('SEO: texto inicial', Math.round(contenido.length / 1024) + ' KB ·', grupos.length, 'categorías · favicon, imagen para compartir, robots.txt y sitemap.xml');
})().catch(e => { console.error(e.message); process.exit(1); });
