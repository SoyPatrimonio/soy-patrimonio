// tests/crypto.test.js — Cifrado de datos sensibles en reposo.
// No necesita base de datos.

const test = require("node:test");
const assert = require("node:assert/strict");

// La clave tiene que estar puesta ANTES de cargar el módulo: se lee una sola
// vez y se guarda en caché.
process.env.DATA_ENCRYPTION_KEY =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

const {
    cifrar,
    descifrar,
    estaCifrado,
    cifradoActivo,
    enmascararTelefono,
    descifrarFilas,
} = require("../backend/crypto");

test("hay clave de cifrado configurada", () => {
    assert.equal(cifradoActivo(), true);
});

test("cifrar() devuelve algo ilegible y descifrar() lo recupera", () => {
    const original = "3001234567";
    const cifrado = cifrar(original);

    assert.notEqual(cifrado, original, "el valor cifrado no puede ser el original");
    assert.ok(!cifrado.includes(original), "el número no puede aparecer en el texto cifrado");
    assert.equal(estaCifrado(cifrado), true);
    assert.equal(descifrar(cifrado), original);
});

test("cifrar el mismo valor dos veces da resultados distintos", () => {
    // Cada cifrado usa un vector de inicialización aleatorio. Sin eso, dos
    // estudiantes con el mismo teléfono tendrían el mismo texto cifrado y se
    // podría deducir cuáles coinciden sin descifrar nada.
    const a = cifrar("3001234567");
    const b = cifrar("3001234567");

    assert.notEqual(a, b);
    assert.equal(descifrar(a), descifrar(b));
});

test("descifrar() deja pasar los valores antiguos sin cifrar", () => {
    // Los registros anteriores a la migración siguen en claro y tienen que
    // seguir funcionando hasta que se ejecute `npm run cifrar-telefonos`.
    assert.equal(descifrar("3001234567"), "3001234567");
    assert.equal(descifrar(null), null);
    assert.equal(descifrar(undefined), undefined);
});

test("cifrar() no cifra dos veces el mismo valor", () => {
    const unaVez = cifrar("3001234567");
    const dosVeces = cifrar(unaVez);

    assert.equal(dosVeces, unaVez);
    assert.equal(descifrar(dosVeces), "3001234567");
});

test("cifrar() respeta los valores vacíos", () => {
    assert.equal(cifrar(""), "");
    assert.equal(cifrar(null), null);
    assert.equal(cifrar(undefined), undefined);
});

test("un texto cifrado manipulado no se descifra", () => {
    // AES-GCM lleva una etiqueta de autenticación: si alguien cambia un byte
    // en la base de datos, el descifrado falla en vez de devolver basura.
    const cifrado = cifrar("3001234567");
    const partes = cifrado.split(":");
    // Se altera el primer byte de los datos cifrados. Decodificamos y volvemos a
    // codificar en vez de tocar un carácter base64url suelto: el último carácter
    // lleva bits de relleno que el decodificador ignora, así que cambiarlo a
    // veces no alteraba el texto cifrado y la prueba fallaba de forma aleatoria.
    const datos = Buffer.from(partes[4], "base64url");
    datos[0] ^= 0xff;
    partes[4] = datos.toString("base64url");

    assert.equal(descifrar(partes.join(":")), null);
});

test("enmascararTelefono() deja ver solo los últimos dígitos", () => {
    const cifrado = cifrar("3001234567");

    assert.equal(enmascararTelefono(cifrado), "••••••4567");
    assert.equal(enmascararTelefono("3001234567"), "••••••4567");
    assert.equal(enmascararTelefono(cifrado, 2), "••••••••67");
    assert.equal(enmascararTelefono(null), "");
});

test("descifrarFilas() descifra el campo en cada fila", () => {
    const filas = [
        { id: 1, nombre: "Ana", telefono: cifrar("3001111111") },
        { id: 2, nombre: "Luis", telefono: cifrar("3002222222") },
        { id: 3, nombre: "Sin teléfono", telefono: null },
    ];

    descifrarFilas(filas, "telefono");

    assert.equal(filas[0].telefono, "3001111111");
    assert.equal(filas[1].telefono, "3002222222");
    assert.equal(filas[2].telefono, null);
});

test("descifrarFilas() tolera entradas que no son un array", () => {
    assert.equal(descifrarFilas(null, "telefono"), null);
    assert.equal(descifrarFilas(undefined, "telefono"), undefined);
});
