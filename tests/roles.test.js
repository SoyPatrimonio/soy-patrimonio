// tests/roles.test.js — Pruebas del middleware requiereRol

const test = require("node:test");
const assert = require("node:assert/strict");
const { requiereRol } = require("../conexion/middleware/roles");

function makeRes() {
    let statusCode = 200;
    let body = null;
    return {
        statusCode,
        body,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; }
    };
}

test("requiereRol bloquea si no hay req.usuario", () => {
    const mw = requiereRol("profesor");
    const req = {};
    const res = makeRes();
    let nextCalled = false;
    mw(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.ok, false);
});

test("requiereRol bloquea con 403 si el rol no coincide", () => {
    const mw = requiereRol("profesor");
    const req = { usuario: { id: 1, rol: "estudiante" } };
    const res = makeRes();
    let nextCalled = false;
    mw(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
});

test("requiereRol deja pasar cuando el rol coincide", () => {
    const mw = requiereRol("profesor");
    const req = { usuario: { id: 1, rol: "profesor" } };
    const res = makeRes();
    let nextCalled = false;
    mw(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
});

test("requiereRol acepta múltiples roles", () => {
    const mw = requiereRol("profesor", "admin");
    const req = { usuario: { id: 1, rol: "admin" } };
    const res = makeRes();
    let nextCalled = false;
    mw(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
});
