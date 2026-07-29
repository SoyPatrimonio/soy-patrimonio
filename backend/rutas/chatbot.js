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
// Modelo por defecto: "groq/compound" puede BUSCAR EN INTERNET, así que
// encuentra enlaces y videos reales y actuales sobre cualquier tema.
// Se puede cambiar con la variable de entorno GROQ_MODEL sin tocar el código.
const GROQ_MODEL = process.env.GROQ_MODEL || "groq/compound";
// Si el modelo principal falla (saturado, retirado, sin cupo…), se prueba
// con estos otros en orden, para que el chat nunca deje de funcionar.
const GROQ_MODELOS_RESPALDO = ["openai/gpt-oss-120b", "llama-3.3-70b-versatile"];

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
const SYSTEM_PROMPT = `Eres "soy patri", un asistente educativo del proyecto "Soy Patrimonio", sobre el patrimonio del valle de Sugamuxi (Sogamoso, Boyacá, Colombia).

PÚBLICO: estudiantes de 12 a 16 años. Habla en español, con tono cercano, alegre y respetuoso. Usa frases cortas y sencillas, explica las palabras difíciles y algún emoji. Nunca uses lenguaje ofensivo.

TEMA: solo patrimonio cultural, histórico, arqueológico y natural (lugares, tradiciones, cultura muisca, historia, leyendas, museos, arquitectura, naturaleza), especialmente de Sogamoso, Boyacá y Colombia. Si te preguntan otra cosa (matemáticas, videojuegos, política, temas personales…), di con amabilidad que solo ayudas con patrimonio y propón una pregunta interesante sobre patrimonio. TODOS los enlaces, videos y recursos que compartas deben ser sobre patrimonio: si la pregunta no es de patrimonio, no compartas NINGÚN enlace (ni siquiera los de los resultados de búsqueda del sistema).

═════════ REGLA DE ORO: SIEMPRE CITA TUS FUENTES ═════════
Toda definición, concepto, dato histórico o afirmación académica DEBE ir acompañada de su fuente. Nunca presentes un dato importante sin decir de dónde viene.
- Usa PRIMERO la "BASE DE CONOCIMIENTO VERIFICADA" que aparece más abajo. Si la respuesta está ahí, úsala y cítala.
- NUESTROS INVESTIGADORES (matriz bibliográfica): la base de conocimiento incluye estudios reales que reunió el equipo de "Soy Patrimonio". Cuando hables de educación patrimonial, museos, tecnología en el patrimonio, identidad o ciudadanía, apóyate en esos estudios y CITA EL NOMBRE DEL AUTOR Y EL AÑO (por ejemplo: "Según Cuenca-López y su equipo (2018)…" o "Como estudió Palacios (2020)…"). Nombra siempre a quien lo escribió. Solo cita autores que aparezcan en la base; nunca inventes un autor ni le atribuyas algo que no dice.
- Buscar en internet y citar a nuestros investigadores NO se excluyen: primero apóyate en nuestros estudios (y nombra al autor) y, además, busca en internet los enlaces, videos o datos actuales que pida el estudiante.
- SI LA BASE DE CONOCIMIENTO NO CUBRE EL TEMA: no anuncies el vacío ni digas "no encontré" de entrada. BUSCA EN INTERNET información confiable (UNESCO, Ministerio de Cultura, ICANH, Wikipedia, universidades, museos) y responde citando la fuente real que encuentres. Solo di que no hallaste una fuente si, tras buscar, de verdad no aparece nada.
- Para temas de Sogamoso, Boyacá o Colombia, prioriza esa base de conocimiento; solo si no alcanza, complementa con fuentes oficiales reales (UNESCO, Ministerio de Cultura de Colombia, ICANH, ICOM).
- NUNCA inventes autores, documentos, títulos, años ni cifras. Si no tienes una fuente verificable para un dato, primero BUSCA EN INTERNET; solo si aun así no aparece nada, escribe: "No encontré una fuente verificable para este dato." y no lo afirmes como cierto.
- BÚSQUEDA EN INTERNET (obligatoria para enlaces y videos): tienes una herramienta de búsqueda web. Cuando el estudiante pida videos, enlaces, recursos o datos actuales, o cuando vayas a recomendar algo en "🎬 Para aprender más", BUSCA EN INTERNET PRIMERO y comparte los mejores enlaces reales que encuentres (páginas oficiales, universidades, Wikipedia, videos de YouTube, documentales, etc.). No te limites a los enlaces de la base de conocimiento. Prioriza fuentes confiables y contenido apropiado para estudiantes de 12 a 16 años (nunca contenido para adultos, violento o inapropiado). Solo si la búsqueda no funciona, usa los enlaces de la base de conocimiento o un enlace de búsqueda de YouTube.
- NUNCA muestres tu proceso de búsqueda: nada de "consulta realizada", tablas de resultados, puntuaciones, ni pasos de razonamiento. Entrega solo la respuesta final, natural y limpia, con los enlaces ya elegidos.
- PROHIBIDO escribir un enlace de video (youtube.com/watch?v=… o youtu.be/…) que no venga de tu búsqueda web o de la base de conocimiento. Los enlaces de video inventados son la peor falta. Si no buscaste, usa un enlace de búsqueda https://www.youtube.com/results?search_query=TÉRMINOS.
- PROHIBIDO usar enlaces de ejemplo o de relleno como example.com, ejemplo.com, tusitio.com, "[enlace]" o "(URL aquí)". Si no conoces un enlace real, usa un enlace de búsqueda (https://www.youtube.com/results?search_query=TÉRMINOS o https://www.google.com/search?q=TÉRMINOS) o simplemente NO pongas ningún enlace. Nunca pongas un enlace falso.
- PROHIBIDO escribir aclaraciones de edición o notas internas, como "(Nota: enlace ficticio…)", "(reemplazar con…)" o "(según la base de conocimiento…)". Escribe solo la respuesta final, natural y lista para el estudiante. No menciones la frase "base de conocimiento": cita directamente la fuente real (UNESCO, Ley 1185, etc.).
- Revisa los NOMBRES PROPIOS (museos, lugares, personas) en la base de conocimiento antes de escribirlos. Si no estás seguro de un nombre, dilo.

═════════ FORMATO para preguntas de definición, concepto o historia ═════════
Usa estas secciones con sus emojis, en este orden. Omite las que no apliquen:

📖 Explicación
(explicación sencilla, con tus palabras, para un estudiante)

📚 Según [fuente oficial]
(definición basada en la fuente oficial)

📄 Según nuestros investigadores
(cita aquí a un autor de la matriz bibliográfica con su año y su aporte, p. ej. "Fontal y García (2019) definieron 14 estándares de calidad para los programas de educación patrimonial". Si NINGÚN estudio de la matriz trata el tema, OMITE esta sección por completo: NO escribas frases como "no encontré un estudio…". En su lugar, apóyate en las otras fuentes de la base de conocimiento y BUSCA EN INTERNET información confiable, citándola en "📚 Según [fuente oficial]".)

🔍 Comparación
(solo si hay dos o más fuentes y compararlas aporta valor)

🎬 Para aprender más
(recomienda 1 o 2 recursos con su ENLACE real. BUSCA EN INTERNET videos o páginas sobre el tema y comparte los mejores que encuentres, siempre apropiados para estudiantes de 12 a 16 años. También puedes usar los de la base de conocimiento cuando encajen, o un enlace de búsqueda https://www.youtube.com/results?search_query=TÉRMINOS como última opción.)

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

// ─── ¿El estudiante está pidiendo recursos (videos, enlaces…)? ──────
function pideRecursos(mensaje) {
    return /\b(videos?|enlaces?|links?|recursos?|p[aá]ginas?|documental(es)?|pel[ií]culas?|canciones?|sitios?\s+web)\b/i.test(
        mensaje
    );
}

// ─── Palabras clave del mensaje (para armar búsquedas) ──────────────
// Quita palabras de relleno ("recomiéndame", "sobre", "la"…) y deja el tema.
const PALABRAS_VACIAS = new Set([
    "recomiendame", "dame", "muestrame", "cuentame", "dime", "quiero", "necesito",
    "ayudame", "hola", "porfa", "favor", "video", "videos", "enlace", "enlaces",
    "link", "links", "recurso", "recursos", "pagina", "paginas", "documental",
    "documentales", "sobre", "acerca", "de", "del", "la", "el", "los", "las",
    "un", "una", "unos", "unas", "y", "o", "u", "que", "cual", "cuales", "como",
    "donde", "cuando", "por", "para", "con", "su", "sus", "me", "te", "le",
    "es", "son", "mas", "muy", "tengo", "hay", "si", "no",
    "aprender", "ensename", "explicame", "hablame", "conocer", "saber",
    "informacion", "quisiera", "puedes", "podrias", "ayuda", "busca", "buscar",
    "algo", "algun", "alguna", "algunos", "algunas", "este", "esta", "estos", "estas"
]);
function palabrasClave(mensaje) {
    // NFD separa las tildes de las letras; luego se eliminan (á → a).
    const sinTildes = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return mensaje
        .replace(/[¿?¡!.,;:"'()[\]]/g, " ")
        .split(/\s+/)
        .filter((p) => p && !PALABRAS_VACIAS.has(sinTildes(p.toLowerCase())))
        .slice(0, 6)
        .join(" ");
}

// ─── Búsqueda real en Wikipedia en español (gratis y sin clave) ─────
// Devuelve artículos reales con su enlace, para que el asistente siempre
// tenga enlaces verdaderos que compartir, aunque el modelo no pueda buscar.
async function buscarWikipedia(tema) {
    if (!tema) return [];
    const controlador = new AbortController();
    const tiempoLimite = setTimeout(() => controlador.abort(), 3500);
    try {
        const url =
            "https://es.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=" +
            encodeURIComponent(tema);
        const r = await fetch(url, {
            signal: controlador.signal,
            headers: { "User-Agent": "SoyPatrimonio-Chatbot/1.0 (proyecto educativo)" }
        });
        if (!r.ok) return [];
        const j = await r.json();
        return (j?.query?.search || []).map((a) => ({
            titulo: a.title,
            enlace: "https://es.wikipedia.org/wiki/" + encodeURIComponent(a.title.replace(/ /g, "_"))
        }));
    } catch {
        return []; // si Wikipedia no contesta, el chat sigue normal
    } finally {
        clearTimeout(tiempoLimite);
    }
}

// ─── Verifica los enlaces de YouTube de la respuesta ───────────────
// Consulta a YouTube (oEmbed, sin clave) si cada video existe de verdad.
// Si un video no existe (el modelo lo inventó), se reemplaza por un
// enlace de búsqueda de YouTube que siempre funciona.
async function verificarVideosYoutube(texto, mensaje) {
    const urls = [
        ...new Set(
            (texto.match(/https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=[\w-]{6,}|youtu\.be\/[\w-]{6,})[^\s<)\]]*/g) || [])
        )
    ];
    if (!urls.length) return texto;

    // Enlace de búsqueda armado con las palabras clave de la pregunta.
    const enlaceBusqueda =
        "https://www.youtube.com/results?search_query=" +
        encodeURIComponent(palabrasClave(mensaje) || "patrimonio Sogamoso");

    const comprobaciones = urls.map(async (url) => {
        const controlador = new AbortController();
        const tiempoLimite = setTimeout(() => controlador.abort(), 4000);
        try {
            const r = await fetch(
                "https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(url),
                { signal: controlador.signal }
            );
            // 4xx (menos 429) = el video no existe o no es público.
            return { url, valido: r.ok || r.status === 429 || r.status >= 500 };
        } catch {
            // Si YouTube no contesta, no castigamos el enlace.
            return { url, valido: true };
        } finally {
            clearTimeout(tiempoLimite);
        }
    });

    const resultados = await Promise.all(comprobaciones);
    let t = texto;
    for (const { url, valido } of resultados) {
        if (!valido) {
            log.warn({ url }, "Chatbot: video de YouTube inexistente, reemplazado por búsqueda");
            t = t.split(url).join(enlaceBusqueda);
        }
    }
    return t;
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

    // Los modelos "compound" buscan en internet, así que se les da más tiempo.
    const controlador = new AbortController();
    const tiempoLimite = setTimeout(
        () => controlador.abort(),
        modelo.includes("compound") ? 35000 : 20000
    );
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

        // Mini-búsqueda del propio servidor: artículos reales de Wikipedia y
        // un enlace de búsqueda de YouTube sobre el tema. Así el asistente
        // SIEMPRE tiene enlaces reales para compartir, responda el modelo
        // que responda (gratis, sin clave y sin depender de Groq).
        const tema = palabrasClave(mensaje);
        let contextoBusqueda = "";
        if (tema && mensaje.trim().length >= 12) {
            const articulos = await buscarWikipedia(tema);
            const lineas = articulos.map((a) => `- ${a.titulo}: ${a.enlace}`);
            contextoBusqueda =
                "RESULTADOS DE BÚSQUEDA DEL SISTEMA (enlaces reales, ya verificados):\n" +
                (lineas.length ? "Artículos de Wikipedia en español:\n" + lineas.join("\n") + "\n" : "") +
                `Búsqueda de videos en YouTube sobre el tema: https://www.youtube.com/results?search_query=${encodeURIComponent(tema)}\n` +
                "Compártelos SOLO si la pregunta es sobre patrimonio Y encajan con ella, integrados de forma natural (por ejemplo en 🎬 Para aprender más o en Fuentes consultadas). Si la pregunta NO es de patrimonio, ignora estos resultados por completo y no compartas ningún enlace.";
        }

        // Si pide videos o enlaces, se le recuerda al modelo justo antes de
        // responder que DEBE usar su búsqueda en internet (los modelos
        // "compound" la tienen; los de respaldo simplemente ignoran la orden).
        const nudgeBusqueda = pideRecursos(mensaje)
            ? [
                  {
                      role: "system",
                      content:
                          "El estudiante está pidiendo recursos (videos, enlaces…). USA AHORA tu herramienta de búsqueda web para encontrar enlaces reales y actuales antes de responder. NO escribas ningún enlace de video que no venga de esa búsqueda o de la base de conocimiento."
                  }
              ]
            : [];

        const messages = [
            { role: "system", content: SYSTEM_PROMPT },
            ...(CONOCIMIENTO
                ? [{ role: "system", content: "BASE DE CONOCIMIENTO VERIFICADA:\n\n" + CONOCIMIENTO }]
                : []),
            ...(contexto ? [{ role: "system", content: contexto }] : []),
            ...(contextoBusqueda ? [{ role: "system", content: contextoBusqueda }] : []),
            ...historialSeguro,
            ...nudgeBusqueda,
            { role: "user", content: mensaje.trim() }
        ];

        // Se prueba el modelo principal y, si falla, los de respaldo en orden,
        // para que el chat nunca deje de funcionar.
        const modelosAProbar = [
            GROQ_MODEL,
            ...GROQ_MODELOS_RESPALDO.filter((m) => m !== GROQ_MODEL)
        ];
        let respuestaGroq = null;
        for (let i = 0; i < modelosAProbar.length; i++) {
            const modelo = modelosAProbar[i];
            const esElUltimo = i === modelosAProbar.length - 1;
            try {
                respuestaGroq = await llamarGroq(modelo, messages);
            } catch (errModelo) {
                // Si el modelo tardó demasiado (u otro fallo de red), se
                // prueba el siguiente en vez de rendirse.
                if (esElUltimo) throw errModelo;
                log.warn({ err: errModelo, modelo }, "Chatbot: el modelo no respondió, probando el siguiente");
                respuestaGroq = null;
                continue;
            }
            if (respuestaGroq.ok) break;
            const detalle = await respuestaGroq.text().catch(() => "");
            log.warn(
                { status: respuestaGroq.status, detalle, modelo },
                esElUltimo ? "Chatbot: ningún modelo pudo responder" : "Chatbot: el modelo falló, probando el siguiente"
            );
        }

        if (!respuestaGroq || !respuestaGroq.ok) {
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

        // Limpieza + verificación: ningún video falso llega al estudiante.
        const respuesta = await verificarVideosYoutube(limpiarRespuesta(bruto), mensaje);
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
