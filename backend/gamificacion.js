
"use strict";

const express = require("express");
const router = express.Router();
const { pool } = require("./db");
const { verificarToken } = require("./middleware/auth");
const { requiereRol, soloPropioUsuario } = require("./middleware/roles");

// ─────────────────────────────────────────────────────────────
// SESIÓN OBLIGATORIA EN TODO EL MÓDULO
// ─────────────────────────────────────────────────────────────
// Antes este router se montaba sin ningún middleware de autenticación y cada
// ruta se fiaba del id que venía en el body o en la URL. Eso dejaba la
// economía del juego completamente abierta: con una sola petición desde el
// navegador, cualquier visitante podía regalarse monedas (/bonus-manual),
// comprar avatares a nombre de otro (/tienda/comprar) o cambiar el precio de
// todo (/config).
//
// A partir de aquí ninguna ruta de gamificación responde sin un token válido,
// y el id del usuario se toma SIEMPRE de `req.usuario` — nunca de lo que
// mande el cliente.
router.use(verificarToken);

/**
 * Id del usuario autenticado. Se usa en lugar de req.body.usuario_id para que
 * nadie pueda operar sobre la cuenta de otra persona.
 * @param {import("express").Request} req
 * @returns {number}
 */
function idSesion(req) {
    return req.usuario.id;
}

// ─────────────────────────────────────────────────────────────
// HELPERS INTERNOS
// ─────────────────────────────────────────────────────────────

/** Leer un valor de configuracion_gamificacion */
async function cfg(clave) {
    const [rows] = await pool.promise().query(
        "SELECT valor FROM configuracion_gamificacion WHERE clave = ? LIMIT 1",
        [clave]
    );
    return rows[0]?.valor ?? 0;
}

/** Nombres de nivel por número */
const NIVEL_NOMBRES = [
    "", "Aprendiz", "Explorador Novato", "Explorador",
    "Investigador", "Guardián", "Sabio", "Maestro", "Leyenda"
];

/** Claves de umbral de nivel */
const NIVEL_CLAVES = [
    "", "nivel_2_pts", "nivel_3_pts", "nivel_4_pts",
    "nivel_5_pts", "nivel_6_pts", "nivel_7_pts", "nivel_8_pts"
];

/** Descripciones amigables de las acciones */
const ACCION_DESCRIPCIONES = {
    "login_diario": "Ingreso diario",
    "racha_7_dias": "Racha de 7 dias consecutivos",
    "racha_30_dias": "Racha de 30 dias consecutivos",
    "publicar_foro": "Publicacion en foro",
    "responder_visitante": "Respuesta a visitante",
    "subir_trabajo": "Subir trabajo",
    "trabajo_aceptado": "Trabajo aceptado",
    "trabajo_5_estrellas": "Trabajo con 5 estrellas"
};

/**
 * Otorgar puntos y/o monedas a un usuario.
 *
 * Implementación nativa en JS (originalmente era un stored procedure MySQL
 * `CALL otorgar_puntos(...)` con variables de sesión @p/@m/@na/@nn — eso no
 * existe en Postgres). Hace:
 *   1. Lee `<accion>_pts` y `<accion>_monedas` de configuracion_gamificacion.
 *   2. En transacción: actualiza usuarios.puntos_total/monedas_total y recalcula
 *      el nivel según los umbrales nivel_N_pts. Inserta filas en puntos_log y
 *      monedas_log para auditoría.
 *   3. Crea una notificación visible para el usuario.
 *
 * Devuelve { puntos, monedas, nivel_anterior, nivel_nuevo, subio_nivel }.
 */
