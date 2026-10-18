// backend/storage.js — Cliente y helpers de Supabase Storage
//
// Por qué este módulo:
// Render en plan free tiene disco efímero: cualquier archivo subido por
// los estudiantes se borra cuando el servicio reinicia. Para que los
// trabajos sobrevivan, se suben a Supabase Storage (bucket "trabajos",
// público de solo lectura) y en la columna `archivo_url` se guarda la
// URL pública directa de Supabase.

const path = require("path");
const { createClient } = require("@supabase/supabase-js");

const SUPABASE_URL = process.env.SUPABASE_URL || "";
// La key puede ser anon o service_role. Anon basta porque hay RLS policy
// que permite INSERT/SELECT solo al bucket 'trabajos' y el gate de auth
// real (JWT + rol estudiante) está en Express antes de llegar acá.
const SUPABASE_KEY =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    "";
const BUCKET_TRABAJOS = process.env.SUPABASE_BUCKET_TRABAJOS || "trabajos";
const BUCKET_AVATARES = process.env.SUPABASE_BUCKET_AVATARES || "avatares";

let client = null;
function getClient() {
    if (client) return client;
    if (!SUPABASE_URL || !SUPABASE_KEY) {
        throw new Error(
            "Supabase Storage no está configurado. " +
            "Define SUPABASE_URL y SUPABASE_ANON_KEY (o SUPABASE_SERVICE_ROLE_KEY) en las variables de entorno."
        );
    }
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false }
    });
    return client;
}

function isConfigured() {
    return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

// ─────────────────────────────────────────────────────────────
// Tipo de contenido canónico según la extensión
// ─────────────────────────────────────────────────────────────
// Por qué hace falta: los buckets de Supabase tienen una lista cerrada de
// tipos permitidos (ver sql/02a-storage-limites.sql), y el tipo que declara
// el navegador no es fiable. Windows manda los .zip como
// "application/x-zip-compressed" y algunos navegadores mandan
// "application/octet-stream" para cualquier cosa: Supabase los rechazaría
// aunque el archivo sea correcto.
//
// Aquí se traduce la extensión —que ya validó middleware/subidas.js
// comprobando los bytes reales del archivo— al tipo estándar.

const TIPOS_POR_EXTENSION = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".avif": "image/avif",
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".zip": "application/zip",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
};

/**
 * Devuelve el tipo estándar del archivo. Se prefiere el deducido de la
 * extensión; el que manda el navegador solo se usa si la extensión no está
 * en la tabla.
 * @param {string} originalname
 * @param {string} [mimetype]
 * @returns {string}
 */
function tipoCanonico(originalname, mimetype) {
    const ext = path.extname(originalname || "").toLowerCase();
    return TIPOS_POR_EXTENSION[ext] || mimetype || "application/octet-stream";
}

// Sube un buffer al bucket "trabajos" y devuelve la URL pública.
// `originalname` se usa solo para conservar la extensión.
async function subirTrabajo(buffer, originalname, mimetype) {
    const ext = path.extname(originalname || "").toLowerCase();
    const filename = Date.now() + "-" + Math.round(Math.random() * 1e9) + ext;

    const sb = getClient();
    const { error } = await sb.storage
        .from(BUCKET_TRABAJOS)
        .upload(filename, buffer, {
            contentType: tipoCanonico(originalname, mimetype),
            upsert: false,
            cacheControl: "public, max-age=31536000, immutable"
        });
    if (error) throw new Error("Supabase Storage: " + error.message);

    const { data } = sb.storage.from(BUCKET_TRABAJOS).getPublicUrl(filename);
    return { url: data.publicUrl, filename };
}

