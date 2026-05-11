// @ts-check
// conexion/error-reporter.js — Reporte de errores externos (Sentry-compatible API)
//
//  Provee `report(err, contexto?)` que envía a un servicio externo si está
//  configurado. Si no hay SENTRY_DSN ni equivalente, hace no-op (solo logueo
//  local). El día que quieras integrar Sentry, instala `@sentry/node` y
//  reemplaza `_send` con la implementación real — el resto del código no cambia.
//
//  Uso:
//    const { report } = require("./error-reporter");
//    try { ... } catch (err) {
//        report(err, { route: "/api/x", usuarioId });
//        res.status(500).json({ ok: false });
//    }

const log = require("./logger");

const DSN = process.env.SENTRY_DSN || process.env.ERROR_REPORTER_DSN || "";
const enabled = Boolean(DSN);

if (enabled) {
    log.info({ dsn: DSN.slice(0, 30) + "..." }, "[error-reporter] habilitado");
} else if (process.env.NODE_ENV === "production") {
    log.warn("[error-reporter] deshabilitado (define SENTRY_DSN para habilitarlo)");
}

/**
 * @typedef {Object} ErrorContext
 * @property {string} [route]
 * @property {string} [method]
 * @property {number} [usuarioId]
 * @property {Record<string,any>} [extra]
 */

/**
 * Envío al backend remoto. Stub — si querés integrar Sentry de verdad:
 *   const Sentry = require("@sentry/node");
 *   Sentry.init({ dsn: DSN, tracesSampleRate: 0.1 });
 *   _send = (err, ctx) => Sentry.captureException(err, { extra: ctx });
 *
 * @param {Error} _err
 * @param {ErrorContext} _ctx
 */
function _send(_err, _ctx) {
    // No-op por defecto. La función existe para que el resto del código pueda
    // llamarla siempre — habilitarla es solo cuestión de configurar.
}

/**
 * Reporta un error a la observabilidad y al log local.
 * @param {Error|unknown} err
 * @param {ErrorContext} [contexto]
 */
function report(err, contexto = {}) {
    const error = err instanceof Error ? err : new Error(String(err));

    // Siempre logueamos localmente (con redacción automática de passwords/tokens)
    log.error(
        {
            err: { message: error.message, stack: error.stack, code: /** @type {any} */ (error).code },
            ...contexto
        },
        "Error capturado"
    );

    // Y, si está habilitado, mandamos al servicio remoto
    if (enabled) {
        try {
            _send(error, contexto);
        } catch (innerErr) {
            log.warn({ err: innerErr }, "[error-reporter] falló el envío remoto");
        }
    }
}

/**
 * Express error-handler middleware. Úsalo al final del stack de middlewares
 * (después de las rutas) si querés que TODOS los errores no manejados se
 * reporten automáticamente:
 *
 *   app.use(errorReporter.middleware());
 *
 * @returns {import("express").ErrorRequestHandler}
 */
function middleware() {
    return (err, req, res, next) => {
        report(err, {
            route: req.path,
            method: req.method,
            usuarioId: /** @type {any} */ (req).usuario?.id
        });
        next(err);
    };
}

module.exports = { report, middleware, isEnabled: () => enabled };
