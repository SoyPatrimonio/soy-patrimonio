#!/usr/bin/env node
// scripts/ejecutar-sql.js — Ejecuta un archivo .sql contra la base de datos
// configurada en .env, sin tener que entrar al panel de Supabase.
//
// Por qué existe: los archivos de sql/ hay que ejecutarlos en algún momento,
// y copiarlos a mano en el editor web es fácil de equivocar (se pega el
// nombre del archivo en vez de su contenido, se queda media consulta fuera...).
//
// Uso:
//   node scripts/ejecutar-sql.js sql/03-comprobar-seguridad.sql
//   node scripts/ejecutar-sql.js sql/01-activar-rls.sql --aplicar
//
// Sin --aplicar solo deja pasar los archivos de SOLO LECTURA: si el archivo
// contiene órdenes que modifican la base de datos, se niega a ejecutarlo y
// avisa. Es una red para no cambiar nada por accidente.

"use strict";

const fs = require("fs");
const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const { Pool } = require("pg");

const archivo = process.argv[2];
const APLICAR = process.argv.includes("--aplicar");

if (!archivo) {
    console.error("\nFalta el archivo. Ejemplo:\n  node scripts/ejecutar-sql.js sql/03-comprobar-seguridad.sql\n");
    process.exit(1);
}

const ruta = path.resolve(archivo);
if (!fs.existsSync(ruta)) {
    console.error("\nNo existe el archivo: " + archivo + "\n");
    process.exit(1);
}

const sql = fs.readFileSync(ruta, "utf8");

// ── Red de seguridad ─────────────────────────────────────────
// Se busca cualquier orden que cambie algo. Las que están dentro de un
// comentario (-- …) no cuentan.
const sinComentarios = sql
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");

const MODIFICA = /\b(ALTER|CREATE|DROP|INSERT|UPDATE|DELETE|GRANT|REVOKE|TRUNCATE)\b/i;
const modifica = MODIFICA.test(sinComentarios);

if (modifica && !APLICAR) {
    console.error("\n⛔ Este archivo MODIFICA la base de datos.");
    console.error("   Si de verdad quieres aplicarlo, repite el comando añadiendo --aplicar:\n");
    console.error("     node scripts/ejecutar-sql.js " + archivo + " --aplicar\n");
    process.exit(1);
}

const pool = new Pool({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    database: process.env.DB_NAME || "postgres",
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 20000,
    max: 1,
});

function imprimirTabla(filas) {
    if (!filas || filas.length === 0) {
        console.log("   (sin resultados)");
        return;
    }
    const columnas = Object.keys(filas[0]);
    const ancho = {};
    for (const c of columnas) {
        ancho[c] = Math.max(c.length, ...filas.map((f) => String(f[c] ?? "").length));
        ancho[c] = Math.min(ancho[c], 62);
    }
    const linea = (vals) => "   " + columnas.map((c) => String(vals[c] ?? "").slice(0, 62).padEnd(ancho[c])).join("  ");
    console.log(linea(Object.fromEntries(columnas.map((c) => [c, c]))));
    console.log("   " + columnas.map((c) => "─".repeat(ancho[c])).join("  "));
    for (const f of filas) console.log(linea(f));
}

(async () => {
    console.log("\n📄 " + path.relative(process.cwd(), ruta));
    console.log("   base de datos: " + process.env.DB_HOST);
    console.log("   modo: " + (modifica ? "APLICANDO CAMBIOS" : "solo lectura") + "\n");

    const cliente = await pool.connect();

    // Se escuchan los RAISE NOTICE del SQL para ver qué va haciendo.
    cliente.on("notice", (n) => console.log("   · " + (n.message || "").trim()));

    try {
        const resultados = await cliente.query(sql);
        const lista = Array.isArray(resultados) ? resultados : [resultados];

        let n = 0;
        for (const r of lista) {
            if (!r || !r.rows || r.rows.length === 0) continue;
            n++;
            console.log("\n── Resultado " + n + " ──");
            imprimirTabla(r.rows);
        }
        if (n === 0) console.log("\n   Ejecutado. El archivo no devuelve tablas de resultados.");

        console.log("\n✅ Terminado sin errores.\n");
    } catch (err) {
        console.error("\n❌ Error de SQL: " + err.message);
        if (err.hint) console.error("   Pista: " + err.hint);
        if (err.position) console.error("   Posición en el archivo: carácter " + err.position);
        process.exitCode = 1;
    } finally {
        cliente.release();
        await pool.end();
    }
})();
