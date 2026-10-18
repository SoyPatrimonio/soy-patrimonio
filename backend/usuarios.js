// backend/usuarios.js — Modelo de datos v2.1
// Soy Patrimonio · Sogamoso, Boyacá

const bcrypt = require("bcrypt");
const { pool } = require("./db");
const { cifrar, descifrarFilas } = require("./crypto");

// ── REGISTRAR USUARIO ─────────────────────────────────────────
function registrarUsuario(nombre, apellido, telefono, rol, colegio_id, email, cb) {
    // Compatibilidad: si email viene como callback (firma antigua), corre el shift
    if (typeof email === "function") { cb = email; email = null; }

    bcrypt.hash(telefono, 12, (err, hash) => {
        if (err) return cb(err);

        // El teléfono se guarda cifrado (AES-256-GCM): en esta app es también la
        // contraseña, así que en claro en la BD equivale a filtrar credenciales.
        const telCifrado = cifrar(telefono);

        // Profesores se activan de inmediato; estudiantes esperan aprobación
        const activo = rol === "profesor" ? 1 : 0;
        const estado = rol === "profesor" ? "aceptado" : "pendiente";
        const emailLimpio = email ? String(email).trim().toLowerCase() : null;

        // Intento principal: insertar con email + estado
        pool.query(
            `INSERT INTO usuarios (nombre, apellido, telefono, contrasena_hash, email, rol, colegio_id, activo, estado)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [nombre, apellido, telCifrado, hash, emailLimpio, rol, colegio_id, activo, estado],
            (error, results) => {
                if (!error) return cb(null, results.insertId);

                // Fallback 1: sin columna email
                if (error.code === "ER_BAD_FIELD_ERROR") {
                    pool.query(
                        `INSERT INTO usuarios (nombre, apellido, telefono, contrasena_hash, rol, colegio_id, activo, estado)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                        [nombre, apellido, telCifrado, hash, rol, colegio_id, activo, estado],
                        (err2, res2) => {
                            if (!err2) return cb(null, res2.insertId);
                            // Fallback 2: schema viejo sin estado tampoco
                            if (err2.code === "ER_BAD_FIELD_ERROR") {
                                pool.query(
                                    `INSERT INTO usuarios (nombre, apellido, telefono, contrasena_hash, rol, colegio_id, activo)
                                     VALUES (?, ?, ?, ?, ?, ?, ?)`,
                                    [nombre, apellido, telCifrado, hash, rol, colegio_id, activo],
                                    (err3, res3) => {
                                        if (err3) return cb(err3);
                                        cb(null, res3.insertId);
                                    }
                                );
                                return;
                            }
                            cb(err2);
                        }
                    );
                    return;
                }
                cb(error);
            }
        );
    });
}

