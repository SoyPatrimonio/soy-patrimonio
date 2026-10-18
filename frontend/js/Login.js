// js/Login.js — Lógica de inicio de sesión v2.1
// Soy Patrimonio · Sogamoso, Boyacá
(function () {
    "use strict";

    let mostrandoPass = false;

    // ── Cambiar rol seleccionado ──────────────────────────────
    window.selRol = function (rol, el) {
        document.querySelectorAll(".rol-tab").forEach(t => t.classList.remove("activo"));
        el.classList.add("activo");
        document.getElementById("login-rol").value = rol;

        // Limpiar campos al cambiar de rol
        document.getElementById("login-nombre").value = "";
        document.getElementById("login-telefono").value = "";
        ocultarError();
        if (window.ValidacionFormularios) ValidacionFormularios.limpiarTodo();
    };

    // ── Mostrar / ocultar teléfono ────────────────────────────
    window.toggleVer = function () {
        const input = document.getElementById("login-telefono");
        const icono = document.getElementById("icono-ojo");
        mostrandoPass = !mostrandoPass;
        input.type = mostrandoPass ? "tel" : "password";

        if (icono) {
            icono.innerHTML = mostrandoPass
                ? `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                   <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                   <line x1="1" y1="1" x2="23" y2="23"/>`
                : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                   <circle cx="12" cy="12" r="3"/>`;
        }
    };


    function parsearNombreCompleto(completo) {
        const partes = completo.trim().split(/\s+/);
        if (partes.length === 1) {
            return { nombre: partes[0], apellido: "" };
        }
        // El último token es el apellido; todo lo anterior es el nombre
        const apellido = partes[partes.length - 1];
        const nombre = partes.slice(0, partes.length - 1).join(" ");
        return { nombre, apellido };
    }

    // ── Login principal ───────────────────────────────────────
    window.hacerLogin = async function () {
        const nombreCompleto = document.getElementById("login-nombre").value.trim();
        const telefono = document.getElementById("login-telefono").value.trim();
        const rol = document.getElementById("login-rol").value;
        const btn = document.getElementById("btn-entrar");

        ocultarError();

        // Validación campo a campo: el mensaje aparece debajo del campo que
        // falla y el foco salta hasta él, en vez de un aviso genérico arriba
        // que en el móvil queda fuera de pantalla.
        if (window.ValidacionFormularios && !ValidacionFormularios.validarTodo()) {
            return;
        }

        // Red de seguridad por si el módulo de validación no llegó a cargar.
        if (!nombreCompleto || nombreCompleto.length < 3) {
            mostrarError("Ingresa tu nombre completo");
            return;
        }
        if (!telefono || telefono.length < 7) {
            mostrarError("Ingresa un teléfono válido (mínimo 7 dígitos)");
            return;
        }

        // Separar nombre y apellido del campo único
        const { nombre, apellido } = parsearNombreCompleto(nombreCompleto);

        // Estado de carga
        btn.textContent = "Verificando...";
        btn.classList.add("cargando");
        btn.disabled = true;

        try {
            const res = await fetch("/api/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                // Se envían nombre y apellido por separado al backend.
                // AntiBots.campos() añade el campo trampa y la marca de
                // tiempo que usa el servidor para descartar robots.
                body: JSON.stringify(Object.assign(
                    { nombre, apellido, telefono, rol },
                    window.AntiBots ? AntiBots.campos() : {}
                ))
            });
            const data = await res.json();

            if (data.ok) {
                // Guardar sesión
                if (window.Auth) {
                    Auth.setSession(data.usuario.rol, data.usuario, data.token, data.refresh_token);
                } else {
                    const rolKey = data.usuario.rol === "profesor" ? "profesor" : "estudiante";
                    localStorage.setItem("usuario_" + rolKey, JSON.stringify(data.usuario));
                    localStorage.setItem("token_" + rolKey, data.token);
                    if (data.refresh_token) localStorage.setItem("refresh_" + rolKey, data.refresh_token);
                    localStorage.setItem("usuario", JSON.stringify(data.usuario));
                    localStorage.setItem("token", data.token);
                }

                // Guardar bonus de login si existe (para mostrar animacion en el panel)
                if (data.recompensa_login && data.recompensa_login.monedas > 0) {
                    localStorage.setItem("pendiente_bonus_login", JSON.stringify(data.recompensa_login));
                }

                if (typeof UI !== "undefined" && UI.toast) {
                    UI.toast("Bienvenido, " + data.usuario.nombre + "!", "success", 2000);
                }

                btn.textContent = "Entrando!";
                setTimeout(() => {
                    window.location.href = data.usuario.rol === "profesor"
                        ? "/contenido/profesor.html"
                        : "/contenido/estudiante.html";
                }, 400);

            } else {
                mostrarError(data.error || "Nombre, apellido o contraseña incorrecta");
                resetBtn(btn);
            }

        } catch {
            mostrarError("Error de conexión con el servidor");
            resetBtn(btn);
        }
    };

    // ── Helpers ───────────────────────────────────────────────
    function resetBtn(btn) {
        btn.textContent = "Iniciar sesión";
        btn.classList.remove("cargando");
        btn.disabled = false;
    }

    function mostrarError(msg) {
        const err = document.getElementById("login-error");
        if (!err) return;
        err.textContent = msg;
        err.style.display = "block";
    }

    function ocultarError() {
        const err = document.getElementById("login-error");
        if (err) err.style.display = "none";
    }

    // Enviar con Enter
    document.addEventListener("DOMContentLoaded", () => {
        document.addEventListener("keydown", e => {
            if (e.key === "Enter") window.hacerLogin();
        });

        // Reglas de cada campo. Las mismas que comprueba el servidor, para
        // que nadie reciba un error distinto del que esperaba.
        if (window.ValidacionFormularios) {
            ValidacionFormularios.registrar("login-nombre", {
                tipo: "nombreCompleto",
                obligatorio: true,
                max: 100,
                etiqueta: "El nombre completo"
            });
            ValidacionFormularios.registrar("login-telefono", {
                tipo: "telefono",
                obligatorio: true,
                max: 15,
                etiqueta: "La contraseña"
            });
        }
    });

})();