// Crea el bucket si no existe. Idempotente: si ya existe (error "already exists" o
// "duplicate"), continúa sin fallar. Requiere SUPABASE_SERVICE_ROLE_KEY para tener
// permiso de createBucket; con anon key fallará silenciosamente y dependerá de que
// el bucket ya esté creado a mano en Supabase.
async function asegurarBucket(nombreBucket) {
    try {
        const sb = getClient();
        const { error } = await sb.storage.createBucket(nombreBucket, {
            public: true,
            fileSizeLimit: 5 * 1024 * 1024
        });
        if (error && !/already exists|duplicate|exists/i.test(error.message || "")) {
            // No es el error de "ya existe": probablemente falta service_role key.
            // Lo ignoramos y dejamos que la subida falle con un error más claro.
        }
    } catch (_) { /* silencioso */ }
}

// Sube un buffer al bucket "avatares" y devuelve la URL pública.
// El nombre lógico se sanitiza (sin tildes, sólo a-z0-9-) para que Supabase
// no rechace la key del archivo.
async function subirAvatar(buffer, originalname, mimetype, nombreLogico) {
    const ext = path.extname(originalname || "").toLowerCase();
    const slug = (nombreLogico || "avatar")
        .normalize("NFD").replace(/[̀-ͯ]/g, "")
        .replace(/[^a-zA-Z0-9-]+/g, "-")
        .toLowerCase()
        .substring(0, 30) || "avatar";
    const filename = Date.now() + "-" + slug + ext;

    const sb = getClient();

    let { error } = await sb.storage
        .from(BUCKET_AVATARES)
        .upload(filename, buffer, {
            contentType: tipoCanonico(originalname, mimetype),
            upsert: false,
            cacheControl: "public, max-age=31536000, immutable"
        });

    // Si el bucket no existe, intentar crearlo y reintentar una vez.
    if (error && /bucket.*not.*found|not found/i.test(error.message || "")) {
        await asegurarBucket(BUCKET_AVATARES);
        const reintento = await sb.storage
            .from(BUCKET_AVATARES)
            .upload(filename, buffer, {
                contentType: tipoCanonico(originalname, mimetype),
                upsert: false,
                cacheControl: "public, max-age=31536000, immutable"
            });
        error = reintento.error;
    }

    if (error) throw new Error(traducirErrorSupabase(error.message, BUCKET_AVATARES));

    const { data } = sb.storage.from(BUCKET_AVATARES).getPublicUrl(filename);
    return { url: data.publicUrl, filename };
}

// Traduce errores tipicos de Supabase Storage a mensajes accionables en
// espanol. La causa real suele ser de configuracion (bucket inexistente,
// permisos, key incorrecta), no del codigo, asi que conviene que el
// mensaje diga que tocar en lugar de soltar jerga.
function traducirErrorSupabase(msg, bucket) {
    const m = String(msg || "").toLowerCase();
    if (/bucket.*not.*found|not.*found.*bucket/.test(m)) {
        return `El bucket "${bucket}" no existe en Supabase Storage. Entra al panel de Supabase, abre Storage y crea un bucket llamado "${bucket}" marcado como publico. (Alternativa: configurar SUPABASE_SERVICE_ROLE_KEY en Render para que el servidor lo cree solo.)`;
    }
    if (/row-level security|rls|policy|not.*authorized|permission/.test(m)) {
        return `Permiso denegado al subir al bucket "${bucket}". Falta configurar SUPABASE_SERVICE_ROLE_KEY en Render, o anadir una policy en Supabase Storage que permita INSERT al bucket.`;
    }
    if (/invalid.*jwt|jwt.*invalid|invalid.*api.*key|invalid.*token/.test(m)) {
        return `La clave de Supabase esta mal configurada en Render. Revisa SUPABASE_ANON_KEY o SUPABASE_SERVICE_ROLE_KEY.`;
    }
    if (/payload too large|file size|too large/.test(m)) {
        return `La imagen es demasiado grande. El maximo permitido es 5 MB.`;
    }
    if (/duplicate|already exists/.test(m)) {
        return `Ya existe un archivo con ese nombre. Reintenta en unos segundos.`;
    }
    return "Supabase Storage: " + msg;
}

module.exports = {
    isConfigured,
    subirTrabajo,
    subirAvatar,
    BUCKET_TRABAJOS,
    BUCKET_AVATARES
};
