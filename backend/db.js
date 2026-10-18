// backend/db.js — Pool PostgreSQL (Supabase) con wrapper de compatibilidad mysql2
//
// Por qué:
// El código de la app fue escrito contra mysql2 (placeholders `?`,
// `pool.query(sql, params, cb)`, `pool.promise().query(...)` que devuelve
// `[rows, fields]`, `pool.promise().getConnection()` con `beginTransaction`,
// `result.insertId`, `result.affectedRows`, etc.). Migramos a Supabase (Postgres)
// y este módulo traduce SQL + resultados al vuelo para no reescribir cada callsite.
//
// Lo que traduce automáticamente:
//   - `?` → `$1, $2, ...`
//   - Backticks `   → sin comillas (Postgres no las necesita aquí)
//   - INSERT sin RETURNING → agrega `RETURNING *` (para emular `insertId`)
//   - `CURDATE()` → `CURRENT_DATE`
//   - `LIMIT ?, ?` (MySQL: offset, count) → `LIMIT $count OFFSET $offset` con swap de params
//
// Lo que NO traduce (requiere arreglo manual donde se use):
//   - `ON DUPLICATE KEY UPDATE` (usar `ON CONFLICT ... DO UPDATE`)
//   - `INSERT IGNORE`            (usar `ON CONFLICT DO NOTHING`)

require("dotenv").config({ path: require("path").join(__dirname, "../.env"), quiet: true });
const { Pool } = require("pg");
const cluster = require("cluster");

const pool = new Pool({
    host: process.env.DB_HOST || "localhost",
    port: parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || "postgres",
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASS || "",
    max: parseInt(process.env.MAX_CONNECTIONS) || 10,
    idleTimeoutMillis: 60000,
    connectionTimeoutMillis: 20000,
    ssl: (process.env.DB_SSL === "true") ? { rejectUnauthorized: false } : false,
});

pool.on("error", (err) => {
    console.error("Error pool Postgres:", err.message);
});

// ──────────────────────────────────────────────────────────────
// Traducción SQL
// ──────────────────────────────────────────────────────────────

