/* Contador de contactos: la web avisa aquí cada clic a WhatsApp, cada «Personalizar y agregar» y cada
   pedido enviado. Se guardan solo totales por mes (sin datos personales) en la base de datos de la tienda.
   POST /api/evento  {n: "whatsapp"|"agregar"|"enviar_pedido"|"buscar", lugar: "hero"|"flotante"|... (en «buscar», la palabra buscada; «sin-resultados-…» si no encontró nada)}
   GET  /api/evento?mes=2026-11  → totales de ese mes (por defecto, el mes actual). */
const { redis, hayBD, responder, fallo } = require("./_bd.js");

const NOMBRES = new Set(["whatsapp", "agregar", "enviar_pedido", "instagram", "buscar"]);
const limpiar = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "otro";
const mesActual = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" }).slice(0, 7);

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (!hayBD()) return responder(res, 503, { ok: false, error: "Base de datos no conectada" });
    if (req.method === "POST") {
      let b = req.body;
      if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = null; } }
      const n = b && limpiar(b.n);
      if (!n || !NOMBRES.has(n)) return responder(res, 400, { ok: false });
      const clave = "ee:ev:" + mesActual();
      await redis(["HINCRBY", clave, n + "|" + limpiar(b.lugar), 1]);
      await redis(["EXPIRE", clave, 60 * 60 * 24 * 400]);
      return responder(res, 200, { ok: true });
    }
    if (req.method === "GET") {
      const mes = /^\d{4}-\d{2}$/.test(String(req.query && req.query.mes)) ? req.query.mes : mesActual();
      const plano = (await redis(["HGETALL", "ee:ev:" + mes])) || [];
      const totales = {}, detalle = {};
      for (let i = 0; i < plano.length; i += 2) {
        const [n, lugar] = plano[i].split("|"), v = Number(plano[i + 1]) || 0;
        totales[n] = (totales[n] || 0) + v;
        (detalle[n] = detalle[n] || {})[lugar] = v;
      }
      return responder(res, 200, { ok: true, mes, totales, detalle });
    }
    responder(res, 405, { ok: false });
  } catch (e) { fallo(res, e); }
};
