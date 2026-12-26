// backend/server.js — Servidor principal v2.0
// Soy Patrimonio · Sogamoso, Boyacá
// CAMBIOS respecto a v1: se agregaron 2 líneas de gamificación (marcadas con ← NUEVO)
// El resto del archivo es IDÉNTICO al original.

require("dotenv").config({ path: require("path").join(__dirname, "../.env"), quiet: true });

const cluster = require("cluster");
const os = require("os");

// Solo el primer worker (id===1) imprime el banner completo y los logs informativos.
// Los demás workers permanecen silenciosos para no llenar la consola.
// Debe declararse ANTES de llamar a iniciarServidor() para evitar TDZ en modo dev.
const ES_WORKER_PRINCIPAL = !cluster.isWorker || cluster.worker?.id === 1;

// ── Clustering ────────────────────────────────────────────────
if (cluster.isPrimary && process.env.CLUSTER === "true") {
    const numCPUs = os.cpus().length;
    console.log(`\n>> Iniciando ${numCPUs} workers...`);
    for (let i = 0; i < numCPUs; i++) cluster.fork();
    cluster.on("exit", (worker) => {
        console.error(`[!] Worker ${worker.process.pid} cayó. Reiniciando...`);
        cluster.fork();
    });
} else {
    iniciarServidor();
}