// Recorre la cadena respetando strings y comentarios para sustituir tokens.
function transformSql(sql, params) {
    let out = "";
    let i = 0;
    let phIndex = 0;
    let inSingle = false;
    let inDouble = false;
    let inBack   = false;
    let inLineComment = false;
    let inBlockComment = false;

    while (i < sql.length) {
        const ch = sql[i];
        const next = sql[i + 1];

        if (inLineComment) {
            out += ch;
            if (ch === "\n") inLineComment = false;
            i++; continue;
        }
        if (inBlockComment) {
            out += ch;
            if (ch === "*" && next === "/") { out += "/"; i += 2; inBlockComment = false; continue; }
            i++; continue;
        }
        if (!inSingle && !inDouble && !inBack) {
            if (ch === "-" && next === "-") { out += "--"; i += 2; inLineComment = true; continue; }
            if (ch === "/" && next === "*") { out += "/*"; i += 2; inBlockComment = true; continue; }
        }

        if (inSingle) {
            out += ch;
            if (ch === "'" && next === "'") { out += "'"; i += 2; continue; }
            if (ch === "\\" && next) { out += next; i += 2; continue; }
            if (ch === "'") inSingle = false;
            i++; continue;
        }
        if (inDouble) {
            out += ch;
            if (ch === '"') inDouble = false;
            i++; continue;
        }
        if (inBack) {
            // Convertir backticks → sin comillas (no copiar el backtick)
            if (ch === "`") { inBack = false; i++; continue; }
            out += ch; i++; continue;
        }

        if (ch === "'") { inSingle = true; out += ch; i++; continue; }
        if (ch === '"') { inDouble = true; out += ch; i++; continue; }
        if (ch === "`") { inBack = true; i++; continue; }

        if (ch === "?") {
            phIndex++;
            out += "$" + phIndex;
            i++; continue;
        }

        out += ch;
        i++;
    }

    // CURDATE() → CURRENT_DATE
    out = out.replace(/\bCURDATE\s*\(\s*\)/gi, "CURRENT_DATE");
    // NOW() es válido en Postgres tal cual.
    // IFNULL → COALESCE (Postgres no tiene IFNULL)
    out = out.replace(/\bIFNULL\s*\(/gi, "COALESCE(");

    // LIMIT $a, $b  (MySQL: offset=$a, count=$b)  →  LIMIT $b OFFSET $a
    // Postgres resuelve placeholders por número desde el array, así que los
    // params NO se tocan: al reescribir como `LIMIT $b OFFSET $a` Postgres
    // toma params[b-1]=count y params[a-1]=offset, que es lo correcto.
    out = out.replace(/\bLIMIT\s+\$(\d+)\s*,\s*\$(\d+)/gi,
        (_, a, b) => `LIMIT $${b} OFFSET $${a}`);

    // INSERT sin RETURNING → agregar RETURNING * para emular insertId
    if (/^\s*INSERT\s+/i.test(out) && !/\bRETURNING\b/i.test(out)) {
        // Quitar punto y coma final si existe
        out = out.replace(/;\s*$/, "");
        out += " RETURNING *";
    }

    return out;
}

// ──────────────────────────────────────────────────────────────
// Traducción de resultados al formato mysql2
// ──────────────────────────────────────────────────────────────
function toMysqlResult(pgResult) {
    const cmd = (pgResult.command || "").toUpperCase();
    if (cmd === "SELECT" || cmd === "SHOW" || cmd === "WITH" || cmd === "") {
        // SELECT: el código espera un array de filas directamente.
        return pgResult.rows;
    }
    // INSERT / UPDATE / DELETE: emular OkPacket de mysql2
    const firstRow = pgResult.rows && pgResult.rows[0];
    const insertId = firstRow && (firstRow.id !== undefined ? firstRow.id : 0);
    const okPacket = {
        insertId: insertId || 0,
        affectedRows: pgResult.rowCount || 0,
        rowCount:     pgResult.rowCount || 0,
        rows:         pgResult.rows || [],
    };
    return okPacket;
}

// ──────────────────────────────────────────────────────────────
// Monitorización de consultas
// ──────────────────────────────────────────────────────────────
// Todas las consultas del proyecto pasan por `execute()`, así que es el
// único sitio donde hay que medir. Sirve para dos cosas:
//
//   1. Rendimiento: en el plan free de Render una consulta lenta bloquea a
//      toda la clase. Las que pasan de SLOW_QUERY_MS quedan registradas con
//      su tiempo para poder añadir el índice que falte.
//   2. Seguridad: un pico raro de errores de SQL o un número de consultas
//      disparado suele ser lo primero que se ve cuando alguien está probando
//      una inyección o machacando un endpoint.
//
// Nunca se registran los parámetros: ahí van teléfonos y contraseñas.
// Solo se guarda el SQL recortado, que es fijo y no contiene datos.

const SLOW_QUERY_MS = parseInt(process.env.SLOW_QUERY_MS, 10) || 1000;

const metricas = {
    total: 0,
    errores: 0,
    lentas: 0,
    msAcumulados: 0,
    ultimaLenta: null,
    ultimoError: null,
    desde: new Date().toISOString(),
};

/** Resumen de una consulta, sin datos personales. */
function resumirSql(sql) {
    const limpio = String(sql).replace(/\s+/g, " ").trim();
    return limpio.length > 160 ? limpio.slice(0, 160) + "…" : limpio;
}

/** Instantánea de los contadores (la lee /api/health). */
function metricasConsultas() {
    return {
        ...metricas,
        msPromedio: metricas.total ? Math.round(metricas.msAcumulados / metricas.total) : 0,
    };
}

// ──────────────────────────────────────────────────────────────
// Ejecutor común (usa runner = pool o client en transacción)
// ──────────────────────────────────────────────────────────────
async function execute(runner, sql, params) {
    const paramsCopy = Array.isArray(params) ? params.slice() : [];
    const transformed = transformSql(sql, paramsCopy);
    const inicio = process.hrtime.bigint();

    try {
        const res = await runner.query(transformed, paramsCopy);

        const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
        metricas.total++;
        metricas.msAcumulados += ms;

        if (ms >= SLOW_QUERY_MS) {
            metricas.lentas++;
            metricas.ultimaLenta = { ms: Math.round(ms), sql: resumirSql(sql), cuando: new Date().toISOString() };
            console.warn(`[db] consulta lenta (${Math.round(ms)} ms): ${resumirSql(sql)}`);
        }

        return toMysqlResult(res);
    } catch (err) {
        const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
        metricas.total++;
        metricas.errores++;
        metricas.msAcumulados += ms;
        metricas.ultimoError = {
            codigo: err.code || null,
            mensaje: err.message,
            sql: resumirSql(sql),
            cuando: new Date().toISOString(),
        };
        // Se registra el error con su SQL, nunca con los parámetros.
        console.error(`[db] error ${err.code || ""} en: ${resumirSql(sql)} → ${err.message}`);
        throw err;
    }
}

// ──────────────────────────────────────────────────────────────
// API mysql2-callback: pool.query(sql, params, cb)
// ──────────────────────────────────────────────────────────────
function poolQueryCallback(sql, paramsOrCb, maybeCb) {
    let params = [];
    let cb = null;
    if (typeof paramsOrCb === "function") {
        cb = paramsOrCb;
    } else {
        params = paramsOrCb || [];
        cb = maybeCb;
    }
    execute(pool, sql, params)
        .then((result) => cb && cb(null, result))
        .catch((err)   => cb && cb(err));
}

// ──────────────────────────────────────────────────────────────
// API mysql2-promise:
//   pool.promise().query(sql, params)            → [result, fields]
//   pool.promise().getConnection()               → conn con beginTransaction/commit/rollback/release
// ──────────────────────────────────────────────────────────────
function makePromisePool() {
    return {
        query: async (sql, params = []) => {
            const result = await execute(pool, sql, params);
            return [result, []];
        },
        getConnection: async () => {
            const client = await pool.connect();
            const conn = {
                query: async (sql, params = []) => {
                    const result = await execute(client, sql, params);
                    return [result, []];
                },
                beginTransaction: () => client.query("BEGIN"),
                commit:           () => client.query("COMMIT"),
                rollback:         () => client.query("ROLLBACK"),
                release:          () => client.release(),
            };
            return conn;
        },
    };
}

// ──────────────────────────────────────────────────────────────
// Compat: pool.getConnection(cb) usado en el startup check original
// ──────────────────────────────────────────────────────────────
function getConnectionCallback(cb) {
    pool.connect()
        .then((client) => {
            const conn = {
                release: () => client.release(),
                query:   (sql, params, cb2) => {
                    const _params = typeof params === "function" ? [] : (params || []);
                    const _cb     = typeof params === "function" ? params : cb2;
                    execute(client, sql, _params)
                        .then((r) => _cb && _cb(null, r))
                        .catch((e) => _cb && _cb(e));
                },
            };
            cb(null, conn);
        })
        .catch((err) => cb(err));
}

// Exponer un objeto "pool" que parezca mysql2:
const compatPool = {
    query:         poolQueryCallback,
    getConnection: getConnectionCallback,
    promise:       makePromisePool,
    end:           () => pool.end(),
    on:            (...args) => pool.on(...args),
};

// Wrapper Promise para uso `query(sql, params)` directo (igual que el original)
const query = (sql, params = []) => {
    return new Promise((resolve, reject) => {
        compatPool.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });
};

// Verificar conexión al iniciar (igual que antes)
const _esPrincipal = !cluster.isWorker || cluster.worker?.id === 1;
compatPool.getConnection((err, conn) => {
    if (err) {
        console.error(" Error al conectar a Postgres/Supabase:", err.message);
        return;
    }
    if (_esPrincipal) {
        console.log(" Pool Postgres conectado a", process.env.DB_NAME || "postgres", "en", process.env.DB_HOST);
    }
    conn.release();
});

module.exports = { pool: compatPool, query, metricasConsultas };
