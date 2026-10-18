// js/anti-bots.js — Protección contra robots de spam en los formularios
//
// Qué problema resuelve:
// Los formularios públicos (registro, comentarios, contacto) los encuentran
// programas automáticos que recorren internet rellenando todo lo que ven.
// Sin ninguna defensa, el muro de comentarios se llena de publicidad en
// cuestión de días.
//
// Por qué no un CAPTCHA:
// Un CAPTCHA molesta a quien sí es una persona —y aquí quien escribe suele
// ser un estudiante de colegio—, además de mandar datos de los visitantes a
// un tercero. Estas dos técnicas no se ven, no piden nada y frenan a la
// práctica totalidad de los bots corrientes:
//
//   1. Campo trampa (honeypot): un campo escondido que una persona nunca ve
//      y, por tanto, nunca rellena. Los bots rellenan todo. Si llega con
//      contenido, el servidor descarta el envío.
//
//   2. Tiempo mínimo: se apunta cuándo se cargó la página. Un bot envía el
//      formulario en milisegundos; una persona tarda segundos.
//
// La comprobación de verdad está en el servidor
// (backend/middleware/validacion.js). Este archivo solo se encarga de poner
// los campos y de que no estorben.
//
// Uso:
//   <script src="/js/anti-bots.js"></script>
//
//   fetch("/api/registro", {
//       method: "POST",
//       headers: { "Content-Type": "application/json" },
//       body: JSON.stringify({ ...datos, ...AntiBots.campos() })
//   });

(function (global) {
    "use strict";

    // Momento en que se cargó la página.
    var CARGA = Date.now();

    var NOMBRE_TRAMPA = "website";
    var ID_TRAMPA = "campo-trampa-antibots";

    // El campo se esconde con CSS, no con `type="hidden"` ni `display:none`:
    // los bots mejor hechos saltan esos dos. Sacarlo de la pantalla con
    // posición absoluta es lo que más se les escapa.
    var ESTILO = [
        "position:absolute",
        "left:-9999px",
        "top:-9999px",
        "width:1px",
        "height:1px",
        "opacity:0",
        "pointer-events:none",
        "z-index:-1"
    ].join(";");

    /** Crea el campo trampa si aún no existe y lo devuelve. */
    function asegurarCampo() {
        var existente = document.getElementById(ID_TRAMPA);
        if (existente) return existente;
        if (!document.body) return null;

        var envoltorio = document.createElement("div");
        envoltorio.setAttribute("aria-hidden", "true");
        envoltorio.style.cssText = ESTILO;

        var input = document.createElement("input");
        input.type = "text";
        input.id = ID_TRAMPA;
        input.name = NOMBRE_TRAMPA;
        input.tabIndex = -1;
        input.autocomplete = "off";
        // Por si alguien navega con lector de pantalla y llega hasta aquí.
        input.setAttribute("aria-hidden", "true");

        var etiqueta = document.createElement("label");
        etiqueta.htmlFor = ID_TRAMPA;
        etiqueta.textContent = "No rellenes este campo";

        envoltorio.appendChild(etiqueta);
        envoltorio.appendChild(input);
        document.body.appendChild(envoltorio);

        return input;
    }

    /**
     * Campos que hay que añadir al cuerpo de la petición.
     * @returns {{website: string, _t: number}}
     */
    function campos() {
        var input = document.getElementById(ID_TRAMPA);
        return {
            website: input ? input.value : "",
            _t: CARGA
        };
    }

    /** Segundos transcurridos desde que se cargó la página. */
    function segundosEnPagina() {
        return (Date.now() - CARGA) / 1000;
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", asegurarCampo);
    } else {
        asegurarCampo();
    }

    global.AntiBots = {
        campos: campos,
        segundosEnPagina: segundosEnPagina,
        NOMBRE_TRAMPA: NOMBRE_TRAMPA
    };
})(window);
