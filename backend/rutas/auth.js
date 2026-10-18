// backend/rutas/auth.js — Rutas de autenticación (JWT access + refresh)

const express = require("express");
const router = express.Router();
const { generarToken, generarRefreshToken, verificarRefreshToken, verificarToken } = require("../middleware/auth");
const { agregarTokenBlacklist } = require("../middleware/security");
const { requiereRol } = require("../middleware/roles");
const { trampaBots, tiempoMinimoFormulario } = require("../middleware/validacion");
const { ponerRefreshToken, leerRefreshToken, borrarRefreshToken } = require("../middleware/cookies");
const { pool } = require("../db");

const {
    registrarUsuario,
    login,
    obtenerEstudiantes,
    obtenerPendientes,
    aprobarUsuario,
    rechazarUsuario,
    obtenerTrabajos,
    revisarTrabajo,
    calificarTrabajo
} = require("../usuarios");

const { otorgarPuntos } = require("../gamificacion");

const COLEGIOS = {
    "Inseandes": 1,
    "Sugamuxi": 2,
    "San Martin de Tours": 3
};

// Código de invitación inicial para profesores. Solo se usa como semilla si la
// tabla `configuracion` aún no contiene un valor para `teacher_code`. Una vez que
// el primer profesor define el código desde su panel, este queda almacenado en BD
// y puede ser rotado desde la UI sin tocar el .env.
const TEACHER_CODE_DEFAULT = (process.env.TEACHER_CODE || "PATRIMONIO-PROFE-2026").trim();

// La tabla `configuracion` ya está creada por la migración inicial en Supabase
// (ver sql/migrations/001_configuracion.sql + import a Postgres). Esta función
// queda como no-op para no romper los callsites existentes.
function ensureConfigTable(cb) { cb(null); }

function obtenerCodigoProfesor(cb) {
    ensureConfigTable(() => {
        pool.query(
            `SELECT valor FROM configuracion WHERE clave = 'teacher_code' LIMIT 1`,
            (e, rows) => {
                if (e) {
                    console.error("[obtenerCodigoProfesor] SELECT:", e.code, e.message);
                    return cb(null, TEACHER_CODE_DEFAULT);
                }
                if (!rows || !rows.length) return cb(null, TEACHER_CODE_DEFAULT);
                const v = (rows[0].valor || "").trim();
                cb(null, v || TEACHER_CODE_DEFAULT);
            }
        );
    });
}

function guardarCodigoProfesor(codigo, cb) {
    ensureConfigTable((err) => {
        if (err) {
            console.error("[guardarCodigoProfesor] ensureConfigTable falló:", err.code, err.message);
            return cb(err);
        }
        pool.query(
            `INSERT INTO configuracion (clave, valor) VALUES ('teacher_code', ?)
             ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`,
            [codigo],
            (e) => {
                if (e) console.error("[guardarCodigoProfesor] INSERT:", e.code, e.message);
                cb(e);
            }
        );
    });
}

function contarProfesores(cb) {
    pool.query(
        `SELECT COUNT(*) AS n FROM usuarios WHERE rol = 'profesor'`,
        (err, rows) => {
            if (err) return cb(err);
            cb(null, Number(rows[0].n) || 0);
        }
    );
}

// ── GET /api/registro/necesita-codigo-profesor ────────────────
// Público. El formulario lo consulta para decidir si mostrar el campo del código.
// Si aún no hay ningún profesor registrado, el primero entra sin código.
router.get("/registro/necesita-codigo-profesor", (req, res) => {
    contarProfesores((err, n) => {
        if (err) {
            console.error("[necesita-codigo-profesor]", err);
            // Por seguridad: si falla el conteo, asumimos que SÍ se necesita.
            return res.json({ ok: true, necesita: true, primerProfesor: false });
        }
        res.json({ ok: true, necesita: n > 0, primerProfesor: n === 0 });
    });
});

