// backend/rutas/eventos.js — API de Eventos con Recompensas
// Soy Patrimonio

const express = require("express");
const multer = require("multer");
const router = express.Router();
const { pool } = require("../db");
const { verificarToken } = require("../middleware/auth");
const { requiereRol } = require("../middleware/roles");
const { otorgarPuntos } = require("../gamificacion");
const subidas = require("../middleware/subidas");
const supaStorage = require("../storage");
const { falloServidor } = require("../utils/errores");

// Tablas eventos y eventos_participantes creadas por la migración inicial
// en Supabase. Sin schema bootstrap en runtime.

// ─── Multer para subir archivo del evento (solo profesor) ─────────
// El archivo se guarda en memoria y de ahí sube a Supabase Storage. NO se
// escribe en el disco del servidor: en Render (plan free) ese disco es
// efímero y los archivos se perderían en cada reinicio. La URL que se
// devuelve es la pública de Supabase, que sí es permanente.
const uploadEvento = multer({
    storage: multer.memoryStorage(),
    limits: subidas.limites(25),
    fileFilter: subidas.filtroPorExtension(
        [".jpg", ".jpeg", ".png", ".gif", ".pdf", ".doc", ".docx", ".ppt", ".pptx", ".mp4", ".mp3", ".webm", ".ogg", ".zip"],
        "Tipo de archivo no permitido"
    )
});

// POST /api/eventos/upload-archivo  → sube un archivo y devuelve la URL
router.post(
    "/upload-archivo",
    verificarToken,
    requiereRol("profesor"),
    uploadEvento.single("archivo"),
    subidas.verificarContenido(),
    async (req, res) => {
        if (!req.file) return res.status(400).json({ ok: false, error: "No se recibió archivo" });
        try {
            const subido = await supaStorage.subirTrabajo(
                req.file.buffer, req.file.originalname, req.file.mimetype
            );
            res.json({ ok: true, archivo_url: subido.url });
        } catch (err) {
            return falloServidor(req, res, err);
        }
    }
);

// ═══════════════════════════════════════════════════════════════
// EVENTOS - PROFESOR
// ═══════════════════════════════════════════════════════════════

