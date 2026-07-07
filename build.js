#!/usr/bin/env node
/**
 * build.js — Pipeline de minificación con esbuild
 *
 *  Lee todos los .css de /css y los .js de /js, los minifica y escribe los
 *  resultados en /dist/css y /dist/js manteniendo el mismo nombre de archivo.
 *  No bundle-a (no concatena) — solo minifica para preservar referencias y
 *  permitir caché por archivo.
 *
 *  Uso:
 *    node build.js              → build de una sola vez
 *    node build.js --watch      → rebuild automático al editar
 *    node build.js --report     → imprime tabla con tamaños original vs minificado
 *
 *  Output: dist/css/*.css y dist/js/*.js (mismos nombres, ya minificados)
 */

const path = require("path");
const fs = require("fs");
const esbuild = require("esbuild");

const ROOT = __dirname;
// Los fuentes del frontend viven en /frontend; el output minificado sigue en
// /dist (que el servidor lee y sirve como /css y /js en producción).
const SRC_CSS = path.join(ROOT, "frontend", "css");
const SRC_JS  = path.join(ROOT, "frontend", "js");
const OUT_DIR = path.join(ROOT, "dist");
const OUT_CSS = path.join(OUT_DIR, "css");
const OUT_JS  = path.join(OUT_DIR, "js");

const flags = new Set(process.argv.slice(2));
const WATCH  = flags.has("--watch") || flags.has("-w");
const REPORT = flags.has("--report") || flags.has("-r");

function listFiles(dir, ext) {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter(f => f.endsWith(ext)).map(f => path.join(dir, f));
}

function fmtKB(bytes) {
    return (bytes / 1024).toFixed(1) + " KB";
}

async function buildOnce() {
    fs.mkdirSync(OUT_CSS, { recursive: true });
    fs.mkdirSync(OUT_JS,  { recursive: true });

    const cssFiles = listFiles(SRC_CSS, ".css");
    const jsFiles  = listFiles(SRC_JS,  ".js");

    if (cssFiles.length + jsFiles.length === 0) {
        console.warn("[build] No se encontraron archivos en /css ni /js");
        return;
    }

    const cssResult = await esbuild.build({
        entryPoints: cssFiles,
        outdir: OUT_CSS,
        bundle: false,
        minify: true,
        loader: { ".css": "css" },
        write: true,
        legalComments: "none",
        logLevel: "warning"
    });

    const jsResult = await esbuild.build({
        entryPoints: jsFiles,
        outdir: OUT_JS,
        bundle: false,
        minify: true,
        target: ["es2018"],
        write: true,
        legalComments: "none",
        logLevel: "warning"
    });

    if (REPORT) {
        printReport(cssFiles, OUT_CSS, "CSS");
        printReport(jsFiles,  OUT_JS,  "JS");
    } else {
        const total = cssFiles.length + jsFiles.length;
        console.log(`[build] ✓ ${total} archivo(s) minificado(s) → dist/`);
    }

    return { cssResult, jsResult };
}

function printReport(srcFiles, outDir, label) {
    let totalIn = 0, totalOut = 0;
    console.log(`\n── ${label} ────────────────────────────────────────────`);
    console.log("  Original   →  Minificado     Δ      Archivo");
    console.log("  ─────────────────────────────────────────────");

    for (const src of srcFiles.sort()) {
        const name = path.basename(src);
        const out  = path.join(outDir, name);
        if (!fs.existsSync(out)) continue;
        const inSize  = fs.statSync(src).size;
        const outSize = fs.statSync(out).size;
        totalIn  += inSize;
        totalOut += outSize;
        const reduc = inSize > 0 ? Math.round((1 - outSize / inSize) * 100) : 0;
        console.log(
            `  ${fmtKB(inSize).padStart(8)}  →  ${fmtKB(outSize).padStart(10)}  ${("-" + reduc + "%").padStart(5)}   ${name}`
        );
    }
    const reducTotal = totalIn > 0 ? Math.round((1 - totalOut / totalIn) * 100) : 0;
    console.log("  ─────────────────────────────────────────────");
    console.log(
        `  ${fmtKB(totalIn).padStart(8)}  →  ${fmtKB(totalOut).padStart(10)}  ${("-" + reducTotal + "%").padStart(5)}   TOTAL ${label}`
    );
}

async function watch() {
    console.log("[build] modo watch activo. Ctrl+C para salir.");
    await buildOnce();
    fs.watch(SRC_CSS, async (event, name) => {
        if (!name || !name.endsWith(".css")) return;
        try { await buildOnce(); console.log(`[build] CSS rebuild (${name})`); }
        catch (e) { console.error("[build] error:", e.message); }
    });
    fs.watch(SRC_JS, async (event, name) => {
        if (!name || !name.endsWith(".js")) return;
        try { await buildOnce(); console.log(`[build] JS rebuild (${name})`); }
        catch (e) { console.error("[build] error:", e.message); }
    });
}

(async () => {
    try {
        if (WATCH) await watch();
        else await buildOnce();
    } catch (err) {
        console.error("[build] FATAL:", err.message);
        process.exit(1);
    }
})();
