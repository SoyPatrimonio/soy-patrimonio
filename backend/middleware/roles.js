// @ts-check
// backend/middleware/roles.js — Autorización por roles

/**
 * Crea un middleware que exige que `req.usuario.rol` sea uno de los roles
 * permitidos. Debe usarse SIEMPRE después de `verificarToken`.
 *
 * Códigos de respuesta:
 *  - 401 si no hay `req.usuario` (verificarToken no se ejecutó o falló)
 *  - 403 si el rol no coincide
 *
 * @param {...("estudiante"|"profesor"|string)} rolesPermitidos
 * @returns {import("express").RequestHandler}
 *
 * @example
 *   app.get("/api/admin", verificarToken, requiereRol("profesor"), handler);
 */
function requiereRol(...rolesPermitidos) {
    return (req, res, next) => {
        if (!req.usuario) {
            return res.status(401).json({ ok: false, error: "No autenticado" });
        }

        if (!rolesPermitidos.includes(req.usuario.rol)) {
            return res.status(403).json({
                ok: false,
                error: "No tienes permisos para realizar esta acción"
            });
        }

        next();
    };
}

/**
 * Crea un middleware que exige que el id de la URL (o del body) sea el del
 * propio usuario autenticado. Debe usarse SIEMPRE después de `verificarToken`.
 *
 * Por qué existe: varias rutas recibían el id del usuario por la URL
 * (`/api/notificaciones/:usuario_id`) y confiaban en él. Cualquiera podía
 * cambiar ese número y leer los datos de otra persona — lo que en seguridad
 * se llama IDOR (referencia directa a objeto no verificada).
 *
 * @param {string} nombreParam  nombre del parámetro de ruta con el id
 * @param {{ permitirProfesor?: boolean }} [opciones]
 *        permitirProfesor: deja pasar también a cualquier profesor (para
 *        paneles donde el docente revisa a sus estudiantes).
 * @returns {import("express").RequestHandler}
 *
 * @example
 *   app.get("/api/notificaciones/:usuario_id",
 *           verificarToken, soloPropioUsuario("usuario_id"), handler);
 */
function soloPropioUsuario(nombreParam, opciones = {}) {
    const { permitirProfesor = false } = opciones;

    return (req, res, next) => {
        if (!req.usuario) {
            return res.status(401).json({ ok: false, error: "No autenticado" });
        }

        if (permitirProfesor && req.usuario.rol === "profesor") return next();

        const pedido = req.params?.[nombreParam] ?? req.body?.[nombreParam] ?? req.query?.[nombreParam];

        // Comparación por texto: el id del token es número y el de la URL, cadena.
        if (pedido !== undefined && String(pedido) !== String(req.usuario.id)) {
            return res.status(403).json({
                ok: false,
                error: "Solo puedes consultar tu propia información"
            });
        }

        next();
    };
}

/**
 * Tope de filas que puede devolver cualquier endpoint de listado.
 *
 * Por qué: sin un límite, `GET /api/buscar` o `/api/galeria` vuelcan la tabla
 * entera en una sola respuesta. Con 100 usuarios eso es inofensivo; el día que
 * sean 10.000 es una forma gratis de tumbar la instancia free de Render.
 */
const LIMITE_FILAS = 200;

/**
 * Normaliza el parámetro `?limite=` que manda el cliente, dejándolo siempre
 * entre 1 y `LIMITE_FILAS`.
 * @param {any} valor
 * @param {number} [porDefecto]
 * @returns {number}
 */
function limitarFilas(valor, porDefecto = 50) {
    const n = parseInt(valor, 10);
    if (!Number.isFinite(n) || n < 1) return Math.min(porDefecto, LIMITE_FILAS);
    return Math.min(n, LIMITE_FILAS);
}

module.exports = { requiereRol, soloPropioUsuario, LIMITE_FILAS, limitarFilas };