function iniciarServidor() {
    const express = require("express");
    const app = express();
    const path = require("path");
    const fs = require("fs");
    // Raíz de todo el frontend (HTML, CSS, JS, imágenes, PWA). El backend vive
    // en /backend y los archivos que sirve el navegador en /frontend. Las URLs
    // públicas NO cambian: solo cambia dónde se leen los archivos en disco.
    const FRONTEND = path.join(__dirname, "../frontend");
    // Versión leída del package.json para exponerla en /api/health
    const SW_HINT_VERSION = (() => {
        try { return require("../package.json").version || "0.0.0"; }
        catch { return "0.0.0"; }
    })();
    const multer = require("multer");
    const { descifrarFilas } = require("./crypto");
    const { resolverRutaEstatica } = require("./utils/ruta-segura");
    const { falloServidor } = require("./utils/errores");
    const { redirigirHtmlALimpio, servirPaginaLimpia } = require("./utils/urls-limpias");
    const sharp = require("sharp");
    const compression = require("compression");
    const cors = require("cors");
    const helmet = require("helmet");
    const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
    const morgan = require("morgan");
    const log = require("./logger");
    const errorReporter = require("./error-reporter");

    // ── Módulos internos ──────────────────────────────────────────
    const { pool, metricasConsultas } = require("./db");
    const authRoutes = require("./rutas/auth");
    const passwordRoutes = require("./rutas/password");              // Recuperación / cambio de contraseña
    const gamificacionRoutes = require("./gamificacion");           // ← NUEVO
    const eventosRoutes = require("./rutas/eventos");                // Sistema de eventos
    const chatbotRoutes = require("./rutas/chatbot");                // Chatbot de patrimonio (Groq)
    const { otorgarPuntos } = require("./gamificacion");             // Funcion para dar puntos/monedas
    const { verificarToken, tokenOpcional } = require("./middleware/auth");
    const { requiereRol, soloPropioUsuario, LIMITE_FILAS, limitarFilas } = require("./middleware/roles");
    const { reglas, validar, trampaBots, tiempoMinimoFormulario } = require("./middleware/validacion");
    const subidas = require("./middleware/subidas");

    // Categorías válidas para un trabajo. Tenerlas en un sitio evita que
    // alguien invente una categoría nueva mandando el formulario a mano.
    const CATEGORIAS_TRABAJO = [
        "Historia", "Cultura", "Patrimonio", "Arte",
        "Ciencia", "Geografía", "Tradiciones", "Otro"
    ];
    const {
        sanitizarEntradas,
        headersSeguridad,
        logAuditoria
    } = require("./middleware/security");
    const { webpFallback } = require("./middleware/webp");
    const supaStorage = require("./storage");

    // Función de auditoría
    const registrarAuditoria = logAuditoria(pool);

    // ── Corrección única al arrancar ──────────────────────────────
    // Repara registros donde activo=0 pero estado='aceptado' (causado
    // por el DEFAULT antiguo de la columna estado). Sin esto el panel
    // del profesor mostraba a estudiantes pendientes como aceptados y
    // no aparecía el botón de aceptar.
    pool.query(
        `UPDATE usuarios
         SET estado = 'pendiente'
         WHERE rol = 'estudiante' AND activo = 0
           AND (estado IS NULL OR estado = 'aceptado')`,
        (err, r) => {
            if (err && err.code !== "ER_BAD_FIELD_ERROR") {
                console.warn("[fix-estado-pendientes]", err.message);
            } else if (r && r.affectedRows) {
                console.log(`[fix-estado-pendientes] ${r.affectedRows} estudiante(s) marcados como pendientes.`);
            }
        }
    );

    // Expande imagen_url a TEXT para permitir guardar la imagen del avatar
    // como data URI (base64) cuando Supabase Storage no esté disponible.
    // Idempotente: si ya es TEXT, Postgres no falla.
    pool.query(
        `ALTER TABLE avatares_catalogo ALTER COLUMN imagen_url TYPE TEXT`,
        (err) => {
            if (err && !/already|does not exist|undefined_table/i.test(err.message || "")) {
                console.warn("[fix-imagen-url-text]", err.message);
            }
        }
    );

    // ── Seed / sincronización del catálogo de recompensas ────────
    // Lista canónica de recompensas. Las que falten se insertan en
    // cada arranque (no se duplican si ya existen por nombre, y no
    // se sobreescribe el costo de las que el profesor ya editó).
    // El profesor puede editar/desactivar/agregar más desde su panel
    // a través de /api/gamificacion/recompensas (POST/PUT/DELETE).
    const recompensasBase = [
        ["Hora libre",
            "Una hora libre en clase para descansar, leer o repasar a tu gusto.",
            "academica", 150, 50, "⏰", "#3498db"],
        ["Tema libre en una actividad",
            "Elige tú el tema de tu próximo trabajo o exposición.",
            "academica", 100, 30, "📝", "#9b59b6"],
        ["Ver una película en clase",
            "Voto para que el grupo vea una película relacionada con el tema que estamos viendo.",
            "academica", 200, 80, "🎬", "#e67e22"],
        ["Insignia: Estudiante Destacado",
            "Reconocimiento visible en tu perfil y en el ranking de la plataforma.",
            "academica", 80, 50, "🏆", "#C9A227"],
        ["Ticket para una película (tema libre)",
            "Canjeable por una salida o sesión de cine en clase con película de tema libre.",
            "academica", 120, 40, "🎟️", "#1abc9c"],
        ["Ver un partido de la Selección Colombia",
            "El grupo ve un partido de la Selección Colombia en clase (cuando aplique).",
            "academica", 250, 100, "⚽", "#f1c40f"],
        ["Salvar evaluación final",
            "Te exime de presentar una evaluación final (una sola vez por periodo).",
            "academica", 500, 200, "🛡️", "#c0392b"],
        ["+5 puntos en una evaluación",
            "Suma 5 puntos extra a la nota de una evaluación que tú elijas.",
            "academica", 200, 80, "➕", "#27ae60"],
        ["Salvarme de una tarea",
            "Te eximes de entregar una tarea (no aplica a evaluaciones ni proyectos finales).",
            "academica", 150, 60, "🦸", "#8e44ad"],
        ["Mejora general (sube un nivel en una nota)",
            "Sube un nivel (de 1 letra/valor) en una nota a tu elección.",
            "academica", 180, 70, "📈", "#2980b9"]
    ];

    pool.query("SELECT nombre FROM recompensas_catalogo", (err, rows) => {
        if (err) {
            if (err.code !== "ER_NO_SUCH_TABLE") {
                console.warn("[seed-recompensas]", err.message);
            }
            return;
        }

        const existentes = new Set((rows || []).map(r => r.nombre));
        const faltantes = recompensasBase.filter(r => !existentes.has(r[0]));
        if (faltantes.length === 0) return;

        const ahora = new Date();
        const filas = faltantes.map(r => [...r, -1, 1, ahora]);

        pool.query(
            `INSERT INTO recompensas_catalogo
                (nombre, descripcion, tipo, costo_puntos, costo_monedas,
                 icono, color, stock, activo, creado_en)
             VALUES ?`,
            [filas],
            (e2, r2) => {
                if (e2) console.warn("[seed-recompensas]", e2.message);
                else console.log(`[seed-recompensas] ${r2.affectedRows} recompensa(s) nueva(s) agregada(s).`);
            }
        );
    });

    // ── Middleware Global ─────────────────────────────────────────
    // Logging de requests. En desarrollo formato 'dev' (compacto + colores).
    // En producción formato 'combined' (estándar Apache, parseable por logrotate).
    if (process.env.NODE_ENV === "production") {
        app.use(morgan("combined", {
            // Saltar logs de archivos estáticos en prod para no inundar
            skip: (req) => /\.(css|js|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|map)$/i.test(req.path)
        }));
    } else if (ES_WORKER_PRINCIPAL) {
        // En dev solo el worker principal loguea para no duplicar líneas
        app.use(morgan("dev", {
            skip: (req) => /\.(css|js|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|map)$/i.test(req.path)
        }));
    }

    app.use(compression());                          // Compresión gzip

    // ── Confiar en el proxy (Render / Cloudflare) ─────────────────
    // Sin esto req.protocol siempre vale "http" y req.ip es la IP del proxy:
    // la redirección a HTTPS entraría en bucle y el rate limit contaría a
    // todos los visitantes como una sola IP.
    app.set("trust proxy", 1);

    // ── Forzar HTTPS ──────────────────────────────────────────────
    // En producción, toda petición que llegue por http:// se redirige a la
    // misma URL en https://. Junto con la cabecera HSTS (middleware/security.js)
    // evita que la contraseña de un estudiante viaje en claro por el WiFi
    // del colegio.
    const FORZAR_HTTPS = process.env.NODE_ENV === "production"
        && process.env.DISABLE_HTTPS_REDIRECT !== "true";

    if (FORZAR_HTTPS) {
        app.use((req, res, next) => {
            // El healthcheck interno de Render entra por http sin proxy.
            if (req.path === "/api/health") return next();

            const proto = req.headers["x-forwarded-proto"] || req.protocol;
            if (proto === "https") return next();

            const host = req.headers.host;
            if (!host || /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host)) return next();

            // 308 conserva el método y el cuerpo (301 convertiría un POST en GET).
            return res.redirect(308, "https://" + host + req.originalUrl);
        });
    }

    // CORS: en producción, restringido a la lista de orígenes definida en
    // la variable de entorno CORS_ORIGINS (separados por coma) más el
    // same-origin que se compara abajo. En desarrollo (NODE_ENV != 'production')
    // se permite todo para no entorpecer el flujo local (localhost, LAN, túnel
    // de Cloudflare).
    const allowedOrigins = (process.env.CORS_ORIGINS || "")
        .split(",").map(s => s.trim()).filter(Boolean);

    // Resolvemos las opciones de CORS por petición para poder comparar el
    // header `Origin` con el `Host` real: si coinciden (same-origin), no es
    // un cross-origin de verdad y debe pasar siempre — esto cubre acceso por
    // localhost, LAN o cualquier dominio que sirva la propia app, sin tener
    // que listarlos uno por uno en CORS_ORIGINS.
    app.use(cors((req, cb) => {
        const baseOptions = {
            credentials: true,
            methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
            allowedHeaders: ["Content-Type", "Authorization"]
        };
        const origin = req.headers.origin;
        // Sin Origin (curl, healthchecks, server-to-server) → permitir.
        if (!origin) return cb(null, { ...baseOptions, origin: true });

        // Same-origin: el host del Origin coincide con el Host del request.
        try {
            const originHost = new URL(origin).host;
            if (originHost === req.headers.host) {
                return cb(null, { ...baseOptions, origin });
            }
        } catch { /* origin malformado: cae al chequeo de whitelist */ }

        // En desarrollo se permite cualquier origen para no entorpecer el
        // trabajo local. En PRODUCCIÓN solo se aceptan los orígenes de
        // CORS_ORIGINS (y el same-origin de arriba). Antes se aceptaba además,
        // automáticamente, cualquier *.onrender.com: eso dejaba que cualquier
        // aplicación alojada en Render —no solo la nuestra— llamara a esta API.
        // Un "*" explícito en CORS_ORIGINS sigue permitiendo todo si alguien lo
        // configura a propósito.
        const permiteTodo = process.env.NODE_ENV !== "production"
            || allowedOrigins.includes("*");
        if (permiteTodo) return cb(null, { ...baseOptions, origin });

        if (allowedOrigins.includes(origin)) {
            return cb(null, { ...baseOptions, origin });
        }
        cb(new Error("Origen no permitido por CORS: " + origin));
    }));

    // Helmet con CSP personalizado (compatible con inline scripts de la app)
    app.use(helmet({
        contentSecurityPolicy: false, // Usamos headersSeguridad para CSP personalizado
        crossOriginEmbedderPolicy: false,
        crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" }
    }));

    app.use(headersSeguridad);                       // Headers de seguridad + CSP

    // Rate limiting:
    // El tráfico real es 80+ estudiantes y 17 profesores compartiendo la misma
    // IP pública (WiFi del colegio o tunnel de Cloudflare). Un límite por IP
    // tradicional los bloquea a todos en segundos. Por eso usamos límites
    // generosos en endpoints de auth y NO aplicamos rate limit global.
    //
    // Para fuerza bruta sobre credenciales (login) usamos un keyGenerator que
    // combina IP + teléfono — así un atacante no puede saturar agotando la
    // cuota IP del colegio.
    // ipKeyGenerator es el helper oficial de express-rate-limit v8 que normaliza
    // direcciones IPv6 (sin él, un atacante puede esquivar el límite cambiando
    // el sufijo de su /64).
    const claveLogin = (req, res) => {
        const tel = req.body?.telefono || "";
        return `${ipKeyGenerator(req, res)}::${tel}`;
    };

    const limiterLogin = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 30, // 30 intentos por (IP + teléfono) en 15 min
        standardHeaders: true,
        legacyHeaders: false,
        keyGenerator: claveLogin,
        message: { ok: false, error: "Demasiados intentos de inicio de sesión. Espera 15 minutos." }
    });

    // Segundo limitador, por IP a secas, como RED DE SEGURIDAD contra fuerza
    // bruta. El de arriba (IP + teléfono) frena el machaque de UN teléfono, pero
    // no impide que un atacante pruebe miles de teléfonos distintos desde la
    // misma máquina: cada combinación estrena su propia cuota de 30. Este cierra
    // esa puerta poniendo un tope al TOTAL de intentos por IP.
    //
    // El equilibrio es delicado: ~100 personas (estudiantes + profesores) del
    // colegio comparten una sola IP pública (el WiFi o el túnel de Cloudflare).
    // Si a inicio de clase todas entran a la vez, pueden sumar fácilmente
    // 150-250 intentos en 15 min. Por eso el tope NO es 50 (dejaría fuera a
    // media clase), sino 300 por defecto: holgado para el uso real, pero muy
    // por debajo de los miles de intentos que necesitaría un barrido automático
    // para tener alguna posibilidad (recordemos que para entrar hacen falta
    // nombre + teléfono + rol correctos a la vez). Si una sede concreta resulta
    // ser más grande, se sube desde Render con LOGIN_IP_MAX sin tocar el código.
    const LOGIN_IP_MAX = Math.max(50, parseInt(process.env.LOGIN_IP_MAX, 10) || 300);
    const limiterLoginIP = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: LOGIN_IP_MAX,
        standardHeaders: true,
        legacyHeaders: false,
        keyGenerator: (req, res) => ipKeyGenerator(req, res),
        message: { ok: false, error: "Demasiados intentos desde esta red. Espera unos minutos e inténtalo de nuevo." }
    });

    const limiterRegistro = rateLimit({
        windowMs: 60 * 60 * 1000,
        max: 50, // 50 registros por IP en 1h (cubre clase entera, frena spam)
        standardHeaders: true,
        legacyHeaders: false,
        message: { ok: false, error: "Demasiados registros desde esta red. Espera 1 hora." }
    });

    const limiterPassword = rateLimit({
        windowMs: 60 * 60 * 1000,
        max: 20, // recuperación de contraseña: muy generoso, frena spam
        standardHeaders: true,
        legacyHeaders: false,
        message: { ok: false, error: "Demasiados intentos. Espera 1 hora." }
    });

    // Limiter para subida de archivos: protege contra abuso de almacenamiento.
    const limiterUploads = rateLimit({
        windowMs: 60 * 60 * 1000,
        max: 30, // 30 uploads por IP/h (estudiante normal sube 1-3, abuso > 30)
        standardHeaders: true,
        legacyHeaders: false,
        message: { ok: false, error: "Demasiadas subidas. Espera un momento." }
    });

    app.use("/api/login", limiterLoginIP, limiterLogin);
    app.use("/api/registro", limiterRegistro);
    app.use("/api/password", limiterPassword);
    app.use("/api/subir-trabajo", limiterUploads);
    app.use("/api/produccion-cientifica", limiterUploads);
    app.use("/api/gamificacion/avatares", limiterUploads);

    app.use(express.json({ limit: "5mb" }));         // Body parser con límite
    app.use(express.urlencoded({ extended: true, limit: "5mb" }));
    app.use(sanitizarEntradas);                      // Sanitización XSS

    // ── URLs limpias (sin .html) ──────────────────────────────────
    // Las páginas se pueden abrir sin la extensión .html. La página de inicio
    // de sesión se deja EXACTAMENTE como está (/login.html NO se redirige), y
    // offline.html / 404.html las usan el service worker y el manejador de
    // errores por su nombre real. Ver backend/utils/urls-limpias.js.
    app.use(redirigirHtmlALimpio());        // /pagina.html → 301 /pagina
    app.use(servirPaginaLimpia(FRONTEND));  // /pagina → sirve pagina.html

    // ── Archivos estáticos (con caché) ────────────────────────────
    // Mapa explícito de MIME types para evitar que el navegador rechace
    // recursos servidos con Content-Type incorrecto (ej. CSS devuelto como text/html).
    const MIME_TYPES = {
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".map": "application/json; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".htm": "text/html; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".gif": "image/gif",
        ".webp": "image/webp",
        ".ico": "image/x-icon",
        ".woff": "font/woff",
        ".woff2": "font/woff2",
        ".ttf": "font/ttf",
        ".otf": "font/otf",
        ".mp4": "video/mp4",
        ".webm": "video/webm",
        ".mp3": "audio/mpeg",
        ".ogg": "audio/ogg",
        ".pdf": "application/pdf"
    };
    // Extensiones consideradas "estáticas": si un archivo con una de estas
    // extensiones NO existe, el servidor debe responder 404 en vez de entregar
    // index.html (que provocaba el bug de MIME text/html en recursos .css/.js).
    const STATIC_EXTENSIONS = new Set(Object.keys(MIME_TYPES));

    function setStaticHeaders(res, filePath) {
        const ext = path.extname(filePath).toLowerCase();
        if (MIME_TYPES[ext]) {
            res.setHeader("Content-Type", MIME_TYPES[ext]);
        }
    }

    const cacheOptions = {
        maxAge: process.env.NODE_ENV === "production" ? "1d" : "0",
        etag: true,
        setHeaders: setStaticHeaders
    };
    const cacheOptionsImg = { maxAge: "1h", etag: true, setHeaders: setStaticHeaders };
    const cacheOptionsImmutable = { maxAge: "7d", immutable: true, setHeaders: setStaticHeaders };
    // HTML: max-age 0 + ETag → el navegador siempre revalida con el servidor.
    // Sin esto, el navegador conserva el HTML 24h y los cambios de los .html
    // (incluido el sello ?v= que invalida CSS/JS) no llegan a los visitantes
    // hasta que la caché expire. Con esta config, cualquier cambio futuro a
    // los HTML llega al instante sin que el visitante tenga que hacer nada.
    const cacheOptionsHtml = {
        maxAge: 0,
        etag: true,
        setHeaders: (res, filePath) => {
            setStaticHeaders(res, filePath);
            res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
        }
    };

    app.use("/contenido", express.static(path.join(FRONTEND, "contenido"), cacheOptionsHtml));

    // En producción servimos primero los assets minificados de /dist/{css,js}
    // (generados por `npm run build`). Si el archivo no existe ahí, se cae al
    // original sin minificar. El HTML referencia siempre /css/foo.css y /js/foo.js
    // — es transparente.
    const PROD = process.env.NODE_ENV === "production";
    const DIST_CSS = path.join(__dirname, "../dist/css");
    const DIST_JS  = path.join(__dirname, "../dist/js");
    if (PROD && fs.existsSync(DIST_CSS)) {
        app.use("/css", express.static(DIST_CSS, cacheOptionsImmutable));
    }
    if (PROD && fs.existsSync(DIST_JS)) {
        app.use("/js", express.static(DIST_JS, cacheOptionsImmutable));
    }
    app.use("/css", express.static(path.join(FRONTEND, "css"), cacheOptions));
    app.use("/js", express.static(path.join(FRONTEND, "js"), cacheOptions));
    // Font Awesome local (sirve sin depender del CDN — funciona en localhost sin internet)
    app.use("/vendor/fontawesome", express.static(
        path.join(__dirname, "../node_modules/@fortawesome/fontawesome-free"),
        cacheOptionsImmutable
    ));
    // WebP fallback: si el cliente acepta image/webp y existe el .webp adyacente,
    // se reescribe la URL para servirlo (transparente, no toca el HTML).
    app.use("/imagenes", webpFallback({ root: path.join(FRONTEND, "imagenes") }));
    app.use("/img", webpFallback({ root: path.join(FRONTEND, "imagenes") }));
    app.use("/Producción Cientifica", webpFallback({ root: path.join(__dirname, "../Producción Cientifica") }));
    app.use("/produccion-cientifica", webpFallback({ root: path.join(__dirname, "../Producción Cientifica") }));
    app.use("/uploads", webpFallback({ root: path.join(__dirname, "../uploads") }));

    app.use("/imagenes", express.static(path.join(FRONTEND, "imagenes"), cacheOptions));
    app.use("/img", express.static(path.join(FRONTEND, "imagenes"), cacheOptionsImg));
    app.use("/imagenparHero", express.static(path.join(FRONTEND, "imagenparHero"), cacheOptions));
    app.use("/video", express.static(path.join(FRONTEND, "video"), cacheOptions));
    app.use("/components", express.static(path.join(FRONTEND, "components"), cacheOptions));
    app.use("/data", express.static(path.join(FRONTEND, "data"), cacheOptions));
    app.use("/Producción Cientifica", express.static(path.join(__dirname, "../Producción Cientifica"), cacheOptions));
    app.use("/produccion-cientifica", express.static(path.join(__dirname, "../Producción Cientifica"), cacheOptionsImmutable));

    // ── Healthcheck (público, no autenticado) ─────────────────────
    // Lo usan load balancers y monitores externos (Cloudflare, UptimeRobot,
    // Kubernetes liveness probe). Devuelve 200 si el proceso vive y la DB
    // responde, 503 si la conexión a MySQL falla.
    const inicioProceso = Date.now();
    app.get("/api/health", tokenOpcional, (req, res) => {
        pool.query("SELECT 1 AS ok", (err) => {
            const base = {
                status: err ? "degraded" : "ok",
                uptime_seg: Math.floor((Date.now() - inicioProceso) / 1000),
                pid: process.pid,
                env: process.env.NODE_ENV || "development",
                version: SW_HINT_VERSION,
                db: err ? "down" : "up"
            };

            // Las métricas de consultas (cuántas, cuántas lentas, cuántos
            // errores) solo se enseñan a un profesor autenticado: contarle a
            // cualquiera qué endpoints fallan es regalarle un mapa.
            if (req.usuario?.rol === "profesor") {
                base.consultas = metricasConsultas();

                // Qué variables de entorno están puestas. Se responde
                // únicamente sí/no: NUNCA el valor, que es justo lo que hay
                // que proteger. Sirve para no tener que adivinar por qué algo
                // no funciona tras un despliegue.
                const definida = (nombre) => Boolean((process.env[nombre] || "").trim());

                base.configuracion = {
                    supabase_url:        definida("SUPABASE_URL"),
                    supabase_anon_key:   definida("SUPABASE_ANON_KEY"),
                    supabase_service_key: definida("SUPABASE_SERVICE_ROLE_KEY"),
                    // Con cuál de las dos claves sube los archivos ahora mismo.
                    // Para poder cerrar el bucket hace falta que diga "service_role".
                    storage_sube_como:   definida("SUPABASE_SERVICE_ROLE_KEY") ? "service_role" : "anon",
                    cifrado_datos:       definida("DATA_ENCRYPTION_KEY"),
                    jwt_secret:          definida("JWT_SECRET"),
                    jwt_refresh_secret:  definida("JWT_REFRESH_SECRET"),
                    cors_origins:        definida("CORS_ORIGINS"),
                    smtp:                definida("SMTP_HOST") && definida("SMTP_USER"),
                    groq:                definida("GROQ_API_KEY"),
                    analitica_ga4:       definida("GA4_MEASUREMENT_ID"),
                    url_publica:         definida("PUBLIC_URL"),
                    https_forzado:       FORZAR_HTTPS
                };
            }

            res.status(err ? 503 : 200).json(base);
        });
    });

    // ── Configuración pública para el navegador ───────────────────
    // Aquí solo va lo que puede ser público. El id de medición de Google
    // Analytics lo es (aparece en el propio HTML de cualquier web que lo
    // use), pero se sirve desde aquí en vez de escribirlo en los archivos:
    // así se cambia desde Render sin tocar el código, y si la variable está
    // vacía la web sencillamente no carga analítica.
    app.get("/api/config-publica", (req, res) => {
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.json({
            ok: true,
            ga4: process.env.GA4_MEASUREMENT_ID || "",
            sitio: process.env.PUBLIC_URL || ""
        });
    });

    // ── Auth ──────────────────────────────────────────────────────
    app.use("/api", authRoutes);
    app.use("/api/password", passwordRoutes);

    // ── Multer (trabajos de estudiantes) ──────────────────────────
    // Render free tiene disco efímero; los archivos van a Supabase Storage.
    // Multer guarda el archivo en memoria y la ruta lo sube al bucket.
    // La extensión por sí sola no prueba nada: `filtroPorExtension` exige
    // además que el tipo declarado cuadre, y `verificarContenido` (que corre
    // después de multer) comprueba los primeros bytes del archivo.
    const EXT_TRABAJOS = [
        ".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif",
        ".pdf", ".doc", ".docx", ".ppt", ".pptx",
        ".mp4", ".webm", ".mp3", ".ogg", ".zip"
    ];

    const upload = multer({
        storage: multer.memoryStorage(),
        limits: subidas.limites(25),
        fileFilter: subidas.filtroPorExtension(
            EXT_TRABAJOS,
            "Ese tipo de archivo no se puede subir. Usa una imagen, un PDF, un documento, un vídeo o un audio."
        )
    });

    // Fallback de solo lectura para URLs antiguas tipo "/uploads/...".
    // Las nuevas subidas ya guardan la URL pública de Supabase directamente,
    // pero algunos registros antiguos pueden seguir apuntando aquí.
    app.use("/uploads", express.static(path.join(__dirname, "../uploads"), cacheOptions));

    // ── Multer para Producción Científica ─────────────────────────
    // Igual que los trabajos de estudiantes: la imagen se mantiene en memoria y
    // la ruta la sube a Supabase Storage. NO se guarda en el disco de Render
    // (efímero: se borraría al reiniciar) ni en el repositorio del código. En
    // la columna imagen_url se guarda la URL pública de Supabase.
    const uploadProduccion = multer({
        storage: multer.memoryStorage(),
        limits: subidas.limites(10),
        fileFilter: subidas.filtroPorExtension(
            [".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"],
            "Solo se permiten imágenes (JPG, PNG, GIF, WEBP o AVIF)."
        )
    });

    // ── Multer para Avatares ──────────────────────────────────────
    // Igual que con los trabajos: Render free borra el disco al reiniciar,
    // así que la imagen se mantiene en memoria y la ruta la sube al bucket
    // "avatares" de Supabase Storage. En `imagen_url` se guarda la URL pública.
    // Sin SVG a propósito: un .svg es un documento XML que puede llevar
    // <script> dentro, y al abrir su URL directamente el navegador lo
    // ejecuta. Los avatares SVG que trae la app son archivos del propio
    // repositorio, no subidas de usuarios.
    const uploadAvatares = multer({
        storage: multer.memoryStorage(),
        limits: subidas.limites(5),
        fileFilter: subidas.filtroPorExtension(
            [".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"],
            "Solo se permiten imágenes (JPG, PNG, GIF, WEBP o AVIF)."
        )
    });

    // ── Endpoints de Avatares con upload ───────────────────────────
    // Truthy seguro contra valores que llegan como string desde FormData
    // ("0", "false") y que en JS son truthy si se evalúan directamente.
    const aBooleano = v => v === true || v === 1 || v === "1" || v === "true";

    // Redimensiona el avatar a 256x256 webp y lo devuelve como data URI
    // base64 para guardarlo directamente en imagen_url. Webp 256x256 pesa
    // ~5-20 KB, así que cabe sin problema en la columna TEXT y el avatar
    // se guarda sin depender de Supabase Storage.
    const archivoADataURI = async (file) => {
        if (file.mimetype === "image/svg+xml") {
            return `data:image/svg+xml;base64,${file.buffer.toString("base64")}`;
        }
        const buf = await sharp(file.buffer)
            .resize(256, 256, { fit: "cover" })
            .webp({ quality: 80 })
            .toBuffer();
        return `data:image/webp;base64,${buf.toString("base64")}`;
    };

    // Listado para administración (incluye inactivos, a diferencia de /tienda)
    app.get("/api/gamificacion/avatares", verificarToken, requiereRol("profesor"), (req, res) => {
        pool.query(
            `SELECT id, nombre, descripcion, imagen_url, costo_monedas, costo_puntos,
                    es_gratis, activo, creado_en
             FROM avatares_catalogo
             ORDER BY activo DESC, costo_monedas ASC, id ASC`,
            (err, rows) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, avatares: rows });
            }
        );
    });

    app.post("/api/gamificacion/avatares", verificarToken, requiereRol("profesor"), uploadAvatares.single("imagen"), subidas.verificarContenido(), async (req, res) => {
        const { nombre, descripcion, costo_monedas, es_gratis } = req.body;
        if (!nombre) return res.json({ ok: false, error: "Nombre es obligatorio" });

        let imagen_url = "/imagenes/avatares/default.svg";
        if (req.file) {
            try {
                imagen_url = await archivoADataURI(req.file);
                log.info({ tam: imagen_url.length }, "Avatar guardado como data URI");
            } catch (e) {
                log.error({ err: e?.message || e }, "No se pudo procesar imagen del avatar");
                return res.json({ ok: false, error: "No se pudo procesar la imagen. Intenta con otra." });
            }
        }

        pool.query(
            `INSERT INTO avatares_catalogo
             (nombre, descripcion, imagen_url, costo_monedas, costo_puntos, es_gratis, activo, creado_en)
             VALUES (?, ?, ?, ?, 0, ?, 1, NOW())`,
            [nombre, descripcion || null, imagen_url, parseInt(costo_monedas) || 0, aBooleano(es_gratis) ? 1 : 0],
            (err, result) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, id: result.insertId, imagen_url });
            }
        );
    });

    app.put("/api/gamificacion/avatares/:id", verificarToken, requiereRol("profesor"), uploadAvatares.single("imagen"), subidas.verificarContenido(), async (req, res) => {
        const { nombre, descripcion, costo_monedas, es_gratis, activo } = req.body;
        const avatarId = req.params.id;

        let campos = [];
        let valores = [];

        if (nombre !== undefined) { campos.push("nombre = ?"); valores.push(nombre); }
        if (descripcion !== undefined) { campos.push("descripcion = ?"); valores.push(descripcion); }
        if (costo_monedas !== undefined) { campos.push("costo_monedas = ?"); valores.push(parseInt(costo_monedas) || 0); }
        if (es_gratis !== undefined) { campos.push("es_gratis = ?"); valores.push(aBooleano(es_gratis) ? 1 : 0); }
        if (activo !== undefined) { campos.push("activo = ?"); valores.push(aBooleano(activo) ? 1 : 0); }
        if (req.file) {
            try {
                const nuevaUrl = await archivoADataURI(req.file);
                log.info({ tam: nuevaUrl.length, avatarId }, "Avatar (PUT) guardado como data URI");
                campos.push("imagen_url = ?");
                valores.push(nuevaUrl);
            } catch (e) {
                log.error({ err: e?.message || e }, "No se pudo procesar imagen del avatar (PUT)");
                return res.json({ ok: false, error: "No se pudo procesar la imagen. Intenta con otra." });
            }
        }

        if (campos.length === 0) return res.json({ ok: false, error: "Nada que actualizar" });

        valores.push(avatarId);

        pool.query(
            `UPDATE avatares_catalogo SET ${campos.join(", ")} WHERE id = ?`,
            valores,
            (err) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, mensaje: "Avatar actualizado" });
            }
        );
    });

    // Borrado lógico: pone activo=0 para no romper compras/equipados históricos
    app.delete("/api/gamificacion/avatares/:id", verificarToken, requiereRol("profesor"), (req, res) => {
        pool.query(
            "UPDATE avatares_catalogo SET activo = 0 WHERE id = ?",
            [req.params.id],
            (err) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true });
            }
        );
    });

    // ── Gamificación (después de endpoints con upload) ───────────
    app.use("/api/gamificacion", gamificacionRoutes);
    app.use("/api/eventos", eventosRoutes);                          // Rutas de eventos

    // ── Chatbot de patrimonio ─────────────────────────────────────
    // Limitador propio para no agotar la cuota gratuita de Groq: un
    // estudiante charla, pero > 25 mensajes/min por IP es abuso.
    const limiterChat = rateLimit({
        windowMs: 60 * 1000,
        max: 25,
        standardHeaders: true,
        legacyHeaders: false,
        message: { ok: false, error: "Estás escribiendo muy rápido. Espera un momento. 😊" }
    });
    app.use("/api/chat", limiterChat, chatbotRoutes);

    // ── Estadísticas (público) ────────────────────────────────────
    app.get("/api/estadisticas", (req, res) => {
        pool.query(
            `SELECT
            (SELECT COUNT(*) FROM usuarios WHERE rol='estudiante' AND activo=1) AS exploradores_activos,
            (SELECT COUNT(*) FROM trabajos)                                      AS trabajos_estudiantiles,
            (SELECT COUNT(*) FROM trabajos WHERE estado='aceptado')              AS insignias_otorgadas,
            (SELECT COUNT(*) FROM usuarios WHERE rol='estudiante' AND activo=0)  AS visitantes_totales`,
            (err, r) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, estadisticas: r[0] });
            }
        );
    });

    // ── Estudiantes (protegido: profesor) ─────────────────────────
    // Las rutas GET /api/estudiantes y POST /api/estudiantes/:id/(aceptar|rechazar)
    // están definidas en backend/rutas/auth.js (router) y son las que sirve Express
    // — antes había duplicados aquí que quedaban inalcanzables. Eliminados.

    // ── Buscar usuarios ───────────────────────────────────────────
    app.get("/api/buscar", verificarToken, requiereRol("profesor"), (req, res) => {
        const { rol, nombre } = req.query;
        let sql = `SELECT u.id, u.nombre, u.apellido, u.telefono, u.activo, u.creado_en,
                      c.nombre AS colegio_nombre
               FROM usuarios u
               LEFT JOIN colegios c ON u.colegio_id=c.id WHERE 1=1`;
        const params = [];
        if (rol) { sql += " AND u.rol=?"; params.push(rol); }
        if (nombre) { sql += " AND LOWER(u.nombre) LIKE ?"; params.push("%" + nombre.toLowerCase() + "%"); }
        // Tope de filas: sin él, una sola llamada vuelca toda la tabla de
        // usuarios y tumba la instancia free de Render.
        sql += " ORDER BY u.creado_en DESC LIMIT " + LIMITE_FILAS;
        pool.query(sql, params, (err, r) => {
            if (err) return falloServidor(req, res, err);
            // El teléfono se guarda cifrado; se descifra solo aquí, para el profesor.
            res.json({ ok: true, usuarios: descifrarFilas(r, "telefono") });
        });
    });

    // ── Dar de baja ───────────────────────────────────────────────
    // Antes: confiaba en `solicitanteId` del body para validar rol → un atacante
    // podía mandar el id de cualquier profesor. Ahora el solicitante se obtiene
    // del JWT y se exige rol profesor antes de ejecutar nada.
    app.post("/api/dar-de-baja", verificarToken, requiereRol("profesor"), (req, res) => {
        const solicitanteId = req.usuario.id;
        const { objetivoId } = req.body;
        if (!objetivoId) return res.json({ ok: false, error: "Falta objetivoId" });
        if (String(objetivoId) === String(solicitanteId))
            return res.json({ ok: false, error: "No puedes darte de baja a ti mismo." });

        // El WHERE limita la baja a cuentas de estudiante: un profesor no puede
        // desactivar a otro profesor.
        pool.query(
            "UPDATE usuarios SET activo=0 WHERE id=? AND rol='estudiante'",
            [objetivoId],
            (err, resultado) => {
                if (err) return falloServidor(req, res, err);
                if (!resultado.affectedRows)
                    return res.json({ ok: false, error: "Solo se pueden dar de baja cuentas de estudiante." });
                registrarAuditoria(solicitanteId, "dar_de_baja", `Objetivo ID: ${objetivoId}`, req);
                res.json({ ok: true });
            }
        );
    });

    // ── Actualizar perfil ─────────────────────────────────────────
    // El usuario solo puede actualizar SU propio perfil. Antes el `usuarioId` venía
    // del body y permitía a cualquiera modificar el perfil de cualquier otro.
    // El esquema de `validar` hace dos cosas: comprueba nombre y apellido, y
    // descarta cualquier otro campo del body. Así, aunque el formulario mande
    // `rol` o `monedas_total`, nunca llegan a la consulta.
    app.post("/api/actualizar-perfil", verificarToken, validar({
        nombre:   reglas.nombrePersona({ etiqueta: "El nombre", obligatorio: true }),
        apellido: reglas.nombrePersona({ etiqueta: "El apellido", obligatorio: true })
    }), (req, res) => {
        const usuarioId = req.usuario.id;
        const { nombre, apellido } = req.body;
        pool.query(
            "UPDATE usuarios SET nombre=?, apellido=? WHERE id=?",
            [nombre, apellido, usuarioId],
            (err) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true });
            }
        );
    });

    // ── Subir trabajo ─────────────────────────────────────────────
    // Solo estudiantes autenticados, y el trabajo siempre se asigna al usuario
    // del token, ignorando cualquier `estudiante_id` que llegue por body/FormData.
    app.post("/api/subir-trabajo", verificarToken, requiereRol("estudiante"), upload.single("archivo"), subidas.verificarContenido(), validar({
        titulo:      reglas.texto({ min: 3, max: 150, obligatorio: true, etiqueta: "El título" }),
        descripcion: reglas.texto({ max: 5000, etiqueta: "La descripción" }),
        categoria:   reglas.opcion(CATEGORIAS_TRABAJO, { etiqueta: "La categoría" }),
        colegio_id:  reglas.id({ etiqueta: "El colegio" })
    }), async (req, res) => {
        const { titulo, descripcion, categoria, colegio_id } = req.body;
        const estudiante_id = req.usuario.id;

        let archivo_url = '';
        if (req.file) {
            try {
                const subido = await supaStorage.subirTrabajo(
                    req.file.buffer, req.file.originalname, req.file.mimetype
                );
                archivo_url = subido.url;
            } catch (e) {
                log.error({ err: e }, "Fallo al subir trabajo a Supabase Storage");
                return res.json({ ok: false, error: "No se pudo guardar el archivo. Intenta de nuevo." });
            }
        }

        try {
            const [result] = await pool.promise().query(
                `INSERT INTO trabajos (titulo, descripcion, categoria, archivo_url, estudiante_id, colegio_id, estado, creado_en)
                 VALUES (?, ?, ?, ?, ?, ?, 'pendiente', NOW())`,
                [titulo, descripcion || null, categoria || null, archivo_url, estudiante_id, colegio_id || null]
            );

            registrarAuditoria(estudiante_id, "subir_trabajo", `Trabajo: ${titulo}`, req);

            // Otorgar puntos y monedas por subir trabajo
            const recompensa = await otorgarPuntos(estudiante_id, "subir_trabajo", result.insertId, `Subiste: ${titulo}`);

            // Obtener monedas actuales
            const [[perfil]] = await pool.promise().query(
                "SELECT monedas_total FROM usuarios WHERE id = ?", [estudiante_id]
            );
            recompensa.monedas_total = perfil?.monedas_total || 0;

            res.json({
                ok: true,
                id: result.insertId,
                mensaje: "Trabajo enviado. Esperando aprobacion del profesor.",
                recompensa
            });
        } catch (err) {
            falloServidor(req, res, err);
        }
    });

    // ── Listar trabajos (panel profesor) ─────────────────────────
    // Nota: /api/trabajos también está definido en rutas/auth.js (gana ese router).
    // Mantenemos auth aquí por defensa en profundidad por si se reordena el mount.
    app.get("/api/trabajos", verificarToken, requiereRol("profesor"), (req, res) => {
        const { estado, colegio_id } = req.query;
        let sql = `SELECT t.*,
                      CONCAT(u.nombre,' ',COALESCE(u.apellido,'')) AS estudiante,
                      t.categoria AS categoria
               FROM trabajos t
               LEFT JOIN usuarios u ON t.estudiante_id=u.id
               WHERE 1=1`;
        const params = [];
        if (estado && estado !== "todos") { sql += " AND t.estado=?"; params.push(estado); }
        if (colegio_id) {
            // Filtrar por colegio del trabajo O por colegio del estudiante (compatibilidad)
            sql += " AND (t.colegio_id=? OR u.colegio_id=?)";
            params.push(colegio_id, colegio_id);
        }
        sql += " ORDER BY t.creado_en DESC";
        pool.query(sql, params, (err, r) => {
            if (err) return falloServidor(req, res, err);
            res.json({ ok: true, trabajos: r });
        });
    });

    // ── Trabajos por colegio (público) ────────────────────────────
    app.get("/api/trabajos/colegio/:id", (req, res) => {
        pool.query(
            `SELECT t.id, t.titulo, t.descripcion, t.archivo_url, t.creado_en, t.categoria,
                CONCAT(u.nombre,' ',COALESCE(u.apellido,'')) AS estudiante,
                c.nombre AS colegio
         FROM trabajos t
         JOIN usuarios u ON t.estudiante_id=u.id
         JOIN colegios c ON u.colegio_id=c.id
         WHERE u.colegio_id=? AND t.estado='aceptado'
         ORDER BY t.creado_en DESC`,
            [req.params.id],
            (err, r) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, trabajos: r });
            }
        );
    });

    // ── Proyecto de referencia (cargado una vez al inicio) ────────
    let proyectoReferencia = null;
    try {
        proyectoReferencia = require("../frontend/data/proyecto-referencia.json");
    } catch (e) {
        console.warn("Proyecto de referencia no encontrado:", e.message);
    }

    // ── Galería pública con paginación ────────────────────────────
    app.get("/api/galeria", (req, res) => {
        const { colegio_id, categoria, q, limit = 12, offset = 0, incluir_referencia } = req.query;
        const lim = Math.min(parseInt(limit) || 12, 50);
        const off = parseInt(offset) || 0;

        let whereClauses = ["t.estado = 'aceptado'"];
        const params = [];

        if (colegio_id) {
            whereClauses.push("(t.colegio_id = ? OR u.colegio_id = ?)");
            params.push(colegio_id, colegio_id);
        }
        if (categoria) {
            whereClauses.push("t.categoria = ?");
            params.push(categoria);
        }
        if (q) {
            whereClauses.push("(t.titulo LIKE ? OR t.descripcion LIKE ? OR u.nombre LIKE ?)");
            const search = `%${q}%`;
            params.push(search, search, search);
        }

        const whereSQL = whereClauses.join(" AND ");

        // Count total
        pool.query(
            `SELECT COUNT(*) AS total FROM trabajos t
         LEFT JOIN usuarios u ON t.estudiante_id = u.id
         WHERE ${whereSQL}`,
            params,
            (errCount, countRes) => {
                if (errCount) return falloServidor(req, res, errCount);

                const total = countRes[0]?.total || 0;

                // Get paginated data
                pool.query(
                    `SELECT t.id, t.titulo, t.descripcion, t.archivo_url, t.creado_en, t.categoria,
                        CONCAT(u.nombre,' ',COALESCE(u.apellido,'')) AS estudiante,
                        c.nombre AS colegio, c.id AS colegio_id
                 FROM trabajos t
                 LEFT JOIN usuarios u ON t.estudiante_id = u.id
                 LEFT JOIN colegios c ON COALESCE(t.colegio_id, u.colegio_id) = c.id
                 WHERE ${whereSQL}
                 ORDER BY t.creado_en DESC
                 LIMIT ? OFFSET ?`,
                    [...params, lim, off],
                    (err, r) => {
                        if (err) return falloServidor(req, res, err);

                        let data = r || [];
                        let totalConRef = total;

                        // Inyectar proyecto de referencia solo en primera página y si no hay filtros específicos
                        if (proyectoReferencia && off === 0 && incluir_referencia !== 'false') {
                            const refProyecto = {
                                id: proyectoReferencia.id,
                                titulo: proyectoReferencia.titulo,
                                descripcion: proyectoReferencia.descripcion,
                                archivo_url: proyectoReferencia.archivo_url,
                                creado_en: proyectoReferencia.creado_en,
                                categoria: proyectoReferencia.categoria,
                                estudiante: proyectoReferencia.estudiante,
                                colegio: proyectoReferencia.colegio,
                                colegio_id: proyectoReferencia.colegio_id,
                                referencia: true,
                                destacado: true,
                                estrellas: proyectoReferencia.estrellas
                            };
                            data = [refProyecto, ...data];
                            totalConRef = total + 1;
                        }

                        res.json({ ok: true, data, total: totalConRef, limit: lim, offset: off });
                    }
                );
            }
        );
    });

    // ── Proyecto de referencia (endpoint específico) ──────────────
    app.get("/api/proyecto-referencia", (req, res) => {
        if (!proyectoReferencia) {
            return res.status(404).json({ ok: false, error: "Proyecto de referencia no disponible" });
        }
        res.json({ ok: true, proyecto: proyectoReferencia });
    });

    // ── Producción Científica: listar imágenes ────────────────────
    app.get("/api/produccion-cientifica/imagenes", async (req, res) => {
        const fsPromises = require("fs").promises;
        try {
            const dir = path.join(__dirname, "..", "Producción Cientifica");
            const files = await fsPromises.readdir(dir);

            // Deduplicar por nombre base: prefiere el formato original (jpg/png) sobre la variante .webp optimizada
            const porBase = new Map();
            for (const f of files) {
                if (!/\.(jpe?g|png|webp|avif|gif)$/i.test(f)) continue;
                const base = f.replace(/\.[^.]+$/, "");
                const existente = porBase.get(base);
                const esWebp = /\.webp$/i.test(f);
                if (!existente || (/\.webp$/i.test(existente) && !esWebp)) {
                    porBase.set(base, f);
                }
            }

            const imagenes = Array.from(porBase.values())
                .map(f => ({
                    nombre: f,
                    url: `/produccion-cientifica/${encodeURIComponent(f)}`,
                    año: f.match(/^(\d{4})/)?.[1] || null,
                    titulo: f.replace(/^\d{4}\s*/, '').replace(/\.[^.]+$/, '').trim()
                }))
                .sort((a, b) => (b.año || '0').localeCompare(a.año || '0'));
            res.json({ ok: true, imagenes, total: imagenes.length });
        } catch (err) {
            if (err.code === 'ENOENT') {
                return res.json({ ok: true, imagenes: [], total: 0, mensaje: "Carpeta vacía o no existe" });
            }
            falloServidor(req, res, err, 500);
        }
    });

    // ── Colegios públicos ─────────────────────────────────────────
    app.get("/api/colegios", (req, res) => {
        pool.query(
            `SELECT c.id, c.nombre, COUNT(t.id) AS total_trabajos
         FROM colegios c
         LEFT JOIN trabajos t ON (t.colegio_id = c.id OR t.estudiante_id IN (SELECT id FROM usuarios WHERE colegio_id = c.id))
                              AND t.estado = 'aceptado'
         GROUP BY c.id, c.nombre
         ORDER BY c.nombre`,
            (err, r) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, colegios: r });
            }
        );
    });

    // ── Detalle de un trabajo ─────────────────────────────────────
    // Ficha pública de un trabajo. Se enumeran las columnas una a una en vez
    // de usar `t.*`: así, si mañana la tabla gana una columna interna, no se
    // publica sola sin que nadie se dé cuenta.
    app.get("/api/trabajo/:id", (req, res) => {
        pool.query(
            `SELECT t.id, t.titulo, t.descripcion, t.categoria, t.archivo_url,
                t.estado, t.estrellas, t.creado_en,
                CONCAT(u.nombre,' ',COALESCE(u.apellido,'')) AS estudiante,
                u.id AS estudiante_id, c.nombre AS colegio
         FROM trabajos t
         JOIN usuarios u ON t.estudiante_id=u.id
         LEFT JOIN colegios c ON u.colegio_id=c.id
         WHERE t.id=?`,
            [req.params.id],
            (err, r) => {
                if (err) return falloServidor(req, res, err);
                if (!r[0]) return res.json({ ok: false, error: "No encontrado" });
                res.json({ ok: true, trabajo: r[0] });
            }
        );
    });

    // ── Mis trabajos (estudiante) ─────────────────────────────────
    // Devuelve trabajos NO publicados (borradores, rechazados) junto con el
    // comentario privado del profesor. Antes era público: cualquiera podía
    // leer los de cualquier estudiante poniendo su id en la URL.
    // El profesor sí puede consultar los de sus estudiantes.
    app.get("/api/mis-trabajos/:estudiante_id", verificarToken, soloPropioUsuario("estudiante_id", { permitirProfesor: true }), (req, res) => {
        pool.query(
            `SELECT t.id, t.titulo, t.descripcion, t.categoria, t.archivo_url,
                t.estado, t.estrellas, t.comentario_prof, t.creado_en
         FROM trabajos t
         WHERE t.estudiante_id = ?
         ORDER BY t.creado_en DESC
         LIMIT ` + LIMITE_FILAS,
            [req.params.estudiante_id],
            (err, r) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, trabajos: r });
            }
        );
    });

    // ── Editar trabajo ────────────────────────────────────────────
    // El estudiante solo puede editar SUS propios trabajos. El WHERE incluye
    // estudiante_id = req.usuario.id, así si manda otro id, no actualiza nada.
    app.put("/api/trabajo/:id", verificarToken, requiereRol("estudiante"), upload.single("archivo"), subidas.verificarContenido(), validar({
        titulo:      reglas.texto({ min: 3, max: 150, obligatorio: true, etiqueta: "El título" }),
        descripcion: reglas.texto({ max: 5000, etiqueta: "La descripción" }),
        categoria:   reglas.opcion(CATEGORIAS_TRABAJO, { etiqueta: "La categoría" })
    }), async (req, res) => {
        const { titulo, descripcion, categoria } = req.body;
        const estudiante_id = req.usuario.id;

        let archivo_url = null;
        if (req.file) {
            try {
                const subido = await supaStorage.subirTrabajo(
                    req.file.buffer, req.file.originalname, req.file.mimetype
                );
                archivo_url = subido.url;
            } catch (e) {
                log.error({ err: e }, "Fallo al subir trabajo (PUT) a Supabase Storage");
                return res.json({ ok: false, error: "No se pudo guardar el archivo. Intenta de nuevo." });
            }
        }

        let sql = `UPDATE trabajos SET titulo=?, descripcion=?, categoria=?`;
        const params = [titulo, descripcion, categoria];
        if (archivo_url) { sql += ", archivo_url=?"; params.push(archivo_url); }
        sql += " WHERE id=? AND estudiante_id=?";
        params.push(req.params.id, estudiante_id);
        pool.query(sql, params, (err) => {
            if (err) return falloServidor(req, res, err);
            res.json({ ok: true });
        });
    });

    // ── Revisar trabajo (profesor) ────────────────────────────────
    app.post("/api/revisar-trabajo", verificarToken, requiereRol("profesor"), validar({
        trabajoId:  reglas.id({ obligatorio: true, etiqueta: "El trabajo" }),
        estado:     reglas.opcion(["pendiente", "aceptado", "rechazado"], { obligatorio: true, etiqueta: "El estado" }),
        comentario: reglas.texto({ max: 2000, etiqueta: "El comentario" }),
        estrellas:  reglas.entero({ min: 0, max: 5, etiqueta: "Las estrellas" })
    }), (req, res) => {
        const { trabajoId, estado, comentario, estrellas } = req.body;
        const profesorId = req.usuario.id;

        pool.query(
            `UPDATE trabajos
         SET estado = ?,
             comentario_prof = ?,
             estrellas = ?,
             revisado_por = ?,
             revisado_en = NOW()
         WHERE id = ?`,
            [estado, comentario || null, estrellas || 0, profesorId, trabajoId],
            (err, _result) => {
                if (err) return falloServidor(req, res, err);

                // Crear notificación para el estudiante
                pool.query(`SELECT estudiante_id, titulo FROM trabajos WHERE id = ?`, [trabajoId], (err2, rows) => {
                    if (!err2 && rows[0]) {
                        const estudianteId = rows[0].estudiante_id;
                        const tipo = estado === "aceptado" ? "trabajo_aceptado" : "trabajo_rechazado";
                        const msg = estado === "aceptado"
                            ? `¡Tu trabajo "${rows[0].titulo}" ha sido aceptado${estrellas ? ` con ${estrellas} estrella(s)` : ""}!`
                            : `Tu trabajo "${rows[0].titulo}" ha sido rechazado. ${comentario || ""}`;

                        // Otorgar puntos si el trabajo fue aceptado (GAMIFICACION)
                        if (estado === "aceptado") {
                            (async () => {
                                try {
                                    // Otorgar puntos base por trabajo aceptado
                                    const base = await otorgarPuntos(
                                        estudianteId, "trabajo_aceptado",
                                        trabajoId, `Trabajo aceptado: ${rows[0].titulo}`
                                    );
                                    let totalMonedas = base?.monedas || 0;
                                    let totalPuntos  = base?.puntos  || 0;

                                    // Bonus por estrellas: 10 monedas por estrella
                                    // 5 estrellas = 50, 4 = 40, 3 = 30, 2 = 20, 1 = 10
                                    const bonusEstrella = estrellas ? estrellas * 10 : 0;
                                    if (bonusEstrella > 0) {
                                        await pool.promise().query(
                                            `UPDATE usuarios SET monedas_total = monedas_total + ? WHERE id = ?`,
                                            [bonusEstrella, estudianteId]
                                        );
                                        await pool.promise().query(
                                            `INSERT INTO monedas_log (usuario_id, tipo, cantidad, concepto, referencia_id, creado_en)
                                             VALUES (?, 'credito', ?, ?, ?, NOW())`,
                                            [estudianteId, bonusEstrella, `Bonus ${estrellas} estrellas`, trabajoId]
                                        );
                                        totalMonedas += bonusEstrella;
                                    }

                                    // Bonus por 5 estrellas
                                    if (estrellas === 5) {
                                        const bonus5 = await otorgarPuntos(
                                            estudianteId, "trabajo_5_estrellas",
                                            trabajoId, `5 estrellas en: ${rows[0].titulo}`
                                        );
                                        totalMonedas += bonus5?.monedas || 0;
                                        totalPuntos  += bonus5?.puntos  || 0;
                                    }

                                    // Obtener total de monedas del usuario
                                    const [[usuario]] = await pool.promise().query(
                                        `SELECT monedas_total FROM usuarios WHERE id = ?`, [estudianteId]
                                    );

                                    // Insertar notificacion con datos de recompensa
                                    const datosRecompensa = JSON.stringify({
                                        monedas: totalMonedas,
                                        puntos: totalPuntos,
                                        estrellas: estrellas || 0,
                                        monedas_total: usuario?.monedas_total || 0
                                    });

                                    await pool.promise().query(
                                        `INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, referencia_id, datos, creado_en)
                                         VALUES (?, 'trabajo_aceptado', ?, ?, ?, ?, NOW())`,
                                        [estudianteId, `Trabajo Aceptado +${totalMonedas} monedas`, msg, trabajoId, datosRecompensa]
                                    );
                                } catch (e) {
                                    console.error("[Gamificacion] Error otorgando recompensa:", e.message);
                                    // Fallback sin datos
                                    pool.query(
                                        `INSERT INTO notificaciones (usuario_id, tipo, mensaje, referencia_id, creado_en)
                                         VALUES (?, 'trabajo_aceptado', ?, ?, NOW())`,
                                        [estudianteId, msg, trabajoId]
                                    );
                                }
                            })();
                        } else {
                            // Trabajo rechazado - notificacion sin recompensa
                            pool.query(
                                `INSERT INTO notificaciones (usuario_id, tipo, mensaje, referencia_id, creado_en)
                                 VALUES (?, ?, ?, ?, NOW())`,
                                [estudianteId, tipo, msg, trabajoId]
                            );
                        }
                    }
                });

                registrarAuditoria(profesorId, "revisar_trabajo", `Trabajo ${trabajoId}: ${estado}`, req);
                res.json({ ok: true });
            }
        );
    });

    // ── Notificaciones ────────────────────────────────────────────
    // Cada usuario solo ve SUS notificaciones: el id sale del token, no de la
    // URL. Antes cualquier visitante podía leer las de cualquiera cambiando
    // el número de la ruta.
    app.get("/api/notificaciones/:usuario_id", verificarToken, soloPropioUsuario("usuario_id"), (req, res) => {
        pool.query(
            `SELECT id, usuario_id, tipo, mensaje, leida, creado_en
         FROM notificaciones
         WHERE usuario_id = ?
         ORDER BY creado_en DESC
         LIMIT 50`,
            [req.usuario.id],
            (err, r) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, notificaciones: r });
            }
        );
    });

    app.post("/api/notificaciones/leer", verificarToken, (req, res) => {
        // El usuario_id se toma del token: así nadie marca como leídas las
        // notificaciones de otra persona.
        const usuario_id = req.usuario.id;
        const { notificacion_id } = req.body;
        let sql, params;
        if (notificacion_id) {
            sql = `UPDATE notificaciones SET leida = 1 WHERE id = ? AND usuario_id = ?`;
            params = [notificacion_id, usuario_id];
        } else {
            sql = `UPDATE notificaciones SET leida = 1 WHERE usuario_id = ?`;
            params = [usuario_id];
        }
        pool.query(sql, params, (err) => {
            if (err) return falloServidor(req, res, err);
            res.json({ ok: true });
        });
    });

    app.get("/api/notificaciones/:usuario_id/no-leidas", verificarToken, soloPropioUsuario("usuario_id"), (req, res) => {
        pool.query(
            `SELECT COUNT(*) AS total FROM notificaciones WHERE usuario_id = ? AND leida = 0`,
            [req.usuario.id],
            (err, r) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, total: r[0].total });
            }
        );
    });

    // ── Comentarios de visitantes ─────────────────────────────────
    app.get("/api/comentarios-visitantes", (req, res) => {
        const { estudiante_id, trabajo_id } = req.query;
        let sql = `SELECT * FROM comentarios_visitantes WHERE aprobado=1`;
        const params = [];
        if (trabajo_id) {
            sql += ` AND trabajo_id = ?`;
            params.push(trabajo_id);
        } else if (estudiante_id) {
            sql += ` AND trabajo_id IN (SELECT id FROM trabajos WHERE estudiante_id=?)`;
            params.push(estudiante_id);
        }
        sql += ` ORDER BY creado_en DESC`;
        pool.query(sql, params, (err, r) => {
            if (err) return falloServidor(req, res, err);
            res.json({ ok: true, comentarios: r });
        });
    });

    app.post("/api/comentarios", tokenOpcional, trampaBots(), tiempoMinimoFormulario(3), async (req, res) => {
        const { trabajo_id, nombre, email, comentario, parent_id, es_respuesta_estudiante } = req.body;
        if (!trabajo_id || !nombre || !comentario)
            return res.json({ ok: false, error: "Nombre y comentario son obligatorios" });

        // Si dice ser una respuesta del estudiante, exigimos token válido y
        // tomamos el id del JWT (no del body, que es manipulable). Si no hay
        // sesión, se trata como comentario público de visitante.
        let estudiante_id = null;
        let respuestaEstudianteVerificada = false;
        if (es_respuesta_estudiante && req.usuario && req.usuario.rol === "estudiante") {
            estudiante_id = req.usuario.id;
            respuestaEstudianteVerificada = true;
        }

        // Generar color de avatar aleatorio
        const colores = ["#e74c3c", "#3498db", "#2ecc71", "#f39c12", "#9b59b6", "#1abc9c", "#e67e22", "#2c3e50"];
        const avatar_color = colores[Math.floor(Math.random() * colores.length)];

        try {
            const [result] = await pool.promise().query(
                `INSERT INTO comentarios_visitantes (trabajo_id, nombre, email, comentario, avatar_color, parent_id, es_respuesta_estudiante, aprobado, creado_en)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 1, NOW())`,
                [trabajo_id, nombre, email || null, comentario, avatar_color, parent_id || null, respuestaEstudianteVerificada ? 1 : 0]
            );

            let recompensa = null;

            // Si es respuesta de estudiante (con token válido), dar recompensa
            if (respuestaEstudianteVerificada && estudiante_id) {
                recompensa = await otorgarPuntos(estudiante_id, "responder_visitante", result.insertId, "Respondiste a un visitante");

                const [[perfil]] = await pool.promise().query(
                    "SELECT monedas_total FROM usuarios WHERE id = ?", [estudiante_id]
                );
                recompensa.monedas_total = perfil?.monedas_total || 0;
            }

            // Notificar al estudiante si es un comentario de visitante
            if (!respuestaEstudianteVerificada) {
                const [rows] = await pool.promise().query(
                    `SELECT estudiante_id, titulo FROM trabajos WHERE id = ?`, [trabajo_id]
                );
                if (rows[0]) {
                    await pool.promise().query(
                        `INSERT INTO notificaciones (usuario_id, tipo, mensaje, referencia_id, creado_en)
                         VALUES (?, 'comentario_nuevo', ?, ?, NOW())`,
                        [rows[0].estudiante_id, `${nombre} comento en tu trabajo "${rows[0].titulo}"`, trabajo_id]
                    ).catch(() => {});
                }
            }

            res.json({ ok: true, id: result.insertId, avatar_color, recompensa });
        } catch (err) {
            // Fallback para schema antiguo
            pool.query(
                `INSERT INTO comentarios_visitantes (trabajo_id, nombre, email, comentario, aprobado, creado_en)
                 VALUES (?, ?, ?, ?, 1, NOW())`,
                [trabajo_id, nombre, email || null, comentario],
                (err2, result2) => {
                    if (err2) return falloServidor(req, res, err2);
                    res.json({ ok: true, id: result2.insertId, avatar_color });
                }
            );
        }
    });

    // ── Producción Científica: publicaciones (CRUD profesor) ──────
    // Tabla esperada: producciones_cientificas (id, titulo, descripcion, imagen_url,
    // creado_por, creado_en). Si la tabla no existe, se crea al primer uso.
    // Tabla creada por la migración inicial — no-op
    function asegurarTablaProduccion(callback) { callback(null); }

    app.get("/api/produccion-cientifica", (req, res) => {
        asegurarTablaProduccion((errT) => {
            if (errT) return falloServidor(req, res, errT);
            pool.query(
                `SELECT * FROM producciones_cientificas ORDER BY creado_en DESC`,
                (err, r) => {
                    if (err) return falloServidor(req, res, err);
                    res.json({ ok: true, publicaciones: r });
                }
            );
        });
    });

    app.post("/api/produccion-cientifica", verificarToken, requiereRol("profesor"), uploadProduccion.single("imagen"), subidas.verificarContenido(), async (req, res) => {
        const { titulo, descripcion } = req.body;
        const profesor_id = req.usuario.id;
        if (!titulo) {
            return res.json({ ok: false, error: "El título es obligatorio" });
        }

        let imagen_url = null;
        if (req.file) {
            try {
                const subido = await supaStorage.subirTrabajo(
                    req.file.buffer, req.file.originalname, req.file.mimetype
                );
                imagen_url = subido.url;
            } catch (e) {
                log.error({ err: e?.message || e }, "No se pudo subir la imagen de producción científica");
                return res.json({ ok: false, error: "No se pudo guardar la imagen. Intenta de nuevo." });
            }
        }

        asegurarTablaProduccion((errT) => {
            if (errT) return falloServidor(req, res, errT);
            pool.query(
                `INSERT INTO producciones_cientificas (titulo, descripcion, imagen_url, creado_por, creado_en)
             VALUES (?, ?, ?, ?, NOW())`,
                [titulo, descripcion || null, imagen_url, profesor_id],
                (err, result) => {
                    if (err) return falloServidor(req, res, err);
                    registrarAuditoria(profesor_id, "publicar_produccion", `Produccion: ${titulo}`, req);
                    res.json({ ok: true, id: result.insertId, imagen_url });
                }
            );
        });
    });

    app.put("/api/produccion-cientifica/:id", verificarToken, requiereRol("profesor"), uploadProduccion.single("imagen"), subidas.verificarContenido(), async (req, res) => {
        const { titulo, descripcion } = req.body;

        let imagen_url = null;
        if (req.file) {
            try {
                const subido = await supaStorage.subirTrabajo(
                    req.file.buffer, req.file.originalname, req.file.mimetype
                );
                imagen_url = subido.url;
            } catch (e) {
                log.error({ err: e?.message || e }, "No se pudo subir la imagen de producción científica (PUT)");
                return res.json({ ok: false, error: "No se pudo guardar la imagen. Intenta de nuevo." });
            }
        }

        let sql = `UPDATE producciones_cientificas SET titulo=?, descripcion=?`;
        const params = [titulo, descripcion || null];
        if (imagen_url) {
            sql += ", imagen_url=?";
            params.push(imagen_url);
        }
        sql += " WHERE id=?";
        params.push(req.params.id);
        pool.query(sql, params, (err) => {
            if (err) return falloServidor(req, res, err);
            res.json({ ok: true });
        });
    });

    app.delete("/api/produccion-cientifica/:id", verificarToken, requiereRol("profesor"), (req, res) => {
        const profesor_id = req.usuario.id;
        pool.query(`DELETE FROM producciones_cientificas WHERE id=?`, [req.params.id], (err) => {
            if (err) return falloServidor(req, res, err);
            registrarAuditoria(profesor_id, "eliminar_produccion", `Producción ID: ${req.params.id}`, req);
            res.json({ ok: true });
        });
    });

    // ── Mapa Histórico: foto por sitio ─────────────────────────────
    // Cada sitio del mapa tiene un id fijo que coincide con el frontend
    // (mapa-historico.html/js). La foto se guarda en Supabase Storage y su
    // URL pública se persiste en la tabla `configuracion` con la clave
    // `mapa_foto_<lugarId>`. Así el profesor sube/cambia la imagen desde su
    // panel y aparece en el popup al hacer clic en el icono del sitio.
    const SITIOS_MAPA = {
        "templo-sol": "Templo del Sol",
        "catedral": "Catedral de Sogamoso",
        "parque-laguito": "Parque El Laguito",
        "museo": "Museo Arqueológico",
        "teatro": "Teatro Sogamoso",
        "biblioteca": "Biblioteca Municipal",
        "plaza-6-septiembre": "Plaza 6 de Septiembre",
        "plaza-villa": "Plaza de la Villa"
    };

    // Público: fotos y descripciones personalizadas de los sitios del mapa.
    // Devuelve { fotos: { lugarId: url }, descripciones: { lugarId: texto } }.
    // Las descripciones se guardan con la clave `mapa_desc_<lugarId>`; si un
    // sitio no tiene, el frontend muestra la descripción original del HTML.
    app.get("/api/mapa-historico/fotos", (req, res) => {
        pool.query(
            "SELECT clave, valor FROM configuracion WHERE clave LIKE 'mapa_foto_%' OR clave LIKE 'mapa_desc_%'",
            (err, rows) => {
                if (err) return falloServidor(req, res, err);
                const fotos = {};
                const descripciones = {};
                (rows || []).forEach(r => {
                    if (!r.valor) return;
                    if (r.clave.indexOf("mapa_foto_") === 0) {
                        fotos[r.clave.replace(/^mapa_foto_/, "")] = r.valor;
                    } else {
                        descripciones[r.clave.replace(/^mapa_desc_/, "")] = r.valor;
                    }
                });
                res.json({ ok: true, fotos, descripciones });
            }
        );
    });

    // Profesor: sube/actualiza la foto de un sitio del mapa.
    app.post("/api/mapa-historico/fotos/:lugarId", verificarToken, requiereRol("profesor"), uploadAvatares.single("imagen"), subidas.verificarContenido(), async (req, res) => {
        const lugarId = req.params.lugarId;
        if (!SITIOS_MAPA[lugarId]) return res.json({ ok: false, error: "Sitio del mapa no válido" });
        if (!req.file) return res.json({ ok: false, error: "Selecciona una imagen" });
        try {
            // Redimensiona (máx 1000px) y comprime a webp para que el popup cargue rápido.
            const buffer = await sharp(req.file.buffer)
                .resize(1000, 1000, { fit: "inside", withoutEnlargement: true })
                .webp({ quality: 80 })
                .toBuffer();
            const { url } = await supaStorage.subirTrabajo(buffer, "mapa-" + lugarId + ".webp", "image/webp");
            pool.query(
                `INSERT INTO configuracion (clave, valor) VALUES (?, ?)
                 ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`,
                ["mapa_foto_" + lugarId, url],
                (err) => {
                    if (err) return falloServidor(req, res, err);
                    registrarAuditoria(req.usuario.id, "subir_foto_mapa", `Sitio: ${lugarId}`, req);
                    res.json({ ok: true, url });
                }
            );
        } catch (e) {
            log.error({ err: e?.message || e, lugarId }, "No se pudo subir la foto del mapa");
            return falloServidor(req, res, e);
        }
    });

    // Profesor: quita la foto de un sitio (vuelve a no mostrar imagen).
    app.delete("/api/mapa-historico/fotos/:lugarId", verificarToken, requiereRol("profesor"), (req, res) => {
        const lugarId = req.params.lugarId;
        if (!SITIOS_MAPA[lugarId]) return res.json({ ok: false, error: "Sitio del mapa no válido" });
        pool.query("DELETE FROM configuracion WHERE clave = ?", ["mapa_foto_" + lugarId], (err) => {
            if (err) return falloServidor(req, res, err);
            registrarAuditoria(req.usuario.id, "quitar_foto_mapa", `Sitio: ${lugarId}`, req);
            res.json({ ok: true });
        });
    });

    // Profesor: guarda/actualiza la descripción de un sitio del mapa.
    app.post("/api/mapa-historico/descripciones/:lugarId", verificarToken, requiereRol("profesor"), (req, res) => {
        const lugarId = req.params.lugarId;
        if (!SITIOS_MAPA[lugarId]) return res.json({ ok: false, error: "Sitio del mapa no válido" });
        const descripcion = (req.body && req.body.descripcion ? String(req.body.descripcion) : "").trim();
        if (!descripcion) return res.json({ ok: false, error: "Escribe una descripción" });
        if (descripcion.length > 2000) return res.json({ ok: false, error: "La descripción es muy larga (máx. 2000 caracteres)" });
        pool.query(
            `INSERT INTO configuracion (clave, valor) VALUES (?, ?)
             ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor`,
            ["mapa_desc_" + lugarId, descripcion],
            (err) => {
                if (err) return falloServidor(req, res, err);
                registrarAuditoria(req.usuario.id, "editar_descripcion_mapa", `Sitio: ${lugarId}`, req);
                res.json({ ok: true, descripcion });
            }
        );
    });

    // Profesor: quita la descripción personalizada (vuelve a la original).
    app.delete("/api/mapa-historico/descripciones/:lugarId", verificarToken, requiereRol("profesor"), (req, res) => {
        const lugarId = req.params.lugarId;
        if (!SITIOS_MAPA[lugarId]) return res.json({ ok: false, error: "Sitio del mapa no válido" });
        pool.query("DELETE FROM configuracion WHERE clave = ?", ["mapa_desc_" + lugarId], (err) => {
            if (err) return falloServidor(req, res, err);
            registrarAuditoria(req.usuario.id, "restaurar_descripcion_mapa", `Sitio: ${lugarId}`, req);
            res.json({ ok: true });
        });
    });

    // ── Comentarios públicos del sitio (home) ─────────────────────
    // Tabla: comentarios_sitio (id, usuario_id, nombre, mensaje, creado_en)
    // Ahora CUALQUIER visitante puede comentar (sin sesión). Para poder guardar
    // comentarios anónimos, usuario_id debe permitir NULL: lo garantizamos con
    // una migración idempotente al arrancar (si ya era nullable, es un no-op).
    pool.query(
        "ALTER TABLE comentarios_sitio ALTER COLUMN usuario_id DROP NOT NULL",
        (err) => {
            if (err) {
                log.warn({ err: err.message }, "comentarios_sitio: no se pudo permitir usuario_id NULL (quizá ya lo permitía)");
            } else {
                log.info("comentarios_sitio: usuario_id ahora permite NULL (comentarios anónimos)");
            }
        }
    );

    // Filtro de groserías (lista corta, en español). Es un primer muro, no
    // pretende ser exhaustivo. Compara ignorando tildes y como palabra completa.
    const COMENTARIO_PALABRAS_PROHIBIDAS = [
        "mierda", "puta", "puto", "gonorrea", "malparido", "malparida", "hijueputa",
        "hpta", "marica", "maricon", "perra", "cabron", "pendejo", "pendeja",
        "verga", "zorra", "imbecil", "estupido", "estupida", "idiota", "coño",
        "joder", "carajo", "culo", "pene", "vagina", "porno", "tetas", "nazi"
    ];
    const _sinTildes = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const comentarioTieneGroseria = (txt) => {
        const limpio = _sinTildes(txt);
        return COMENTARIO_PALABRAS_PROHIBIDAS.some((p) =>
            new RegExp(`(^|[^a-z0-9])${_sinTildes(p)}([^a-z0-9]|$)`, "i").test(limpio)
        );
    };
    const comentarioTieneEnlace = (txt) =>
        /(https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|co|info|xyz|ru|link|shop|online)\b)/i.test(txt || "");

    // Anti-duplicados en memoria: rechaza el mismo texto repetido en 2 minutos.
    const _comentariosRecientes = new Map(); // texto normalizado → timestamp
    const comentarioEsDuplicado = (texto) => {
        const ahora = Date.now();
        for (const [k, t] of _comentariosRecientes) {
            if (ahora - t > 120000) _comentariosRecientes.delete(k);
        }
        const clave = (texto || "").toLowerCase().replace(/\s+/g, " ").trim();
        if (_comentariosRecientes.has(clave)) return true;
        _comentariosRecientes.set(clave, ahora);
        return false;
    };

    // Rate limit generoso (el colegio comparte una IP pública, igual que en auth).
    const limiterComentarios = rateLimit({
        windowMs: 10 * 60 * 1000,
        max: 40, // hasta 40 comentarios por IP cada 10 min (cabe una clase entera)
        standardHeaders: true,
        legacyHeaders: false,
        message: { ok: false, error: "Has enviado muchos comentarios seguidos. Espera unos minutos." }
    });

    app.get("/api/comentarios-sitio", (req, res) => {
        pool.query(
            `SELECT c.id, c.nombre, c.mensaje, c.creado_en
             FROM comentarios_sitio c
             ORDER BY c.creado_en DESC LIMIT 50`,
            (err, r) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, comentarios: r });
            }
        );
    });

    // POST abierto a TODOS los visitantes (sin sesión), con protecciones anti-spam.
    app.post("/api/comentarios-sitio", limiterComentarios, tiempoMinimoFormulario(3), (req, res) => {
        const { nombre, mensaje, website } = req.body || {};

        // Campo trampa (honeypot): si viene con contenido, es un robot.
        // Respondemos "ok" para no darle pistas, pero NO guardamos nada.
        if (typeof website === "string" && website.trim() !== "") {
            return res.json({ ok: true, ignorado: true });
        }

        const texto = (typeof mensaje === "string" ? mensaje : "").trim();
        let autor = (typeof nombre === "string" ? nombre : "").trim().slice(0, 40);
        if (!autor) autor = "Anónimo";

        if (texto.length < 2) {
            return res.json({ ok: false, error: "Escribe un comentario un poco más largo." });
        }
        if (texto.length > 1000) {
            return res.json({ ok: false, error: "El comentario es muy largo (máx. 1000 caracteres)." });
        }
        if (comentarioTieneEnlace(texto) || comentarioTieneEnlace(autor)) {
            return res.json({ ok: false, error: "Por seguridad, los comentarios no pueden incluir enlaces." });
        }
        if (comentarioTieneGroseria(texto) || comentarioTieneGroseria(autor)) {
            return res.json({ ok: false, error: "Tu comentario tiene palabras no permitidas. Escríbelo con respeto 🙂" });
        }
        if (comentarioEsDuplicado(texto)) {
            return res.json({ ok: false, error: "Ese comentario ya se publicó hace un momento." });
        }

        pool.query(
            `INSERT INTO comentarios_sitio (usuario_id, nombre, mensaje, creado_en)
             VALUES (NULL, ?, ?, NOW())`,
            [autor, texto],
            (err, result) => {
                if (err) return falloServidor(req, res, err);
                res.json({
                    ok: true,
                    comentario: {
                        id: result.insertId,
                        nombre: autor,
                        mensaje: texto,
                        creado_en: new Date().toISOString()
                    }
                });
            }
        );
    });

    // ── Foros ─────────────────────────────────────────────────────
    app.get("/api/foros", (req, res) => {
        pool.query(
            `SELECT f.*,
                CONCAT(u.nombre,' ',COALESCE(u.apellido,'')) AS autor_nombre,
                (SELECT COUNT(*) FROM publicaciones_foro p WHERE p.foro_id=f.id) AS total_publicaciones
         FROM foros f
         LEFT JOIN usuarios u ON f.creado_por=u.id
         WHERE f.activo=1
         ORDER BY f.creado_en DESC`,
            (err, r) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, foros: r });
            }
        );
    });

    app.post("/api/foros", verificarToken, validar({
        titulo:      reglas.texto({ min: 3, max: 150, obligatorio: true, etiqueta: "El título" }),
        descripcion: reglas.texto({ max: 2000, etiqueta: "La descripción" })
    }), (req, res) => {
        const { titulo, descripcion } = req.body;
        const creado_por = req.usuario.id;
        pool.query(
            `INSERT INTO foros (titulo, descripcion, creado_por, activo, creado_en)
         VALUES (?, ?, ?, 1, NOW())`,
            [titulo, descripcion || null, creado_por],
            (err, result) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, id: result.insertId });
            }
        );
    });

    app.get("/api/foros/:id/publicaciones", (req, res) => {
        pool.query(
            `SELECT p.*,
                CONCAT(u.nombre,' ',COALESCE(u.apellido,'')) AS autor_nombre,
                u.rol AS autor_rol,
                ac.imagen_url AS avatar_url
         FROM publicaciones_foro p
         LEFT JOIN usuarios u ON p.autor_id=u.id
         LEFT JOIN avatares_catalogo ac ON u.avatar_id=ac.id
         WHERE p.foro_id=? AND p.parent_id IS NULL
         ORDER BY p.creado_en ASC`,
            [req.params.id],
            (err, r) => {
                if (err) return falloServidor(req, res, err);
                res.json({ ok: true, publicaciones: r });
            }
        );
    });

    app.post("/api/foros/:id/publicaciones", verificarToken, validar({
        contenido: reglas.texto({ min: 2, max: 5000, obligatorio: true, etiqueta: "El mensaje" }),
        titulo:    reglas.texto({ max: 150, etiqueta: "El título" }),
        parent_id: reglas.id({ etiqueta: "La respuesta" })
    }), async (req, res) => {
        const { contenido, parent_id, titulo } = req.body;
        const autor_id = req.usuario.id;

        try {
            const [result] = await pool.promise().query(
                `INSERT INTO publicaciones_foro (foro_id, autor_id, parent_id, titulo, contenido, creado_en)
                 VALUES (?, ?, ?, ?, ?, NOW())`,
                [req.params.id, autor_id, parent_id || null, titulo || null, contenido]
            );

            // Verificar si es estudiante para dar recompensa
            const [[usuario]] = await pool.promise().query(
                "SELECT rol FROM usuarios WHERE id = ?", [autor_id]
            );

            let recompensa = null;
            if (usuario && usuario.rol === "estudiante") {
                recompensa = await otorgarPuntos(autor_id, "publicar_foro", result.insertId, "Publicacion en foro");

                // Obtener monedas actuales
                const [[perfil]] = await pool.promise().query(
                    "SELECT monedas_total FROM usuarios WHERE id = ?", [autor_id]
                );
                recompensa.monedas_total = perfil?.monedas_total || 0;
            }

            res.json({ ok: true, id: result.insertId, recompensa });
        } catch (err) {
            falloServidor(req, res, err);
        }
    });

    // ── Página raíz → index.html ──────────────────────────────────
    app.get("/", (req, res) => {
        res.sendFile(path.join(FRONTEND, "index.html"));
    });

    // ── Rutas de páginas HTML ─────────────────────────────────────
    app.get("/login.html", (req, res) => {
        res.sendFile(path.join(FRONTEND, "login.html"));
    });

    app.get("/Registro.html", (req, res) => {
        res.sendFile(path.join(FRONTEND, "Registro.html"));
    });

    app.get("/index.html", (req, res) => {
        res.sendFile(path.join(FRONTEND, "index.html"));
    });

    // ── Páginas legales ───────────────────────────────────────────
    // Se sirven con y sin ".html" para que los enlaces funcionen escriba
    // la dirección como la escriba quien la comparta.
    for (const pagina of ["privacidad", "terminos"]) {
        const enviar = (req, res) => {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.sendFile(path.join(FRONTEND, pagina + ".html"));
        };
        app.get("/" + pagina, enviar);
        app.get("/" + pagina + ".html", enviar);
    }

    // Rutas explícitas de páginas en /contenido para evitar confusiones
    app.get("/contenido/foros.html", (req, res) => {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.sendFile(path.join(FRONTEND, "contenido/foros.html"));
    });

    // Redirigir variantes en minúscula al archivo real (Linux es sensible a mayúsculas).
    // Cubre navegadores con HTML viejo cacheado.
    app.get("/contenido/sugamuxi-menu.html", (req, res) => {
        res.redirect(301, "/contenido/Sugamuxi-menu.html");
    });

    // ── PWA: manifest y service worker ────────────────────────────
    app.get("/manifest.json", (req, res) => {
        res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
        res.sendFile(path.join(FRONTEND, "manifest.json"));
    });

    app.get("/sw.js", (req, res) => {
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.setHeader("Service-Worker-Allowed", "/");
        // El service worker NO debe cachearse: si lo hace, los usuarios
        // se quedan con una versión vieja durante días.
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        res.sendFile(path.join(FRONTEND, "sw.js"));
    });

    app.get("/offline.html", (req, res) => {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.sendFile(path.join(FRONTEND, "offline.html"));
    });

    // ── SEO: robots.txt y sitemap.xml ─────────────────────────────
    app.get("/robots.txt", (req, res) => {
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.sendFile(path.join(FRONTEND, "robots.txt"));
    });

    app.get("/sitemap.xml", (req, res) => {
        res.setHeader("Content-Type", "application/xml; charset=utf-8");
        res.sendFile(path.join(FRONTEND, "sitemap.xml"));
    });

    // ── Fallback para archivos estáticos ──────────────────────────
    app.use((req, res, next) => {
        // Si es una ruta de API, pasar al 404 handler
        if (req.path.startsWith("/api/")) {
            return next();
        }

        const ext = path.extname(req.path).toLowerCase();
        // Path traversal: resolverRutaEstatica rechaza (null) cualquier ruta que
        // intente salirse de /frontend (p.ej. /..%2f..%2f.env). Sin esto, ese
        // decodeURIComponent + join permitía leer el .env y el código del servidor.
        const archivo = resolverRutaEstatica(FRONTEND, req.path);
        if (archivo === null) {
            return res.status(404).type("text/plain").send("Recurso no encontrado");
        }

        // Intentar servir el archivo real si existe (con MIME correcto)
        if (fs.existsSync(archivo) && fs.statSync(archivo).isFile()) {
            return res.sendFile(archivo, { headers: MIME_TYPES[ext] ? { "Content-Type": MIME_TYPES[ext] } : {} });
        }

        // Si la URL apunta a un recurso estático (.css, .js, imágenes, etc.)
        // y NO existe, devolver 404 — NO servir index.html (evita el bug de MIME).
        if (STATIC_EXTENSIONS.has(ext)) {
            return res.status(404).type("text/plain").send("Recurso no encontrado: " + req.path);
        }

        // Una ruta sin extensión que no existe es un enlace roto, no una ruta
        // de aplicación: este sitio son páginas HTML independientes, no una SPA
        // con navegación por JavaScript. Antes se devolvía la portada con
        // código 200, así que quien pulsaba un enlace roto aterrizaba en el
        // inicio sin entender nada, y Google indexaba la portada duplicada bajo
        // cada dirección inexistente.
        //
        // Se deja pasar al manejador de 404, que sirve la página de error con
        // el código correcto.
        next();
    });

    // ── 404 Handler ───────────────────────────────────────────────
    app.use((req, res) => {
        if (req.path.startsWith("/api/")) {
            return res.status(404).json({ ok: false, error: "Endpoint no encontrado" });
        }
        const ext = path.extname(req.path).toLowerCase();
        if (STATIC_EXTENSIONS.has(ext)) {
            return res.status(404).type("text/plain").send("Recurso no encontrado");
        }
        // Antes se devolvía index.html con código 404: quien llegaba a un
        // enlace roto veía la portada y no entendía qué había pasado, y
        // Google registraba la portada duplicada en cada URL inexistente.
        res.status(404).type("text/html").sendFile(path.join(FRONTEND, "404.html"));
    });

    // ── Manejo global de errores ──────────────────────────────────
    // El parámetro `next` es necesario aunque no se use: Express identifica
    // este middleware como error-handler por la aridad (4 args).
    // eslint-disable-next-line no-unused-vars
    app.use((err, req, res, next) => {
        const isProduction = process.env.NODE_ENV === "production";

        // Loguear en dev siempre; en prod, todo lo que termine en 5xx (incluye
        // los errores sin .status que default-ean a 500).
        const httpStatus = err.status || 500;
        if (!isProduction || httpStatus >= 500) {
            log.error(
                { err: { message: err.message, code: err.code, stack: err.stack }, method: req.method, path: req.path },
                "Request error"
            );
        }

        if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return res.status(400).json({ ok: false, error: "El archivo es demasiado grande (máximo 50MB)" });
            }
            return res.status(400).json({ ok: false, error: "No se pudo subir el archivo. Intenta de nuevo." });
        }

        res.status(err.status || 500).json({
            ok: false,
            error: isProduction ? "Error interno del servidor" : err.message
        });
    });

    // ── Iniciar servidor ──────────────────────────────────────────
    const PORT = process.env.PORT || 3000;
    const { getLocalIPs } = require("./utils/get-ip");

    const server = app.listen(PORT, "0.0.0.0", () => {
        if (!ES_WORKER_PRINCIPAL) return; // los demás workers no imprimen nada
        const ips = getLocalIPs();
        const numWorkers = process.env.CLUSTER === "true" ? os.cpus().length : 1;
        console.log("\n═══════════════════════════════════════════════════════");
        console.log("  SOY PATRIMONIO — Servidor activo");
        console.log("═══════════════════════════════════════════════════════");
        console.log(`  Local:     http://localhost:${PORT}`);
        ips.forEach(ip => {
            console.log(`  Red (${ip.name}): http://${ip.address}:${PORT}`);
        });
        console.log("───────────────────────────────────────────────────────");
        console.log(`  Workers: ${numWorkers}  ·  Pool Postgres: ${process.env.MAX_CONNECTIONS || 100} conexiones`);
        console.log("═══════════════════════════════════════════════════════\n");
    });

    // ── Keep-alive: anti "cargando" de Render + anti-pausa de Supabase ──
    // Render free apaga el servicio tras 15 min sin tráfico → la siguiente
    // visita ve la pantalla de "cargando" (~50s de arranque en frío).
    // Supabase free pausa el proyecto tras varios días sin actividad en la BD.
    // Solución: cada 14 min la app se auto-visita en /api/health (que hace un
    // SELECT 1). Eso (a) genera tráfico entrante y evita que Render duerma, y
    // (b) mantiene viva la conexión a Supabase para que no se pause.
    // Render inyecta RENDER_EXTERNAL_URL automáticamente (la URL pública del
    // servicio). En local no existe → el auto-ping queda desactivado.
    if (process.env.NODE_ENV === "production" && ES_WORKER_PRINCIPAL) {
        const urlBase = process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL;
        if (urlBase) {
            const pingUrl = urlBase.replace(/\/+$/, "") + "/api/health";
            const CADA_MS = 14 * 60 * 1000; // 14 min (< 15 min de inactividad de Render)
            const ping = async () => {
                try {
                    const r = await fetch(pingUrl, {
                        signal: AbortSignal.timeout(15000),
                        headers: { "User-Agent": "soypatri-keepalive" }
                    });
                    log.info({ status: r.status }, "keep-alive ping");
                } catch (e) {
                    log.warn({ err: e?.message || String(e) }, "keep-alive ping falló");
                }
            };
            const intervalo = setInterval(ping, CADA_MS);
            if (intervalo.unref) intervalo.unref(); // no impedir el cierre limpio
            // Primer ping a los 30s (deja que el server termine de arrancar)
            const primero = setTimeout(ping, 30 * 1000);
            if (primero.unref) primero.unref();
            console.log(`[keep-alive] auto-ping activo cada 14 min → ${pingUrl}`);
        } else {
            console.log("[keep-alive] sin RENDER_EXTERNAL_URL; auto-ping desactivado");
        }
    }

    // ── Graceful shutdown ─────────────────────────────────────────
    process.on("SIGTERM", () => {
        console.log("Cerrando servidor...");
        server.close(() => {
            pool.end(() => {
                console.log("Pool Postgres cerrado");
                process.exit(0);
            });
        });
    });

    process.on("SIGINT", () => {
        console.log("\nCerrando servidor...");
        server.close(() => {
            pool.end(() => {
                console.log("Pool Postgres cerrado");
                process.exit(0);
            });
        });
    });

    // ── Manejo de errores no capturados ───────────────────────────
    process.on("uncaughtException", (err) => {
        log.fatal({ err: { message: err.message, stack: err.stack } }, "uncaughtException");
        errorReporter.report(err, { extra: { source: "uncaughtException" } });
        // En producción, salimos con código de error para que el supervisor
        // (systemd/pm2/cluster) reinicie. En dev, dejamos vivo para debug.
        if (process.env.NODE_ENV === "production") process.exit(1);
    });

    process.on("unhandledRejection", (reason) => {
        log.error({ reason: String(reason) }, "unhandledRejection");
        errorReporter.report(reason, { extra: { source: "unhandledRejection" } });
    });

} // Fin de iniciarServidor()