// ── POST /api/registro ────────────────────────────────────────
// `trampaBots` descarta los envíos que rellenan el campo oculto del
// formulario, y `tiempoMinimoFormulario` los que llegan en menos de 3
// segundos desde que se cargó la página: ninguna persona escribe tan rápido.
router.post("/registro", trampaBots(), tiempoMinimoFormulario(3), (req, res) => {
    const { nombre, apellido, telefono, rol, colegio, email, codigo_profesor } = req.body;

    if (!nombre || nombre.trim().length < 2)
        return res.json({ ok: false, error: "El nombre debe tener al menos 2 caracteres" });
    if (!apellido || apellido.trim().length < 2)
        return res.json({ ok: false, error: "El apellido debe tener al menos 2 caracteres" });
    if (!telefono || !/^\d{7,15}$/.test(telefono.trim()))
        return res.json({ ok: false, error: "El teléfono debe tener entre 7 y 15 dígitos" });
    if (!rol || !["estudiante", "profesor"].includes(rol))
        return res.json({ ok: false, error: "Rol inválido" });

    // Email opcional para estudiantes, recomendado en general (usado para recuperar contraseña).
    // Para profesores el correo es OBLIGATORIO porque se valida el código de profesor por correo.
    const emailLimpio = (email || "").trim().toLowerCase();
    if (emailLimpio && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpio))
        return res.json({ ok: false, error: "Correo electrónico no válido" });

    // Crea efectivamente el usuario una vez pasadas todas las validaciones.
    const proceder = () => {
        let colegio_id = null;
        if (rol === "estudiante") {
            if (!colegio || !COLEGIOS[colegio])
                return res.json({ ok: false, error: "Selecciona un colegio válido" });
            colegio_id = COLEGIOS[colegio];
        } else if (rol === "profesor" && colegio && COLEGIOS[colegio]) {
            colegio_id = COLEGIOS[colegio];
        }

        registrarUsuario(
            nombre.trim(), apellido.trim(), telefono.trim(), rol, colegio_id, emailLimpio || null,
            (error, id) => {
                if (error) {
                    if (error.code === "ER_DUP_ENTRY")
                        return res.json({ ok: false, error: "Ya existe una cuenta con ese teléfono y rol" });
                    console.error("[/api/registro]", error);
                    return res.json({ ok: false, error: "Error interno al registrar" });
                }
                res.json({
                    ok: true,
                    id,
                    mensaje: rol === "profesor"
                        ? "Registro exitoso. Puedes iniciar sesión."
                        : "Registro exitoso. Espera que el profesor active tu cuenta."
                });
            }
        );
    };

    if (rol !== "profesor") return proceder();

    // ── Verificación de profesor ──────────────────────────────
    if (!emailLimpio)
        return res.json({ ok: false, error: "El correo electrónico es obligatorio para profesores" });

    contarProfesores((err, n) => {
        if (err) {
            console.error("[/api/registro] contarProfesores", err);
            return res.json({ ok: false, error: "Error interno al registrar" });
        }

        // Primer profesor del sistema: no requiere código.
        if (n === 0) return proceder();

        // Ya hay profesores: validar código contra el almacenado.
        const codigo = (codigo_profesor || "").trim();
        if (!codigo)
            return res.json({ ok: false, error: "Ingresa el código de profesor para verificar tu identidad" });

        obtenerCodigoProfesor((e2, codigoActual) => {
            if (e2) {
                console.error("[/api/registro] obtenerCodigoProfesor", e2);
                return res.json({ ok: false, error: "Error interno al validar código" });
            }
            if (codigo.toUpperCase() !== codigoActual.toUpperCase()) {
                return res.json({ ok: false, error: "Código de profesor inválido. Solicítalo al administrador." });
            }
            proceder();
        });
    });
});

// ── GET /api/profesor/codigo ──────────────────────────────────
// Solo profesores autenticados. Devuelve el código actual para compartirlo
// con los profesores nuevos que se vayan a registrar.
router.get("/profesor/codigo", verificarToken, requiereRol("profesor"), (req, res) => {
    try {
        obtenerCodigoProfesor((err, codigo) => {
            if (err) {
                console.error("[GET /api/profesor/codigo]", err);
                return res.status(200).json({ ok: false, error: "Error interno al leer el código" });
            }
            res.status(200).json({ ok: true, codigo });
        });
    } catch (e) {
        console.error("[GET /api/profesor/codigo] excepción:", e);
        res.status(200).json({ ok: false, error: "Error inesperado: " + (e?.message || e) });
    }
});

