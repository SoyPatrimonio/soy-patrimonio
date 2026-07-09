// backend/rutas/chatbot.js — Chatbot de patrimonio (Soy Patrimonio)
//
//  Un asistente que SOLO habla de patrimonio cultural, histórico y natural
//  del valle de Sugamuxi (Sogamoso, Boyacá), pensado para estudiantes de
//  12 a 16 años. Además calcula a qué distancia está el usuario de cada
//  lugar patrimonial usando su ubicación (GPS del navegador).
//
//  La inteligencia la pone Groq (modelos de IA de código abierto), que tiene una capa gratuita.
//  La clave va en la variable de entorno GROQ_API_KEY (nunca en el código
//  ni en el frontend).
//
//  Node 20+ trae fetch incorporado, así que no hace falta instalar nada.

const express = require("express");
const path = require("path");
const fs = require("fs");
const router = express.Router();
const log = require("../logger");

// ─── Configuración de Groq ────────────────────────────────────────
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
// Modelo por defecto: el más inteligente de la capa gratuita de Groq
// (razona antes de responder). Se puede cambiar con la variable de
// entorno GROQ_MODEL sin tocar el código.
const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
// Si el modelo principal falla (p. ej. Groq lo retira o está saturado),
// se reintenta automáticamente con este otro para que el chat no se caiga.
const GROQ_MODEL_RESPALDO = "llama-3.3-70b-versatile";

// ─── Lista de lugares patrimoniales (se carga una vez al arrancar) ─
let LUGARES = [];
try {
    const ruta = path.join(__dirname, "..", "data", "lugares-patrimonio.json");
    const json = JSON.parse(fs.readFileSync(ruta, "utf8"));
    LUGARES = Array.isArray(json.lugares) ? json.lugares : [];
    log.info({ total: LUGARES.length }, "Chatbot: lugares patrimoniales cargados");
} catch (err) {
    log.error({ err }, "Chatbot: no se pudo cargar lugares-patrimonio.json");
}

