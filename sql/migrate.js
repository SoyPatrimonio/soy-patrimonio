#!/usr/bin/env node
/**
 * sql/migrate.js — Runner mínimo de migraciones MySQL
 *
 *  Lee todos los .sql de sql/migrations/ ordenados por nombre y ejecuta los
 *  que no estén registrados en la tabla `_migrations`. Idempotente.
 *
 *  Uso:
 *    npm run migrate            → aplica las pendientes
 *    npm run migrate:status     → muestra el estado sin aplicar nada
 *
 *  Convención de nombres: `NNN_descripcion.sql`. Mantén la numeración
 *  estrictamente creciente y NUNCA edites una migración aplicada — crea
 *  una nueva.
 */

require("dotenv").config({
    path: require("path").join(__dirname, "../.env"),
    quiet: true
});

const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const STATUS_ONLY = process.argv.includes("--status");
const MIGRATIONS_DIR = path.join(__dirname, "migrations");

async function main() {
    const conn = await mysql.createConnection({
        host: process.env.DB_HOST || "localhost",
        port: process.env.DB_PORT || 3306,
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
        database: process.env.DB_NAME || "soy_patrimonio",
        multipleStatements: true
    });

    try {
        await conn.query(`
            CREATE TABLE IF NOT EXISTS _migrations (
                id INT AUTO_INCREMENT PRIMARY KEY,
                nombre VARCHAR(255) NOT NULL UNIQUE,
                aplicada_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);

        const [aplicadas] = await conn.query("SELECT nombre FROM _migrations ORDER BY id");
        const yaAplicadas = new Set(aplicadas.map((r) => r.nombre));

        const archivos = fs
            .readdirSync(MIGRATIONS_DIR)
            .filter((f) => f.endsWith(".sql"))
            .sort();

        if (archivos.length === 0) {
            console.log("[migrate] No hay archivos en sql/migrations/");
            return;
        }

        console.log(`[migrate] ${archivos.length} migracione(s) en disco, ${yaAplicadas.size} ya aplicada(s)\n`);

        let aplicadasAhora = 0;
        for (const archivo of archivos) {
            if (yaAplicadas.has(archivo)) {
                console.log(`  ✓ ${archivo} (ya aplicada)`);
                continue;
            }

            if (STATUS_ONLY) {
                console.log(`  ○ ${archivo} (PENDIENTE)`);
                continue;
            }

            const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, archivo), "utf8").trim();
            if (!sql) {
                console.warn(`  · ${archivo} vacío, salteado`);
                continue;
            }

            console.log(`  → aplicando ${archivo}...`);
            try {
                await conn.query(sql);
                await conn.query("INSERT INTO _migrations (nombre) VALUES (?)", [archivo]);
                console.log(`  ✓ ${archivo} aplicada`);
                aplicadasAhora++;
            } catch (err) {
                console.error(`  ✗ ${archivo} FALLÓ: ${err.message}`);
                throw err; // detener: no continuar con las siguientes
            }
        }

        if (STATUS_ONLY) {
            console.log("\n[migrate] modo --status: nada se modificó");
        } else if (aplicadasAhora === 0) {
            console.log("\n[migrate] BD ya está al día.");
        } else {
            console.log(`\n[migrate] ✓ ${aplicadasAhora} migracion(es) aplicada(s).`);
        }
    } finally {
        await conn.end();
    }
}

main().catch((err) => {
    console.error("[migrate] FATAL:", err.message);
    process.exit(1);
});