// ── POST /api/profesor/codigo ─────────────────────────────────
// Solo profesores autenticados. Permite rotar el código de invitación.
router.post("/profesor/codigo", verificarToken, requiereRol("profesor"), (req, res) => {
    try {
        // Defensa: si por alguna razón el body no llegó parseado, reportarlo.
        if (!req.body || typeof req.body !== "object") {
            return res.status(200).json({ ok: false, error: "Cuerpo de la petición vacío o inválido" });
        }

        const codigo = (req.body.codigo == null ? "" : String(req.body.codigo)).trim();

        if (codigo.length < 6)
            return res.status(200).json({ ok: false, error: "El código debe tener al menos 6 caracteres" });
        if (codigo.length > 60)
            return res.status(200).json({ ok: false, error: "El código no puede superar 60 caracteres" });
        if (!/^[A-Za-z0-9_-]+$/.test(codigo))
            return res.status(200).json({ ok: false, error: "Solo se permiten letras, números, guiones y guion bajo" });

        guardarCodigoProfesor(codigo, (err) => {
            if (err) {
                console.error("[POST /api/profesor/codigo]", err.code, err.message);
                // Devolver el código de error MySQL ayuda a diagnosticar (ej. ER_NO_SUCH_TABLE)
                const detalle = err.code ? ` (${err.code})` : "";
                return res.status(200).json({ ok: false, error: "Error al guardar el código" + detalle });
            }
            res.status(200).json({ ok: true, codigo });
        });
    } catch (e) {
        console.error("[POST /api/profesor/codigo] excepción:", e);
        res.status(200).json({ ok: false, error: "Error inesperado: " + (e?.message || e) });
    }
});

// ── POST /api/login ───────────────────────────────────────────
// El frontend envía { nombre, apellido, telefono, rol }
// 'apellido' puede llegar vacío si el usuario solo tiene un nombre
router.post("/login", trampaBots(), (req, res) => {
    const { nombre, apellido, telefono, rol } = req.body;

    // Validaciones básicas de entrada
    if (!nombre || nombre.trim().length < 2)
        return res.json({ ok: false, error: "Ingresa tu nombre completo" });
    if (!telefono || !/^\d{7,15}$/.test(telefono.trim()))
        return res.json({ ok: false, error: "El teléfono debe tener entre 7 y 15 dígitos" });
    if (!rol || !["estudiante", "profesor"].includes(rol))
        return res.json({ ok: false, error: "Rol inválido" });

    // apellido puede ser cadena vacía si el usuario solo tiene un nombre
    const apellidoLimpio = (apellido || "").trim();

    login(nombre.trim(), apellidoLimpio, telefono.trim(), rol, async (error, usuario) => {
      try {
        // Error de estado de cuenta (pendiente / rechazado)
        if (error?.esEstadoCuenta) {
            return res.json({ ok: false, error: error.mensaje });
        }

        if (error) {
            console.error("[/api/login]", error);
            return res.json({ ok: false, error: "Error interno" });
        }

        if (!usuario)
            return res.json({ ok: false, error: "Nombre o teléfono incorrectos" });

        const token = generarToken(usuario);
        const refresh_token = generarRefreshToken(usuario);

        let recompensa_login = null;

        // Solo para estudiantes: verificar bonus diario y actualizar racha
        if (usuario.rol === "estudiante") {
            try {
                // Obtener ultimo_acceso y racha actual
                const [[datosUsuario]] = await pool.promise().query(
                    "SELECT ultimo_acceso, racha_dias FROM usuarios WHERE id = ?",
                    [usuario.id]
                );

                const hoy = new Date().toISOString().slice(0, 10);
                const ultimoAcceso = datosUsuario?.ultimo_acceso
                    ? new Date(datosUsuario.ultimo_acceso).toISOString().slice(0, 10)
                    : null;
                const rachaActual = datosUsuario?.racha_dias || 0;

                // Calcular nueva racha
                let nuevaRacha = rachaActual;
                if (ultimoAcceso !== hoy) {
                    const ayer = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
                    if (ultimoAcceso === ayer) {
                        nuevaRacha = rachaActual + 1;
                    } else if (ultimoAcceso && ultimoAcceso < ayer) {
                        nuevaRacha = 1;
                    } else if (!ultimoAcceso) {
                        nuevaRacha = 1;
                    }
                }

                // Actualizar ultimo_acceso y racha_dias
                await pool.promise().query(
                    "UPDATE usuarios SET ultimo_acceso = ?, racha_dias = ? WHERE id = ?",
                    [hoy, nuevaRacha, usuario.id]
                );

                // Verificar si ya recibio bonus hoy
                const [[yaRecibio]] = await pool.promise().query(
                    `SELECT id FROM puntos_log
                     WHERE usuario_id = ? AND accion = 'login_diario'
                     AND DATE(creado_en) = CURDATE() LIMIT 1`,
                    [usuario.id]
                );

                if (!yaRecibio) {
                    // Otorgar bonus de login diario
                    recompensa_login = await otorgarPuntos(usuario.id, "login_diario", null, "Bonus por entrar hoy");

                    // Bonus por racha de 7 o 30 dias
                    if (nuevaRacha === 7) {
                        await otorgarPuntos(usuario.id, "racha_7_dias", null, "Racha de 7 dias");
                    }
                    if (nuevaRacha === 30) {
                        await otorgarPuntos(usuario.id, "racha_30_dias", null, "Racha de 30 dias");
                    }

                    // Obtener monedas actuales
                    const [[perfil]] = await pool.promise().query(
                        "SELECT monedas_total FROM usuarios WHERE id = ?", [usuario.id]
                    );
                    recompensa_login.monedas_total = perfil?.monedas_total || 0;
                    recompensa_login.racha = nuevaRacha;
                }
            } catch (err) {
                console.error("[login bonus]", err.message);
            }
        }

        // El refresh token (7 días) se manda además en una cookie HttpOnly:
        // ahí no lo puede leer ningún JavaScript, así que un XSS no se lleva
        // la sesión larga. Se sigue devolviendo en el JSON para no romper los
        // clientes que ya lo guardan en localStorage.
        ponerRefreshToken(res, refresh_token);

        res.json({ ok: true, usuario, token, refresh_token, recompensa_login });
      } catch (err) {
          console.error("[/api/login UNCAUGHT]", err && err.stack ? err.stack : err);
          if (!res.headersSent) {
              res.status(500).json({ ok: false, error: "login_fail: " + (err && err.message ? err.message : "unknown") });
          }
      }
    });
});