// ── LOGIN ─────────────────────────────────────────────────────
// Reglas:
//   · Busca por nombre + apellido + rol
//   · Profesor  → sin filtro de activo (siempre puede entrar)
//   · Estudiante → solo si activo = 1 (aprobado por el profesor)
//   · Si el estudiante existe pero está inactivo, devuelve mensaje específico
//   · El apellido puede ser vacío "" cuando el usuario solo tiene un nombre
//     registrado (compatibilidad con cuentas antiguas de un solo token)
function login(nombre, apellido, telefono, rol, cb) {

    // Normalizamos: minúsculas + colapsamos espacios múltiples → un espacio + trim.
    // El SQL hace el mismo tratamiento sobre la columna para que la comparación
    // sea insensible a mayúsculas y a espacios extra (típicos dedazos al teclear).
    const normNombre   = nombre.toLowerCase().replace(/\s+/g, " ").trim();
    const normApellido = (apellido || "").toLowerCase().replace(/\s+/g, " ").trim();

    let sql, params;

    if (rol === "profesor") {
        if (normApellido) {
            sql = `
                SELECT u.*, c.nombre AS colegio_nombre
                FROM   usuarios u
                LEFT JOIN colegios c ON u.colegio_id = c.id
                WHERE  LOWER(REGEXP_REPLACE(TRIM(u.nombre),   '\\s+', ' ', 'g')) = ?
                  AND  LOWER(REGEXP_REPLACE(TRIM(u.apellido), '\\s+', ' ', 'g')) = ?
                  AND  u.rol = 'profesor'
                LIMIT 1`;
            params = [normNombre, normApellido];
        } else {
            sql = `
                SELECT u.*, c.nombre AS colegio_nombre
                FROM   usuarios u
                LEFT JOIN colegios c ON u.colegio_id = c.id
                WHERE  LOWER(REGEXP_REPLACE(TRIM(u.nombre), '\\s+', ' ', 'g')) = ?
                  AND  u.rol = 'profesor'
                LIMIT 1`;
            params = [normNombre];
        }
    } else {
        if (normApellido) {
            sql = `
                SELECT u.*, c.nombre AS colegio_nombre
                FROM   usuarios u
                LEFT JOIN colegios c ON u.colegio_id = c.id
                WHERE  LOWER(REGEXP_REPLACE(TRIM(u.nombre),   '\\s+', ' ', 'g')) = ?
                  AND  LOWER(REGEXP_REPLACE(TRIM(u.apellido), '\\s+', ' ', 'g')) = ?
                  AND  u.rol    = 'estudiante'
                  AND  u.activo = 1
                LIMIT 1`;
            params = [normNombre, normApellido];
        } else {
            sql = `
                SELECT u.*, c.nombre AS colegio_nombre
                FROM   usuarios u
                LEFT JOIN colegios c ON u.colegio_id = c.id
                WHERE  LOWER(REGEXP_REPLACE(TRIM(u.nombre), '\\s+', ' ', 'g')) = ?
                  AND  u.rol    = 'estudiante'
                  AND  u.activo = 1
                LIMIT 1`;
            params = [normNombre];
        }
    }

    pool.query(sql, params, (error, results) => {
        if (error) return cb(error, null);

        const usuario = results[0];

        if (!usuario) {
            // Estudiante: verificar si existe pero está pendiente/rechazado
            if (rol === "estudiante") {
                const sqlCheck = normApellido
                    ? `SELECT activo, estado FROM usuarios
                       WHERE LOWER(REGEXP_REPLACE(TRIM(nombre),   '\\s+', ' ', 'g')) = ?
                         AND LOWER(REGEXP_REPLACE(TRIM(apellido), '\\s+', ' ', 'g')) = ?
                         AND rol = 'estudiante' LIMIT 1`
                    : `SELECT activo, estado FROM usuarios
                       WHERE LOWER(REGEXP_REPLACE(TRIM(nombre), '\\s+', ' ', 'g')) = ?
                         AND rol = 'estudiante' LIMIT 1`;
                const paramsCheck = normApellido ? [normNombre, normApellido] : [normNombre];

                pool.query(sqlCheck, paramsCheck, (err2, rows2) => {
                    if (!err2 && rows2[0] && rows2[0].activo === 0) {
                        const estado = rows2[0].estado || "pendiente";
                        const msg = estado === "rechazado"
                            ? "Tu cuenta fue rechazada. Contacta con tu profesor."
                            : "Tu cuenta aún no ha sido activada por el profesor.";
                        return cb({ esEstadoCuenta: true, mensaje: msg }, null);
                    }
                    // No existe o credenciales incorrectas
                    cb(null, null);
                });
            } else {
                cb(null, null);
            }
            return;
        }

        // Validar teléfono con bcrypt
        bcrypt.compare(telefono, usuario.contrasena_hash, (err, match) => {
            if (err || !match) return cb(null, null);
            delete usuario.contrasena_hash;
            cb(null, usuario);
        });
    });
}

