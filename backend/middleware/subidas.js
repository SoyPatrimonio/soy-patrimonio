// @ts-check
// backend/middleware/subidas.js — Control de los archivos que suben los usuarios
//
// Qué problema resuelve:
// Hasta ahora, para decidir si un archivo era aceptable solo se miraba su
// extensión. Eso es lo mismo que fiarse del nombre: cualquiera puede llamar
// `virus.exe` a `foto.jpg` y al revés. Lo que de verdad dice qué es un
// archivo son sus primeros bytes (su "firma" o número mágico).
//
// Aquí se comprueban tres cosas, y las tres tienen que cuadrar:
//   1. la extensión del nombre,
//   2. el tipo que declara el navegador (que el cliente puede mentir),
//   3. los bytes reales del archivo (que no se pueden falsificar tan fácil).
//
// También se limpia el nombre original antes de usarlo para nada, porque
// nombres como `../../etc/passwd` o `foto.jpg\0.php` son ataques clásicos.

"use strict";

const path = require("path");

// ─────────────────────────────────────────────────────────────
// Firmas de archivo (los primeros bytes de cada formato)
// ─────────────────────────────────────────────────────────────
// `desplazamiento` indica a partir de qué byte empieza la firma: los
// contenedores tipo MP4 llevan 4 bytes de tamaño antes del identificador.

const FIRMAS = [
    { ext: [".jpg", ".jpeg"], bytes: [0xff, 0xd8, 0xff] },
    { ext: [".png"],  bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
    { ext: [".gif"],  bytes: [0x47, 0x49, 0x46, 0x38] },                     // GIF8
    { ext: [".pdf"],  bytes: [0x25, 0x50, 0x44, 0x46] },                     // %PDF
    { ext: [".webp"], bytes: [0x52, 0x49, 0x46, 0x46] },                     // RIFF
    { ext: [".mp3"],  bytes: [0x49, 0x44, 0x33] },                           // ID3
    { ext: [".mp3"],  bytes: [0xff, 0xfb] },                                 // MPEG sin ID3
    { ext: [".ogg"],  bytes: [0x4f, 0x67, 0x67, 0x53] },                     // OggS
    { ext: [".webm"], bytes: [0x1a, 0x45, 0xdf, 0xa3] },                     // Matroska
    { ext: [".mp4"],  bytes: [0x66, 0x74, 0x79, 0x70], desplazamiento: 4 },  // ftyp
    { ext: [".avif"], bytes: [0x66, 0x74, 0x79, 0x70], desplazamiento: 4 },
    // Los formatos de Office y los .zip son todos ZIP por dentro.
    { ext: [".zip", ".docx", ".pptx", ".xlsx"], bytes: [0x50, 0x4b, 0x03, 0x04] },
    { ext: [".zip", ".docx", ".pptx", ".xlsx"], bytes: [0x50, 0x4b, 0x05, 0x06] },
    // Los .doc y .ppt antiguos usan el formato compuesto de Microsoft.
    { ext: [".doc", ".ppt"], bytes: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] },
];

// Tipos MIME aceptados por extensión. Si el navegador declara otro, se
// rechaza: no es prueba definitiva, pero descarta los errores evidentes.
const MIME_POR_EXT = {
    ".jpg":  ["image/jpeg"],
    ".jpeg": ["image/jpeg"],
    ".png":  ["image/png"],
    ".gif":  ["image/gif"],
    ".webp": ["image/webp"],
    ".avif": ["image/avif"],
    ".pdf":  ["application/pdf"],
    ".mp4":  ["video/mp4"],
    ".webm": ["video/webm", "audio/webm"],
    ".mp3":  ["audio/mpeg", "audio/mp3"],
    ".ogg":  ["audio/ogg", "video/ogg", "application/ogg"],
    ".zip":  ["application/zip", "application/x-zip-compressed", "application/octet-stream"],
    ".doc":  ["application/msword"],
    ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    ".ppt":  ["application/vnd.ms-powerpoint"],
    ".pptx": ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
};

/**
 * Limpia el nombre que mandó el navegador antes de usarlo para nada.
 *
 * Quita rutas (`../`, `C:\`), bytes nulos y cualquier carácter raro, y
 * recorta la longitud. El nombre resultante solo se usa para conservar la
 * extensión: el archivo se guarda con un nombre generado por el servidor.
 *
 * @param {string} nombre
 * @returns {string}
 */
