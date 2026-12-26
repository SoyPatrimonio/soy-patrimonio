// backend/utils/errores.js — Respuesta de error sin filtrar detalles internos
//
// Muchos endpoints respondían con `error: err.message`, es decir, el mensaje
// crudo de la base de datos (nombres de tablas y columnas, fragmentos de SQL,
// rutas internas…). Eso le regala a un atacante un mapa del sistema. Este
// helper registra el detalle REAL en el log (para poder depurar) y responde al
// cliente con un mensaje genérico en español.
//
// OJO: esto es solo para errores inesperados (catch, callbacks de la BD). Los
// mensajes de validación pensados para el usuario ("El teléfono debe tener…",
// "Selecciona un colegio válido") NO pasan por aquí: esos sí debe verlos.

"use strict";

const log = require("../logger");

const MENSAJE_GENERICO = "Ocurrió un error, inténtalo de nuevo";

/**
 * Registra el error y responde con el mensaje genérico.
 * @param {import("express").Request}  req
 * @param {import("express").Response} res
 * @param {any}    err      El error real (se registra, no se envía).
 * @param {number} [estado] Código HTTP (por defecto 200, como antes).
 * @returns {import("express").Response}
 */
function falloServidor(req, res, err, estado = 200) {
    log.error(
        {
            err: {
                message: err && err.message ? err.message : String(err),
                code: err && err.code,
                stack: err && err.stack
            },
            method: req && req.method,
            path: req && (req.originalUrl || req.path)
        },
        "Error atendiendo una petición"
    );
    if (res.headersSent) return res;
    return res.status(estado).json({ ok: false, error: MENSAJE_GENERICO });
}

module.exports = { falloServidor, MENSAJE_GENERICO };
