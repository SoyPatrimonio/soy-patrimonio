// @ts-check
// backend/middleware/validacion.js — Validación de entradas
//
// Por qué existe:
// `sanitizarEntradas` quita el HTML peligroso de lo que llega, pero no
// comprueba que lo que llega tenga sentido: un título de 50.000 caracteres,
// una categoría inventada o un id que no es un número siguen pasando y
// terminan en la base de datos (o la rompen).
//
// Aquí vive una sola definición de "qué es válido" por tipo de campo, para
// no repetir la misma expresión regular en veinte rutas y que no se escape
// ninguna.
//
// Uso típico en una ruta:
//
//     const { validar, reglas } = require("../middleware/validacion");
//
//     app.post("/api/foros", verificarToken, validar({
//         titulo:      reglas.texto({ min: 3, max: 120, obligatorio: true }),
//         descripcion: reglas.texto({ max: 2000 })
//     }), (req, res) => { ... });
//
// Si algo no cuadra, responde 400 con un mensaje en español para la persona
// que está usando la web, y la ruta ni se ejecuta.

"use strict";

// ─────────────────────────────────────────────────────────────
// Reglas por tipo de campo
// ─────────────────────────────────────────────────────────────
// Cada regla es una función (valor, nombre) → { ok, valor } | { ok:false, error }

