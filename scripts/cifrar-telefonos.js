#!/usr/bin/env node
// scripts/cifrar-telefonos.js — Cifra los teléfonos que ya están en la BD.
//
// Por qué: en esta app el teléfono del estudiante es también su contraseña.
// Hasta ahora se guardaba en claro en `usuarios.telefono`, así que cualquiera
// que viese la base de datos se llevaba las credenciales de todo el curso.
// `backend/crypto.js` ya cifra los teléfonos nuevos; este script se encarga
// de los que se registraron antes.
//
// Uso:
//   npm run cifrar-telefonos -- --simular   → enseña qué haría, sin tocar nada
//   npm run cifrar-telefonos                → aplica los cambios
//
// Es seguro repetirlo: los que ya están cifrados se saltan.

"use strict";

require("dotenv").config({ path: require("path").join(__dirname, "../.env"), quiet: true });

const { pool } = require("../backend/db");
const { cifrar, estaCifrado, cifradoActivo } = require("../backend/crypto");

const SIMULAR = process.argv.includes("--simular") || process.argv.includes("--dry-run");

async function main() {
    if (!cifradoActivo()) {
        console.error("\n❌ Falta DATA_ENCRYPTION_KEY.\n");
        console.error("   Genera una clave:");
        console.error('     node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
        console.error("   Guárdala en .env (local) y en Render → Environment (producción),");
        console.error("   y vuelve a ejecutar este script.\n");
        process.exit(1);
    }

    console.log("\n🔐 Cifrado de teléfonos" + (SIMULAR ? "  (SIMULACIÓN: no se escribe nada)" : "") + "\n");

    const [filas] = await pool.promise().query(
        "SELECT id, telefono FROM usuarios WHERE telefono IS NOT NULL AND telefono <> ''"
    );

    let yaCifrados = 0;
    let porCifrar = 0;
    let errores = 0;

    for (const fila of filas) {
        if (estaCifrado(fila.telefono)) { yaCifrados++; continue; }

        const cifrado = cifrar(fila.telefono);
        if (!estaCifrado(cifrado)) {
            console.error(`   ✗ usuario ${fila.id}: no se pudo cifrar`);
            errores++;
            continue;
        }

        if (SIMULAR) {
            porCifrar++;
            continue;
        }

        try {
            await pool.promise().query("UPDATE usuarios SET telefono = ? WHERE id = ?", [cifrado, fila.id]);
            porCifrar++;
        } catch (err) {
            console.error(`   ✗ usuario ${fila.id}: ${err.message}`);
            errores++;
        }
    }

    console.log(`   Registros revisados:   ${filas.length}`);
    console.log(`   Ya estaban cifrados:   ${yaCifrados}`);
    console.log(`   ${SIMULAR ? "Se cifrarían" : "Cifrados ahora"}:        ${porCifrar}`);
    if (errores) console.log(`   Errores:               ${errores}`);

    if (SIMULAR && porCifrar > 0) {
        console.log("\n   Para aplicarlo de verdad:  npm run cifrar-telefonos\n");
    } else if (!SIMULAR && porCifrar > 0) {
        console.log("\n✅ Listo. Los teléfonos ya no se pueden leer directamente en la base de datos.");
        console.log("   ⚠ No cambies DATA_ENCRYPTION_KEY: si la pierdes, no hay forma de recuperarlos.\n");
    } else {
        console.log("\n✅ No había nada pendiente.\n");
    }

    await pool.end();
    process.exit(errores ? 1 : 0);
}

main().catch((err) => {
    console.error("\n❌ Error:", err.message, "\n");
    process.exit(1);
});
