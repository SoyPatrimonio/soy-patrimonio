// conexion/utils/email.js — Envío de correos (recuperación de contraseña, etc.)
// Si SMTP_HOST está configurado en .env usa nodemailer; si no, hace fallback
// a console.log (modo desarrollo) para no romper el flujo cuando no hay SMTP.

"use strict";

let transporter = null;
let intentado = false;

function getTransporter() {
    if (intentado) return transporter;
    intentado = true;

    const host = process.env.SMTP_HOST;
    const port = parseInt(process.env.SMTP_PORT) || 587;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    if (!host || !user || !pass) {
        console.warn("[email] SMTP no configurado. Los correos se mostrarán en consola (modo dev).");
        return null;
    }

    try {
        const nodemailer = require("nodemailer");
        transporter = nodemailer.createTransport({
            host,
            port,
            secure: port === 465,
            auth: { user, pass }
        });
        console.log("[email] SMTP listo:", host + ":" + port);
    } catch (e) {
        console.warn("[email] No se pudo cargar nodemailer:", e.message);
        transporter = null;
    }
    return transporter;
}

async function enviarCorreo({ to, subject, text, html }) {
    const t = getTransporter();
    const from = process.env.SMTP_FROM || process.env.SMTP_USER || "noreply@soypatrimonio.local";

    if (!t) {
        console.log("──────────── CORREO (modo dev) ────────────");
        console.log("De:    ", from);
        console.log("Para:  ", to);
        console.log("Asunto:", subject);
        console.log(text || html);
        console.log("───────────────────────────────────────────");
        return { ok: true, dev: true };
    }

    try {
        const info = await t.sendMail({ from, to, subject, text, html });
        return { ok: true, messageId: info.messageId };
    } catch (e) {
        console.error("[email] Error enviando correo:", e.message);
        return { ok: false, error: e.message };
    }
}

function correoRecuperacion(nombre, codigo) {
    const text =
        `Hola ${nombre},\n\n` +
        `Su código de restablecimiento de contraseña es: ${codigo}\n\n` +
        `Este código expira en 30 minutos. Si no solicitaste este cambio, ignora este correo.\n\n` +
        `— Soy Patrimonio · Sogamoso`;

    const html = `
        <div style="font-family: Arial, sans-serif; max-width:600px; margin:auto; padding:24px; background:#f7f4ee; color:#0a1f13;">
            <h2 style="color:#2e7d46; margin-top:0;">Restablecer contraseña</h2>
            <p>Hola <b>${nombre}</b>,</p>
            <p>Su código de restablecimiento de contraseña es:</p>
            <div style="font-size:32px; font-weight:700; letter-spacing:6px; color:#c9a84c; background:#fff; padding:16px 24px; border-radius:10px; text-align:center; margin:18px 0; border:1px solid #e2ddd5;">
                ${codigo}
            </div>
            <p style="font-size:14px; color:#555;">Este código expira en 30 minutos. Si no solicitaste este cambio, ignora este correo.</p>
            <hr style="border:none; border-top:1px solid #e2ddd5; margin:24px 0;">
            <p style="font-size:12px; color:#888;">— Soy Patrimonio · Sogamoso, Boyacá</p>
        </div>
    `;

    return { subject: "Tu código de recuperación · Soy Patrimonio", text, html };
}

module.exports = { enviarCorreo, correoRecuperacion };
