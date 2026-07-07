#!/usr/bin/env node
/**
 * optimize-images.js — Convierte imágenes a WebP (con respaldo AVIF opcional)
 *
 *  Recorre /frontend/imagenes, /Producción Cientifica y /uploads. Por cada
 *  .jpg/.jpeg/.png genera un .webp adyacente con calidad 80. Si --avif, también
 *  genera .avif. No toca los originales.
 *
 *  Uso:
 *    node optimize-images.js                          → solo WebP
 *    node optimize-images.js --avif                   → WebP + AVIF
 *    node optimize-images.js --force                  → re-genera incluso si existe
 *    node optimize-images.js --dir frontend/imagenes  → limita a un directorio
 */

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = __dirname;
// imagenes/ vive dentro de /frontend; Producción Cientifica y uploads son
// carpetas de contenido en tiempo de ejecución y siguen en la raíz.
const DEFAULT_DIRS = [
    path.join(ROOT, "frontend", "imagenes"),
    path.join(ROOT, "Producción Cientifica"),
    path.join(ROOT, "uploads")
];

const args = process.argv.slice(2);
const FORCE = args.includes("--force");
const ALSO_AVIF = args.includes("--avif");
const DIR_FLAG_IDX = args.indexOf("--dir");
const TARGET_DIRS = DIR_FLAG_IDX >= 0 ? [path.join(ROOT, args[DIR_FLAG_IDX + 1])] : DEFAULT_DIRS;

const VALID_INPUT = /\.(jpe?g|png)$/i;
let processed = 0, skipped = 0, totalIn = 0, totalOut = 0;

async function walk(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            await walk(full);
        } else if (entry.isFile() && VALID_INPUT.test(entry.name)) {
            await convert(full);
        }
    }
}

async function convert(srcPath) {
    const dir = path.dirname(srcPath);
    const stem = path.basename(srcPath).replace(/\.(jpe?g|png)$/i, "");
    const webpPath = path.join(dir, stem + ".webp");
    const avifPath = path.join(dir, stem + ".avif");
    const inSize = fs.statSync(srcPath).size;
    totalIn += inSize;

    let webpExists = fs.existsSync(webpPath);
    if (webpExists && !FORCE) {
        skipped++;
        totalOut += fs.statSync(webpPath).size;
    } else {
        try {
            await sharp(srcPath)
                .webp({ quality: 80, effort: 4 })
                .toFile(webpPath);
            const outSize = fs.statSync(webpPath).size;
            totalOut += outSize;
            const reduc = Math.round((1 - outSize / inSize) * 100);
            console.log(`  WebP   -${String(reduc).padStart(2)}%   ${path.relative(ROOT, srcPath)}`);
            processed++;
        } catch (err) {
            console.error(`  ✗ falló ${srcPath}:`, err.message);
        }
    }

    if (ALSO_AVIF && (!fs.existsSync(avifPath) || FORCE)) {
        try {
            await sharp(srcPath)
                .avif({ quality: 60, effort: 4 })
                .toFile(avifPath);
            console.log(`  AVIF        ${path.relative(ROOT, srcPath)}`);
        } catch (err) {
            console.error(`  ✗ AVIF falló ${srcPath}:`, err.message);
        }
    }
}

(async () => {
    console.log("[optimize-images] convirtiendo a WebP" + (ALSO_AVIF ? " + AVIF" : "") + (FORCE ? " (forzado)" : "") + "...\n");
    for (const dir of TARGET_DIRS) {
        if (!fs.existsSync(dir)) {
            console.log(`  ↳ saltado: ${path.relative(ROOT, dir)} no existe`);
            continue;
        }
        console.log(`── ${path.relative(ROOT, dir)} ──`);
        await walk(dir);
    }
    const reducTotal = totalIn > 0 ? Math.round((1 - totalOut / totalIn) * 100) : 0;
    console.log(`\n[optimize-images] ✓ ${processed} convertida(s), ${skipped} saltada(s)`);
    console.log(`  ${(totalIn / 1024).toFixed(0)} KB → ${(totalOut / 1024).toFixed(0)} KB  (${reducTotal}%)`);
})();