async function otorgarPuntos(usuarioId, accion, referenciaId = null, detalle = "") {
    try {
        // ─── 1. Leer pts/monedas de la configuración ───────────────
        const [filasCfg] = await pool.promise().query(
            `SELECT clave, valor FROM configuracion_gamificacion
              WHERE clave IN (?, ?)`,
            [`${accion}_pts`, `${accion}_monedas`]
        );
        let puntos = 0, monedas = 0;
        for (const r of filasCfg) {
            if (r.clave === `${accion}_pts`)     puntos  = Number(r.valor) || 0;
            if (r.clave === `${accion}_monedas`) monedas = Number(r.valor) || 0;
        }
        if (puntos === 0 && monedas === 0) {
            return { puntos: 0, monedas: 0, nivel_anterior: 0, nivel_nuevo: 0, subio_nivel: false };
        }

        // ─── 2. Estado actual del usuario ──────────────────────────
        const [filasUsr] = await pool.promise().query(
            `SELECT puntos_total, monedas_total, nivel FROM usuarios WHERE id = ?`,
            [usuarioId]
        );
        const usuario = filasUsr[0];
        if (!usuario) {
            return { puntos: 0, monedas: 0, nivel_anterior: 0, nivel_nuevo: 0, subio_nivel: false };
        }
        const nivel_anterior = Number(usuario.nivel) || 1;
        const nuevoTotalPuntos = (Number(usuario.puntos_total) || 0) + puntos;

        // ─── 3. Calcular nuevo nivel según umbrales nivel_N_pts ────
        const [filasUmbral] = await pool.promise().query(
            `SELECT clave, valor FROM configuracion_gamificacion
              WHERE clave LIKE 'nivel_%_pts'`
        );
        let nivel_nuevo = 1;
        for (const u of filasUmbral) {
            // clave = "nivel_2_pts" → 2
            const m = /^nivel_(\d+)_pts$/.exec(u.clave);
            if (!m) continue;
            const lvl = parseInt(m[1], 10);
            if (nuevoTotalPuntos >= Number(u.valor) && lvl > nivel_nuevo) {
                nivel_nuevo = lvl;
            }
        }
        const subio_nivel = nivel_nuevo > nivel_anterior;

        // ─── 4. Aplicar cambios en transacción ─────────────────────
        const conn = await pool.promise().getConnection();
        try {
            await conn.beginTransaction();

            await conn.query(
                `UPDATE usuarios
                    SET puntos_total  = puntos_total  + ?,
                        monedas_total = monedas_total + ?,
                        nivel         = ?
                  WHERE id = ?`,
                [puntos, monedas, nivel_nuevo, usuarioId]
            );

            if (puntos > 0) {
                await conn.query(
                    `INSERT INTO puntos_log (usuario_id, accion, puntos, detalle, referencia_id, creado_en)
                     VALUES (?, ?, ?, ?, ?, NOW())`,
                    [usuarioId, accion, puntos, detalle || null, referenciaId]
                );
            }
            if (monedas > 0) {
                await conn.query(
                    `INSERT INTO monedas_log (usuario_id, tipo, cantidad, concepto, referencia_id, creado_en)
                     VALUES (?, 'credito', ?, ?, ?, NOW())`,
                    [usuarioId, monedas, detalle || accion, referenciaId]
                );
            }

            await conn.commit();
        } catch (txErr) {
            await conn.rollback();
            throw txErr;
        } finally {
            conn.release();
        }

        // ─── 5. Notificación (best-effort, no rompe si falla) ──────
        try {
            const [filasPerfil] = await pool.promise().query(
                "SELECT monedas_total, puntos_total FROM usuarios WHERE id = ?",
                [usuarioId]
            );
            const perfil = filasPerfil[0] || {};
            const descripcion = ACCION_DESCRIPCIONES[accion] || detalle || accion;
            const mensaje = `+${monedas} monedas y +${puntos} puntos por: ${descripcion}`;
            const datos = JSON.stringify({
                monedas, puntos,
                monedas_total: perfil.monedas_total || 0,
                puntos_total:  perfil.puntos_total  || 0,
                accion, subio_nivel, nivel_nuevo
            });
            await pool.promise().query(
                `INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, datos, referencia_id, creado_en)
                 VALUES (?, 'recompensa', 'Has ganado recompensas', ?, ?, ?, NOW())`,
                [usuarioId, mensaje, datos, referenciaId]
            );
        } catch (notifErr) {
            console.error("[otorgarPuntos] Error creando notificacion:", notifErr.message);
        }

        return { puntos, monedas, nivel_anterior, nivel_nuevo, subio_nivel };
    } catch (err) {
        console.error(`[otorgarPuntos] accion=${accion}:`, err.message);
        return { puntos: 0, monedas: 0, nivel_anterior: 0, nivel_nuevo: 0, subio_nivel: false };
    }
}

/**
 * Descontar monedas con transacción segura.
 * Devuelve { ok, error? }
 */
async function descontarMonedas(usuarioId, cantidad, concepto, referenciaId = null) {
    const conn = await pool.promise().getConnection();
    try {
        await conn.beginTransaction();

        const [[usuario]] = await conn.query(
            "SELECT monedas_total FROM usuarios WHERE id = ? FOR UPDATE",
            [usuarioId]
        );

        if (!usuario || usuario.monedas_total < cantidad) {
            await conn.rollback();
            return { ok: false, error: "Monedas insuficientes" };
        }

        await conn.query(
            "UPDATE usuarios SET monedas_total = monedas_total - ? WHERE id = ?",
            [cantidad, usuarioId]
        );
        await conn.query(
            `INSERT INTO monedas_log (usuario_id, tipo, cantidad, concepto, referencia_id, creado_en)
             VALUES (?, 'debito', ?, ?, ?, NOW())`,
            [usuarioId, cantidad, concepto, referenciaId]
        );

        await conn.commit();
        return { ok: true };
    } catch (err) {
        await conn.rollback();
        return { ok: false, error: err.message };
    } finally {
        conn.release();
    }
}

// ─────────────────────────────────────────────────────────────
// ENDPOINTS
// ─────────────────────────────────────────────────────────────

