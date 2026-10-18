// backend/middleware/security.js — Seguridad general

// ── Sanitización de entradas ────────────────────────────────
// Profundidad máxima al recorrer objetos anidados. Sin este tope, un JSON
// con miles de niveles ({"a":{"a":{"a":…}}}) revienta la pila y tumba el
// proceso — es un ataque conocido y cuesta una sola petición.
const PROFUNDIDAD_MAXIMA = 8;

// Longitud máxima de cualquier cadena recibida. Lo que llegue más largo se
// recorta: ningún campo de esta app necesita más.
const LARGO_MAXIMO_CAMPO = 10000;

/** Limpia una cadena de las etiquetas y atributos que permiten ejecutar JS. */
function limpiarTexto(val) {
    return val
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
        .replace(/on\w+\s*=\s*["'][^"']*["']/gi, "")
        .replace(/on\w+\s*=\s*[^\s>]+/gi, "")
        .replace(/javascript\s*:/gi, "")
        .replace(/data\s*:\s*text\/html/gi, "")
        .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "")
        .replace(/<iframe\b[^>]*>/gi, "")
        .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, "")
        .replace(/<embed\b[^>]*>/gi, "")
        .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, "")
        // Byte nulo: algunos motores lo usan para cortar cadenas y colar
        // extensiones ("foto.jpg\0.php"). Se quita con split/join porque
        // meterlo en una expresión regular dispara avisos del linter.
        .split("\u0000").join("")
        .slice(0, LARGO_MAXIMO_CAMPO)
        .trim();
}

/**
 * Recorre valores anidados (objetos y arrays) limpiando cada cadena.
 * Antes solo se miraba el primer nivel, así que algo como
 * `{ perfil: { bio: "<script>…" } }` entraba sin tocar.
 */
function limpiarValor(val, profundidad = 0) {
    if (typeof val === "string") return limpiarTexto(val);
    if (profundidad >= PROFUNDIDAD_MAXIMA) return null;

    if (Array.isArray(val)) {
        return val.slice(0, 500).map((v) => limpiarValor(v, profundidad + 1));
    }

    if (val && typeof val === "object") {
        // Bloquea el "prototype pollution": claves que, al asignarse, modifican
        // el prototipo de todos los objetos del proceso.
        const limpio = Object.create(null);
        for (const key of Object.keys(val)) {
            if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
            limpio[key] = limpiarValor(val[key], profundidad + 1);
        }
        return Object.assign({}, limpio);
    }

    return val;
}

function sanitizarEntradas(req, res, next) {
    if (req.body && typeof req.body === "object") {
        req.body = limpiarValor(req.body);
    }
    if (req.query && typeof req.query === "object") {
        // En Express 5 req.query es un getter de solo lectura: hay que
        // redefinir la propiedad en vez de asignarla.
        const limpia = limpiarValor(req.query);
        Object.defineProperty(req, "query", {
            value: limpia, writable: true, configurable: true, enumerable: true
        });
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

    // Content-Security-Policy: la lista blanca de dónde puede cargar cosas
    // esta página. Es la última red de seguridad contra el XSS: aunque
    // alguien consiguiera inyectar un <script src="https://malo.com">, el
    // navegador se negaría a descargarlo porque ese dominio no está aquí.
    //
    // Los dominios de Google Analytics aparecen porque /js/cookies.js puede
    // cargarlo, pero SOLO después de que la persona acepte: estar en la CSP
    // no carga nada por sí mismo, únicamente da permiso.
    res.setHeader("Content-Security-Policy",
        "default-src 'self'; " +
        "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://www.googletagmanager.com; " +
        "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://fonts.googleapis.com; " +
        "font-src 'self' https://cdnjs.cloudflare.com https://fonts.gstatic.com; " +
        "img-src 'self' data: blob: https:; " +
        "media-src 'self' blob: https://www.youtube.com https://youtube.com https://*.supabase.co; " +
        "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://*.supabase.co; " +
        "connect-src 'self' https://*.supabase.co https://cdnjs.cloudflare.com " +
            "https://www.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; " +
        "worker-src 'self' blob: https://cdnjs.cloudflare.com; " +
        "object-src 'none'; " +
        "frame-ancestors 'self'; " +
        "base-uri 'self'; " +
        "form-action 'self'; " +
        "upgrade-insecure-requests;"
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
    limpiarTexto,
    limpiarValor,
    headersSeguridad,
    logAuditoria,
    agregarTokenBlacklist,
    estaEnBlacklist,
    LARGO_MAXIMO_CAMPO
};
