// scripts/migrar-uploads.js
//
// Script de UNA sola vez para rescatar los trabajos antiguos.
//
// Contexto:
//   Antes los archivos se guardaban en /uploads/ del servidor (Render).
//   Render plan free tiene disco efímero, así que esos archivos se borraron.
//   Ahora todo sube a Supabase Storage y la URL pública va a la BD.
//
//   Pero los archivos locales (en tu PC, dentro de la carpeta /uploads/)
//   todavía existen. Este script los sube a Supabase y actualiza las URLs
//   en la base de datos, para que el botón "Ver" funcione de nuevo.
//
// Uso:
//   node scripts/migrar-uploads.js          → simulación (no escribe nada)
//   node scripts/migrar-uploads.js --apply  → aplica cambios reales
//
// Requisitos:
//   El archivo .env del proyecto debe tener:
//     DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS, DB_SSL
//     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_ANON_KEY)

const fs = require("fs");
const path = require("path");
const mime = require("mime-types");

require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });

const { pool } = require("../conexion/db");
const supaStorage = require("../conexion/storage");

const UPLOADS_DIR = path.join(__dirname, "../uploads");
const APPLY = process.argv.includes("--apply");

function mimeDeArchivo(filename) {
    return mime.lookup(filename) || "application/octet-stream";
}

async function subirArchivo(filename) {
    const ruta = path.join(UPLOADS_DIR, filename);
    if (!fs.existsSync(ruta)) {
        return { ok: false, motivo: "archivo local no existe" };
    }
    const buffer = fs.readFileSync(ruta);
    const subido = await supaStorage.subirTrabajo(
        buffer,
        filename,
        mimeDeArchivo(filename)
    );
    return { ok: true, url: subido.url };
}

async function main() {
    console.log(APPLY
        ? "── MIGRACIÓN REAL (se van a guardar los cambios) ──"
        : "── SIMULACIÓN (no se guarda nada, agrega --apply para aplicar) ──");
    console.log("");

    // 1. Buscar trabajos con archivo_url antiguo
    const [trabajos] = await pool.promise().query(
        "SELECT id, titulo, archivo_url FROM trabajos WHERE archivo_url LIKE '/uploads/%'"
    );

    console.log(`Encontrados ${trabajos.length} trabajo(s) con archivo /uploads/...`);
    console.log("");

    let migrados = 0;
    let fallaron = 0;
    let sinArchivo = 0;

    for (const t of trabajos) {
        const filename = t.archivo_url.replace(/^\/uploads\//, "");
        process.stdout.write(`#${t.id} "${(t.titulo || "").substring(0, 40)}" → ${filename}  `);

        const rutaLocal = path.join(UPLOADS_DIR, filename);
        if (!fs.existsSync(rutaLocal)) {
            console.log("✗ archivo no está en /uploads/ local — se omite");
            sinArchivo++;
            continue;
        }

        if (!APPLY) {
            const tam = (fs.statSync(rutaLocal).size / 1024).toFixed(1);
            console.log(`(simulado, ${tam} KB)`);
            migrados++;
            continue;
        }

        try {
            const resultado = await subirArchivo(filename);
            if (!resultado.ok) {
                console.log("✗ " + resultado.motivo);
                fallaron++;
                continue;
            }
            await pool.promise().query(
                "UPDATE trabajos SET archivo_url = ? WHERE id = ?",
                [resultado.url, t.id]
            );
            console.log("✓ migrado");
            migrados++;
        } catch (e) {
            console.log("✗ error: " + e.message);
            fallaron++;
        }
    }

    console.log("");
    console.log("── Resumen ──");
    console.log(`  Migrados: ${migrados}`);
    console.log(`  Sin archivo local: ${sinArchivo}`);
    console.log(`  Fallaron: ${fallaron}`);
    if (!APPLY && migrados > 0) {
        console.log("");
        console.log("Para aplicar los cambios, vuelve a correr con --apply:");
        console.log("    node scripts/migrar-uploads.js --apply");
    }

    await pool.end();
}

main().catch((err) => {
    console.error("FATAL:", err.message);
    process.exit(1);
});
