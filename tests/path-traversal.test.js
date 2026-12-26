// tests/path-traversal.test.js — Protección contra path traversal en estáticos
//
// Verifica dos cosas:
//   1) El helper resolverRutaEstatica rechaza cualquier ruta que se salga de
//      la carpeta raíz (../, %2f codificado, byte nulo).
//   2) Un servidor Express que usa el helper responde 404 al clásico
//      /..%2f..%2fpackage.json y a un secreto del directorio padre, pero sigue
//      sirviendo los archivos legítimos de dentro de la carpeta.

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const { resolverRutaEstatica } = require("../backend/utils/ruta-segura");

// ── 1. Pruebas unitarias del helper (sin servidor) ──────────────
test("resolverRutaEstatica acepta un archivo dentro de la raíz", () => {
    const raiz = path.resolve(os.tmpdir(), "frontend");
    assert.equal(
        resolverRutaEstatica(raiz, "/css/app.css"),
        path.join(raiz, "css", "app.css")
    );
});

test("resolverRutaEstatica rechaza salir de la raíz con ../", () => {
    const raiz = path.resolve(os.tmpdir(), "frontend");
    assert.equal(resolverRutaEstatica(raiz, "/../package.json"), null);
    assert.equal(resolverRutaEstatica(raiz, "/../../package.json"), null);
});

test("resolverRutaEstatica rechaza %2f codificado y byte nulo", () => {
    const raiz = path.resolve(os.tmpdir(), "frontend");
    // %2f es una "/" codificada: el helper decodifica y DESPUÉS comprueba.
    assert.equal(resolverRutaEstatica(raiz, "/..%2f..%2fpackage.json"), null);
    assert.equal(resolverRutaEstatica(raiz, "/archivo\0.png"), null);
});

// ── 2. Prueba de integración HTTP ───────────────────────────────
let server;
let baseUrl;
let raiz;
let nombreSecreto;

before(async () => {
    raiz = fs.mkdtempSync(path.join(os.tmpdir(), "sp-root-"));
    fs.writeFileSync(path.join(raiz, "ok.txt"), "contenido público");

    // Un "secreto" en el directorio PADRE de la raíz: justo lo que buscaría un
    // path traversal (como el .env real, que vive fuera de /frontend).
    nombreSecreto = "secreto-" + path.basename(raiz) + ".txt";
    fs.writeFileSync(path.join(path.dirname(raiz), nombreSecreto), "NO DEBE VERSE");

    const app = express();
    app.use((req, res) => {
        const archivo = resolverRutaEstatica(raiz, req.path);
        if (archivo === null) return res.status(404).type("text/plain").send("no");
        if (fs.existsSync(archivo) && fs.statSync(archivo).isFile()) {
            return res.sendFile(archivo);
        }
        return res.status(404).type("text/plain").send("no");
    });

    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) await new Promise((r) => server.close(r));
    try { fs.rmSync(raiz, { recursive: true, force: true }); } catch { /* noop */ }
    try { fs.rmSync(path.join(path.dirname(raiz), nombreSecreto), { force: true }); } catch { /* noop */ }
});

test("un archivo normal dentro de la raíz se sirve (200)", async () => {
    const r = await fetch(baseUrl + "/ok.txt");
    assert.equal(r.status, 200);
});

test("path traversal /..%2f..%2fpackage.json devuelve 404", async () => {
    const r = await fetch(baseUrl + "/..%2f..%2fpackage.json");
    assert.equal(r.status, 404);
});

test("path traversal a un secreto del directorio padre devuelve 404", async () => {
    const r = await fetch(baseUrl + "/..%2f" + nombreSecreto);
    assert.equal(r.status, 404);
});
