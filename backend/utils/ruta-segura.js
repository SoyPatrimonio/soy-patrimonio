// backend/utils/ruta-segura.js — Resolución segura de rutas estáticas
//
// El servidor sirve archivos del navegador desde /frontend (y alguna carpeta
// hermana controlada). Si tomamos `req.path` tal cual y lo unimos a la carpeta
// raíz, una petición como `/..%2f..%2f.env` se sale de la carpeta y expone
// archivos del servidor (el .env, package.json, código, etc.). Este helper
// resuelve la ruta pedida y SOLO la acepta si queda dentro de la carpeta raíz;
// en cualquier otro caso devuelve null para que el llamador responda 404.

"use strict";

const path = require("path");

/**
 * @param {string} raiz           Carpeta raíz permitida (p.ej. /frontend).
 * @param {string} rutaPeticion   req.path tal cual (puede venir %-codificado).
 * @returns {string|null}         Ruta absoluta en disco, o null si se sale de la raíz.
 */
function resolverRutaEstatica(raiz, rutaPeticion) {
    const raizAbs = path.resolve(raiz);

    let decodificada;
    try {
        // decodeURIComponent convierte %2f en "/", que es justo el truco del
        // ataque; por eso la comprobación de contención se hace DESPUÉS.
        decodificada = decodeURIComponent(String(rutaPeticion || ""));
    } catch {
        // URL mal formada (%ZZ, % suelto, etc.): se rechaza.
        return null;
    }

    // Un byte nulo trunca la ruta en muchas APIs del sistema de archivos y
    // puede saltarse comprobaciones por extensión: se rechaza siempre.
    if (decodificada.includes("\0")) return null;

    const candidato = path.resolve(path.join(raizAbs, decodificada));

    // Debe ser la raíz misma o algo estrictamente por debajo de ella. El
    // separador final evita que "/frontend-secreto" pase por empezar igual
    // que "/frontend".
    if (candidato !== raizAbs && !candidato.startsWith(raizAbs + path.sep)) {
        return null;
    }

    return candidato;
}

module.exports = { resolverRutaEstatica };
