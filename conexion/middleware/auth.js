// @ts-check
// conexion/middleware/auth.js — Autenticación JWT (access 2h + refresh 7d)

/**
 * @typedef {Object} JWTPayload
 * @property {number} id            id del usuario
 * @property {string} [nombre]      nombre (solo en access tokens)
 * @property {"estudiante"|"profesor"} rol
 * @property {number|null} [colegio_id]
 * @property {number} iat           issued at (epoch seconds)
 * @property {number} exp           expira at (epoch seconds)
 */

/**
 * @typedef {Object} UsuarioAuth
 * @property {number} id
 * @property {string} [nombre]
 * @property {"estudiante"|"profesor"} rol
 * @property {number|null} [colegio_id]
 */

const jwt = require("jsonwebtoken");
const { estaEnBlacklist } = require("./security");

// En producción exigimos que los secretos se definan por entorno. Si faltan,
// preferimos NO arrancar antes que firmar tokens con un secreto público.
// En desarrollo se permite un fallback para no romper el flujo local.
const isProd = process.env.NODE_ENV === "production";

if (isProd && (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET)) {
    console.error("\n[FATAL] JWT_SECRET y JWT_REFRESH_SECRET son obligatorios en producción.");
    console.error("        Define ambos en tu archivo .env antes de arrancar el servidor.\n");
    process.exit(1);
}

const JWT_SECRET         = process.env.JWT_SECRET         || "dev_only_secret_NO_USE_IN_PROD";
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "dev_only_refresh_NO_USE_IN_PROD";

if (!isProd && (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET)) {
    console.warn("[auth] ⚠ Usando secretos JWT por defecto (solo desarrollo). Define JWT_SECRET y JWT_REFRESH_SECRET en .env.");
}

/**
 * Genera un access token JWT (vence en 2h).
 * @param {UsuarioAuth} usuario
 * @returns {string}
 */
function generarToken(usuario) {
    const payload = {
        id:         usuario.id,
        nombre:     usuario.nombre,
        rol:        usuario.rol,
        colegio_id: usuario.colegio_id || null
    };
    return jwt.sign(payload, JWT_SECRET, { expiresIn: "2h" });
}

/**
 * Genera un refresh token (vence en 7d). Solo lleva id + rol — el resto del
 * payload se rehidrata desde la BD al renovar.
 * @param {UsuarioAuth} usuario
 * @returns {string}
 */
function generarRefreshToken(usuario) {
    return jwt.sign(
        { id: usuario.id, rol: usuario.rol },
        JWT_REFRESH_SECRET,
        { expiresIn: "7d" }
    );
}

/**
 * Verifica un refresh token y retorna su payload.
 * @param {string} token
 * @returns {{ id: number, rol: string, iat: number, exp: number }}
 */
function verificarRefreshToken(token) {
    return /** @type {any} */ (jwt.verify(token, JWT_REFRESH_SECRET));
}

/**
 * Middleware Express. Lee el access token del header Authorization y valida.
 * En caso de éxito, escribe el payload en req.usuario y llama a next().
 * @param {import("express").Request & { usuario?: UsuarioAuth }} req
 * @param {import("express").Response} res
 * @param {import("express").NextFunction} next
 */
function verificarToken(req, res, next) {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7)
        : null;

    if (!token) {
        return res.status(401).json({ ok: false, error: "Token requerido" });
    }

    // Verificar si el token está en la blacklist (logout)
    if (estaEnBlacklist(token)) {
        return res.status(401).json({ ok: false, error: "Sesión cerrada" });
    }

    try {
        req.usuario = jwt.verify(token, JWT_SECRET);
        next();
    } catch (err) {
        if (err.name === "TokenExpiredError") {
            return res.status(401).json({ ok: false, error: "Token expirado" });
        }
        return res.status(401).json({ ok: false, error: "Token inválido" });
    }
}

/**
 * Variante opcional: si hay token válido, lo decodifica en req.usuario.
 * Si no, deja req.usuario = null y deja pasar. Útil para endpoints que se
 * comportan distinto según haya o no sesión (ej: comentarios públicos vs
 * respuestas de estudiante).
 * @param {import("express").Request & { usuario?: UsuarioAuth | null }} req
 * @param {import("express").Response} res
 * @param {import("express").NextFunction} next
 */
function tokenOpcional(req, res, next) {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7)
        : null;

    if (token) {
        try {
            req.usuario = jwt.verify(token, JWT_SECRET);
        } catch {
            req.usuario = null;
        }
    } else {
        req.usuario = null;
    }
    next();
}

module.exports = { generarToken, generarRefreshToken, verificarRefreshToken, verificarToken, tokenOpcional };
