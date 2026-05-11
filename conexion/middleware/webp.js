// @ts-check
// conexion/middleware/webp.js — Sirve .webp adyacente cuando el cliente lo acepta

/**
 * @typedef {Object} WebpFallbackOptions
 * @property {string} root  ruta absoluta del directorio donde están las imágenes
 *                          (las .webp deben estar lado a lado con los originales)
 */
//
// Si una request es a /imagenes/foo.jpg y existe /imagenes/foo.webp, y el header
// Accept del cliente incluye image/webp, reescribimos req.url para que express.static
// sirva el .webp (con Vary: Accept para que las cachés intermedias no mezclen).
//
// El middleware NO genera WebP en runtime — eso lo hace `npm run optimize-images`
// (script offline). Si el .webp no existe, se sirve el original sin tocar nada.

const fs = require("fs");
const path = require("path");

/**
 * Crea un middleware Express que reescribe req.url de imagen original a .webp
 * cuando el cliente lo acepta y el archivo .webp existe en disco.
 *
 * @param {WebpFallbackOptions} opts
 * @returns {import("express").RequestHandler}
 */
function webpFallback({ root }) {
    const IMG_RX = /\.(jpe?g|png)$/i;

    return function (req, res, next) {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        if (!IMG_RX.test(req.path)) return next();

        const accept = req.headers.accept || "";
        if (!accept.includes("image/webp")) return next();

        // Reemplazar la extensión
        const webpUrl = req.path.replace(IMG_RX, ".webp");
        const fsPath = path.join(root, decodeURIComponent(webpUrl));

        // Solo redirigir si el .webp efectivamente existe en disco
        if (fs.existsSync(fsPath) && fs.statSync(fsPath).isFile()) {
            res.setHeader("Vary", "Accept");
            req.url = webpUrl + (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "");
        }
        next();
    };
}

module.exports = { webpFallback };
