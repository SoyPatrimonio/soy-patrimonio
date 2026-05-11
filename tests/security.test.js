// tests/security.test.js — Pruebas del middleware de seguridad
//
// Cubre headers, sanitización y blacklist de tokens. No requiere DB.

const test = require("node:test");
const assert = require("node:assert/strict");
const {
    sanitizarEntradas,
    headersSeguridad,
    agregarTokenBlacklist,
    estaEnBlacklist
} = require("../conexion/middleware/security");

function makeReqRes({ body = {}, query = {} } = {}) {
    const headers = {};
    const req = { body, query };
    const res = {
        headers,
        setHeader(k, v) { headers[k] = v; },
        removeHeader(k) { delete headers[k]; },
        getHeader(k) { return headers[k]; }
    };
    return { req, res };
}

test("sanitizarEntradas elimina <script> del body", () => {
    const { req, res } = makeReqRes({
        body: { mensaje: '<script>alert(1)</script>Hola' }
    });
    sanitizarEntradas(req, res, () => {});
    assert.equal(req.body.mensaje, "Hola");
});

test("sanitizarEntradas elimina handlers onerror/onclick", () => {
    const { req, res } = makeReqRes({
        body: { html: '<img src=x onerror="alert(1)">' }
    });
    sanitizarEntradas(req, res, () => {});
    assert.ok(!req.body.html.includes("onerror="));
});

test("sanitizarEntradas elimina javascript: en URLs", () => {
    const { req, res } = makeReqRes({
        body: { url: "javascript:alert(1)" }
    });
    sanitizarEntradas(req, res, () => {});
    assert.ok(!req.body.url.toLowerCase().includes("javascript:"));
});

test("sanitizarEntradas no toca campos no-string", () => {
    const { req, res } = makeReqRes({
        body: { id: 42, activo: true, lista: [1, 2, 3] }
    });
    sanitizarEntradas(req, res, () => {});
    assert.equal(req.body.id, 42);
    assert.equal(req.body.activo, true);
    assert.deepEqual(req.body.lista, [1, 2, 3]);
});

test("headersSeguridad agrega los headers críticos", () => {
    const { req, res } = makeReqRes();
    headersSeguridad(req, res, () => {});

    assert.equal(res.getHeader("X-Content-Type-Options"), "nosniff");
    assert.equal(res.getHeader("X-Frame-Options"), "SAMEORIGIN");
    assert.match(res.getHeader("Referrer-Policy"), /strict-origin/);
    assert.match(res.getHeader("Permissions-Policy"), /camera=\(\)/);
    assert.match(res.getHeader("Cross-Origin-Resource-Policy"), /same-site/);
    assert.match(res.getHeader("Content-Security-Policy"), /default-src 'self'/);
    assert.match(res.getHeader("Content-Security-Policy"), /frame-ancestors 'self'/);
});

test("headersSeguridad incluye HSTS solo en producción", () => {
    // El módulo lee NODE_ENV al cargarse, así que no podemos cambiarlo
    // dinámicamente. Solo verificamos que se haya cargado en el entorno actual.
    const { req, res } = makeReqRes();
    headersSeguridad(req, res, () => {});
    if (process.env.NODE_ENV === "production") {
        assert.match(res.getHeader("Strict-Transport-Security") || "", /max-age=\d+/);
    } else {
        assert.equal(res.getHeader("Strict-Transport-Security"), undefined);
    }
});

test("blacklist marca y reconoce tokens revocados", () => {
    const fakeToken = "abc.def.ghi-" + Date.now();
    assert.equal(estaEnBlacklist(fakeToken), false);
    agregarTokenBlacklist(fakeToken);
    assert.equal(estaEnBlacklist(fakeToken), true);
});

test("blacklist tolera tokens vacíos sin romper", () => {
    assert.doesNotThrow(() => agregarTokenBlacklist(null));
    assert.doesNotThrow(() => agregarTokenBlacklist(""));
    assert.doesNotThrow(() => agregarTokenBlacklist(undefined));
});
