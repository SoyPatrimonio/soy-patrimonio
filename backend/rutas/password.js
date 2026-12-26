// backend/rutas/password.js — Recuperación y cambio de contraseña
// Endpoints:
//   POST /api/password/recuperar     — solicitar código por correo
//   POST /api/password/verificar     — validar código y obtener token corto
//   POST /api/password/reset         — restablecer con token (sin sesión)
//   POST /api/password/cambiar       — cambiar con contraseña actual (logueado)

"use strict";

const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const { pool } = require("../db");
const { enviarCorreo, correoRecuperacion } = require("../utils/email");
const { falloServidor } = require("../utils/errores");
const { verificarToken } = require("../middleware/auth");

// Asegura que la tabla de tokens y la columna 'email' en usuarios existan.
// Se ejecuta UNA sola vez por proceso, en segundo plano y sin bloquear nada.
// Si algo falla, simplemente se ignora — los endpoints harán fallback.
// Schema (password_resets, columna email en usuarios) creado por la migración
// inicial en Supabase — no-op.
function asegurarSchema() {}

function generarCodigo() {
    // 6 dígitos numéricos
    return ("" + (100000 + Math.floor(Math.random() * 900000)));
}

function generarToken() {
    return crypto.randomBytes(24).toString("hex");
}

// ── POST /api/password/recuperar ──────────────────────────────
// Body: { email, rol? }
// Genera un código y lo envía por correo. No revela si el email existe
// o no para evitar enumeración.
router.post("/recuperar", async (req, res) => {
    const { email, rol } = req.body || {};
    const emailLimpio = (email || "").trim().toLowerCase();

    if (!emailLimpio || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpio))
        return res.json({ ok: false, error: "Ingresa un correo válido" });

    try {
        let sql = "SELECT id, nombre, apellido, rol FROM usuarios WHERE LOWER(email) = ?";
        const params = [emailLimpio];
        if (rol && ["estudiante", "profesor"].includes(rol)) {
            sql += " AND rol = ?";
            params.push(rol);
        }
        sql += " LIMIT 1";

        const [rows] = await pool.promise().query(sql, params);
        const usuario = rows[0];

        // Respuesta genérica para no revelar existencia
        const respuestaOk = {
            ok: true,
            mensaje: "Si el correo está registrado recibirás un código de recuperación."
        };

        if (!usuario) return res.json(respuestaOk);

        // Invalida códigos previos sin usar
        await pool.promise().query(
            "UPDATE password_resets SET usado = 1 WHERE usuario_id = ? AND usado = 0",
            [usuario.id]
        );

        const codigo = generarCodigo();
        const token = generarToken();
        const expira = new Date(Date.now() + 30 * 60 * 1000); // 30 min

        await pool.promise().query(
            `INSERT INTO password_resets (usuario_id, codigo, token, expira_en)
             VALUES (?, ?, ?, ?)`,
            [usuario.id, codigo, token, expira]
        );

        const { subject, text, html } = correoRecuperacion(usuario.nombre, codigo);
        await enviarCorreo({ to: emailLimpio, subject, text, html });

        res.json(respuestaOk);
    } catch (err) {
        console.error("[password/recuperar]", err.message);
        res.json({ ok: false, error: "Error al procesar la solicitud" });
    }
});

// ── POST /api/password/verificar ──────────────────────────────
// Body: { email, codigo }
// Valida el código y devuelve un token de un solo uso para resetear.
router.post("/verificar", async (req, res) => {
    const { email, codigo } = req.body || {};
    const emailLimpio = (email || "").trim().toLowerCase();
    const codigoLimpio = (codigo || "").trim();

    if (!emailLimpio || !codigoLimpio)
        return res.json({ ok: false, error: "Correo y código son obligatorios" });

    try {
        const [rows] = await pool.promise().query(
            `SELECT pr.id, pr.token, pr.expira_en, pr.usado, u.id AS usuario_id
             FROM password_resets pr
             JOIN usuarios u ON pr.usuario_id = u.id
             WHERE LOWER(u.email) = ? AND pr.codigo = ?
             ORDER BY pr.creado_en DESC LIMIT 1`,
            [emailLimpio, codigoLimpio]
        );
        const reset = rows[0];

        if (!reset) return res.json({ ok: false, error: "Código incorrecto" });
        if (reset.usado) return res.json({ ok: false, error: "Ese código ya fue utilizado" });
        if (new Date(reset.expira_en) < new Date())
            return res.json({ ok: false, error: "El código ha expirado. Solicita uno nuevo." });

        res.json({ ok: true, token: reset.token });
    } catch (err) {
        falloServidor(req, res, err);
    }
});

