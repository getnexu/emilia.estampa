/* Actualización diaria para Google (la llama Vercel Cron una vez al día, ver vercel.json → crons).
   Compara la versión del catálogo publicada desde el panel (ee:catalogo → fecha) con la que quedó escrita
   en la web en la última publicación (ee:seo:fecha, la guarda build/seo.js). Si son distintas, pide a Vercel
   una publicación nueva con el Deploy Hook (variable DEPLOY_HOOK_URL), y así el texto que lee Google queda al día.
   Si no hubo cambios, no hace nada. Como máximo dispara una publicación cada 6 horas.
   Si existe la variable CRON_SECRET, solo responde a Vercel Cron (que la envía como «Authorization: Bearer …»). */
const { redis, hayBD, responder, fallo } = require("./_bd.js");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (process.env.CRON_SECRET && req.headers.authorization !== "Bearer " + process.env.CRON_SECRET) return responder(res, 401, { ok: false });
    if (!hayBD()) return responder(res, 503, { ok: false, error: "Base de datos no conectada" });
    const raw = await redis(["GET", "ee:catalogo"]);
    const catalogo = raw ? JSON.parse(raw) : null;
    const actual = catalogo && catalogo.fecha ? String(catalogo.fecha) : "";
    const publicada = (await redis(["GET", "ee:seo:fecha"])) || "";
    if (!actual || actual === publicada) return responder(res, 200, { ok: true, cambios: false, catalogo: actual, enLaWeb: publicada });
    if (!process.env.DEPLOY_HOOK_URL) return responder(res, 200, { ok: false, cambios: true, error: "Falta la variable DEPLOY_HOOK_URL en Vercel." });
    const ultima = Number(await redis(["GET", "ee:seo:ultimo-aviso"])) || 0;
    if (Date.now() - ultima < 6 * 3600 * 1000) return responder(res, 200, { ok: true, cambios: true, esperando: "Ya se pidió una publicación hace menos de 6 horas." });
    await redis(["SET", "ee:seo:ultimo-aviso", String(Date.now())]);
    const r = await fetch(process.env.DEPLOY_HOOK_URL, { method: "POST" });
    return responder(res, r.ok ? 200 : 502, { ok: r.ok, cambios: true, publicacionPedida: r.ok });
  } catch (e) { fallo(res, e); }
};