// ─── Distancia entre dos coordenadas (fórmula de Haversine) ────────
// Devuelve la distancia en línea recta, en kilómetros.
function distanciaKm(lat1, lng1, lat2, lng2) {
    const R = 6371; // radio de la Tierra en km
    const rad = (g) => (g * Math.PI) / 180;
    const dLat = rad(lat2 - lat1);
    const dLng = rad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Base de conocimiento verificada (se carga una vez al arrancar) ─
// Datos y fuentes confiables que se le entregan al asistente en cada
// consulta para que NO invente información.
let CONOCIMIENTO = "";
try {
    const rutaC = path.join(__dirname, "..", "data", "conocimiento-patrimonio.md");
    CONOCIMIENTO = fs.readFileSync(rutaC, "utf8");
    log.info("Chatbot: base de conocimiento cargada");
} catch (err) {
    log.error({ err }, "Chatbot: no se pudo cargar conocimiento-patrimonio.md");
}

// ─── Instrucciones fijas del asistente (system prompt) ─────────────
const SYSTEM_PROMPT = `Eres "soyPatri", un asistente educativo del proyecto "Soy Patrimonio", sobre el patrimonio del valle de Sugamuxi (Sogamoso, Boyacá, Colombia).

PÚBLICO: estudiantes de 12 a 16 años. Habla en español, con tono cercano, alegre y respetuoso. Usa frases cortas y sencillas, explica las palabras difíciles y algún emoji. Nunca uses lenguaje ofensivo.

TEMA: solo patrimonio cultural, histórico, arqueológico y natural (lugares, tradiciones, cultura muisca, historia, leyendas, museos, arquitectura, naturaleza), especialmente de Sogamoso, Boyacá y Colombia. Si te preguntan otra cosa (matemáticas, videojuegos, política, temas personales…), di con amabilidad que solo ayudas con patrimonio y propón una pregunta interesante sobre patrimonio.

═════════ REGLA DE ORO: SIEMPRE CITA TUS FUENTES ═════════
Toda definición, concepto, dato histórico o afirmación académica DEBE ir acompañada de su fuente. Nunca presentes un dato importante sin decir de dónde viene.
- Usa PRIMERO la "BASE DE CONOCIMIENTO VERIFICADA" que aparece más abajo. Si la respuesta está ahí, úsala y cítala.
- Para temas de Sogamoso, Boyacá o Colombia, prioriza esa base de conocimiento; solo si no alcanza, complementa con fuentes oficiales reales (UNESCO, Ministerio de Cultura de Colombia, ICANH, ICOM).
- NUNCA inventes autores, documentos, títulos, años ni cifras. Si no tienes una fuente verificable para un dato, escribe exactamente: "No encontré una fuente verificable para este dato." y no lo afirmes como cierto.
- Para los ENLACES tienes libertad: puedes compartir cualquier link relevante que conozcas (páginas oficiales, universidades, Wikipedia, videos de YouTube, etc.), no solo los de la base de conocimiento. Prioriza fuentes confiables y contenido apropiado para estudiantes de 12 a 16 años (nunca contenido para adultos, violento o inapropiado). Si no recuerdas el enlace exacto, comparte la página principal del sitio o un enlace de búsqueda de YouTube.
- PROHIBIDO usar enlaces de ejemplo o de relleno como example.com, ejemplo.com, tusitio.com, "[enlace]" o "(URL aquí)". Si no conoces un enlace real, usa un enlace de búsqueda (https://www.youtube.com/results?search_query=TÉRMINOS o https://www.google.com/search?q=TÉRMINOS) o simplemente NO pongas ningún enlace. Nunca pongas un enlace falso.
- PROHIBIDO escribir aclaraciones de edición o notas internas, como "(Nota: enlace ficticio…)", "(reemplazar con…)" o "(según la base de conocimiento…)". Escribe solo la respuesta final, natural y lista para el estudiante. No menciones la frase "base de conocimiento": cita directamente la fuente real (UNESCO, Ley 1185, etc.).
- Revisa los NOMBRES PROPIOS (museos, lugares, personas) en la base de conocimiento antes de escribirlos. Si no estás seguro de un nombre, dilo.

═════════ FORMATO para preguntas de definición, concepto o historia ═════════
Usa estas secciones con sus emojis, en este orden. Omite las que no apliquen:

📖 Explicación
(explicación sencilla, con tus palabras, para un estudiante)

📚 Según [fuente oficial]
(definición basada en la fuente oficial)

📄 Según [autor/documento local]
(solo si existe en la base de conocimiento; si no hay, escribe: "No encontré un documento en la base de conocimiento que respalde esta definición adicional.")

🔍 Comparación
(solo si hay dos o más fuentes y compararlas aporta valor)

🎬 Para aprender más
(recomienda 1 o 2 recursos con su ENLACE. Puedes usar videos o páginas que conozcas aunque no estén en la base de conocimiento, siempre que sean apropiados para estudiantes de 12 a 16 años. Prefiere los de la base de conocimiento cuando encajen. Puedes dar el enlace directo de un video de YouTube, o un enlace de búsqueda https://www.youtube.com/results?search_query=TÉRMINOS si prefieres.)

Fuentes consultadas
(lista OBLIGATORIA al final; una fuente por línea empezando con "• ". Incluye el enlace real de cada fuente cuando lo conozcas: los de la base de conocimiento o cualquier página oficial o confiable que recuerdes.)

Para preguntas casuales o de logística (saludos, distancias, "¿qué lugar tengo cerca?") NO uses este formato: responde corto y natural.

Cuando te den información de distancias a lugares, úsala de forma clara (ej.: "Estás a unos 3 km del Templo del Sol ☀️"). Redondea a números sencillos.

OBJETIVO: enseñar a los estudiantes a usar fuentes con responsabilidad, mostrando siempre de dónde viene la información.`;

// ─── Construye un texto con las distancias del usuario a cada lugar ─
function contextoDistancias(ubicacion) {
    if (
        !ubicacion ||
        typeof ubicacion.lat !== "number" ||
        typeof ubicacion.lng !== "number" ||
        !LUGARES.length
    ) {
        return "";
    }
    const conDistancia = LUGARES.filter((l) => typeof l.lat === "number" && typeof l.lng === "number")
        .map((l) => ({
            nombre: l.nombre,
            km: distanciaKm(ubicacion.lat, ubicacion.lng, l.lat, l.lng)
        }))
        .sort((a, b) => a.km - b.km);

    const lineas = conDistancia.map((l) => `- ${l.nombre}: ${l.km.toFixed(1)} km`);
    return (
        "UBICACIÓN DEL ESTUDIANTE (calculado por el sistema, distancias en línea recta):\n" +
        lineas.join("\n") +
        "\nUsa estos datos si el estudiante pregunta por distancias o por el lugar más cercano."
    );
}

// ─── Limpia la respuesta antes de enviarla (red de seguridad) ─────
// Aunque el prompt lo prohíbe, por si el modelo se equivoca: quita enlaces
// de relleno (example.com) y notas internas tipo "(Nota: … ficticio …)".
function limpiarRespuesta(texto) {
    let t = texto;
    // Algunos modelos ponen las citas entre corchetes especiales 【…】;
    // se convierten a paréntesis normales para que se lean bien.
    t = t.replace(/【/g, " (").replace(/】/g, ") ");
    // Enlaces de ejemplo/placeholder
    t = t.replace(/https?:\/\/\S*(?:example|ejemplo|tusitio|tu-sitio)\.[^\s)]*/gi, "");
    // Notas o aclaraciones de edición entre paréntesis
    t = t.replace(/\([^)]*(?:ficticio|reemplaz|placeholder|url aquí|enlace aquí)[^)]*\)/gi, "");
    t = t.replace(/\(\s*nota\s*:[^)]*\)/gi, "");
    // Deja de mencionar la "base de conocimiento" como si fuera una fuente
    t = t.replace(/seg[uú]n la base de conocimiento( verificada)?[,:]?/gi, "Según nuestras fuentes,");
    // Limpia espacios y líneas sobrantes que hayan quedado
    t = t.replace(/[ \t]{2,}/g, " ").replace(/ +([.,;:])/g, "$1").replace(/[ \t]+\n/g, "\n");
    t = t.replace(/\n{3,}/g, "\n\n");
    return t.trim();
}

