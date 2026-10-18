#!/usr/bin/env node
// scripts/buscar-secretos.js — Detector de claves/API keys filtradas.
//
// Por qué: basta un `git commit` distraído para publicar una clave en GitHub.
// Este script revisa los archivos que Git rastrea (y, con --historial, todos
// los commits pasados) buscando patrones de secretos conocidos.
//
// Uso:
//   npm run secretos              → revisa los archivos actuales
//   npm run secretos -- --staged  → revisa solo lo que está por commitear
//   npm run secretos -- --historial → revisa TODO el historial de Git
//
// Sale con código 1 si encuentra algo, para que falle el commit o el CI.

"use strict";

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const args = new Set(process.argv.slice(2));
const SOLO_STAGED = args.has("--staged");
const CON_HISTORIAL = args.has("--historial");

// ── Patrones de secretos ─────────────────────────────────────
// Cada patrón describe una familia de claves. `nombre` sale en el informe.
const PATRONES = [
    { nombre: "JWT / clave Supabase (eyJ...)",      re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
    { nombre: "Supabase service_role / anon key",   re: /\bsb(p|_secret|publishable)_[A-Za-z0-9_-]{20,}/g },
    { nombre: "Clave de Groq (gsk_...)",            re: /\bgsk_[A-Za-z0-9]{30,}/g },
    { nombre: "Clave de OpenAI (sk-...)",           re: /\bsk-[A-Za-z0-9]{32,}/g },
    { nombre: "Clave de Google (AIza...)",          re: /\bAIza[A-Za-z0-9_-]{30,}/g },
    { nombre: "AWS Access Key",                     re: /\b(AKIA|ASIA)[A-Z0-9]{16}\b/g },
    { nombre: "Token de GitHub",                    re: /\bgh[pousr]_[A-Za-z0-9]{30,}/g },
    { nombre: "Clave privada (PEM)",                re: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g },
    { nombre: "Contraseña en cadena de conexión",   re: /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?):\/\/[^\s:@/]+:[^\s@/]{6,}@/g },
    { nombre: "Contraseña escrita a mano",          re: /\b(?:password|contrase(?:n|ñ)a|passwd|pwd|secret|api[_-]?key)\s*[:=]\s*["'][^"'\s$<>{}]{12,}["']/gi },
];

// Archivos/carpetas que nunca se revisan (ruido o binarios).
const IGNORAR_RUTA = [
    /^node_modules\//, /^dist\//, /^coverage\//,
    /package-lock\.json$/, /^\.git\//,
    /^scripts\/buscar-secretos\.js$/,   // este mismo archivo (contiene los patrones)
    /\.(png|jpe?g|webp|avif|gif|ico|svg|mp4|webm|woff2?|ttf|eot|pdf|docx?|xlsx?|zip)$/i,
];

// Valores de ejemplo que NO son secretos reales.
const FALSOS_POSITIVOS = [
    /tu[-_]?(clave|api|anon|key|password|token|project)/i,
    /cambia[-_]?esto/i,
    /ejemplo|example|placeholder|dummy|fake|xxxx|<[^>]+>/i,
    /dev_only_secret|dev_only_refresh/,
    /\.{3,}/,  // literales truncados tipo "eyJ..."
];

function esFalsoPositivo(texto) {
    return FALSOS_POSITIVOS.some((re) => re.test(texto));
}

function ignorar(ruta) {
    const normal = ruta.split(path.sep).join("/");
    return IGNORAR_RUTA.some((re) => re.test(normal));
}

function git(cmd) {
    return execSync(cmd, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

// ── Revisión de archivos ─────────────────────────────────────
function revisarArchivos() {
    const cmd = SOLO_STAGED
        ? "git diff --cached --name-only --diff-filter=ACMR"
        : "git ls-files";
    const rutas = git(cmd).split("\n").map((s) => s.trim()).filter(Boolean).filter((r) => !ignorar(r));

    const hallazgos = [];
    for (const ruta of rutas) {
        const abs = path.resolve(ruta);
        let contenido;
        try {
            if (!fs.existsSync(abs) || fs.statSync(abs).size > 5 * 1024 * 1024) continue;
            contenido = fs.readFileSync(abs, "utf8");
        } catch { continue; }
        if (contenido.includes("\u0000")) continue; // binario

        const lineas = contenido.split("\n");
        lineas.forEach((linea, i) => {
            for (const { nombre, re } of PATRONES) {
                re.lastIndex = 0;
                const m = re.exec(linea);
                if (m && !esFalsoPositivo(linea)) {
                    hallazgos.push({ ruta, linea: i + 1, nombre, muestra: recortar(m[0]) });
                }
            }
        });
    }
    return hallazgos;
}

// ── Revisión del historial completo ──────────────────────────
function revisarHistorial() {
    const hallazgos = [];
    let diff;
    try {
        diff = git("git log --all -p --no-color --diff-filter=AM");
    } catch {
        console.warn("No se pudo leer el historial de Git (¿repo muy grande?).");
        return hallazgos;
    }
    let commit = "(desconocido)";
    let archivo = "(desconocido)";
    for (const linea of diff.split("\n")) {
        if (linea.startsWith("commit ")) { commit = linea.slice(7, 14); continue; }
        if (linea.startsWith("+++ b/")) { archivo = linea.slice(6); continue; }
        if (!linea.startsWith("+") || linea.startsWith("+++")) continue;
        if (ignorar(archivo)) continue;
        for (const { nombre, re } of PATRONES) {
            re.lastIndex = 0;
            const m = re.exec(linea);
            if (m && !esFalsoPositivo(linea)) {
                hallazgos.push({ ruta: `${archivo} (commit ${commit})`, linea: "—", nombre, muestra: recortar(m[0]) });
            }
        }
    }
    return hallazgos;
}

function recortar(s) {
    return s.length > 24 ? s.slice(0, 12) + "…" + s.slice(-6) : s;
}

// ── Informe ──────────────────────────────────────────────────
function main() {
    const ambito = CON_HISTORIAL ? "historial de Git" : SOLO_STAGED ? "cambios preparados (staged)" : "archivos rastreados";
    console.log(`\n🔎 Buscando claves filtradas en: ${ambito}\n`);

    const hallazgos = CON_HISTORIAL ? revisarHistorial() : revisarArchivos();

    if (hallazgos.length === 0) {
        console.log("✅ No se encontraron claves ni contraseñas.\n");
        process.exit(0);
    }

    console.error(`❌ Se encontraron ${hallazgos.length} posible(s) secreto(s):\n`);
    const vistos = new Set();
    for (const h of hallazgos) {
        const clave = `${h.ruta}:${h.linea}:${h.muestra}`;
        if (vistos.has(clave)) continue;
        vistos.add(clave);
        console.error(`   ${h.ruta}:${h.linea}`);
        console.error(`      tipo:    ${h.nombre}`);
        console.error(`      valor:   ${h.muestra}\n`);
    }
    console.error("Qué hacer:");
    console.error("  1. Quita la clave del archivo y ponla en una variable de entorno.");
    console.error("  2. Revoca/regenera esa clave en el panel del servicio (ya está comprometida).");
    console.error("  3. Vuelve a configurarla en Render → Environment.\n");
    process.exit(1);
}

main();