// ── OBTENER TODOS LOS ESTUDIANTES ─────────────────────────────
function obtenerEstudiantes(cb) {
    pool.query(
        `SELECT
            u.id, u.nombre, u.apellido, u.telefono, u.activo, u.creado_en,
            c.nombre AS colegio,
            CASE
                WHEN u.activo = 1 THEN 'aceptado'
                WHEN u.estado = 'rechazado' THEN 'rechazado'
                ELSE 'pendiente'
            END AS estado,
            u.monedas_total, u.puntos_total, u.nivel,
            (SELECT COUNT(*) FROM trabajos t WHERE t.estudiante_id = u.id) AS trabajos_subidos
         FROM usuarios u
         LEFT JOIN colegios c ON u.colegio_id = c.id
         WHERE u.rol = 'estudiante'
         ORDER BY u.monedas_total DESC`,
        (error, results) => {
            if (error) return cb(error, null);
            // El teléfono está cifrado en la BD: se descifra solo al salir.
            cb(null, descifrarFilas(results, 'telefono'));
        }
    );
}

// ── OBTENER SOLO PENDIENTES ───────────────────────────────────
function obtenerPendientes(cb) {
    pool.query(
        `SELECT u.id, u.nombre, u.apellido, u.telefono, u.creado_en, c.nombre AS colegio
         FROM usuarios u
         LEFT JOIN colegios c ON u.colegio_id = c.id
         WHERE u.rol = 'estudiante' AND u.activo = 0
         ORDER BY u.creado_en ASC`,
        (error, results) => {
            if (error) return cb(error, null);
            cb(null, descifrarFilas(results, 'telefono'));
        }
    );
}

// ── ACEPTAR ESTUDIANTE ────────────────────────────────────────
function aprobarUsuario(id, cb) {
    pool.query(
        `UPDATE usuarios SET activo = 1, estado = 'aceptado'
         WHERE id = ? AND rol = 'estudiante'`,
        [id],
        (error, results) => {
            if (error) {
                // Fallback si columna 'estado' no existe aún en el schema
                pool.query(
                    `UPDATE usuarios SET activo = 1 WHERE id = ? AND rol = 'estudiante'`,
                    [id],
                    (err2, res2) => {
                        if (err2) return cb(err2);
                        if (res2.affectedRows === 0) return cb(new Error("Estudiante no encontrado"));
                        cb(null);
                    }
                );
                return;
            }
            if (results.affectedRows === 0) return cb(new Error("Estudiante no encontrado"));
            cb(null);
        }
    );
}

// ── RECHAZAR ESTUDIANTE ───────────────────────────────────────
// Marca como rechazado (no elimina) para preservar historial
function rechazarUsuario(id, cb) {
    pool.query(
        `UPDATE usuarios SET activo = 0, estado = 'rechazado'
         WHERE id = ? AND rol = 'estudiante'`,
        [id],
        (error, results) => {
            if (error) {
                // Fallback si columna 'estado' no existe
                pool.query(
                    `UPDATE usuarios SET activo = 0 WHERE id = ? AND rol = 'estudiante'`,
                    [id],
                    (err2, res2) => {
                        if (err2) return cb(err2);
                        if (res2.affectedRows === 0) return cb(new Error("Estudiante no encontrado"));
                        cb(null);
                    }
                );
                return;
            }
            if (results.affectedRows === 0) return cb(new Error("Estudiante no encontrado"));
            cb(null);
        }
    );
}

// ── OBTENER TRABAJOS ──────────────────────────────────────────
function obtenerTrabajos(cb) {
    pool.query(
        `SELECT
            t.id, t.titulo, t.descripcion, t.archivo_url,
            t.estado, t.comentario_prof, t.creado_en, t.estrellas,
            t.categoria,
            CONCAT(u.nombre, ' ', COALESCE(u.apellido, '')) AS estudiante,
            u.id AS estudiante_id
         FROM trabajos t
         JOIN  usuarios u ON t.estudiante_id = u.id
         ORDER BY t.creado_en DESC`,
        (error, results) => {
            if (error) return cb(error, null);
            cb(null, results);
        }
    );
}