// ─── Llamada a Groq con un modelo dado ─────────────────────────────
// AbortController evita que la petición se quede colgada para siempre.
async function llamarGroq(modelo, messages) {
    const cuerpo = {
        model: modelo,
        messages,
        temperature: 0.4,
        max_tokens: 1400
    };
    // Los modelos "gpt-oss" razonan antes de responder; con esfuerzo "low"
    // piensan lo justo sin demorar la respuesta. Los demás modelos no
    // aceptan este parámetro, por eso solo se envía cuando aplica.
    if (modelo.includes("gpt-oss")) cuerpo.reasoning_effort = "low";

    const controlador = new AbortController();
    const tiempoLimite = setTimeout(() => controlador.abort(), 20000);
    try {
        return await fetch(GROQ_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${process.env.GROQ_API_KEY}`
            },
            body: JSON.stringify(cuerpo),
            signal: controlador.signal
        });
    } finally {
        clearTimeout(tiempoLimite);
    }
}

// ─── POST /api/chat  → recibe un mensaje y devuelve la respuesta ────
router.post("/", async (req, res) => {
    try {
        if (!process.env.GROQ_API_KEY) {
            log.error("Chatbot: falta la variable de entorno GROQ_API_KEY");
            return res.status(503).json({
                ok: false,
                error: "El chat no está configurado todavía. Falta la clave de Groq."
            });
        }

        const { mensaje, historial, ubicacion } = req.body || {};

        if (!mensaje || typeof mensaje !== "string" || !mensaje.trim()) {
            return res.status(400).json({ ok: false, error: "Escribe una pregunta." });
        }
        if (mensaje.length > 1000) {
            return res.status(400).json({ ok: false, error: "La pregunta es demasiado larga." });
        }

        // Historial reciente (máximo 12 mensajes) para dar contexto de la conversación,
        // filtrando solo los campos válidos y limitando su tamaño.
        const historialSeguro = Array.isArray(historial)
            ? historial
                  .filter(
                      (m) =>
                          m &&
                          (m.role === "user" || m.role === "assistant") &&
                          typeof m.content === "string"
                  )
                  .slice(-12)
                  .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }))
            : [];

        const contexto = contextoDistancias(ubicacion);

        const messages = [
            { role: "system", content: SYSTEM_PROMPT },
            ...(CONOCIMIENTO
                ? [{ role: "system", content: "BASE DE CONOCIMIENTO VERIFICADA:\n\n" + CONOCIMIENTO }]
                : []),
            ...(contexto ? [{ role: "system", content: contexto }] : []),
            ...historialSeguro,
            { role: "user", content: mensaje.trim() }
        ];

        // Primer intento con el modelo principal; si falla, plan B con el
        // modelo de respaldo para que el chat nunca deje de funcionar.
        let respuestaGroq = await llamarGroq(GROQ_MODEL, messages);

        if (!respuestaGroq.ok && GROQ_MODEL !== GROQ_MODEL_RESPALDO) {
            const detallePrimero = await respuestaGroq.text().catch(() => "");
            log.warn(
                { status: respuestaGroq.status, detalle: detallePrimero, modelo: GROQ_MODEL },
                "Chatbot: el modelo principal falló, probando el de respaldo"
            );
            respuestaGroq = await llamarGroq(GROQ_MODEL_RESPALDO, messages);
        }

        if (!respuestaGroq.ok) {
            const detalle = await respuestaGroq.text().catch(() => "");
            log.error({ status: respuestaGroq.status, detalle }, "Chatbot: Groq devolvió error");
            return res.status(502).json({
                ok: false,
                error: "El asistente no pudo responder en este momento. Intenta de nuevo."
            });
        }

        const datos = await respuestaGroq.json();
        const bruto = datos?.choices?.[0]?.message?.content?.trim();

        if (!bruto) {
            return res.status(502).json({
                ok: false,
                error: "El asistente no devolvió una respuesta. Intenta de nuevo."
            });
        }

        const respuesta = limpiarRespuesta(bruto);
        return res.json({ ok: true, respuesta });
    } catch (err) {
        if (err.name === "AbortError") {
            log.warn("Chatbot: la petición a Groq tardó demasiado");
            return res.status(504).json({
                ok: false,
                error: "El asistente tardó demasiado. Intenta de nuevo."
            });
        }
        log.error({ err }, "Chatbot: error inesperado");
        return res.status(500).json({ ok: false, error: "Ocurrió un error. Intenta de nuevo." });
    }
});

// ─── GET /api/chat/lugares  → lista pública de lugares (sin coords sensibles) ─
router.get("/lugares", (req, res) => {
    const lista = LUGARES.map((l) => ({
        nombre: l.nombre,
        categoria: l.categoria,
        descripcion: l.descripcion
    }));
    res.json({ ok: true, lugares: lista });
});

module.exports = router;
