// js/cookies.js — Aviso de cookies y carga condicionada de la analítica
//
// Qué problema resuelve:
// Las cookies de medición (Google Analytics) solo pueden instalarse DESPUÉS
// de que la persona las acepte. Cargar el script de Analytics nada más abrir
// la página y preguntar luego no sirve de nada: la cookie ya está puesta.
//
// Por eso aquí se hace al revés:
//   1. La página carga sin ningún script de terceros.
//   2. Se muestra el aviso con dos botones de igual peso visual
//      ("Aceptar" y "Rechazar"): la ley exige que rechazar sea tan fácil
//      como aceptar, así que no hay un botón grande y otro escondido.
//   3. Solo si se acepta se carga Analytics.
//
// La decisión se guarda en el navegador (localStorage) durante 6 meses y se
// puede cambiar desde el enlace "Cookies" del pie de página.
//
// El identificador de Analytics NO está escrito aquí: lo sirve el servidor en
// /api/config-publica, leyéndolo de la variable de entorno GA4_MEASUREMENT_ID.
// Si esa variable está vacía, no se carga nada de analítica.

(function () {
    "use strict";

    var CLAVE = "sp_consentimiento";
    var MESES_VALIDEZ = 6;
    var MS_VALIDEZ = MESES_VALIDEZ * 30 * 24 * 60 * 60 * 1000;

    // ─────────────────────────────────────────────────────────
    // Lectura y escritura de la decisión
    // ─────────────────────────────────────────────────────────

    /** @returns {{medicion: boolean, fecha: number}|null} */
    function leerDecision() {
        try {
            var bruto = localStorage.getItem(CLAVE);
            if (!bruto) return null;
            var d = JSON.parse(bruto);
            if (!d || typeof d.medicion !== "boolean") return null;
            // Caducada: se vuelve a preguntar.
            if (Date.now() - (d.fecha || 0) > MS_VALIDEZ) return null;
            return d;
        } catch (e) {
            // Navegación privada o almacenamiento bloqueado: se trata como
            // "aún no ha decidido", nunca como "ha aceptado".
            return null;
        }
    }

    function guardarDecision(medicion) {
        try {
            localStorage.setItem(CLAVE, JSON.stringify({ medicion: medicion, fecha: Date.now() }));
        } catch (e) { /* si no se puede guardar, se volverá a preguntar */ }
    }

    function borrarAnalytics() {
        // Al rechazar después de haber aceptado, se limpian las cookies que
        // Analytics hubiera dejado puestas.
        document.cookie.split(";").forEach(function (c) {
            var nombre = c.split("=")[0].trim();
            if (nombre.indexOf("_ga") === 0 || nombre === "_gid") {
                var host = location.hostname;
                var dominios = ["", host, "." + host, "." + host.split(".").slice(-2).join(".")];
                dominios.forEach(function (d) {
                    document.cookie = nombre + "=; Max-Age=0; path=/" + (d ? "; domain=" + d : "");
                });
            }
        });
    }

    // ─────────────────────────────────────────────────────────
    // Analítica (solo si se acepta)
    // ─────────────────────────────────────────────────────────

    var analyticsCargado = false;

    function cargarAnalytics(idMedicion) {
        if (analyticsCargado || !idMedicion) return;
        analyticsCargado = true;

        var s = document.createElement("script");
        s.async = true;
        s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(idMedicion);
        document.head.appendChild(s);

        window.dataLayer = window.dataLayer || [];
        function gtag() { window.dataLayer.push(arguments); }
        window.gtag = gtag;

        gtag("js", new Date());
        gtag("config", idMedicion, {
            // Sin esto Analytics guarda la IP completa. Recortarla es lo
            // mínimo exigible cuando quien visita es menor de edad.
            anonymize_ip: true,
            // No se usa para publicidad ni para crear perfiles.
            allow_google_signals: false,
            allow_ad_personalization_signals: false
        });
    }

    /** Pide al servidor el id de medición. Vacío = no hay analítica. */
    function obtenerIdMedicion() {
        return fetch("/api/config-publica")
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) { return (d && d.ok && d.ga4) ? d.ga4 : ""; })
            .catch(function () { return ""; });
    }

    function aplicar(medicion) {
        if (!medicion) return;
        obtenerIdMedicion().then(cargarAnalytics);
    }

    // ─────────────────────────────────────────────────────────
    // El aviso
    // ─────────────────────────────────────────────────────────

    function construirAviso() {
        var banner = document.createElement("div");
        banner.className = "aviso-cookies";
        banner.id = "aviso-cookies";
        // role="dialog" + aria-labelledby para que un lector de pantalla lo
        // anuncie como lo que es: algo que pide una respuesta.
        banner.setAttribute("role", "dialog");
        banner.setAttribute("aria-labelledby", "aviso-cookies-titulo");
        banner.setAttribute("aria-describedby", "aviso-cookies-texto");

        banner.innerHTML =
            '<div class="aviso-cookies-caja">' +
                '<div class="aviso-cookies-texto">' +
                    '<h2 id="aviso-cookies-titulo">Cookies en esta web</h2>' +
                    '<p id="aviso-cookies-texto">' +
                        'Usamos cookies necesarias para que puedas iniciar sesión. ' +
                        'Nos gustaría usar además unas de medición para saber qué secciones ' +
                        'se visitan más. Solo se instalan si las aceptas. ' +
                        '<a href="/privacidad.html">Más información</a>.' +
                    '</p>' +
                '</div>' +
                '<div class="aviso-cookies-botones">' +
                    '<button type="button" class="aviso-cookies-btn rechazar" data-cookies="rechazar">Solo las necesarias</button>' +
                    '<button type="button" class="aviso-cookies-btn aceptar" data-cookies="aceptar">Aceptar todas</button>' +
                '</div>' +
            '</div>';

        banner.addEventListener("click", function (ev) {
            var accion = ev.target.getAttribute && ev.target.getAttribute("data-cookies");
            if (!accion) return;

            var acepta = accion === "aceptar";
            guardarDecision(acepta);
            if (acepta) aplicar(true);
            else borrarAnalytics();

            cerrarAviso();
        });

        return banner;
    }

    function mostrarAviso() {
        if (document.getElementById("aviso-cookies")) return;
        var banner = construirAviso();
        document.body.appendChild(banner);

        // Pequeño retraso para que la animación de entrada se vea.
        requestAnimationFrame(function () { banner.classList.add("visible"); });

        // El foco va al aviso para que quien navega con teclado lo encuentre.
        var primerBoton = banner.querySelector(".aviso-cookies-btn");
        if (primerBoton) primerBoton.focus({ preventScroll: true });
    }

    function cerrarAviso() {
        var banner = document.getElementById("aviso-cookies");
        if (!banner) return;
        banner.classList.remove("visible");
        setTimeout(function () { banner.remove(); }, 250);
    }

    // ─────────────────────────────────────────────────────────
    // Arranque
    // ─────────────────────────────────────────────────────────

    function iniciar() {
        var decision = leerDecision();

        if (decision) {
            aplicar(decision.medicion);
        } else {
            mostrarAviso();
        }

        // Enlace "Cookies" del pie: vuelve a abrir el aviso para cambiar de idea.
        document.addEventListener("click", function (ev) {
            var enlace = ev.target.closest && ev.target.closest("[data-abrir-cookies]");
            if (!enlace) return;
            ev.preventDefault();
            try { localStorage.removeItem(CLAVE); } catch (e) { /* vacío */ }
            mostrarAviso();
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", iniciar);
    } else {
        iniciar();
    }

    window.Cookies = {
        decision: leerDecision,
        abrirAviso: mostrarAviso
    };
})();
