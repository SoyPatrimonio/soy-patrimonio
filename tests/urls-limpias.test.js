// tests/urls-limpias.test.js — URLs sin .html (middlewares reales)
//
// Levanta un Express mínimo con los middlewares reales de
// backend/utils/urls-limpias.js sobre una carpeta temporal y comprueba el
// comportamiento de verdad (redirección 301, servir la página, excepción del
// login, 404 de lo inexistente, y que no se pueda salir de la carpeta).

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const express = require("express");
const { redirigirHtmlALimpio, servirPaginaLimpia } = require("../backend/utils/urls-limpias");

let server, baseUrl, raiz;

before(async () => {
    raiz = fs.mkdtempSync(path.join(os.tmpdir(), "sp-urls-"));
    fs.writeFileSync(path.join(raiz, "index.html"), "INDEX");
    fs.writeFileSync(path.join(raiz, "nosotros.html"), "NOSOTROS");
    fs.writeFileSync(path.join(raiz, "login.html"), "LOGIN");
    fs.writeFileSync(path.join(raiz, "miperfil.htm"), "MIPERFIL");
    fs.mkdirSync(path.join(raiz, "contenido"));
    fs.writeFileSync(path.join(raiz, "contenido", "estudiante.html"), "ESTUDIANTE");
    fs.writeFileSync(path.join(raiz, "contenido", "Sugamuxi-menu.html"), "SUGAMUXI");

    const app = express();
    app.use(redirigirHtmlALimpio());
    app.use(servirPaginaLimpia(raiz));
    app.get("/", (req, res) => res.send("HOME"));
    app.use((req, res) => res.status(404).send("NF"));

    await new Promise((resolve) => { server = app.listen(0, "127.0.0.1", resolve); });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) await new Promise((r) => server.close(r));
    try { fs.rmSync(raiz, { recursive: true, force: true }); } catch { /* noop */ }
});

test("/nosotros sirve nosotros.html (200)", async () => {
    const r = await fetch(baseUrl + "/nosotros");
    assert.equal(r.status, 200);
    assert.equal((await r.text()).trim(), "NOSOTROS");
});

test("/nosotros.html redirige 301 a /nosotros", async () => {
    const r = await fetch(baseUrl + "/nosotros.html", { redirect: "manual" });
    assert.equal(r.status, 301);
    assert.equal(r.headers.get("location"), "/nosotros");
});

test("/index.html redirige 301 a /", async () => {
    const r = await fetch(baseUrl + "/index.html", { redirect: "manual" });
    assert.equal(r.status, 301);
    assert.equal(r.headers.get("location"), "/");
});

test("conserva la query al redirigir", async () => {
    const r = await fetch(baseUrl + "/nosotros.html?a=1", { redirect: "manual" });
    assert.equal(r.status, 301);
    assert.equal(r.headers.get("location"), "/nosotros?a=1");
});

test("/login.html NO se redirige (login intacto)", async () => {
    const r = await fetch(baseUrl + "/login.html", { redirect: "manual" });
    assert.notEqual(r.status, 301);
});

test("/contenido/estudiante sirve la página de la subcarpeta", async () => {
    const r = await fetch(baseUrl + "/contenido/estudiante");
    assert.equal(r.status, 200);
    assert.equal((await r.text()).trim(), "ESTUDIANTE");
});

test("/miperfil sirve el archivo .htm", async () => {
    const r = await fetch(baseUrl + "/miperfil");
    assert.equal(r.status, 200);
    assert.equal((await r.text()).trim(), "MIPERFIL");
});

test("tolera mayúsculas distintas (/contenido/sugamuxi-menu)", async () => {
    const r = await fetch(baseUrl + "/contenido/sugamuxi-menu");
    assert.equal(r.status, 200);
    assert.equal((await r.text()).trim(), "SUGAMUXI");
});

test("una página inexistente cae en 404", async () => {
    const r = await fetch(baseUrl + "/no-existe");
    assert.equal(r.status, 404);
});

test("no sirve nada fuera de la carpeta (path traversal)", async () => {
    const r = await fetch(baseUrl + "/..%2f..%2fpackage", { redirect: "manual" });
    assert.notEqual(r.status, 200);
});
