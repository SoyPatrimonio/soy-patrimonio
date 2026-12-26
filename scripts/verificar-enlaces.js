#!/usr/bin/env node
// scripts/verificar-enlaces.js — Busca enlaces y recursos rotos.
//
// Por qué: un enlace roto se cuela en cuanto se renombra un archivo, y nadie
// se da cuenta hasta que alguien lo pulsa. Este script recorre todos los HTML
// del proyecto y comprueba que cada href, src y link apunte a algo que existe
// de verdad en el disco.
//
// Lo que revisa:
//   · enlaces internos entre páginas (href="/contenido/...")
//   · imágenes, hojas de estilo y scripts (src, link rel=stylesheet)
//   · anclas dentro de la misma página (href="#seccion")
//
// Lo que NO revisa: los enlaces externos (http://...), porque haría falta
// conexión y la respuesta depende de servidores ajenos.
//
// Uso:  npm run test:enlaces

"use strict";

const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
const FRONTEND = path.join(RAIZ, "frontend");

// Carpetas del disco a las que corresponde cada prefijo de URL. Es el mismo
// mapa que monta backend/server.js con express.static.
const RUTAS_PUBLICAS = {
    "/css": path.join(FRONTEND, "css"),
    "/js": path.join(FRONTEND, "js"),
    "/imagenes": path.join(FRONTEND, "imagenes"),
    "/img": path.join(FRONTEND, "imagenes"),
    "/imagenparHero": path.join(FRONTEND, "imagenparHero"),
    "/video": path.join(FRONTEND, "video"),
    "/components": path.join(FRONTEND, "components"),
    "/data": path.join(FRONTEND, "data"),
    "/contenido": path.join(FRONTEND, "contenido"),
    "/produccion-cientifica": path.join(RAIZ, "Producción Cientifica"),
    "/Producción Cientifica": path.join(RAIZ, "Producción Cientifica"),
    "/vendor/fontawesome": path.join(RAIZ, "node_modules/@fortawesome/fontawesome-free"),
};

// Rutas que las sirve Express desde código, no desde un archivo con ese nombre.
const RUTAS_DEL_SERVIDOR = new Set([
    "/", "/api", "/sw.js", "/manifest.json", "/robots.txt", "/sitemap.xml",
    "/privacidad", "/terminos", "/offline.html", "/404.html",
]);

function listarHtml(dir, acc = []) {
    for (const entrada of fs.readdirSync(dir, { withFileTypes: true })) {
        const completo = path.join(dir, entrada.name);
        if (entrada.isDirectory()) {
            if (/node_modules|\.git|dist|uploads/.test(entrada.name)) continue;
            listarHtml(completo, acc);
        } else if (/\.html?$/i.test(entrada.name)) {
            acc.push(completo);
        }
    }
    return acc;
}

/** Quita el ?v=… y el #ancla de una URL. */
function limpiarUrl(url) {
    return url.split("#")[0].split("?")[0];
}

/** Traduce una URL del sitio a una ruta de disco, o null si no se sabe. */
function aRutaDeDisco(url, archivoActual) {
    const limpia = decodeURIComponent(limpiarUrl(url));
    if (!limpia) return null;

    if (limpia.startsWith("/")) {
        for (const [prefijo, carpeta] of Object.entries(RUTAS_PUBLICAS)) {
            if (limpia === prefijo || limpia.startsWith(prefijo + "/")) {
                return path.join(carpeta, limpia.slice(prefijo.length));
            }
        }
        // Resto de rutas absolutas: cuelgan de /frontend
        return path.join(FRONTEND, limpia);
    }

    // Ruta relativa al archivo que la contiene
    return path.resolve(path.dirname(archivoActual), limpia);
}

/**
 * ¿Existe el destino? Además del archivo exacto, acepta las URLs "limpias"
 * (sin .html): el servidor sirve `<destino>.html` cuando se pide `/destino`.
 * El reintento sin distinción de mayúsculas cubre enlaces antiguos en Linux.
 */