// ── POST /api/logout ──────────────────────────────────────────
router.post("/logout", (req, res) => {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7)
        : req.body.token;

    if (token) agregarTokenBlacklist(token);

    // Sin esto la cookie sobreviviría al cierre de sesión y quien usara
    // después ese navegador podría renovar el token.
    borrarRefreshToken(res);

    res.json({ ok: true, mensaje: "Sesión cerrada correctamente" });
});

// ── POST /api/refresh ─────────────────────────────────────────
router.post("/refresh", (req, res) => {
    // Se prefiere la cookie HttpOnly; el body queda como alternativa para los
    // clientes que aún guardan el token en localStorage.
    const refresh_token = leerRefreshToken(req) || req.body.refresh_token;
    if (!refresh_token)
        return res.json({ ok: false, error: "refresh_token requerido" });

    try {
        const decoded = verificarRefreshToken(refresh_token);
        pool.query(
            // Para profesores no filtramos por activo (pueden entrar siempre)
            "SELECT id, nombre, apellido, rol, colegio_id, activo FROM usuarios WHERE id = ?",
            [decoded.id],
            (err, rows) => {
                if (err || !rows[0])
                    return res.json({ ok: false, error: "Usuario no encontrado" });

                // Estudiantes inactivos no pueden renovar token
                if (rows[0].rol === "estudiante" && rows[0].activo === 0)
                    return res.json({ ok: false, error: "Cuenta pendiente de activación" });

                const token = generarToken(rows[0]);
                res.json({ ok: true, token });
            }
        );
    } catch {
        res.json({ ok: false, error: "Refresh token inválido o expirado" });
    }
});

// ── GET /api/estudiantes ──────────────────────────────────────
// Solo profesores autenticados — antes era público y exponía datos
// personales de todos los estudiantes (nombre, apellido, teléfono, etc.).
router.get("/estudiantes", verificarToken, requiereRol("profesor"), (req, res) => {
    obtenerEstudiantes((error, estudiantes) => {
        if (error) return res.json({ ok: false, error: error.message });
        res.json({ ok: true, estudiantes });
    });
});