// ── GET /api/gamificacion/perfil/:id ─────────────────────────
// Resumen completo del estudiante: puntos, monedas, nivel, racha
router.get("/perfil/:id", soloPropioUsuario("id", { permitirProfesor: true }), async (req, res) => {
    try {
        const [[usuario]] = await pool.promise().query(
            `SELECT u.id, u.nombre, u.apellido,
                    u.puntos_total, u.monedas_total, u.nivel,
                    u.racha_dias, u.avatar_id, u.marco_id,
                    c.nombre AS colegio,
                    ac.imagen_url AS avatar_url,
                    mc.imagen_url AS marco_url,
                    (SELECT COUNT(*) FROM trabajos t
                     WHERE t.estudiante_id = u.id AND t.estado = 'aceptado') AS trabajos_aceptados,
                    (SELECT COUNT(*) FROM recompensas_canjeadas rc
                     WHERE rc.estudiante_id = u.id AND rc.estado = 'entregado') AS recompensas_obtenidas
             FROM usuarios u
             LEFT JOIN colegios c ON u.colegio_id = c.id
             LEFT JOIN avatares_catalogo ac ON u.avatar_id = ac.id
             LEFT JOIN marcos_catalogo mc ON u.marco_id = mc.id
             WHERE u.id = ?`,
            [req.params.id]
        );

        if (!usuario) return res.json({ ok: false, error: "Usuario no encontrado" });

        usuario.nivel_nombre = NIVEL_NOMBRES[usuario.nivel] || "Desconocido";

        // Puntos necesarios para el siguiente nivel
        const claveNext = NIVEL_CLAVES[usuario.nivel];
        usuario.puntos_siguiente_nivel = claveNext ? await cfg(claveNext) : null;

        // Últimos 5 movimientos de puntos
        const [historial] = await pool.promise().query(
            `SELECT accion, puntos, detalle, creado_en
             FROM puntos_log WHERE usuario_id = ?
             ORDER BY creado_en DESC LIMIT 5`,
            [req.params.id]
        );
        usuario.historial_reciente = historial;

        res.json({ ok: true, perfil: usuario });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── GET /api/gamificacion/ranking ─────────────────────────────
// Leaderboard global o filtrado por colegio
router.get("/ranking", async (req, res) => {
    try {
        const { colegio_id, limit = 20 } = req.query;
        const lim = Math.min(parseInt(limit) || 20, 50);

        if (colegio_id) {
            const [rows] = await pool.promise().query(
                `SELECT u.id,
                        CONCAT(u.nombre, ' ', COALESCE(u.apellido, '')) AS nombre_completo,
                        u.puntos_total, u.monedas_total, u.nivel,
                        u.racha_dias, u.avatar_id, u.marco_id,
                        c.nombre AS colegio,
                        RANK() OVER (ORDER BY u.puntos_total DESC)                           AS posicion_global,
                        RANK() OVER (PARTITION BY u.colegio_id ORDER BY u.puntos_total DESC) AS posicion_colegio,
                        (SELECT COUNT(*) FROM trabajos t
                         WHERE t.estudiante_id = u.id AND t.estado = 'aceptado') AS trabajos_aceptados
                 FROM usuarios u
                 LEFT JOIN colegios c ON u.colegio_id = c.id
                 WHERE u.rol = 'estudiante' AND u.activo = 1 AND u.colegio_id = ?
                 ORDER BY u.puntos_total DESC LIMIT ?`,
                [colegio_id, lim]
            );
            return res.json({ ok: true, ranking: rows });
        }

        const [rows] = await pool.promise().query(
            `SELECT * FROM ranking_estudiantes ORDER BY posicion_global LIMIT ?`,
            [lim]
        );
        res.json({ ok: true, ranking: rows });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── GET /api/gamificacion/historial/:id ──────────────────────
// Historial paginado de puntos y monedas
router.get("/historial/:id", soloPropioUsuario("id", { permitirProfesor: true }), async (req, res) => {
    try {
        const lim = Math.min(parseInt(req.query.limit) || 20, 50);
        const off = parseInt(req.query.offset) || 0;

        const [historial] = await pool.promise().query(
            `(SELECT 'puntos'  AS tipo, accion   AS concepto,
                     puntos    AS cantidad, detalle, creado_en
              FROM puntos_log WHERE usuario_id = ?)
             UNION ALL
             (SELECT 'monedas' AS tipo, concepto,
                     CASE WHEN tipo = 'credito' THEN cantidad ELSE -cantidad END AS cantidad,
                     NULL AS detalle, creado_en
              FROM monedas_log WHERE usuario_id = ?)
             ORDER BY creado_en DESC LIMIT ? OFFSET ?`,
            [req.params.id, req.params.id, lim, off]
        );
        res.json({ ok: true, historial });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── GET /api/gamificacion/recompensas ─────────────────────────
// Catálogo de recompensas disponibles
router.get("/recompensas", async (req, res) => {
    try {
        const { tipo } = req.query;
        let sql = "SELECT * FROM recompensas_catalogo WHERE activo = 1";
        const params = [];
        if (tipo) { sql += " AND tipo = ?"; params.push(tipo); }
        sql += " ORDER BY costo_puntos ASC";

        const [rows] = await pool.promise().query(sql, params);
        res.json({ ok: true, recompensas: rows });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── POST /api/gamificacion/canjear ────────────────────────────
// El estudiante canjea una recompensa del catálogo
router.post("/canjear", requiereRol("estudiante"), async (req, res) => {
    // El estudiante sale del token: aunque el cliente mande otro id, se ignora.
    const estudiante_id = idSesion(req);
    const { recompensa_id } = req.body;
    if (!recompensa_id)
        return res.json({ ok: false, error: "Faltan campos obligatorios" });

    const conn = await pool.promise().getConnection();
    try {
        await conn.beginTransaction();

        // Verificar estudiante activo
        const [[usuario]] = await conn.query(
            "SELECT puntos_total, monedas_total FROM usuarios WHERE id = ? AND rol = 'estudiante' AND activo = 1 FOR UPDATE",
            [estudiante_id]
        );
        if (!usuario) { await conn.rollback(); return res.json({ ok: false, error: "Estudiante no válido" }); }

        // Obtener recompensa
        const [[recompensa]] = await conn.query(
            "SELECT * FROM recompensas_catalogo WHERE id = ? AND activo = 1",
            [recompensa_id]
        );
        if (!recompensa) { await conn.rollback(); return res.json({ ok: false, error: "Recompensa no disponible" }); }

        // Verificar stock
        if (recompensa.stock === 0) { await conn.rollback(); return res.json({ ok: false, error: "Sin stock disponible" }); }

        // Verificar saldo
        if (usuario.puntos_total < recompensa.costo_puntos)
            return res.json({ ok: false, error: `Necesitas ${recompensa.costo_puntos} puntos (tienes ${usuario.puntos_total})` });
        if (usuario.monedas_total < recompensa.costo_monedas)
            return res.json({ ok: false, error: `Necesitas ${recompensa.costo_monedas} monedas (tienes ${usuario.monedas_total})` });

        // Descontar monedas si aplica
        if (recompensa.costo_monedas > 0) {
            await conn.query(
                "UPDATE usuarios SET monedas_total = monedas_total - ? WHERE id = ?",
                [recompensa.costo_monedas, estudiante_id]
            );
            await conn.query(
                `INSERT INTO monedas_log (usuario_id, tipo, cantidad, concepto, referencia_id, creado_en)
                 VALUES (?, 'debito', ?, ?, ?, NOW())`,
                [estudiante_id, recompensa.costo_monedas, "Canje: " + recompensa.nombre, recompensa_id]
            );
        }

        // Reducir stock si es limitado
        if (recompensa.stock > 0) {
            await conn.query(
                "UPDATE recompensas_catalogo SET stock = stock - 1 WHERE id = ?",
                [recompensa_id]
            );
        }

        // Registrar el canje
        const [result] = await conn.query(
            `INSERT INTO recompensas_canjeadas
             (estudiante_id, recompensa_id, puntos_gastados, monedas_gastadas, estado, creado_en)
             VALUES (?, ?, ?, ?, 'pendiente', NOW())`,
            [estudiante_id, recompensa_id, recompensa.costo_puntos, recompensa.costo_monedas]
        );

        // Notificar al estudiante
        await conn.query(
            `INSERT INTO notificaciones (usuario_id, tipo, mensaje, referencia_id, creado_en)
             VALUES (?, 'insignia_otorgada', ?, ?, NOW())`,
            [estudiante_id, `Canjeaste: ${recompensa.nombre}. El profesor aprobará tu solicitud pronto.`, result.insertId]
        );

        await conn.commit();
        res.json({ ok: true, canje_id: result.insertId, mensaje: "Canje solicitado. El profesor lo aprobará." });
    } catch (err) {
        await conn.rollback();
        res.json({ ok: false, error: err.message });
    } finally {
        conn.release();
    }
});

// ── GET /api/gamificacion/canjes ─────────────────────────────
// Lista de canjes (para el panel del profesor)
router.get("/canjes", requiereRol("profesor"), async (req, res) => {
    try {
        const { estado, estudiante_id } = req.query;
        let sql = `
            SELECT rc.id, rc.estudiante_id, rc.recompensa_id, rc.estado,
                   rc.puntos_gastados, rc.monedas_gastadas,
                   rc.nota_profesor, rc.creado_en, rc.gestionado_en,
                   CONCAT(u.nombre, ' ', COALESCE(u.apellido, '')) AS estudiante,
                   cat.nombre AS recompensa_nombre, cat.tipo, cat.icono, cat.color
            FROM recompensas_canjeadas rc
            JOIN usuarios u            ON rc.estudiante_id = u.id
            JOIN recompensas_catalogo cat ON rc.recompensa_id = cat.id
            WHERE 1=1`;
        const params = [];
        if (estado) { sql += " AND rc.estado = ?"; params.push(estado); }
        if (estudiante_id) { sql += " AND rc.estudiante_id = ?"; params.push(estudiante_id); }
        sql += " ORDER BY rc.creado_en DESC";

        const [rows] = await pool.promise().query(sql, params);
        res.json({ ok: true, canjes: rows });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── POST /api/gamificacion/canjes/:id/gestionar ──────────────
// El profesor aprueba / rechaza / entrega un canje
router.post("/canjes/:id/gestionar", requiereRol("profesor"), async (req, res) => {
    const { estado, nota_profesor } = req.body;
    const canje_id = parseInt(req.params.id);

    if (!["aprobado", "rechazado", "entregado"].includes(estado))
        return res.json({ ok: false, error: "Estado inválido. Usa: aprobado, rechazado o entregado" });

    const conn = await pool.promise().getConnection();
    try {
        await conn.beginTransaction();

        const [[canje]] = await conn.query(
            "SELECT * FROM recompensas_canjeadas WHERE id = ? FOR UPDATE",
            [canje_id]
        );
        if (!canje) { await conn.rollback(); return res.json({ ok: false, error: "Canje no encontrado" }); }

        await conn.query(
            `UPDATE recompensas_canjeadas
             SET estado = ?, nota_profesor = ?, gestionado_en = NOW()
             WHERE id = ?`,
            [estado, nota_profesor || null, canje_id]
        );

        // Si se rechaza → devolver monedas al estudiante
        if (estado === "rechazado" && canje.monedas_gastadas > 0) {
            await conn.query(
                "UPDATE usuarios SET monedas_total = monedas_total + ? WHERE id = ?",
                [canje.monedas_gastadas, canje.estudiante_id]
            );
            await conn.query(
                `INSERT INTO monedas_log (usuario_id, tipo, cantidad, concepto, referencia_id, creado_en)
                 VALUES (?, 'credito', ?, 'Devolución: canje rechazado', ?, NOW())`,
                [canje.estudiante_id, canje.monedas_gastadas, canje_id]
            );
        }

        // Notificar al estudiante
        const [[recompensa]] = await conn.query(
            "SELECT nombre FROM recompensas_catalogo WHERE id = ?",
            [canje.recompensa_id]
        );
        const msg = estado === "entregado"
            ? `¡Tu recompensa "${recompensa?.nombre}" ha sido entregada! 🎉`
            : estado === "aprobado"
                ? `Tu canje de "${recompensa?.nombre}" fue aprobado. Pronto lo recibirás.`
                : `Tu canje de "${recompensa?.nombre}" fue rechazado. ${nota_profesor || ""}`;

        await conn.query(
            `INSERT INTO notificaciones (usuario_id, tipo, mensaje, referencia_id, creado_en)
             VALUES (?, 'insignia_otorgada', ?, ?, NOW())`,
            [canje.estudiante_id, msg, canje_id]
        );

        await conn.commit();
        res.json({ ok: true, mensaje: `Canje ${estado}` });
    } catch (err) {
        await conn.rollback();
        res.json({ ok: false, error: err.message });
    } finally {
        conn.release();
    }
});

// ── GET /api/gamificacion/tienda ─────────────────────────────
// Avatares y marcos disponibles, marcando cuáles ya posee el usuario
router.get("/tienda", async (req, res) => {
    try {
        // Qué items posee se mira siempre sobre la cuenta de la sesión.
        const uid = idSesion(req);

        const [avatares] = await pool.promise().query(
            `SELECT a.*,
                    EXISTS(SELECT 1 FROM avatares_desbloqueados ad
                           WHERE ad.avatar_id = a.id AND ad.usuario_id = ?) AS desbloqueado
             FROM avatares_catalogo a
             WHERE a.activo = 1
             ORDER BY a.costo_monedas ASC`,
            [uid]
        );

        const [marcos] = await pool.promise().query(
            `SELECT m.*,
                    EXISTS(SELECT 1 FROM marcos_desbloqueados md
                           WHERE md.marco_id = m.id AND md.usuario_id = ?) AS desbloqueado
             FROM marcos_catalogo m
             WHERE m.activo = 1
             ORDER BY m.costo_monedas ASC`,
            [uid]
        );

        res.json({ ok: true, avatares, marcos });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── POST /api/gamificacion/tienda/comprar ─────────────────────
// Comprar un avatar o marco con monedas/puntos
router.post("/tienda/comprar", async (req, res) => {
    const usuario_id = idSesion(req);
    const { tipo, item_id } = req.body;

    if (!item_id)
        return res.json({ ok: false, error: "Faltan campos obligatorios" });
    if (!["avatar", "marco"].includes(tipo))
        return res.json({ ok: false, error: "Tipo inválido. Usa 'avatar' o 'marco'" });

    const tablaDesbl = tipo === "avatar" ? "avatares_desbloqueados" : "marcos_desbloqueados";
    const columnaItem = tipo === "avatar" ? "avatar_id" : "marco_id";
    const tablaCatalog = tipo === "avatar" ? "avatares_catalogo" : "marcos_catalogo";

    const conn = await pool.promise().getConnection();
    try {
        await conn.beginTransaction();

        // ¿Ya lo tiene?
        const [[yaLotiene]] = await conn.query(
            `SELECT id FROM ${tablaDesbl} WHERE usuario_id = ? AND ${columnaItem} = ?`,
            [usuario_id, item_id]
        );
        if (yaLotiene) { await conn.rollback(); return res.json({ ok: false, error: "Ya posees este elemento" }); }

        // Obtener ítem del catálogo
        const [[item]] = await conn.query(
            `SELECT * FROM ${tablaCatalog} WHERE id = ? AND activo = 1`,
            [item_id]
        );
        if (!item) { await conn.rollback(); return res.json({ ok: false, error: "Elemento no encontrado" }); }

        // Si tiene costo, verificar y descontar
        if (!item.es_gratis && (item.costo_monedas > 0 || item.costo_puntos > 0)) {
            const [[usuario]] = await conn.query(
                "SELECT monedas_total, puntos_total FROM usuarios WHERE id = ? FOR UPDATE",
                [usuario_id]
            );

            if (item.costo_puntos > 0 && usuario.puntos_total < item.costo_puntos)
                return res.json({ ok: false, error: `Necesitas ${item.costo_puntos} puntos` });
            if (item.costo_monedas > 0 && usuario.monedas_total < item.costo_monedas)
                return res.json({ ok: false, error: `Necesitas ${item.costo_monedas} monedas` });

            if (item.costo_monedas > 0) {
                await conn.query(
                    "UPDATE usuarios SET monedas_total = monedas_total - ? WHERE id = ?",
                    [item.costo_monedas, usuario_id]
                );
                await conn.query(
                    `INSERT INTO monedas_log (usuario_id, tipo, cantidad, concepto, referencia_id, creado_en)
                     VALUES (?, 'debito', ?, ?, ?, NOW())`,
                    [usuario_id, item.costo_monedas, `Compra ${tipo}: ${item.nombre}`, item_id]
                );
            }
        }

        // Registrar desbloqueo
        await conn.query(
            `INSERT INTO ${tablaDesbl} (usuario_id, ${columnaItem}, creado_en) VALUES (?, ?, NOW())`,
            [usuario_id, item_id]
        );

        await conn.commit();
        res.json({ ok: true, mensaje: `"${item.nombre}" desbloqueado correctamente` });
    } catch (err) {
        await conn.rollback();
        res.json({ ok: false, error: err.message });
    } finally {
        conn.release();
    }
});

// ── POST /api/gamificacion/tienda/equipar ────────────────────
// Activar un avatar o marco que ya posee el estudiante
router.post("/tienda/equipar", async (req, res) => {
    const usuario_id = idSesion(req);
    const { tipo, item_id } = req.body;

    if (!["avatar", "marco"].includes(tipo))
        return res.json({ ok: false, error: "Tipo inválido. Usa 'avatar' o 'marco'" });

    const tablaDesbl = tipo === "avatar" ? "avatares_desbloqueados" : "marcos_desbloqueados";
    const columnaItem = tipo === "avatar" ? "avatar_id" : "marco_id";

    try {
        // Verificar que lo posee
        const [[posee]] = await pool.promise().query(
            `SELECT id FROM ${tablaDesbl} WHERE usuario_id = ? AND ${columnaItem} = ?`,
            [usuario_id, item_id]
        );
        if (!posee) return res.json({ ok: false, error: "No posees este elemento" });

        await pool.promise().query(
            `UPDATE usuarios SET ${columnaItem} = ? WHERE id = ?`,
            [item_id, usuario_id]
        );
        res.json({ ok: true, mensaje: "Equipado correctamente" });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── GET /api/gamificacion/config ─────────────────────────────
// Leer toda la configuración de puntos/monedas (para el panel del profesor)
router.get("/config", async (req, res) => {
    try {
        const [rows] = await pool.promise().query(
            "SELECT clave, valor, descripcion FROM configuracion_gamificacion ORDER BY clave"
        );
        res.json({ ok: true, config: rows });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── PUT /api/gamificacion/config ─────────────────────────────
// Actualizar un parámetro (solo el profesor)
router.put("/config", requiereRol("profesor"), async (req, res) => {
    const { clave, valor } = req.body;
    if (!clave || valor === undefined)
        return res.json({ ok: false, error: "Clave y valor son obligatorios" });

    try {
        const [result] = await pool.promise().query(
            "UPDATE configuracion_gamificacion SET valor = ? WHERE clave = ?",
            [valor, clave]
        );
        if (result.affectedRows === 0)
            return res.json({ ok: false, error: "Clave no encontrada" });
        res.json({ ok: true, mensaje: "Configuración actualizada" });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── POST /api/gamificacion/login-diario ──────────────────────
// Llamar al hacer login: gestiona racha y puntos diarios
router.post("/login-diario", async (req, res) => {
    const usuario_id = idSesion(req);

    try {
        const [[usuario]] = await pool.promise().query(
            "SELECT ultimo_acceso, racha_dias FROM usuarios WHERE id = ?",
            [usuario_id]
        );
        if (!usuario) return res.json({ ok: false, error: "Usuario no encontrado" });

        const hoy = new Date().toISOString().slice(0, 10);  // "YYYY-MM-DD"
        const ultimo = usuario.ultimo_acceso
            ? new Date(usuario.ultimo_acceso).toISOString().slice(0, 10)
            : null;

        // Ya se registró hoy
        if (ultimo === hoy)
            return res.json({ ok: true, mensaje: "Login ya registrado hoy", puntos: 0, monedas: 0, racha: usuario.racha_dias });

        // Calcular nueva racha
        const ayer = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        const nuevaRacha = ultimo === ayer ? usuario.racha_dias + 1 : 1;

        await pool.promise().query(
            "UPDATE usuarios SET ultimo_acceso = ?, racha_dias = ? WHERE id = ?",
            [hoy, nuevaRacha, usuario_id]
        );

        // Puntos por login diario
        const resultado = await otorgarPuntos(usuario_id, "login_diario", null, "Login diario");

        // Bonus por racha
        let bonus = null;
        if (nuevaRacha === 7) bonus = await otorgarPuntos(usuario_id, "racha_7_dias", null, "¡Racha de 7 días!");
        if (nuevaRacha === 30) bonus = await otorgarPuntos(usuario_id, "racha_30_dias", null, "¡Racha de 30 días!");

        res.json({
            ok: true,
            racha: nuevaRacha,
            puntos: resultado.puntos,
            monedas: resultado.monedas,
            subio_nivel: resultado.subio_nivel,
            nivel_nuevo: resultado.nivel_nuevo,
            bonus_racha: bonus
        });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── CRUD recompensas (profesor) ───────────────────────────────

router.post("/recompensas", requiereRol("profesor"), async (req, res) => {
    const { nombre, descripcion, tipo, costo_puntos, costo_monedas, icono, color, stock } = req.body;
    // El autor es el profesor de la sesión, no un id suelto del formulario.
    const profesor_id = idSesion(req);
    if (!nombre)
        return res.json({ ok: false, error: "El nombre es obligatorio" });

    try {
        const [result] = await pool.promise().query(
            `INSERT INTO recompensas_catalogo
             (nombre, descripcion, tipo, costo_puntos, costo_monedas, icono, color, stock, creado_por, creado_en)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
            [nombre, descripcion || null, tipo || "academica",
                costo_puntos || 0, costo_monedas || 0,
                icono || null, color || "#C9A227",
                stock ?? -1, profesor_id]
        );
        res.json({ ok: true, id: result.insertId });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

router.put("/recompensas/:id", requiereRol("profesor"), async (req, res) => {
    const { nombre, descripcion, costo_puntos, costo_monedas, icono, color, stock, activo } = req.body;
    try {
        await pool.promise().query(
            `UPDATE recompensas_catalogo
             SET nombre=?, descripcion=?, costo_puntos=?, costo_monedas=?,
                 icono=?, color=?, stock=?, activo=?
             WHERE id=?`,
            [nombre, descripcion || null, costo_puntos || 0, costo_monedas || 0,
                (icono && icono.trim()) ? icono.trim() : null,
                color || "#C9A227", stock ?? -1, activo ?? 1, req.params.id]
        );
        res.json({ ok: true });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

router.delete("/recompensas/:id", requiereRol("profesor"), async (req, res) => {
    try {
        // Borrado lógico (activo = 0) para no romper canjes históricos
        await pool.promise().query(
            "UPDATE recompensas_catalogo SET activo = 0 WHERE id = ?",
            [req.params.id]
        );
        res.json({ ok: true });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

// ── POST /api/gamificacion/bonus-manual ──────────────────────
// El profesor otorga puntos y/o monedas extra a un estudiante por
// acciones que no se premian automáticamente (comentario útil,
// ayudar a un compañero con una duda, buena participación oral,
// etc.). Acredita directamente, registra el movimiento y notifica.
router.post("/bonus-manual", requiereRol("profesor"), async (req, res) => {
    // Antes bastaba con mandar el id de cualquier profesor en el body para
    // regalarse monedas. Ahora el profesor es el de la sesión.
    const profesor_id = idSesion(req);
    const { estudiante_id, monedas, puntos, motivo } = req.body;

    if (!estudiante_id)
        return res.json({ ok: false, error: "estudiante_id es obligatorio" });

    const monedasN = Math.max(0, parseInt(monedas) || 0);
    const puntosN = Math.max(0, parseInt(puntos) || 0);

    // Toda recompensa entrega monedas Y puntos a la vez
    if (monedasN === 0 || puntosN === 0)
        return res.json({ ok: false, error: "Debes otorgar al menos 1 punto y 1 moneda (ambos)" });

    if (monedasN > 1000 || puntosN > 1000)
        return res.json({ ok: false, error: "Máximo 1000 puntos o monedas por bonus" });

    const motivoLimpio = (motivo || "Bonus del profesor").toString().slice(0, 200);

    const conn = await pool.promise().getConnection();
    try {
        await conn.beginTransaction();

        // Verificar que quien otorga sea profesor
        const [[prof]] = await conn.query(
            "SELECT rol FROM usuarios WHERE id = ?",
            [profesor_id]
        );
        if (!prof || prof.rol !== "profesor") {
            await conn.rollback();
            return res.json({ ok: false, error: "Solo un profesor puede otorgar bonus" });
        }

        // Verificar que el destinatario sea un estudiante activo
        const [[est]] = await conn.query(
            "SELECT id, rol, activo FROM usuarios WHERE id = ?",
            [estudiante_id]
        );
        if (!est || est.rol !== "estudiante" || est.activo !== 1) {
            await conn.rollback();
            return res.json({ ok: false, error: "Estudiante no válido o inactivo" });
        }

        // Acreditar monedas
        if (monedasN > 0) {
            await conn.query(
                "UPDATE usuarios SET monedas_total = monedas_total + ? WHERE id = ?",
                [monedasN, estudiante_id]
            );
            await conn.query(
                `INSERT INTO monedas_log (usuario_id, tipo, cantidad, concepto, referencia_id, creado_en)
                 VALUES (?, 'credito', ?, ?, ?, NOW())`,
                [estudiante_id, monedasN, "Bonus profesor: " + motivoLimpio, profesor_id]
            );
        }

        // Acreditar puntos
        if (puntosN > 0) {
            await conn.query(
                "UPDATE usuarios SET puntos_total = puntos_total + ? WHERE id = ?",
                [puntosN, estudiante_id]
            );
            // Registrar en puntos_log si la tabla existe
            await conn.query(
                `INSERT INTO puntos_log (usuario_id, accion, puntos, detalle, referencia_id, creado_en)
                 VALUES (?, 'bonus_profesor', ?, ?, ?, NOW())`,
                [estudiante_id, puntosN, motivoLimpio, profesor_id]
            ).catch(() => { /* tabla puede no tener esta acción configurada — silencioso */ });
        }

        // Saldo final para la notificación
        const [[saldo]] = await conn.query(
            "SELECT monedas_total, puntos_total FROM usuarios WHERE id = ?",
            [estudiante_id]
        );

        const partes = [];
        if (puntosN > 0) partes.push(`+${puntosN} puntos`);
        if (monedasN > 0) partes.push(`+${monedasN} monedas`);
        const titulo = `El profesor te dio ${partes.join(" y ")}`;
        const mensaje = `${titulo}. Motivo: ${motivoLimpio}`;

        const datos = JSON.stringify({
            puntos: puntosN,
            monedas: monedasN,
            puntos_total: saldo?.puntos_total || 0,
            monedas_total: saldo?.monedas_total || 0,
            motivo: motivoLimpio,
            origen: "bonus_profesor"
        });

        await conn.query(
            `INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, datos, referencia_id, creado_en)
             VALUES (?, 'recompensa', ?, ?, ?, ?, NOW())`,
            [estudiante_id, titulo, mensaje, datos, profesor_id]
        ).catch(() => {
            // Fallback si la tabla notificaciones no tiene columna 'titulo' o 'datos'
            return conn.query(
                `INSERT INTO notificaciones (usuario_id, tipo, mensaje, referencia_id, creado_en)
                 VALUES (?, 'recompensa', ?, ?, NOW())`,
                [estudiante_id, mensaje, profesor_id]
            );
        });

        await conn.commit();
        res.json({
            ok: true,
            mensaje: "Bonus otorgado",
            puntos: puntosN,
            monedas: monedasN,
            puntos_total: saldo?.puntos_total || 0,
            monedas_total: saldo?.monedas_total || 0
        });
    } catch (err) {
        await conn.rollback();
        res.json({ ok: false, error: err.message });
    } finally {
        conn.release();
    }
});

// ── POST /api/gamificacion/actualizar-avatar ─────────────────
// Actualizar avatar directamente con una URL (para avatares predeterminados gratuitos)
router.post("/actualizar-avatar", async (req, res) => {
    const usuario_id = idSesion(req);
    const { avatar_url } = req.body;

    if (!avatar_url)
        return res.json({ ok: false, error: "avatar_url es obligatorio" });

    try {
        // Verificar que el avatar es uno de los predeterminados gratuitos
        const avataresPredeterminados = [
            "/imagenes/avatares/default.svg",
            "/imagenes/avatares/explorador.svg",
            "/imagenes/avatares/arqueologo.svg",
            "/imagenes/avatares/historiador.svg",
            "/imagenes/avatares/guardian-muisca.svg",
            "/imagenes/avatares/cacique.svg",
            "/imagenes/avatares/sol-sogamoso.svg"
        ];

        if (!avataresPredeterminados.includes(avatar_url)) {
            return res.json({ ok: false, error: "Avatar no válido" });
        }

        // Buscar si existe el avatar en el catálogo, si no, crear entrada temporal
        let [[avatarCatalogo]] = await pool.promise().query(
            "SELECT id FROM avatares_catalogo WHERE imagen_url = ? LIMIT 1",
            [avatar_url]
        );

        let avatarId = avatarCatalogo?.id;

        // Si no existe en catálogo, insertar como avatar gratuito
        if (!avatarId) {
            const nombre = avatar_url.split("/").pop().replace(".svg", "").replace(/-/g, " ");
            const [result] = await pool.promise().query(
                `INSERT INTO avatares_catalogo (nombre, imagen_url, es_gratis, activo, costo_monedas)
                 VALUES (?, ?, 1, 1, 0)`,
                [nombre.charAt(0).toUpperCase() + nombre.slice(1), avatar_url]
            );
            avatarId = result.insertId;
        }

        // Verificar si el usuario ya tiene desbloqueado este avatar
        const [[yaDesbloqueado]] = await pool.promise().query(
            "SELECT id FROM avatares_desbloqueados WHERE usuario_id = ? AND avatar_id = ?",
            [usuario_id, avatarId]
        );

        // Si no lo tiene, desbloquearlo (es gratis)
        if (!yaDesbloqueado) {
            await pool.promise().query(
                "INSERT INTO avatares_desbloqueados (usuario_id, avatar_id, creado_en) VALUES (?, ?, NOW())",
                [usuario_id, avatarId]
            );
        }

        // Equipar el avatar
        await pool.promise().query(
            "UPDATE usuarios SET avatar_id = ? WHERE id = ?",
            [avatarId, usuario_id]
        );

        res.json({ ok: true, mensaje: "Avatar actualizado correctamente" });
    } catch (err) {
        res.json({ ok: false, error: err.message });
    }
});

module.exports = router;
module.exports.otorgarPuntos = otorgarPuntos;