const reglas = {
    /**
     * Texto libre con longitud acotada.
     * @param {{min?: number, max?: number, obligatorio?: boolean, etiqueta?: string}} [opts]
     */
    texto({ min = 0, max = 1000, obligatorio = false, etiqueta } = {}) {
        return (valor, nombre) => {
            const campo = etiqueta || nombre;

            if (valor === undefined || valor === null || valor === "") {
                if (obligatorio) return { ok: false, error: `${campo} es obligatorio.` };
                return { ok: true, valor: null };
            }

            if (typeof valor !== "string") {
                return { ok: false, error: `${campo} debe ser texto.` };
            }

            const limpio = valor.trim();
            if (limpio.length < min) {
                return { ok: false, error: `${campo} debe tener al menos ${min} caracteres.` };
            }
            if (limpio.length > max) {
                return { ok: false, error: `${campo} no puede pasar de ${max} caracteres.` };
            }
            return { ok: true, valor: limpio };
        };
    },

    /**
     * Número entero dentro de un rango.
     * @param {{min?: number, max?: number, obligatorio?: boolean, etiqueta?: string}} [opts]
     */
    entero({ min = -Infinity, max = Infinity, obligatorio = false, etiqueta } = {}) {
        return (valor, nombre) => {
            const campo = etiqueta || nombre;

            if (valor === undefined || valor === null || valor === "") {
                if (obligatorio) return { ok: false, error: `${campo} es obligatorio.` };
                return { ok: true, valor: null };
            }

            const n = Number(valor);
            if (!Number.isInteger(n)) {
                return { ok: false, error: `${campo} debe ser un número entero.` };
            }
            if (n < min || n > max) {
                return { ok: false, error: `${campo} debe estar entre ${min} y ${max}.` };
            }
            return { ok: true, valor: n };
        };
    },

    /**
     * Identificador de base de datos: entero positivo.
     * @param {{obligatorio?: boolean, etiqueta?: string}} [opts]
     */
    id({ obligatorio = false, etiqueta } = {}) {
        return reglas.entero({ min: 1, max: Number.MAX_SAFE_INTEGER, obligatorio, etiqueta });
    },

    /**
     * Valor que tiene que ser uno de una lista cerrada.
     * Evita que alguien invente un estado ("superaprobado") o una categoría.
     * @param {string[]} permitidos
     * @param {{obligatorio?: boolean, etiqueta?: string}} [opts]
     */
    opcion(permitidos, { obligatorio = false, etiqueta } = {}) {
        return (valor, nombre) => {
            const campo = etiqueta || nombre;

            if (valor === undefined || valor === null || valor === "") {
                if (obligatorio) return { ok: false, error: `${campo} es obligatorio.` };
                return { ok: true, valor: null };
            }
            if (!permitidos.includes(String(valor))) {
                return { ok: false, error: `${campo} no es un valor válido.` };
            }
            return { ok: true, valor: String(valor) };
        };
    },

    /**
     * Teléfono colombiano: solo dígitos, de 7 a 15.
     * @param {{obligatorio?: boolean, etiqueta?: string}} [opts]
     */
    telefono({ obligatorio = true, etiqueta = "El teléfono" } = {}) {
        return (valor, nombre) => {
            const campo = etiqueta || nombre;

            if (valor === undefined || valor === null || valor === "") {
                if (obligatorio) return { ok: false, error: `${campo} es obligatorio.` };
                return { ok: true, valor: null };
            }
            const limpio = String(valor).replace(/[\s()-]/g, "");
            if (!/^\d{7,15}$/.test(limpio)) {
                return { ok: false, error: `${campo} debe tener entre 7 y 15 dígitos, sin letras.` };
            }
            return { ok: true, valor: limpio };
        };
    },

    /**
     * Correo electrónico. Comprobación deliberadamente sencilla: validar el
     * RFC completo con una regex es imposible, y lo único que de verdad
     * confirma una dirección es mandarle un correo.
     * @param {{obligatorio?: boolean, etiqueta?: string}} [opts]
     */
    email({ obligatorio = false, etiqueta = "El correo" } = {}) {
        return (valor, nombre) => {
            const campo = etiqueta || nombre;

            if (valor === undefined || valor === null || valor === "") {
                if (obligatorio) return { ok: false, error: `${campo} es obligatorio.` };
                return { ok: true, valor: null };
            }
            const limpio = String(valor).trim().toLowerCase();
            if (limpio.length > 254 || !/^[^\s@]+@[^\s@.]+\.[^\s@]{2,}$/.test(limpio)) {
                return { ok: false, error: `${campo} no parece una dirección válida.` };
            }
            return { ok: true, valor: limpio };
        };
    },

    /**
     * Nombre o apellido de persona: letras (con tildes y ñ), espacios,
     * apóstrofos y guiones. Nada de dígitos ni símbolos.
     * @param {{min?: number, max?: number, obligatorio?: boolean, etiqueta?: string}} [opts]
     */
    nombrePersona({ min = 2, max = 60, obligatorio = true, etiqueta } = {}) {
        return (valor, nombre) => {
            const campo = etiqueta || nombre;

            if (valor === undefined || valor === null || valor === "") {
                if (obligatorio) return { ok: false, error: `${campo} es obligatorio.` };
                return { ok: true, valor: null };
            }
            const limpio = String(valor).trim().replace(/\s+/g, " ");
            if (limpio.length < min || limpio.length > max) {
                return { ok: false, error: `${campo} debe tener entre ${min} y ${max} caracteres.` };
            }
            if (!/^[\p{L}\p{M}'\-. ]+$/u.test(limpio)) {
                return { ok: false, error: `${campo} solo puede llevar letras, espacios y guiones.` };
            }
            return { ok: true, valor: limpio };
        };
    },

    /**
     * URL http(s). Rechaza javascript: y data:, que son vectores de XSS.
     * @param {{obligatorio?: boolean, etiqueta?: string, soloRelativa?: boolean}} [opts]
     */
    url({ obligatorio = false, etiqueta = "La dirección", soloRelativa = false } = {}) {
        return (valor, nombre) => {
            const campo = etiqueta || nombre;

            if (valor === undefined || valor === null || valor === "") {
                if (obligatorio) return { ok: false, error: `${campo} es obligatoria.` };
                return { ok: true, valor: null };
            }
            const limpio = String(valor).trim();

            if (limpio.startsWith("/")) return { ok: true, valor: limpio };
            if (soloRelativa) return { ok: false, error: `${campo} debe ser una ruta del propio sitio.` };

            try {
                const u = new URL(limpio);
                if (u.protocol !== "http:" && u.protocol !== "https:") {
                    return { ok: false, error: `${campo} debe empezar por http:// o https://` };
                }
                return { ok: true, valor: u.toString() };
            } catch {
                return { ok: false, error: `${campo} no es una dirección válida.` };
            }
        };
    },

    /** Casilla de sí/no. Acepta true/false, "true"/"false", 1/0. */
    booleano({ etiqueta } = {}) {
        return (valor, nombre) => {
            const campo = etiqueta || nombre;
            if (valor === undefined || valor === null || valor === "") return { ok: true, valor: null };
            if (valor === true || valor === "true" || valor === 1 || valor === "1") return { ok: true, valor: true };
            if (valor === false || valor === "false" || valor === 0 || valor === "0") return { ok: true, valor: false };
            return { ok: false, error: `${campo} debe ser sí o no.` };
        };
    },
};

// ─────────────────────────────────────────────────────────────
// Middleware
// ─────────────────────────────────────────────────────────────

/**
 * Crea un middleware que valida `req.body` contra un esquema.
 *
 * Además de comprobar cada campo, **descarta los que no estén en el esquema**.
 * Eso cierra de raíz la manipulación de campos (lo que se llama "mass
 * assignment"): aunque el formulario mande `rol: "profesor"` o
 * `monedas_total: 99999`, esos valores no llegan nunca al INSERT.
 *
 * @param {Record<string, (valor: any, nombre: string) => {ok: boolean, valor?: any, error?: string}>} esquema
 * @param {{origen?: "body"|"query", permitirExtras?: boolean}} [opciones]
 * @returns {import("express").RequestHandler}
 */
function validar(esquema, { origen = "body", permitirExtras = false } = {}) {
    return (req, res, next) => {
        const entrada = (origen === "query" ? req.query : req.body) || {};
        const salida = {};
        const errores = [];

        for (const [nombre, regla] of Object.entries(esquema)) {
            const resultado = regla(entrada[nombre], nombre);
            if (!resultado.ok) {
                errores.push(resultado.error);
                continue;
            }
            if (resultado.valor !== null || nombre in entrada) {
                salida[nombre] = resultado.valor;
            }
        }

        if (errores.length) {
            return res.status(400).json({ ok: false, error: errores[0], errores });
        }

        // Los campos no declarados se quedan fuera.
        if (permitirExtras) {
            for (const [k, v] of Object.entries(entrada)) {
                if (!(k in salida)) salida[k] = v;
            }
        }

        if (origen === "query") {
            Object.defineProperty(req, "query", {
                value: salida, writable: true, configurable: true, enumerable: true
            });
        } else {
            req.body = salida;
        }

        next();
    };
}

/**
 * Campo trampa contra robots ("honeypot").
 *
 * Cómo funciona: el formulario lleva un campo oculto por CSS que una persona
 * nunca ve y, por tanto, nunca rellena. Los bots rellenan todo lo que
 * encuentran. Si viene con algo, es un robot.
 *
 * Se responde 200 y "ok" a propósito: si devolviéramos un error, quien
 * programa el bot sabría que hay que quitar ese campo. Así cree que funcionó.
 *
 * @param {string} [campo] nombre del campo trampa en el formulario
 * @returns {import("express").RequestHandler}
 */
function trampaBots(campo = "website") {
    return (req, res, next) => {
        const valor = req.body?.[campo];
        if (typeof valor === "string" && valor.trim() !== "") {
            return res.json({ ok: true, ignorado: true });
        }
        if (req.body && campo in req.body) delete req.body[campo];
        next();
    };
}

/**
 * Rechaza envíos de formulario demasiado rápidos.
 *
 * Una persona tarda unos segundos en escribir un formulario; un bot lo manda
 * en milisegundos. El formulario incluye un campo oculto `_t` con la marca de
 * tiempo de cuando se cargó la página, y aquí se mide la diferencia.
 *
 * @param {number} [segundosMinimos]
 * @returns {import("express").RequestHandler}
 */
function tiempoMinimoFormulario(segundosMinimos = 2) {
    return (req, res, next) => {
        const marca = Number(req.body?._t);
        if (req.body) delete req.body._t;

        // Sin marca de tiempo no se bloquea: puede ser una página cacheada
        // o un cliente legítimo que no la envía.
        if (!Number.isFinite(marca) || marca <= 0) return next();

        const segundos = (Date.now() - marca) / 1000;
        if (segundos >= 0 && segundos < segundosMinimos) {
            return res.status(429).json({
                ok: false,
                error: "Vas demasiado rápido. Espera un momento y vuelve a intentarlo."
            });
        }
        next();
    };
}

module.exports = { reglas, validar, trampaBots, tiempoMinimoFormulario };
