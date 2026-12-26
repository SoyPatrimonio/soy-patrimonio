// backend/utils/urls-limpias.js — URLs "limpias" (sin .html)
//
// El sitio son páginas .html independientes. Estos dos middlewares permiten
// abrirlas sin la extensión y mantienen una sola URL canónica:
//   · redirigirHtmlALimpio: /pagina.html → 301 /pagina
//   · servirPaginaLimpia:   /pagina      → entrega pagina.html del disco
// La resolución del archivo pasa por resolverRutaEstatica, así que nunca se
// puede salir de la carpeta frontend (path traversal).

"use strict";

const fs = require("fs");
const path = require("path");
const { resolverRutaEstatica } = require("./ruta-segura");

const EXTENSIONES = [".html", ".htm"];

/**
 * Redirige las direcciones con .html a su versión sin extensión (301).
 * @param {{excluir?: RegExp}} [opc] excluir: rutas que NO se redirigen
 *        (por defecto login, offline y 404, que se usan por su nombre real).
 */
function redirigirHtmlALimpio(opc = {}) {
    const excluir = opc.excluir || /\/(login|offline|404)\.html?$/i;
    return (req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        if (!/\.html?$/i.test(req.path)) return next();
        if (excluir.test(req.path)) return next();
        let limpio = req.path.replace(/\.html?$/i, "").replace(/\/index$/i, "/");
        if (limpio === "") limpio = "/";
        const qs = req.originalUrl.slice(req.path.length); // conserva ?a=b y #ancla
        return res.redirect(301, limpio + qs);
    };
}

/**
 * Sirve /pagina entregando pagina.html (o .htm) de la carpeta frontend.
 * Si no existe tal archivo, cede al siguiente middleware (acabará en el 404).
 * @param {string} frontendDir carpeta raíz del frontend
 */
function servirPaginaLimpia(frontendDir) {
    return (req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        if (req.path === "/" || req.path.startsWith("/api/")) return next();
        if (path.extname(req.path)) return next(); // ya tiene extensión (.css, .js, .png…)

        for (const ext of EXTENSIONES) {
            let archivo = resolverRutaEstatica(frontendDir, req.path + ext);
            if (!archivo) continue; // intento de salir de /frontend
            if (!(fs.existsSync(archivo) && fs.statSync(archivo).isFile())) {
                // Reintento sin distinción de mayúsculas: cubre enlaces viejos
                // (sugamuxi-menu vs Sugamuxi-menu) en Linux, que sí distingue.
                try {
                    const dir = path.dirname(archivo);
                    const base = path.basename(archivo).toLowerCase();
                    const hallado = fs.readdirSync(dir).find((f) => f.toLowerCase() === base);
                    archivo = hallado ? path.join(dir, hallado) : null;
                } catch { archivo = null; }
            }
            if (archivo && fs.existsSync(archivo) && fs.statSync(archivo).isFile()) {
                res.setHeader("Content-Type", "text/html; charset=utf-8");
                res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
                return res.sendFile(archivo);
            }
        }
        next();
    };
}

module.exports = { redirigirHtmlALimpio, servirPaginaLimpia };
