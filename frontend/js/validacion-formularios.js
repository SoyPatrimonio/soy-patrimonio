// js/validacion-formularios.js — Validación de formularios en el navegador
//
// Qué problema resuelve:
// Hasta ahora, si escribías mal el teléfono, te enterabas al pulsar "Entrar":
// aparecía un único mensaje rojo arriba del todo, sin decir qué campo estaba
// mal. En un móvil, ese mensaje queda fuera de la pantalla y parece que el
// botón no hace nada.
//
// Este módulo revisa cada campo en cuanto sales de él y pone el mensaje
// justo debajo, donde estás mirando.
//
// Importante: esto NO sustituye a la validación del servidor
// (backend/middleware/validacion.js). Cualquiera puede saltarse el
// JavaScript del navegador; la comprobación que de verdad cuenta es la del
// servidor. Lo de aquí es para que la web sea cómoda, no para que sea segura.
//
// Accesibilidad: cada error se marca con aria-invalid y se enlaza al campo
// con aria-describedby, para que un lector de pantalla lo lea al llegar.
//
// Uso:
//   <script src="/js/validacion-formularios.js"></script>
//
//   ValidacionFormularios.registrar("login-telefono", {
//       obligatorio: true,
//       tipo: "telefono",
//       etiqueta: "La contraseña"
//   });
//
//   if (!ValidacionFormularios.validarTodo()) return;

(function (global) {
    "use strict";

    var campos = [];

    // ─────────────────────────────────────────────────────────
    // Reglas (las mismas que aplica el servidor)
    // ─────────────────────────────────────────────────────────

    var TIPOS = {
        texto: function (valor, cfg) {
            var min = cfg.min || 0;
            var max = cfg.max || 1000;
            if (valor.length < min) return "Debe tener al menos " + min + " caracteres.";
            if (valor.length > max) return "No puede pasar de " + max + " caracteres.";
            return null;
        },

        nombre: function (valor, cfg) {
            var min = cfg.min || 2;
            if (valor.length < min) return "Debe tener al menos " + min + " letras.";
            if (valor.length > (cfg.max || 60)) return "Es demasiado largo.";
            if (!/^[\p{L}\p{M}'\-. ]+$/u.test(valor)) {
                return "Solo se admiten letras, espacios y guiones.";
            }
            return null;
        },

        nombreCompleto: function (valor) {
            if (valor.length < 3) return "Escribe tu nombre completo.";
            if (!/^[\p{L}\p{M}'\-. ]+$/u.test(valor)) {
                return "Solo se admiten letras, espacios y guiones.";
            }
            if (valor.trim().split(/\s+/).length < 2) {
                return "Escribe tu nombre y tu apellido.";
            }
            return null;
        },

        telefono: function (valor) {
            var limpio = valor.replace(/[\s()-]/g, "");
            if (!/^\d+$/.test(limpio)) return "Solo números, sin letras ni espacios.";
            if (limpio.length < 7) return "Faltan dígitos: debe tener entre 7 y 15.";
            if (limpio.length > 15) return "Sobran dígitos: debe tener entre 7 y 15.";
            return null;
        },

        email: function (valor) {
            if (valor.length > 254) return "La dirección es demasiado larga.";
            if (!/^[^\s@]+@[^\s@.]+\.[^\s@]{2,}$/.test(valor)) {
                return "No parece una dirección válida. Ejemplo: nombre@correo.com";
            }
            return null;
        },

        seleccion: function (valor) {
            return valor ? null : "Elige una opción.";
        },
    };

    // ─────────────────────────────────────────────────────────
    // Pintado del error
    // ─────────────────────────────────────────────────────────

    function idError(input) {
        return "error-" + (input.id || input.name || "campo");
    }

    function mostrarError(input, mensaje) {
        var id = idError(input);
        var el = document.getElementById(id);

        if (!el) {
            el = document.createElement("p");
            el.id = id;
            el.className = "campo-error";
            // role="alert" hace que el lector de pantalla lo lea al aparecer.
            el.setAttribute("role", "alert");
            (input.parentElement || input).appendChild(el);
        }

        el.textContent = mensaje;
        el.hidden = false;
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", id);
        input.classList.add("campo-invalido");
    }

    function limpiarError(input) {
        var el = document.getElementById(idError(input));
        if (el) { el.textContent = ""; el.hidden = true; }
        input.removeAttribute("aria-invalid");
        input.removeAttribute("aria-describedby");
        input.classList.remove("campo-invalido");
    }

    // ─────────────────────────────────────────────────────────
    // API
    // ─────────────────────────────────────────────────────────

    /**
     * Declara cómo se valida un campo.
     * @param {string} id        id del <input> o <select>
     * @param {object} cfg       { tipo, obligatorio, min, max, etiqueta, siVisible }
     */
    function registrar(id, cfg) {
        var input = document.getElementById(id);
        if (!input) return;

        cfg = cfg || {};
        campos.push({ input: input, cfg: cfg });

        // Atributos HTML equivalentes: ayudan al navegador a mostrar el
        // teclado correcto en el móvil y a autocompletar.
        if (cfg.obligatorio) input.setAttribute("required", "");
        if (cfg.tipo === "telefono") input.setAttribute("inputmode", "numeric");
        if (cfg.tipo === "email") input.setAttribute("inputmode", "email");
        if (cfg.max) input.setAttribute("maxlength", String(cfg.max));

        // Al salir del campo se valida; al volver a escribir, el error
        // desaparece en cuanto se corrige (no mientras aún está mal, para
        // no ir regañando letra a letra).
        input.addEventListener("blur", function () { validarCampo(input, cfg); });
        input.addEventListener("input", function () {
            if (input.classList.contains("campo-invalido") && !comprobar(input, cfg)) {
                limpiarError(input);
            }
        });
    }

    /** Devuelve el mensaje de error, o null si el campo está bien. */
    function comprobar(input, cfg) {
        // Campos que están ocultos ahora mismo (por ejemplo el código de
        // profesor cuando se eligió "estudiante") no se validan.
        if (cfg.siVisible !== false && input.offsetParent === null && input.type !== "hidden") {
            return null;
        }

        var valor = (input.value || "").trim();

        if (!valor) {
            return cfg.obligatorio ? ((cfg.etiqueta || "Este campo") + " es obligatorio.") : null;
        }

        var regla = TIPOS[cfg.tipo];
        return regla ? regla(valor, cfg) : null;
    }

    function validarCampo(input, cfg) {
        var error = comprobar(input, cfg);
        if (error) { mostrarError(input, error); return false; }
        limpiarError(input);
        return true;
    }

    /**
     * Valida todos los campos registrados.
     * Si alguno falla, lleva el foco al primero: en móvil esto hace que la
     * pantalla suba sola hasta el campo con el problema.
     * @returns {boolean}
     */
    function validarTodo() {
        var primerFallo = null;

        campos.forEach(function (c) {
            if (!validarCampo(c.input, c.cfg) && !primerFallo) primerFallo = c.input;
        });

        if (primerFallo) {
            primerFallo.focus();
            if (primerFallo.scrollIntoView) {
                primerFallo.scrollIntoView({ behavior: "smooth", block: "center" });
            }
            return false;
        }
        return true;
    }

    /** Borra todos los mensajes (al cambiar de pestaña de rol, por ejemplo). */
    function limpiarTodo() {
        campos.forEach(function (c) { limpiarError(c.input); });
    }

    global.ValidacionFormularios = {
        registrar: registrar,
        validarCampo: validarCampo,
        validarTodo: validarTodo,
        limpiarTodo: limpiarTodo,
    };
})(window);