// ── GET /api/pendientes ───────────────────────────────────────
router.get("/pendientes", verificarToken, requiereRol("profesor"), (req, res) => {
    obtenerPendientes((error, usuarios) => {
        if (error) return res.json({ ok: false, error: error.message });
        res.json({ ok: true, usuarios });
    });
});

// ── POST /api/estudiantes/:id/aceptar ────────────────────────
router.post("/estudiantes/:id/aceptar", verificarToken, requiereRol("profesor"), (req, res) => {
    const id = parseInt(req.params.id);
    if (!id) return res.json({ ok: false, error: "ID inválido" });
    aprobarUsuario(id, (error) => {
        if (error) return res.json({ ok: false, error: error.message });
        res.json({ ok: true, mensaje: "Estudiante aceptado" });
    });
});

// ── POST /api/estudiantes/:id/rechazar ───────────────────────
router.post("/estudiantes/:id/rechazar", verificarToken, requiereRol("profesor"), (req, res) => {
    const id = parseInt(req.params.id);
    if (!id) return res.json({ ok: false, error: "ID inválido" });
    rechazarUsuario(id, (error) => {
        if (error) return res.json({ ok: false, error: error.message });
        res.json({ ok: true, mensaje: "Estudiante rechazado" });
    });
});

// ── Compatibilidad con rutas antiguas ────────────────────────
router.post("/aprobar/:id", verificarToken, requiereRol("profesor"), (req, res) => {
    const id = parseInt(req.params.id);
    if (!id) return res.json({ ok: false, error: "ID inválido" });
    aprobarUsuario(id, (err) => {
        if (err) return res.json({ ok: false, error: err.message });
        res.json({ ok: true });
    });
});

router.post("/rechazar/:id", verificarToken, requiereRol("profesor"), (req, res) => {
    const id = parseInt(req.params.id);
    if (!id) return res.json({ ok: false, error: "ID inválido" });
    rechazarUsuario(id, (err) => {
        if (err) return res.json({ ok: false, error: err.message });
        res.json({ ok: true });
    });
});

// ── GET /api/trabajos ─────────────────────────────────────────
router.get("/trabajos", verificarToken, requiereRol("profesor"), (req, res) => {
    obtenerTrabajos((error, trabajos) => {
        if (error) return res.json({ ok: false, error: error.message });
        res.json({ ok: true, trabajos });
    });
});

// ── POST /api/trabajos/:id/revisar ───────────────────────────
// El profesor se identifica por el JWT, NO por un body.profesor_id que
// el cliente podría suplantar.
router.post("/trabajos/:id/revisar", verificarToken, requiereRol("profesor"), (req, res) => {
    const trabajo_id = parseInt(req.params.id);
    const { estado, comentario } = req.body;
    const profesor_id = req.usuario.id;

    if (!trabajo_id) return res.json({ ok: false, error: "ID inválido" });
    if (!["aceptado", "rechazado"].includes(estado))
        return res.json({ ok: false, error: "Estado inválido" });

    revisarTrabajo(trabajo_id, profesor_id, estado, comentario || "", (error) => {
        if (error) return res.json({ ok: false, error: error.message });
        res.json({ ok: true, mensaje: `Trabajo ${estado}` });
    });
});

// ── POST /api/trabajos/:id/calificar ─────────────────────────
router.post("/trabajos/:id/calificar", verificarToken, requiereRol("profesor"), (req, res) => {
    const trabajo_id = parseInt(req.params.id);
    const { estrellas, comentario } = req.body;
    const profesor_id = req.usuario.id;

    if (!trabajo_id) return res.json({ ok: false, error: "ID inválido" });
    if (!estrellas || estrellas < 1 || estrellas > 5)
        return res.json({ ok: false, error: "Estrellas deben ser entre 1 y 5" });

    calificarTrabajo(trabajo_id, profesor_id, estrellas, comentario || "", (error) => {
        if (error) return res.json({ ok: false, error: error.message });
        res.json({ ok: true, mensaje: `${estrellas} estrella(s) guardada(s)` });
    });
});

module.exports = router;