// ── POST /api/password/reset ──────────────────────────────────
// Body: { token, nueva_password }
// Cambia la contraseña usando un token válido.
router.post("/reset", async (req, res) => {
    const { token, nueva_password } = req.body || {};
    if (!token || !nueva_password)
        return res.json({ ok: false, error: "Token y nueva contraseña son obligatorios" });
    if (!/^\d{7,15}$/.test(nueva_password))
        return res.json({ ok: false, error: "La nueva contraseña debe tener entre 7 y 15 dígitos" });

    try {
        const [rows] = await pool.promise().query(
            `SELECT id, usuario_id, expira_en, usado
             FROM password_resets WHERE token = ? LIMIT 1`,
            [token]
        );
        const reset = rows[0];
        if (!reset) return res.json({ ok: false, error: "Token inválido" });
        if (reset.usado) return res.json({ ok: false, error: "Este enlace ya fue usado" });
        if (new Date(reset.expira_en) < new Date())
            return res.json({ ok: false, error: "El enlace ha expirado" });

        const hash = await bcrypt.hash(nueva_password, 12);

        // Solo actualizamos la contraseña; el teléfono del usuario es independiente.
        await pool.promise().query(
            "UPDATE usuarios SET contrasena_hash = ? WHERE id = ?",
            [hash, reset.usuario_id]
        );
        await pool.promise().query(
            "UPDATE password_resets SET usado = 1 WHERE id = ?",
            [reset.id]
        );

        res.json({ ok: true, mensaje: "Contraseña actualizada. Ya puedes iniciar sesión." });
    } catch (err) {
        falloServidor(req, res, err);
    }
});

// ── POST /api/password/cambiar ────────────────────────────────
// Body: { password_actual, nueva_password }
// Para usuarios autenticados (estudiantes y profesores).
//
// Antes esta ruta NO exigía sesión y tomaba `usuario_id` del body: cualquiera
// que supiera (o adivinara) un id podía intentar cambiar la contraseña de otra
// persona. Ahora exige un token válido (verificarToken) y el id sale SIEMPRE de
// req.usuario.id — nunca de lo que mande el cliente. Un `usuario_id` en el body
// se ignora por completo.
router.post("/cambiar", verificarToken, async (req, res) => {
    const usuario_id = req.usuario.id;
    const { password_actual, nueva_password } = req.body || {};
    if (!password_actual || !nueva_password)
        return res.json({ ok: false, error: "Todos los campos son obligatorios" });
    if (!/^\d{7,15}$/.test(nueva_password))
        return res.json({ ok: false, error: "La nueva contraseña debe tener entre 7 y 15 dígitos" });
    if (password_actual === nueva_password)
        return res.json({ ok: false, error: "La nueva contraseña debe ser distinta a la actual" });

    try {
        const [rows] = await pool.promise().query(
            "SELECT id, contrasena_hash FROM usuarios WHERE id = ?",
            [usuario_id]
        );
        const usuario = rows[0];
        if (!usuario) return res.json({ ok: false, error: "Usuario no encontrado" });

        const ok = await bcrypt.compare(password_actual, usuario.contrasena_hash);
        if (!ok) return res.json({ ok: false, error: "La contraseña actual es incorrecta" });

        const hash = await bcrypt.hash(nueva_password, 12);
        await pool.promise().query(
            "UPDATE usuarios SET contrasena_hash = ? WHERE id = ?",
            [hash, usuario_id]
        );

        res.json({ ok: true, mensaje: "Contraseña actualizada correctamente" });
    } catch (err) {
        falloServidor(req, res, err);
    }
});

module.exports = router;