function limpiarNombreArchivo(nombre) {
    const base = path.basename(String(nombre || "archivo"))
        .split("\u0000").join("")
        .replace(/[/\\]/g, "")
        .replace(/[^\w.\-áéíóúÁÉÍÓÚñÑ ]/g, "_")
        .replace(/_{2,}/g, "_")
        .slice(0, 120);
    return base || "archivo";
}

/**
 * Extensión en minúsculas, o "" si no tiene.
 * @param {string} nombre
 */
function extensionDe(nombre) {
    return path.extname(limpiarNombreArchivo(nombre)).toLowerCase();
}

/**
 * ¿Los primeros bytes del archivo se corresponden con su extensión?
 *
 * @param {Buffer} buffer contenido del archivo
 * @param {string} ext    extensión con punto, en minúsculas
 * @returns {boolean} true si coinciden o si no hay firma conocida para esa
 *                    extensión (no se bloquea lo que no se sabe comprobar)
 */
function firmaCoincide(buffer, ext) {
    const candidatas = FIRMAS.filter((f) => f.ext.includes(ext));
    if (candidatas.length === 0) return true;
    if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;

    return candidatas.some((f) => {
        const desde = f.desplazamiento || 0;
        if (buffer.length < desde + f.bytes.length) return false;
        return f.bytes.every((b, i) => buffer[desde + i] === b);
    });
}

/**
 * Crea el `fileFilter` de multer para una lista de extensiones.
 *
 * Se ejecuta ANTES de leer el archivo, así que aquí solo se pueden mirar el
 * nombre y el tipo declarado. La comprobación de los bytes reales va después,
 * en `verificarContenido`.
 *
 * @param {string[]} extensiones p.ej. [".jpg", ".png"]
 * @param {string} [mensaje]
 * @returns {import("multer").Options["fileFilter"]}
 */
function filtroPorExtension(extensiones, mensaje = "Tipo de archivo no permitido") {
    const permitidas = extensiones.map((e) => e.toLowerCase());

    return (req, file, cb) => {
        const ext = extensionDe(file.originalname);

        if (!permitidas.includes(ext)) {
            return cb(new Error(mensaje), false);
        }

        // El tipo declarado tiene que ser coherente con la extensión.
        const esperados = MIME_POR_EXT[ext];
        if (esperados && file.mimetype && !esperados.includes(file.mimetype.toLowerCase())) {
            return cb(new Error("El archivo no coincide con su extensión."), false);
        }

        cb(null, true);
    };
}

/**
 * Middleware que comprueba los bytes reales del archivo ya subido.
 * Va DESPUÉS de multer (solo funciona con `memoryStorage`, que es lo que
 * usan las rutas de trabajos y avatares).
 *
 * @returns {import("express").RequestHandler}
 */
function verificarContenido() {
    return (req, res, next) => {
        const archivos = req.file ? [req.file] : (Array.isArray(req.files) ? req.files : []);

        for (const archivo of archivos) {
            if (!archivo?.buffer) continue; // guardado en disco: no se puede mirar aquí

            const ext = extensionDe(archivo.originalname);
            if (!firmaCoincide(archivo.buffer, ext)) {
                return res.status(400).json({
                    ok: false,
                    error: "El archivo parece estar dañado o no es realmente un " +
                           ext.replace(".", "").toUpperCase() + ". Prueba a subirlo de nuevo."
                });
            }

            // El nombre se normaliza aquí para que todo lo que venga después
            // (Supabase Storage, la BD) trabaje ya con la versión limpia.
            archivo.originalname = limpiarNombreArchivo(archivo.originalname);
        }

        next();
    };
}

/**
 * Límites de multer compartidos. Además del tamaño del archivo se acotan el
 * número de ficheros y de campos: sin eso, un formulario con 10.000 campos
 * mantiene al servidor ocupado un buen rato con una sola petición.
 *
 * @param {number} megas tamaño máximo por archivo
 */
function limites(megas) {
    return {
        fileSize: megas * 1024 * 1024,
        files: 1,        // una subida por petición
        fields: 20,      // campos de texto del formulario
        fieldNameSize: 100,
        fieldSize: 100 * 1024,
        parts: 25,
    };
}

module.exports = {
    limpiarNombreArchivo,
    extensionDe,
    firmaCoincide,
    filtroPorExtension,
    verificarContenido,
    limites,
};
