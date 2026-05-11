// @ts-check
// conexion/middleware/roles.js — Autorización por roles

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

module.exports = { requiereRol };
