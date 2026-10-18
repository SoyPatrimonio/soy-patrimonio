// @ts-check
// backend/middleware/cookies.js — Cookies de sesión endurecidas
//
// Por qué existe:
// La app guarda el token de sesión en `localStorage`, que es cómodo pero
// tiene un problema conocido: cualquier JavaScript que llegue a ejecutarse
// en la página puede leerlo y mandárselo a quien sea. Una sola inyección de
// XSS basta para robar la sesión de todo el curso.
//
// Una cookie con el atributo `HttpOnly` NO es accesible desde JavaScript, así
// que ese robo deja de ser posible. Por eso el *refresh token* —el que de
// verdad importa, porque dura 7 días— pasa a viajar en una cookie protegida,
// mientras el token corto (2 h) sigue como hasta ahora para no romper nada.
//
// Atributos que se ponen y qué aporta cada uno:
//   HttpOnly  → JavaScript no puede leerla (evita el robo por XSS)
//   Secure    → solo viaja por HTTPS (evita el robo por WiFi abierto)
//   SameSite  → no se manda desde otros sitios (evita CSRF)
//   Path      → solo se envía a las rutas que la necesitan
//   Max-Age   → caduca sola

"use strict";

const NOMBRE_REFRESH = "sp_refresh";
const DIAS_REFRESH = 7;

const esProduccion = () => process.env.NODE_ENV === "production";

/**
 * Lee una cookie de la petición sin necesitar `cookie-parser`.
 * @param {import("express").Request} req
 * @param {string} nombre
 * @returns {string|null}
 */
function leerCookie(req, nombre) {
    const cabecera = req.headers?.cookie;
    if (!cabecera) return null;

    for (const trozo of cabecera.split(";")) {
        const sep = trozo.indexOf("=");
        if (sep === -1) continue;
        if (trozo.slice(0, sep).trim() !== nombre) continue;
        try {
            return decodeURIComponent(trozo.slice(sep + 1).trim());
        } catch {
            return null;
        }
    }
    return null;
}

/**
 * Añade una cookie a la respuesta con todos los atributos de protección.
 *
 * `Secure` solo se pone en producción: en desarrollo la app se sirve por
 * http://localhost y el navegador descartaría la cookie sin avisar.
 *
 * @param {import("express").Response} res
 * @param {string} nombre
 * @param {string} valor
 * @param {{ maxAgeSeg?: number, path?: string, sameSite?: "Strict"|"Lax"|"None" }} [opciones]
 */
function ponerCookieSegura(res, nombre, valor, opciones = {}) {
    const {
        maxAgeSeg = DIAS_REFRESH * 24 * 60 * 60,
        path = "/api",
        sameSite = "Strict",
    } = opciones;

    const partes = [
        `${nombre}=${encodeURIComponent(valor)}`,
        `Path=${path}`,
        `Max-Age=${maxAgeSeg}`,
        `SameSite=${sameSite}`,
        "HttpOnly",
    ];
    if (esProduccion()) partes.push("Secure");

    anexarCookie(res, partes.join("; "));
}

/**
 * Borra una cookie (al cerrar sesión).
 * Los atributos tienen que coincidir con los del alta o el navegador la ignora.
 * @param {import("express").Response} res
 * @param {string} nombre
 * @param {{ path?: string, sameSite?: "Strict"|"Lax"|"None" }} [opciones]
 */
function borrarCookie(res, nombre, opciones = {}) {
    const { path = "/api", sameSite = "Strict" } = opciones;
    const partes = [
        `${nombre}=`,
        `Path=${path}`,
        "Max-Age=0",
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
        `SameSite=${sameSite}`,
        "HttpOnly",
    ];
    if (esProduccion()) partes.push("Secure");

    anexarCookie(res, partes.join("; "));
}

/** Añade un Set-Cookie sin pisar los que ya hubiera. */
function anexarCookie(res, cadena) {
    const actual = res.getHeader("Set-Cookie");
    if (!actual) res.setHeader("Set-Cookie", cadena);
    else if (Array.isArray(actual)) res.setHeader("Set-Cookie", [...actual, cadena]);
    else res.setHeader("Set-Cookie", [String(actual), cadena]);
}

/** Guarda el refresh token en su cookie protegida. */
function ponerRefreshToken(res, token) {
    ponerCookieSegura(res, NOMBRE_REFRESH, token);
}

/** Lee el refresh token de la cookie (null si no está). */
function leerRefreshToken(req) {
    return leerCookie(req, NOMBRE_REFRESH);
}

/** Borra la cookie del refresh token. */
function borrarRefreshToken(res) {
    borrarCookie(res, NOMBRE_REFRESH);
}

module.exports = {
    NOMBRE_REFRESH,
    leerCookie,
    ponerCookieSegura,
    borrarCookie,
    ponerRefreshToken,
    leerRefreshToken,
    borrarRefreshToken,
};