function existeDestino(destino) {
    if (fs.existsSync(destino)) return true;
    if (!path.extname(destino)) {
        if (fs.existsSync(destino + ".html") || fs.existsSync(destino + ".htm")) return true;
        try {
            const dir = path.dirname(destino);
            const nombres = fs.readdirSync(dir).map((f) => f.toLowerCase());
            const base = path.basename(destino).toLowerCase();
            if (nombres.includes(base + ".html") || nombres.includes(base + ".htm")) return true;
        } catch { /* la carpeta no existe */ }
    }
    return false;
}

/** ¿Hay que comprobar esta URL? */
function esInterna(url) {
    if (!url) return false;
    const u = url.trim();
    if (!u || u === "#") return false;

    // Huecos de plantilla de JavaScript (`src="${avatar.url}"`): el valor
    // real se calcula en el navegador, aquí no hay nada que comprobar.
    if (u.includes("${") || u.includes("<%")) return false;

    // Marcadores de ejemplo dentro de la documentación del propio HTML.
    if (/^\.{2,}$/.test(u)) return false;

    return !/^(https?:|mailto:|tel:|data:|javascript:|blob:|\/\/)/i.test(u);
}

/**
 * Quita los comentarios HTML antes de buscar enlaces.
 * Dentro de un comentario hay ejemplos y código desactivado: avisar de esos
 * enlaces solo genera ruido y acaba haciendo que nadie mire el informe.
 */
function sinComentarios(html) {
    return html.replace(/<!--[\s\S]*?-->/g, "");
}

const rotos = [];
const anclasRotas = [];
let revisados = 0;

const archivos = [
    ...listarHtml(FRONTEND),
    ...listarHtml(path.join(RAIZ, "frontend/contenido")).filter(() => false), // ya incluidos
];

for (const archivo of archivos) {
    const htmlCompleto = fs.readFileSync(archivo, "utf8");
    const html = sinComentarios(htmlCompleto);
    const relativo = path.relative(RAIZ, archivo);

    // Todos los ids de esta página, para validar las anclas.
    const ids = new Set(
        [...html.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1])
    );
    [...html.matchAll(/\sname=["']([^"']+)["']/g)].forEach((m) => ids.add(m[1]));

    const atributos = [...html.matchAll(/\s(?:href|src)=["']([^"']+)["']/gi)];

    for (const [, url] of atributos) {
        // ── Anclas dentro de la propia página ──────────────────
        if (url.startsWith("#")) {
            const ancla = decodeURIComponent(url.slice(1));
            if (ancla && !ids.has(ancla)) {
                anclasRotas.push({ archivo: relativo, url });
            }
            continue;
        }

        if (!esInterna(url)) continue;

        const limpia = limpiarUrl(url);
        if (RUTAS_DEL_SERVIDOR.has(limpia)) { revisados++; continue; }

        const destino = aRutaDeDisco(url, archivo);
        if (!destino) continue;

        revisados++;
        if (!existeDestino(destino)) {
            rotos.push({ archivo: relativo, url, buscado: path.relative(RAIZ, destino) });
        }
    }
}

// ── Informe ──────────────────────────────────────────────────
console.log(`\n🔗 Enlaces y recursos internos revisados: ${revisados}\n`);

if (rotos.length === 0 && anclasRotas.length === 0) {
    console.log("✅ No hay enlaces rotos.\n");
    process.exit(0);
}

if (rotos.length) {
    console.error(`❌ ${rotos.length} enlace(s) roto(s):\n`);
    for (const r of rotos) {
        console.error(`   ${r.archivo}`);
        console.error(`      enlaza a:  ${r.url}`);
        console.error(`      no existe: ${r.buscado}\n`);
    }
}

if (anclasRotas.length) {
    console.error(`⚠ ${anclasRotas.length} ancla(s) que no apuntan a ninguna sección:\n`);
    for (const a of anclasRotas) {
        console.error(`   ${a.archivo} → ${a.url}`);
    }
    console.error("");
}

process.exit(rotos.length ? 1 : 0);
