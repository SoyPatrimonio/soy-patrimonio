// backend/crypto.js — Cifrado de datos sensibles en reposo (AES-256-GCM)
//
// Por qué existe:
// En esta app el teléfono del estudiante es, a la vez, su contraseña. Guardarlo
// en claro en la columna `usuarios.telefono` significa que cualquiera que llegue
// a ver la base de datos (una copia de seguridad perdida, una policy de Supabase
// mal puesta, un volcado accidental) se lleva las credenciales de todo el curso.
//
// Este módulo cifra ese dato antes de escribirlo y lo descifra al leerlo, de
// forma que en la base de datos solo queda texto ilegible.
//
// Formato del valor cifrado:   enc:v1:<iv>:<tag>:<datos>   (todo en base64url)
//
// Compatibilidad hacia atrás:
// `descifrar()` devuelve tal cual cualquier valor que NO empiece por "enc:v1:".
// Así los registros antiguos (guardados en claro) siguen funcionando mientras
// no se migren con `npm run cifrar-telefonos`.

"use strict";

const crypto = require("crypto");

const PREFIJO = "enc:v1:";
const ALGORITMO = "aes-256-gcm";
const LARGO_IV = 12;   // 96 bits — el tamaño recomendado para GCM
const LARGO_TAG = 16;  // 128 bits

const isProd = process.env.NODE_ENV === "production";

/**
 * Deriva la clave de 32 bytes desde DATA_ENCRYPTION_KEY.
 * Acepta 64 caracteres hex (lo que genera `randomBytes(32).toString("hex")`)
 * o, si no es hex, cualquier texto largo del que se saca un SHA-256.
 * @returns {Buffer|null} null si no hay clave configurada
 */
function obtenerClave() {
    const bruta = (process.env.DATA_ENCRYPTION_KEY || "").trim();
    if (!bruta) return null;

    if (/^[0-9a-fA-F]{64}$/.test(bruta)) {
        return Buffer.from(bruta, "hex");
    }
    if (bruta.length < 16) {
        throw new Error(
            "DATA_ENCRYPTION_KEY es demasiado corta. Genera una con:\n" +
            '  node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
        );
    }
    return crypto.createHash("sha256").update(bruta, "utf8").digest();
}

let claveCache;
let avisoMostrado = false;

function clave() {
    if (claveCache === undefined) claveCache = obtenerClave();
    if (!claveCache && !avisoMostrado) {
        avisoMostrado = true;
        const msg =
            "[crypto] DATA_ENCRYPTION_KEY no está definida: los datos sensibles " +
            "(teléfonos) se guardarán SIN cifrar.";
        if (isProd) console.error("⚠ " + msg + " Defínela en Render → Environment.");
        else console.warn("⚠ " + msg);
    }
    return claveCache;
}

/** ¿Hay clave de cifrado configurada? */
function cifradoActivo() {
    return Boolean(clave());
}

/** ¿Este valor ya está cifrado por nosotros? */
function estaCifrado(valor) {
    return typeof valor === "string" && valor.startsWith(PREFIJO);
}

/**
 * Cifra un texto. Si no hay clave configurada, lo devuelve sin tocar
 * (la app sigue funcionando; solo pierde esta capa de protección).
 * @param {string|null|undefined} texto
 * @returns {string|null|undefined}
 */
function cifrar(texto) {
    if (texto === null || texto === undefined || texto === "") return texto;
    const k = clave();
    if (!k) return texto;
    if (estaCifrado(texto)) return texto; // no cifrar dos veces

    const iv = crypto.randomBytes(LARGO_IV);
    const cipher = crypto.createCipheriv(ALGORITMO, k, iv);
    const datos = Buffer.concat([cipher.update(String(texto), "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();

    return PREFIJO +
        iv.toString("base64url") + ":" +
        tag.toString("base64url") + ":" +
        datos.toString("base64url");
}

/**
 * Descifra un valor producido por `cifrar()`. Cualquier otra cosa se devuelve
 * sin cambios (registros antiguos guardados en claro).
 * @param {string|null|undefined} valor
 * @returns {string|null|undefined}
 */
function descifrar(valor) {
    if (!estaCifrado(valor)) return valor;
    const k = clave();
    if (!k) return null; // está cifrado pero no tenemos con qué abrirlo

    try {
        const partes = valor.slice(PREFIJO.length).split(":");
        if (partes.length !== 3) return null;
        const iv = Buffer.from(partes[0], "base64url");
        const tag = Buffer.from(partes[1], "base64url");
        const datos = Buffer.from(partes[2], "base64url");
        if (iv.length !== LARGO_IV || tag.length !== LARGO_TAG) return null;

        const decipher = crypto.createDecipheriv(ALGORITMO, k, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(datos), decipher.final()]).toString("utf8");
    } catch {
        // Clave equivocada o dato manipulado: no reventar la petición entera.
        return null;
    }
}

/**
 * Deja visible solo el final del teléfono: "3001234567" → "••••••4567".
 * Útil para listados donde no hace falta el número completo.
 * @param {string|null|undefined} telefono
 * @param {number} visibles
 */
function enmascararTelefono(telefono, visibles = 4) {
    const t = descifrar(telefono);
    if (!t) return "";
    const s = String(t);
    if (s.length <= visibles) return "•".repeat(s.length);
    return "•".repeat(s.length - visibles) + s.slice(-visibles);
}

/**
 * Descifra el campo `campo` en cada fila de un resultado de la BD.
 * Muta y devuelve el mismo array (más barato que copiarlo).
 * @template {Record<string, any>} T
 * @param {T[]} filas
 * @param {string} campo
 * @returns {T[]}
 */
function descifrarFilas(filas, campo = "telefono") {
    if (!Array.isArray(filas)) return filas;
    for (const fila of filas) {
        if (fila && typeof fila === "object" && campo in fila) {
            fila[campo] = descifrar(fila[campo]);
        }
    }
    return filas;
}

module.exports = {
    cifrar,
    descifrar,
    estaCifrado,
    cifradoActivo,
    enmascararTelefono,
    descifrarFilas,
};
