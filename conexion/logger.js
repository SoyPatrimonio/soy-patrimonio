// conexion/logger.js — Logger estructurado con pino
//
//  En producción emite JSON (parseable por Loki, Datadog, CloudWatch, etc.).
//  En desarrollo usa pino-pretty para un output legible con colores.
//
//  Uso:
//    const log = require("./logger");
//    log.info({ usuarioId: 42 }, "Login exitoso");
//    log.error({ err }, "Falló insertar trabajo");

const pino = require("pino");

const isProd = process.env.NODE_ENV === "production";

const logger = pino({
    level: process.env.LOG_LEVEL || (isProd ? "info" : "debug"),
    base: { service: "soy-patrimonio", pid: process.pid },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
        // Nunca logueamos passwords, tokens o secretos aunque vengan en algún payload.
        paths: [
            "password",
            "*.password",
            "*.contrasena",
            "token",
            "*.token",
            "refresh_token",
            "*.refresh_token",
            "authorization",
            "headers.authorization"
        ],
        censor: "[REDACTED]"
    },
    transport: isProd
        ? undefined
        : {
              target: "pino-pretty",
              options: {
                  colorize: true,
                  translateTime: "SYS:HH:MM:ss",
                  ignore: "pid,hostname,service"
              }
          }
});

module.exports = logger;