// Crear evento
router.post("/crear", verificarToken, requiereRol("profesor"), async (req, res) => {
    const conn = await pool.promise().getConnection();
    try {
        const { titulo, descripcion, monedas_recompensa, puntos_recompensa, fecha_inicio, fecha_fin, max_participantes, archivo_url } = req.body;
        const profesor_id = req.usuario.id;

        if (!titulo || !fecha_inicio || !fecha_fin) {
            return res.status(400).json({ ok: false, error: "Faltan campos requeridos" });
        }

        const [result] = await conn.query(
            `INSERT INTO eventos (profesor_id, titulo, descripcion, monedas_recompensa, puntos_recompensa, fecha_inicio, fecha_fin, max_participantes, archivo_url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [profesor_id, titulo, descripcion || null, monedas_recompensa || 10, puntos_recompensa || 5, fecha_inicio, fecha_fin, max_participantes || null, archivo_url || null]
        );

        res.json({ ok: true, mensaje: "Evento creado exitosamente", evento_id: result.insertId });
    } catch (err) {
        console.error("[Eventos] Error creando:", err);
        res.status(500).json({ ok: false, error: "Error interno" });
    } finally {
        conn.release();
    }
});

// Listar eventos del profesor
router.get("/profesor", verificarToken, requiereRol("profesor"), async (req, res) => {
    const conn = await pool.promise().getConnection();
    try {
        const profesor_id = req.usuario.id;

        const [eventos] = await conn.query(
            `SELECT e.*,
                    (SELECT COUNT(*) FROM eventos_participantes WHERE evento_id = e.id) as total_participantes,
                    (SELECT COUNT(*) FROM eventos_participantes WHERE evento_id = e.id AND estado = 'completado') as pendientes_revision,
                    (SELECT COUNT(*) FROM eventos_participantes WHERE evento_id = e.id AND estado = 'aceptado') as completados
             FROM eventos e
             WHERE e.profesor_id = ?
             ORDER BY e.creado_en DESC`,
            [profesor_id]
        );

        res.json({ ok: true, eventos });
    } catch (err) {
        console.error("[Eventos] Error listando:", err);
        res.status(500).json({ ok: false, error: "Error interno" });
    } finally {
        conn.release();
    }
});

// Obtener detalle de evento con participantes
router.get("/:id", verificarToken, async (req, res) => {
    const conn = await pool.promise().getConnection();
    try {
        const evento_id = req.params.id;

        const [eventos] = await conn.query(
            `SELECT e.*, u.nombre as profesor_nombre, u.apellido as profesor_apellido
             FROM eventos e
             JOIN usuarios u ON e.profesor_id = u.id
             WHERE e.id = ?`,
            [evento_id]
        );

        if (!eventos.length) {
            return res.status(404).json({ ok: false, error: "Evento no encontrado" });
        }

        const [participantes] = await conn.query(
            `SELECT ep.*, u.nombre, u.apellido, u.colegio_id
             FROM eventos_participantes ep
             JOIN usuarios u ON ep.estudiante_id = u.id
             WHERE ep.evento_id = ?
             ORDER BY ep.fecha_inscripcion DESC`,
            [evento_id]
        );

        res.json({ ok: true, evento: eventos[0], participantes });
    } catch (err) {
        console.error("[Eventos] Error obteniendo:", err);
        res.status(500).json({ ok: false, error: "Error interno" });
    } finally {
        conn.release();
    }
});

// Actualizar evento
router.put("/:id", verificarToken, requiereRol("profesor"), async (req, res) => {
    const conn = await pool.promise().getConnection();
    try {
        const evento_id = req.params.id;
        const profesor_id = req.usuario.id;
        const { titulo, descripcion, monedas_recompensa, puntos_recompensa, fecha_inicio, fecha_fin, estado, max_participantes, archivo_url } = req.body;

        // Verificar que el evento pertenece al profesor
        const [check] = await conn.query(
            `SELECT id, archivo_url FROM eventos WHERE id = ? AND profesor_id = ?`,
            [evento_id, profesor_id]
        );

        if (!check.length) {
            return res.status(403).json({ ok: false, error: "No tienes permiso para editar este evento" });
        }

        // Si no se envía archivo_url se conserva el existente
        const archivoFinal = (archivo_url !== undefined) ? (archivo_url || null) : check[0].archivo_url;

        await conn.query(
            `UPDATE eventos SET titulo = ?, descripcion = ?, monedas_recompensa = ?, puntos_recompensa = ?,
             fecha_inicio = ?, fecha_fin = ?, estado = ?, max_participantes = ?, archivo_url = ?
             WHERE id = ?`,
            [titulo, descripcion, monedas_recompensa, puntos_recompensa, fecha_inicio, fecha_fin, estado || 'activo', max_participantes, archivoFinal, evento_id]
        );

        res.json({ ok: true, mensaje: "Evento actualizado" });
    } catch (err) {
        console.error("[Eventos] Error actualizando:", err);
        res.status(500).json({ ok: false, error: "Error interno" });
    } finally {
        conn.release();
    }
});

// Eliminar evento
router.delete("/:id", verificarToken, requiereRol("profesor"), async (req, res) => {
    const conn = await pool.promise().getConnection();
    try {
        const evento_id = req.params.id;
        const profesor_id = req.usuario.id;

        const [result] = await conn.query(
            `DELETE FROM eventos WHERE id = ? AND profesor_id = ?`,
            [evento_id, profesor_id]
        );

        if (result.affectedRows === 0) {
            return res.status(403).json({ ok: false, error: "No tienes permiso" });
        }

        res.json({ ok: true, mensaje: "Evento eliminado" });
    } catch (err) {
        console.error("[Eventos] Error eliminando:", err);
        res.status(500).json({ ok: false, error: "Error interno" });
    } finally {
        conn.release();
    }
});

// Revisar participacion (aceptar/rechazar)
router.post("/revisar/:participacion_id", verificarToken, requiereRol("profesor"), async (req, res) => {
    const conn = await pool.promise().getConnection();
    try {
        await conn.beginTransaction();

        const participacion_id = req.params.participacion_id;
        const { estado, comentario } = req.body; // estado: 'aceptado' o 'rechazado'
        const profesor_id = req.usuario.id;

        if (!['aceptado', 'rechazado'].includes(estado)) {
            return res.status(400).json({ ok: false, error: "Estado invalido" });
        }

        // Verificar que la participacion pertenece a un evento del profesor
        const [participaciones] = await conn.query(
            `SELECT ep.*, e.monedas_recompensa, e.puntos_recompensa, e.titulo as evento_titulo
             FROM eventos_participantes ep
             JOIN eventos e ON ep.evento_id = e.id
             WHERE ep.id = ? AND e.profesor_id = ?`,
            [participacion_id, profesor_id]
        );

        if (!participaciones.length) {
            await conn.rollback();
            return res.status(403).json({ ok: false, error: "No tienes permiso" });
        }

        const participacion = participaciones[0];
        let monedas_otorgadas = 0;
        let puntos_otorgados = 0;

        // Actualizar estado
        await conn.query(
            `UPDATE eventos_participantes SET estado = ?, comentario_profesor = ?, fecha_revision = NOW()
             WHERE id = ?`,
            [estado, comentario || null, participacion_id]
        );

        // Si se acepta, otorgar recompensas
        if (estado === 'aceptado') {
            monedas_otorgadas = participacion.monedas_recompensa;
            puntos_otorgados = participacion.puntos_recompensa;

            // Actualizar monedas/puntos otorgados en la participacion
            await conn.query(
                `UPDATE eventos_participantes SET monedas_otorgadas = ?, puntos_otorgados = ? WHERE id = ?`,
                [monedas_otorgadas, puntos_otorgados, participacion_id]
            );

            // Otorgar puntos y monedas al estudiante
            await otorgarPuntos(
                participacion.estudiante_id,
                puntos_otorgados,
                monedas_otorgadas,
                'evento_completado',
                `Evento completado: ${participacion.evento_titulo}`,
                conn
            );

            // Registrar notificacion para el estudiante
            await conn.query(
                `INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, datos)
                 VALUES (?, 'evento_aceptado', 'Evento completado', ?, ?)`,
                [
                    participacion.estudiante_id,
                    `Tu participacion en "${participacion.evento_titulo}" fue aceptada. Ganaste ${monedas_otorgadas} monedas y ${puntos_otorgados} puntos.`,
                    JSON.stringify({ monedas: monedas_otorgadas, puntos: puntos_otorgados, evento_id: participacion.evento_id })
                ]
            );
        } else {
            // Notificar rechazo
            await conn.query(
                `INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, datos)
                 VALUES (?, 'evento_rechazado', 'Evento no aprobado', ?, ?)`,
                [
                    participacion.estudiante_id,
                    `Tu participacion en "${participacion.evento_titulo}" no fue aprobada. ${comentario || ''}`,
                    JSON.stringify({ evento_id: participacion.evento_id })
                ]
            );
        }

        await conn.commit();
        res.json({
            ok: true,
            mensaje: estado === 'aceptado' ? 'Participacion aceptada y recompensas otorgadas' : 'Participacion rechazada',
            monedas_otorgadas,
            puntos_otorgados
        });
    } catch (err) {
        await conn.rollback();
        console.error("[Eventos] Error revisando:", err);
        res.status(500).json({ ok: false, error: "Error interno" });
    } finally {
        conn.release();
    }
});

// ═══════════════════════════════════════════════════════════════
// EVENTOS - ESTUDIANTE
// ═══════════════════════════════════════════════════════════════

// Listar eventos disponibles para estudiante
router.get("/disponibles/estudiante", verificarToken, requiereRol("estudiante"), async (req, res) => {
    const conn = await pool.promise().getConnection();
    try {
        const estudiante_id = req.usuario.id;

        const [eventos] = await conn.query(
            `SELECT e.*, u.nombre as profesor_nombre, u.apellido as profesor_apellido,
                    (SELECT COUNT(*) FROM eventos_participantes WHERE evento_id = e.id) as total_participantes,
                    (SELECT estado FROM eventos_participantes WHERE evento_id = e.id AND estudiante_id = ?) as mi_estado
             FROM eventos e
             JOIN usuarios u ON e.profesor_id = u.id
             WHERE e.estado = 'activo' AND e.fecha_fin >= NOW()
             ORDER BY e.fecha_inicio ASC`,
            [estudiante_id]
        );

        res.json({ ok: true, eventos });
    } catch (err) {
        console.error("[Eventos] Error listando disponibles:", err);
        res.status(500).json({ ok: false, error: "Error interno" });
    } finally {
        conn.release();
    }
});

// Mis eventos (participaciones del estudiante)
router.get("/mis-eventos/estudiante", verificarToken, requiereRol("estudiante"), async (req, res) => {
    const conn = await pool.promise().getConnection();
    try {
        const estudiante_id = req.usuario.id;

        const [participaciones] = await conn.query(
            `SELECT ep.*, e.titulo, e.descripcion, e.monedas_recompensa, e.puntos_recompensa,
                    e.fecha_inicio, e.fecha_fin, e.estado as evento_estado,
                    u.nombre as profesor_nombre, u.apellido as profesor_apellido
             FROM eventos_participantes ep
             JOIN eventos e ON ep.evento_id = e.id
             JOIN usuarios u ON e.profesor_id = u.id
             WHERE ep.estudiante_id = ?
             ORDER BY ep.fecha_inscripcion DESC`,
            [estudiante_id]
        );

        res.json({ ok: true, participaciones });
    } catch (err) {
        console.error("[Eventos] Error listando mis eventos:", err);
        res.status(500).json({ ok: false, error: "Error interno" });
    } finally {
        conn.release();
    }
});

// Inscribirse a evento
router.post("/inscribirse/:evento_id", verificarToken, requiereRol("estudiante"), async (req, res) => {
    const conn = await pool.promise().getConnection();
    try {
        const evento_id = req.params.evento_id;
        const estudiante_id = req.usuario.id;

        // Verificar que el evento existe y esta activo
        const [eventos] = await conn.query(
            `SELECT * FROM eventos WHERE id = ? AND estado = 'activo' AND fecha_fin >= NOW()`,
            [evento_id]
        );

        if (!eventos.length) {
            return res.status(404).json({ ok: false, error: "Evento no disponible" });
        }

        const evento = eventos[0];

        // Verificar limite de participantes
        if (evento.max_participantes) {
            const [count] = await conn.query(
                `SELECT COUNT(*) as total FROM eventos_participantes WHERE evento_id = ?`,
                [evento_id]
            );
            if (count[0].total >= evento.max_participantes) {
                return res.status(400).json({ ok: false, error: "El evento ha alcanzado el maximo de participantes" });
            }
        }

        // Verificar si ya esta inscrito
        const [existente] = await conn.query(
            `SELECT id FROM eventos_participantes WHERE evento_id = ? AND estudiante_id = ?`,
            [evento_id, estudiante_id]
        );

        if (existente.length) {
            return res.status(400).json({ ok: false, error: "Ya estas inscrito en este evento" });
        }

        await conn.query(
            `INSERT INTO eventos_participantes (evento_id, estudiante_id) VALUES (?, ?)`,
            [evento_id, estudiante_id]
        );

        res.json({ ok: true, mensaje: "Inscripcion exitosa" });
    } catch (err) {
        console.error("[Eventos] Error inscribiendo:", err);
        res.status(500).json({ ok: false, error: "Error interno" });
    } finally {
        conn.release();
    }
});

// Completar evento (enviar evidencia)
router.post("/completar/:evento_id", verificarToken, requiereRol("estudiante"), async (req, res) => {
    const conn = await pool.promise().getConnection();
    try {
        const evento_id = req.params.evento_id;
        const estudiante_id = req.usuario.id;
        const { comentario, archivo_url } = req.body;

        const [result] = await conn.query(
            `UPDATE eventos_participantes
             SET estado = 'completado', comentario_estudiante = ?, archivo_url = ?, fecha_completado = NOW()
             WHERE evento_id = ? AND estudiante_id = ? AND estado = 'inscrito'`,
            [comentario || null, archivo_url || null, evento_id, estudiante_id]
        );

        if (result.affectedRows === 0) {
            return res.status(400).json({ ok: false, error: "No puedes completar este evento" });
        }

        res.json({ ok: true, mensaje: "Evento marcado como completado. Espera la revision del profesor." });
    } catch (err) {
        console.error("[Eventos] Error completando:", err);
        res.status(500).json({ ok: false, error: "Error interno" });
    } finally {
        conn.release();
    }
});

module.exports = router;
