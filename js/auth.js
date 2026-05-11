// js/auth.js — Módulo de autenticación frontend (window.Auth)
window.Auth = (function () {
    "use strict";

    const KEYS = {
        estudiante: {
            usuario: "usuario_estudiante",
            token:   "token_estudiante",
            refresh: "refresh_estudiante"
        },
        profesor: {
            usuario: "usuario_profesor",
            token:   "token_profesor",
            refresh: "refresh_profesor"
        }
    };

    function setSession(rol, usuario, token, refreshToken) {
        const k = KEYS[rol];
        if (!k) return;
        localStorage.setItem(k.usuario, JSON.stringify(usuario));
        localStorage.setItem(k.token, token);
        if (refreshToken) localStorage.setItem(k.refresh, refreshToken);
        localStorage.setItem("usuario", JSON.stringify(usuario));
        localStorage.setItem("token", token);
    }

    function getSession(rol) {
        const k = KEYS[rol];
        if (!k) return null;
        const usuario      = JSON.parse(localStorage.getItem(k.usuario) || "null");
        const token        = localStorage.getItem(k.token) || "";
        const refreshToken = localStorage.getItem(k.refresh) || "";
        return { usuario, token, refreshToken };
    }

    function isLoggedIn(rol) {
        const s = getSession(rol);
        if (!s || !s.usuario || !s.token) return false;
        try {
            const payload = JSON.parse(atob(s.token.split(".")[1]));
            return payload.exp * 1000 > Date.now();
        } catch { return false; }
    }

    function getActiveSession() {
        if (isLoggedIn("profesor")) {
            return { rol: "profesor", panel: "/contenido/profesor.html" };
        }
        if (isLoggedIn("estudiante")) {
            return { rol: "estudiante", panel: "/contenido/estudiante.html" };
        }
        return null;
    }

    function getRutaPerfil() {
        var path = window.location.pathname.toLowerCase();
        if (path.includes("/contenido/")) {
            return "perfil.html";
        }
        return "contenido/perfil.html";
    }

    function getRutaPanel(rol) {
        var path = window.location.pathname.toLowerCase();
        var archivo = rol === "profesor" ? "profesor.html" : "estudiante.html";
        if (path.includes("/contenido/")) {
            return archivo;
        }
        return "contenido/" + archivo;
    }

    function getRutaLogin() {
        var path = window.location.pathname.toLowerCase();
        if (path.includes("/contenido/")) {
            return "../login.html";
        }
        return "login.html";
    }

    function clearSession(rol) {
        const k = KEYS[rol];
        if (!k) return;
        localStorage.removeItem(k.usuario);
        localStorage.removeItem(k.token);
        localStorage.removeItem(k.refresh);
        const otro = rol === "estudiante" ? "profesor" : "estudiante";
        if (!getSession(otro)?.token) {
            localStorage.removeItem("usuario");
            localStorage.removeItem("token");
        }
    }

    function clearAllSessions() {
        Object.values(KEYS).forEach(k => {
            localStorage.removeItem(k.usuario);
            localStorage.removeItem(k.token);
            localStorage.removeItem(k.refresh);
        });
        localStorage.removeItem("usuario");
        localStorage.removeItem("token");
    }

    function mostrarModalExpirada(rol) {
        clearSession(rol);
        const div = document.createElement("div");
        div.className = "modal-confirm-overlay visible";
        div.innerHTML = `
            <div class="modal-confirm-box" style="text-align:center">
                <h3 style="color:var(--secondary-color,#e74c3c);margin-bottom:1rem">Sesión expirada</h3>
                <p style="margin-bottom:1.5rem">Tu sesión finalizó. Vuelve a iniciar sesión.</p>
                <a href="/login.html" class="cta-button" style="display:inline-block;padding:12px 28px;">Iniciar sesión</a>
            </div>`;
        document.body.appendChild(div);
    }

    async function autoRefreshToken(rol) {
        const s = getSession(rol);
        if (!s || !s.refreshToken) return false;
        try {
            const payload = JSON.parse(atob(s.token.split(".")[1]));
            const tiempoRestante = (payload.exp * 1000) - Date.now();
            if (tiempoRestante < 30 * 60 * 1000) {
                const res = await fetch("/api/refresh", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ refresh_token: s.refreshToken })
                });
                const data = await res.json();
                if (data.ok && data.token) {
                    const k = KEYS[rol];
                    localStorage.setItem(k.token, data.token);
                    localStorage.setItem("token", data.token);
                    return true;
                }
                mostrarModalExpirada(rol);
                return false;
            }
            return true;
        } catch { return false; }
    }

    function protegerPagina(rol) {
        if (!isLoggedIn(rol)) {
            window.location.replace("/login.html");
            return false;
        }
        setInterval(function() { autoRefreshToken(rol); }, 25 * 60 * 1000);
        return true;
    }

    function _escapeHtml(text) {
        if (!text) return "";
        const d = document.createElement("div");
        d.textContent = text;
        return d.innerHTML;
    }

    function mostrarSesionHeader() {
        var container = document.getElementById("navAuthContainer");
        if (!container) return;

        var esProfesor   = isLoggedIn("profesor");
        var esEstudiante = isLoggedIn("estudiante");

        if (esProfesor || esEstudiante) {
            var rol = esProfesor ? "profesor" : "estudiante";
            var s = getSession(rol);
            var nombre = s.usuario.nombre || "Usuario";
            var iniciales = nombre.split(" ").slice(0, 2)
                .map(function(p) { return p[0] || ""; }).join("").toUpperCase();
            var rolTexto = rol === "profesor" ? "Profesor" : "Estudiante";

            // SVG inline (no dependen de FontAwesome)
            var SVG_PANEL  = '<svg class="nav-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/></svg>';
            var SVG_USER   = '<svg class="nav-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
            var SVG_LOGOUT = '<svg class="nav-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';

            container.innerHTML =
                '<div class="user-dropdown" id="user-dropdown">' +
                '<button class="user-dropdown-trigger" id="user-btn" aria-haspopup="true" aria-expanded="false">' +
                '<span class="user-avatar" id="navUserAvatar">' + iniciales + '</span>' +
                '<span class="user-nombre">' + _escapeHtml(nombre) + '</span>' +
                '<span class="dropdown-arrow">▾</span>' +
                '</button>' +
                '<div class="user-dropdown-menu" role="menu">' +
                '<div class="dropdown-header">' +
                '<span>' + _escapeHtml(nombre) + '</span>' +
                '<span class="badge-rol">' + rolTexto + '</span>' +
                '</div>' +
                '<hr class="dropdown-divider">' +
                '<button class="dropdown-item" id="btn-panel">' + SVG_PANEL + ' Mi Panel</button>' +
                '<button class="dropdown-item" id="btn-perfil">' + SVG_USER + ' Mi Perfil</button>' +
                '<hr class="dropdown-divider">' +
                '<button class="dropdown-item dropdown-item-danger" id="btn-logout">' +
                SVG_LOGOUT + ' Cerrar sesion</button>' +
                '</div></div>';

            // Cargar avatar del perfil de gamificacion si es estudiante
            if (rol === "estudiante" && s.usuario.id) {
                cargarAvatarHeader(s.usuario.id, iniciales);
            }

            setTimeout(function() {
                initUserDropdown();

                var rolActual = rol;

                // Mi Panel - siempre funciona
                var panelBtn = document.getElementById("btn-panel");
                if (panelBtn) {
                    panelBtn.onclick = function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        var ruta = getRutaPanel(rolActual);
                        window.location.href = ruta;
                        return false;
                    };
                }

                // Mi Perfil - siempre funciona
                var perfilBtn = document.getElementById("btn-perfil");
                if (perfilBtn) {
                    perfilBtn.onclick = function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        var ruta = getRutaPerfil();
                        window.location.href = ruta;
                        return false;
                    };
                }

                // Cerrar sesión
                var logoutBtn = document.getElementById("btn-logout");
                if (logoutBtn) {
                    logoutBtn.onclick = function(e) {
                        e.preventDefault();
                        e.stopPropagation();
                        clearSession(rolActual);
                        var ruta = getRutaLogin();
                        window.location.href = ruta;
                        return false;
                    };
                }
            }, 0);
        } else {
            var rutaLoginSinSesion = getRutaLogin();
            var SVG_LOGIN = '<svg class="nav-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>';
            container.innerHTML =
                '<a href="' + rutaLoginSinSesion + '" class="nav-link nav-btn-login" role="menuitem" id="btn-nav-login">' +
                SVG_LOGIN + ' Iniciar Sesión</a>';

            setTimeout(function() {
                var loginBtn = document.getElementById("btn-nav-login");
                if (loginBtn) {
                    loginBtn.addEventListener("click", function(e) {
                        var sesionActiva = getActiveSession();
                        if (sesionActiva) {
                            e.preventDefault();
                            window.location.href = getRutaPanel(sesionActiva.rol);
                        }
                    });
                }
            }, 0);
        }
    }

    function cargarAvatarHeader(usuarioId, iniciales) {
        // Primero cargar desde localStorage para mostrar inmediatamente
        var avatarGuardado = localStorage.getItem("avatar_url_" + usuarioId);
        if (avatarGuardado) {
            mostrarAvatarEnHeader(avatarGuardado, iniciales);
        }

        // Luego actualizar desde el servidor
        fetch("/api/gamificacion/perfil/" + usuarioId)
            .then(function(res) { return res.json(); })
            .then(function(data) {
                if (data.ok && data.perfil && data.perfil.avatar_url) {
                    // Guardar en localStorage para persistencia
                    localStorage.setItem("avatar_url_" + usuarioId, data.perfil.avatar_url);
                    mostrarAvatarEnHeader(data.perfil.avatar_url, iniciales);
                }
            })
            .catch(function() {});
    }

    function mostrarAvatarEnHeader(avatarUrl, iniciales) {
        var avatarEl = document.getElementById("navUserAvatar");
        if (avatarEl && avatarUrl) {
            avatarEl.innerHTML = '<img src="' + avatarUrl + '" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" onerror="this.parentElement.textContent=\'' + iniciales + '\'">';
            avatarEl.style.background = "transparent";
        }
    }

    function initUserDropdown() {
        var trigger = document.getElementById("user-btn");
        var dropdown = document.getElementById("user-dropdown");
        if (!trigger || !dropdown) return;

        trigger.onclick = function(e) {
            e.stopPropagation();
            e.preventDefault();
            var abierto = dropdown.classList.toggle("abierto");
            trigger.setAttribute("aria-expanded", abierto);
            return false;
        };

        // Cerrar dropdown solo al hacer click fuera (no en botones del menú)
        document.onclick = function(e) {
            var clickEnBoton = e.target.closest("#btn-panel, #btn-perfil, #btn-logout");
            if (clickEnBoton) {
                return; // No cerrar si es click en un botón
            }
            if (!dropdown.contains(e.target)) {
                dropdown.classList.remove("abierto");
                trigger.setAttribute("aria-expanded", "false");
            }
        };

        document.onkeydown = function(e) {
            if (e.key === "Escape") {
                dropdown.classList.remove("abierto");
                trigger.setAttribute("aria-expanded", "false");
            }
        };
    }

    return {
        setSession,
        getSession,
        isLoggedIn,
        getActiveSession,
        clearSession,
        clearAllSessions,
        autoRefreshToken,
        protegerPagina,
        mostrarSesionHeader
    };
})();

// Auto-inicializar header al cargar DOM
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function() { window.Auth.mostrarSesionHeader(); });
} else {
    window.Auth.mostrarSesionHeader();
}