// ── REVISAR TRABAJO (aceptar / rechazar) ──────────────────────
function revisarTrabajo(trabajo_id, profesor_id, estado, comentario, cb) {
    pool.query(
        `UPDATE trabajos
         SET estado = ?, comentario_prof = ?, revisado_por = ?, revisado_en = NOW()
         WHERE id = ?`,
        [estado, comentario, profesor_id, trabajo_id],
        (error, results) => {
            if (error) return cb(error);
            if (results.affectedRows === 0) return cb(new Error("Trabajo no encontrado"));

            // Notificación al estudiante
            pool.query(
                `SELECT estudiante_id FROM trabajos WHERE id = ?`,
                [trabajo_id],
                (err2, rows) => {
                    if (!err2 && rows[0]) {
                        const tipo = estado === "aceptado" ? "trabajo_aceptado" : "trabajo_rechazado";
                        const mensaje = estado === "aceptado"
                            ? `¡Tu trabajo ha sido aceptado! ${comentario ? "Comentario: " + comentario : ""}`
                            : `Tu trabajo ha sido rechazado. ${comentario ? "Razón: " + comentario : ""}`;

                        pool.query(
                            `INSERT INTO notificaciones (usuario_id, tipo, mensaje, referencia_id, creado_en)
                             VALUES (?, ?, ?, ?, NOW())`,
                            [rows[0].estudiante_id, tipo, mensaje, trabajo_id],
                            (errN) => {
                                if (errN) {
                                    pool.query(
                                        `INSERT INTO notificaciones (usuario_id, tipo, referencia_id, creado_en)
                                         VALUES (?, ?, ?, NOW())`,
                                        [rows[0].estudiante_id, tipo, trabajo_id]
                                    );
                                }
                            }
                        );
                    }
                }
            );

            cb(null);
        }
    );
}

// ── CALIFICAR TRABAJO ─────────────────────────────────────────
function calificarTrabajo(trabajo_id, profesor_id, estrellas, comentario, cb) {
    pool.query(
        `UPDATE trabajos SET estrellas = ?, comentario_prof = ? WHERE id = ?`,
        [estrellas, comentario, trabajo_id],
        (error) => {
            if (error) return cb(error);

            // Upsert en tabla calificaciones si existe
            pool.query(
                `INSERT INTO calificaciones (trabajo_id, profesor_id, estrellas, comentario)
                 VALUES (?, ?, ?, ?)
                 ON CONFLICT (trabajo_id, profesor_id) DO UPDATE SET
                     estrellas      = EXCLUDED.estrellas,
                     comentario     = EXCLUDED.comentario,
                     actualizado_en = NOW()`,
                [trabajo_id, profesor_id, estrellas, comentario],
                (err2) => {
                    if (err2) console.error("[calificarTrabajo]", err2.message);
                }
            );

            // Notificación al estudiante
            pool.query(
                `SELECT estudiante_id FROM trabajos WHERE id = ?`,
                [trabajo_id],
                (err3, rows) => {
                    if (!err3 && rows[0]) {
                        pool.query(
                            `INSERT INTO notificaciones (usuario_id, tipo, mensaje, referencia_id, creado_en)
                             VALUES (?, 'nueva_calificacion', ?, ?, NOW())`,
                            [rows[0].estudiante_id,
                            `Tu trabajo recibió ${estrellas} estrella(s). ${comentario || ""}`,
                                trabajo_id],
                            (errN) => {
                                if (errN) {
                                    pool.query(
                                        `INSERT INTO notificaciones (usuario_id, tipo, referencia_id, creado_en)
                                         VALUES (?, 'nueva_calificacion', ?, NOW())`,
                                        [rows[0].estudiante_id, trabajo_id]
                                    );
                                }
                            }
                        );
                    }
                }
            );

            cb(null);
        }
    );
}

module.exports = {
    pool,
    registrarUsuario,
    login,
    obtenerEstudiantes,
    obtenerPendientes,
    aprobarUsuario,
    rechazarUsuario,
    obtenerTrabajos,
    revisarTrabajo,
    calificarTrabajo
};