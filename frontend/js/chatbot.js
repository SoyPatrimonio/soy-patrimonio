/* chatbot.js — Widget del chatbot de patrimonio "soy patri"
   Soy Patrimonio.

   Se arma solo: crea su propio botón flotante, su ventana y carga su CSS.
   Para usarlo en una página, basta con incluir al final del <body>:
       <script src="/js/chatbot.js?v=8" defer></script>

   Habla con el backend en POST /api/chat. Pide la ubicación del navegador
   (con permiso) SOLO para calcular a qué distancia está el estudiante de
   los lugares patrimoniales. No se guarda en ningún lado. */

(function () {
    "use strict";

    // Evita cargarlo dos veces si por error se incluye repetido.
    if (window.__spChatCargado) return;
    window.__spChatCargado = true;

    const API_URL = "/api/chat";
    const AVATAR = "/imagenes/soypatri.png?v=1";
    const historial = [];   // memoria corta de la conversación
    let ubicacion = null;   // { lat, lng } si el estudiante da permiso
    let enviando = false;
    let ultimoTipo = null;  // para agrupar mensajes seguidos del bot

    // ── Carga el CSS del widget ───────────────────────────────────
    (function cargarCSS() {
        if (document.querySelector('link[data-sp-chat-css]')) return;
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/css/chatbot.css?v=7";
        link.setAttribute("data-sp-chat-css", "");
        document.head.appendChild(link);
    })();

    // ── Construye el HTML del widget ──────────────────────────────
    const cont = document.createElement("div");
    cont.className = "sp-chat";
    cont.innerHTML = `
        <button class="sp-chat-boton" type="button" aria-label="Abrir el chat de patrimonio" title="¿Preguntas sobre patrimonio?">
            <img class="sp-chat-boton-img" src="/imagenes/soypatri.png?v=1" alt="" width="62" height="62" />
        </button>
        <section class="sp-chat-ventana" role="dialog" aria-label="Chat de patrimonio soy patri" hidden>
            <header class="sp-chat-header">
                <div class="sp-chat-header-avatar">
                    <img class="sp-chat-header-icono" src="/imagenes/soypatri.png?v=1" alt="" width="42" height="42" />
                    <span class="sp-chat-online" aria-hidden="true"></span>
                </div>
                <div class="sp-chat-header-texto">
                    <strong>soy patri</strong>
                    <span>En línea · Tu guía del patrimonio</span>
                </div>
                <button class="sp-chat-cerrar" type="button" aria-label="Cerrar el chat">&times;</button>
            </header>
            <div class="sp-chat-mensajes" aria-live="polite"></div>
            <div class="sp-chat-sugerencias"></div>
            <form class="sp-chat-form" autocomplete="off">
                <input class="sp-chat-input" type="text" maxlength="1000"
                       placeholder="Escribe tu pregunta…" aria-label="Escribe tu pregunta" />
                <button class="sp-chat-enviar" type="submit" aria-label="Enviar">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4l17.45-7.48a1 1 0 0 0 0-1.84L3.4 3.6a1 1 0 0 0-1.39 1.2L4.1 11.1 14 12l-9.9.9-2.09 6.3a1 1 0 0 0 1.39 1.2z"/></svg>
                </button>
            </form>
        </section>
    `;
    document.body.appendChild(cont);

    // ── Referencias a los elementos ───────────────────────────────
    const boton = cont.querySelector(".sp-chat-boton");
    const ventana = cont.querySelector(".sp-chat-ventana");
    const cerrar = cont.querySelector(".sp-chat-cerrar");
    const zonaMsgs = cont.querySelector(".sp-chat-mensajes");
    const zonaSugerencias = cont.querySelector(".sp-chat-sugerencias");
    const form = cont.querySelector(".sp-chat-form");
    const input = cont.querySelector(".sp-chat-input");
    const btnEnviar = cont.querySelector(".sp-chat-enviar");

    const SUGERENCIAS = [
        "¿Qué es el Templo del Sol? ☀️",
        "¿Qué lugar patrimonial tengo más cerca?",
        "Cuéntame una leyenda muisca",
        "¿Por qué la Laguna de Tota era sagrada?"
    ];

    let abierto = false;
    let inicioMostrado = false;

    // ── Burbuja "teaser" que invita a preguntar ───────────────────
    let teaser = null;
    function teaserDescartado() {
        try { return localStorage.getItem("spChatTeaser") === "no"; } catch (e) { return false; }
    }
    function recordarDescarte() {
        try { localStorage.setItem("spChatTeaser", "no"); } catch (e) { /* sin problema */ }
    }
    function quitarTeaser(recordar) {
        if (recordar) recordarDescarte();
        if (!teaser) return;
        const t = teaser;
        teaser = null;
        t.setAttribute("data-cerrando", "1");
        setTimeout(() => t.remove(), 260);
    }
    function mostrarTeaser() {
        if (teaser || abierto || teaserDescartado()) return;
        teaser = document.createElement("div");
        teaser.className = "sp-chat-teaser";
        teaser.setAttribute("role", "button");
        teaser.setAttribute("tabindex", "0");
        teaser.innerHTML =
            '<button class="sp-chat-teaser-cerrar" type="button" aria-label="Cerrar aviso">&times;</button>' +
            "<span>¡Hola! 👋 ¿Dudas sobre el <strong>patrimonio</strong>? Pregúntame.</span>";
        teaser.querySelector(".sp-chat-teaser-cerrar").addEventListener("click", (e) => {
            e.stopPropagation();
            quitarTeaser(true);
        });
        teaser.addEventListener("click", () => abrir());
        teaser.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(); }
        });
        cont.appendChild(teaser);
    }

    // ── Abrir / cerrar ────────────────────────────────────────────
    function abrir() {
        quitarTeaser(true);
        ventana.hidden = false;
        abierto = true;
        input.focus();
        if (!inicioMostrado) {
            inicioMostrado = true;
            agregarMensaje(
                "bot",
                "¡Hola! 👋 soy patri por aquí. Puedo contarte sobre el patrimonio de Sogamoso y el valle de Sugamuxi: lugares, historia, cultura muisca y leyendas. Si me das permiso de ubicación, también te digo qué tan lejos estás de cada lugar. ¿Qué quieres saber?"
            );
            mostrarSugerencias();
            pedirUbicacion();
        }
    }
    function cerrarVentana() {
        ventana.hidden = true;
        abierto = false;
        boton.focus();
    }
    boton.addEventListener("click", () => (abierto ? cerrarVentana() : abrir()));
    cerrar.addEventListener("click", cerrarVentana);
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && abierto) cerrarVentana();
    });

    // Escapa HTML para que el texto del bot no pueda inyectar etiquetas.
    function escaparHtml(s) {
        return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    // Convierte el texto del bot en HTML seguro: enlaces (markdown y sueltos)
    // y **negrita**. Los enlaces se guardan como fichas para no procesarlos dos veces.
    function formatearBot(texto) {
        let t = escaparHtml(texto);
        const enlaces = [];
        const ficha = (html) => "@@L" + (enlaces.push(html) - 1) + "@@";
        // 1) Enlaces en formato markdown: [texto](https://…)
        t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, txt, url) =>
            ficha(`<a href="${url}" target="_blank" rel="noopener noreferrer">${txt}</a>`)
        );
        // 2) URLs sueltas
        t = t.replace(/(https?:\/\/[^\s<]+)/g, (url) => {
            let fin = "";
            const m = url.match(/[.,;:)\]]+$/); // no incluir la puntuación final en el enlace
            if (m) { fin = m[0]; url = url.slice(0, -fin.length); }
            return ficha(`<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`) + fin;
        });
        // 3) Negrita
        t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
        // 4) Restaura los enlaces guardados
        t = t.replace(/@@L([0-9]+)@@/g, (m, i) => enlaces[Number(i)]);
        return t;
    }

    function scrollAbajo() {
        zonaMsgs.scrollTop = zonaMsgs.scrollHeight;
    }

    // Crea el avatar de soy patri. Si el mensaje anterior también fue del bot,
    // lo deja invisible (pero ocupando espacio) para agrupar los mensajes.
    function crearAvatar(agrupado) {
        const av = document.createElement("img");
        av.className = "sp-chat-avatar" + (agrupado ? " sp-chat-avatar-oculto" : "");
        av.src = AVATAR;
        av.alt = "";
        av.width = 28;
        av.height = 28;
        return av;
    }

    // ── Pinta un mensaje en la conversación ───────────────────────
    function agregarMensaje(tipo, texto) {
        // Los errores van centrados, sin avatar ni fila.
        if (tipo === "error") {
            const div = document.createElement("div");
            div.className = "sp-chat-msg sp-chat-msg-error";
            div.textContent = texto;
            zonaMsgs.appendChild(div);
            ultimoTipo = null;
            scrollAbajo();
            return div;
        }

        const row = document.createElement("div");
        row.className = "sp-chat-row " + (tipo === "user" ? "sp-chat-row-user" : "sp-chat-row-bot");

        if (tipo === "bot") row.appendChild(crearAvatar(ultimoTipo === "bot"));

        const div = document.createElement("div");
        div.className = "sp-chat-msg " + (tipo === "user" ? "sp-chat-msg-user" : "sp-chat-msg-bot");
        if (tipo === "bot") div.innerHTML = formatearBot(texto);
        else div.textContent = texto;
        row.appendChild(div);

        zonaMsgs.appendChild(row);
        ultimoTipo = tipo;
        scrollAbajo();
        return div;
    }

    function mostrarSugerencias() {
        zonaSugerencias.innerHTML = "";
        SUGERENCIAS.forEach((texto) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "sp-chat-sugerencia";
            b.textContent = texto;
            b.addEventListener("click", () => {
                input.value = texto;
                form.requestSubmit();
            });
            zonaSugerencias.appendChild(b);
        });
    }
    function ocultarSugerencias() {
        zonaSugerencias.innerHTML = "";
    }

    // Indicador "escribiendo…" (fila del bot, con su avatar)
    function mostrarTyping() {
        const row = document.createElement("div");
        row.className = "sp-chat-row sp-chat-row-bot";
        row.appendChild(crearAvatar(ultimoTipo === "bot"));
        const div = document.createElement("div");
        div.className = "sp-chat-typing";
        div.innerHTML = "<span></span><span></span><span></span>";
        row.appendChild(div);
        zonaMsgs.appendChild(row);
        scrollAbajo();
        return row;
    }

    // ── Ubicación del navegador (opcional) ────────────────────────
    function pedirUbicacion() {
        if (!("geolocation" in navigator)) return;
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                ubicacion = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            },
            () => {
                // El estudiante no dio permiso: el chat funciona igual,
                // solo que no podrá calcular distancias.
                ubicacion = null;
            },
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
        );
    }

    // ── Enviar mensaje al backend ─────────────────────────────────
    async function enviar(mensaje) {
        if (enviando || !mensaje.trim()) return;
        enviando = true;
        btnEnviar.disabled = true;
        ocultarSugerencias();

        agregarMensaje("user", mensaje);
        historial.push({ role: "user", content: mensaje });

        const typing = mostrarTyping();

        try {
            const resp = await fetch(API_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    mensaje,
                    historial: historial.slice(-12),
                    ubicacion
                })
            });
            const datos = await resp.json().catch(() => ({}));
            typing.remove();

            if (resp.ok && datos.ok && datos.respuesta) {
                agregarMensaje("bot", datos.respuesta);
                historial.push({ role: "assistant", content: datos.respuesta });
            } else {
                agregarMensaje("error", datos.error || "No pude responder. Intenta de nuevo. 🙏");
            }
        } catch (err) {
            typing.remove();
            agregarMensaje("error", "No hay conexión con el asistente. Revisa tu internet e intenta de nuevo.");
        } finally {
            enviando = false;
            btnEnviar.disabled = false;
            input.focus();
        }
    }

    form.addEventListener("submit", (e) => {
        e.preventDefault();
        const texto = input.value.trim();
        if (!texto) return;
        input.value = "";
        enviar(texto);
    });

    // Tras unos segundos, invita a preguntar (una sola vez).
    setTimeout(mostrarTeaser, 4200);
})();
