// tests/webp.test.js — Pruebas unitarias del middleware webpFallback
//
// Usa node:test (incluido en Node 18+). Sin dependencias externas.
// Ejecutar: npm test:unit

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { webpFallback } = require("../conexion/middleware/webp");

function makeReq({ url, accept = "" }) {
    return {
        method: "GET",
        url,
        path: url.split("?")[0],
        headers: { accept }
    };
}

function makeRes() {
    const headers = {};
    return {
        headers,
        setHeader(k, v) { headers[k] = v; },
        getHeader(k) { return headers[k]; }
    };
}

// Carpeta temporal con un par de imágenes y sus webp
function setupFixture() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sp-webp-"));
    fs.writeFileSync(path.join(dir, "foto.jpg"), "JPGFAKE");
    fs.writeFileSync(path.join(dir, "foto.webp"), "WEBPFAKE");
    fs.writeFileSync(path.join(dir, "solo-original.jpg"), "JPGFAKE");
    return dir;
}

test("webpFallback reescribe a .webp cuando el cliente acepta image/webp y existe el archivo", () => {
    const root = setupFixture();
    const mw = webpFallback({ root });
    const req = makeReq({ url: "/foto.jpg", accept: "image/avif,image/webp,*/*" });
    const res = makeRes();

    let nextCalled = false;
    mw(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
    assert.equal(req.url, "/foto.webp");
    assert.equal(res.getHeader("Vary"), "Accept");
});

test("webpFallback NO reescribe si el navegador no acepta image/webp", () => {
    const root = setupFixture();
    const mw = webpFallback({ root });
    const req = makeReq({ url: "/foto.jpg", accept: "image/jpeg,*/*" });
    const res = makeRes();

    mw(req, res, () => {});

    assert.equal(req.url, "/foto.jpg");
    assert.equal(res.getHeader("Vary"), undefined);
});

test("webpFallback NO reescribe si el .webp no existe en disco", () => {
    const root = setupFixture();
    const mw = webpFallback({ root });
    const req = makeReq({ url: "/solo-original.jpg", accept: "image/webp" });
    const res = makeRes();

    mw(req, res, () => {});

    assert.equal(req.url, "/solo-original.jpg");
});

test("webpFallback ignora extensiones que no son imagen", () => {
    const root = setupFixture();
    const mw = webpFallback({ root });
    const req = makeReq({ url: "/style.css", accept: "image/webp" });
    const res = makeRes();

    mw(req, res, () => {});

    assert.equal(req.url, "/style.css");
});

test("webpFallback ignora métodos no-GET", () => {
    const root = setupFixture();
    const mw = webpFallback({ root });
    const req = { ...makeReq({ url: "/foto.jpg", accept: "image/webp" }), method: "POST" };
    const res = makeRes();

    mw(req, res, () => {});

    assert.equal(req.url, "/foto.jpg");
});

test("webpFallback maneja URLs con query string", () => {
    const root = setupFixture();
    const mw = webpFallback({ root });
    const req = makeReq({ url: "/foto.jpg?v=123", accept: "image/webp" });
    req.path = "/foto.jpg";
    const res = makeRes();

    mw(req, res, () => {});

    // Mantiene el query string
    assert.match(req.url, /^\/foto\.webp\?v=123$/);
});
