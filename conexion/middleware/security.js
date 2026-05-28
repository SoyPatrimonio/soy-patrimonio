// conexion/middleware/security.js — Seguridad general

// ── Sanitización de entradas ────────────────────────────────
function sanitizarEntradas(req, res, next) {
    const limpiar = (obj) => {
        if (!obj || typeof obj !== "object") return obj;
        const limpio = {};
        for (const key of Object.keys(obj)) {
            let val = obj[key];
            if (typeof val === "string") {
                // Eliminar tags HTML peligrosos
                val = val
                    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
                    .replace(/on\w+\s*=\s*["'][^"']*["']/gi, "")
                    .replace(/javascript\s*:/gi, "")
                    .replace(/<iframe\b[^>]*>.*?<\/iframe>/gi, "")
                    .replace(/<object\b[^>]*>.*?<\/object>/gi, "")
                    .replace(/<embed\b[^>]*>/gi, "")
                    .trim();
            }
            limpio[key] = val;
        }
        return limpio;
    };

    if (req.body && typeof req.body === "object") {
        req.body = limpiar(req.body);
    }
    if (req.query && typeof req.query === "object") {
        req.query = limpiar(req.query);
    }
    next();
}

// ── Headers de seguridad (alternativa ligera a helmet) ───────
const IS_PROD = process.env.NODE_ENV === "production";

function headersSeguridad(req, res, next) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    // X-XSS-Protection está deprecado y en algunos navegadores introduce vulnerabilidades.
    // CSP es el reemplazo moderno.
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy",
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), midi=(), magnetometer=(), gyroscope=(), accelerometer=()"
    );
    // Aislamiento entre orígenes (mitiga ataques tipo Spectre / cross-origin leaks).
    res.setHeader("Cross-Origin-Resource-Policy", "same-site");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");

    // HSTS: solo en producción HTTPS. 1 año, incluye subdominios, preload-ready.
    // Si la app aún se sirve por HTTP en algún ambiente, comentar esta línea.
    if (IS_PROD) {
        res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }

    res.setHeader("Content-Security-Policy",
        "default-src 'self'; " +
        "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; " +
        "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://fonts.googleapis.com; " +
        "font-src 'self' https://cdnjs.cloudflare.com https://fonts.gstatic.com; " +
        "img-src 'self' data: blob: https:; " +
        "media-src 'self' blob: https://www.youtube.com https://youtube.com https://*.supabase.co; " +
        "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://*.supabase.co; " +
        "connect-src 'self' https://*.supabase.co https://cdnjs.cloudflare.com; " +
        "worker-src 'self' blob: https://cdnjs.cloudflare.com; " +
        "frame-ancestors 'self'; " +
        "base-uri 'self'; " +
        "form-action 'self';"
    );
    res.removeHeader("X-Powered-By");
    next();
}

// ── Blacklist de tokens JWT (para logout seguro) ─────────────
const tokenBlacklist = new Set();

function agregarTokenBlacklist(token) {
    if (!token) return;
    tokenBlacklist.add(token);
    // Limpiar tokens viejos después de 24h.
    // .unref() evita que este timer mantenga vivo el event loop (test runner,
    // graceful shutdown, etc.). Si el proceso muere antes, no importa: la
    // blacklist es en memoria y se reinicia con el proceso.
    setTimeout(() => tokenBlacklist.delete(token), 24 * 60 * 60 * 1000).unref();
}

function estaEnBlacklist(token) {
    return tokenBlacklist.has(token);
}

// ── Log de auditoría ─────────────────────────────────────────
function logAuditoria(pool) {
    let auditTableExists = null; // null = not checked yet

    return async (usuario_id, accion, detalle, req) => {
        // Skip if we already know table doesn't exist
        if (auditTableExists === false) return;

        try {
            const ip = req ? (req.ip || req.connection?.remoteAddress || "unknown") : "system";
            const userAgent = req ? (req.headers["user-agent"] || "unknown") : "system";
            pool.query(
                `INSERT INTO audit_logs (usuario_id, accion, detalle, ip, user_agent, creado_en)
                 VALUES (?, ?, ?, ?, ?, NOW())`,
                [usuario_id, accion, detalle, ip, userAgent],
                (err) => {
                    if (err) {
                        if (err.code === "ER_NO_SUCH_TABLE") {
                            auditTableExists = false;
                            // Silently skip — table will be created by migracion.sql
                        } else {
                            console.error("Error en log de auditoría:", err.message);
                        }
                    } else {
                        auditTableExists = true;
                    }
                }
            );
        } catch (err) {
            // Never crash on audit log failures
        }
    };
}

module.exports = {
    sanitizarEntradas,
    headersSeguridad,
    logAuditoria,
    agregarTokenBlacklist,
    estaEnBlacklist
};
