/**
 * components/navbar.js — Navbar Global Singleton
 * Se inyecta automáticamente en páginas que tengan #navbar-root o #navAuthContainer
 * NUNCA se re-renderiza después de inicializado
 */
(function() {
    'use strict';

    // Singleton guard
    if (window.__NAVBAR_SINGLETON_INITIALIZED__) return;
    window.__NAVBAR_SINGLETON_INITIALIZED__ = true;

    const KEYS = {
        estudiante: { token: 'token_estudiante', usuario: 'usuario_estudiante' },
        profesor: { token: 'token_profesor', usuario: 'usuario_profesor' }
    };

    // Páginas donde NO mostrar el navbar (login, registro)
    const AUTH_PAGES = ['/login', '/registro', '/Login', '/Registro'];

    function isAuthPage() {
        const path = window.location.pathname.toLowerCase();
        return AUTH_PAGES.some(p => path.includes(p.toLowerCase()));
    }

    function getToken(rol) {
        return localStorage.getItem(KEYS[rol]?.token) || null;
    }

    function getUsuario(rol) {
        try {
            return JSON.parse(localStorage.getItem(KEYS[rol]?.usuario) || 'null');
        } catch { return null; }
    }

    function decodeJWT(token) {
        try {
            return JSON.parse(atob(token.split('.')[1]));
        } catch { return null; }
    }

    function isTokenValid(token) {
        if (!token) return false;
        const payload = decodeJWT(token);
        return payload?.exp ? (payload.exp * 1000 > Date.now()) : false;
    }

    function getActiveSession() {
        for (const rol of ['profesor', 'estudiante']) {
            const token = getToken(rol);
            const usuario = getUsuario(rol);
            if (token && isTokenValid(token) && usuario) {
                return { rol, token, usuario };
            }
        }
        return null;
    }

    function getInitials(nombre, apellido) {
        const n = (nombre || '').charAt(0).toUpperCase();
        const a = (apellido || '').charAt(0).toUpperCase();
        return n + a || 'U';
    }

    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function injectStyles() {
        if (document.getElementById('navbar-profile-styles')) return;

        const css = `
            .profile-dropdown {
                position: relative;
                display: inline-block;
            }

            .profile-trigger {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 6px 12px;
                background: rgba(255, 255, 255, 0.1);
                border: 1px solid rgba(255, 255, 255, 0.2);
                border-radius: 50px;
                cursor: pointer;
                transition: all 0.2s ease;
                color: inherit;
                font-family: inherit;
            }

            .profile-trigger:hover {
                background: rgba(255, 255, 255, 0.15);
            }

            .profile-avatar {
                width: 32px;
                height: 32px;
                border-radius: 50%;
                background: linear-gradient(135deg, #C9A227, #8B6914);
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: 600;
                font-size: 0.75rem;
                color: #fff;
                flex-shrink: 0;
            }

            .profile-nombre {
                font-size: 0.875rem;
                font-weight: 500;
                max-width: 120px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                color: #fff;
            }

            @media (max-width: 640px) {
                .profile-nombre {
                    display: none;
                }
            }

            .profile-caret {
                transition: transform 0.2s ease;
            }

            .profile-dropdown.open .profile-caret {
                transform: rotate(180deg);
            }

            .profile-menu {
                position: absolute;
                top: calc(100% + 8px);
                right: 0;
                min-width: 220px;
                background: #fff;
                border-radius: 12px;
                box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
                opacity: 0;
                visibility: hidden;
                transform: translateY(-10px);
                transition: all 0.2s ease;
                z-index: 1000;
                overflow: hidden;
            }

            .profile-dropdown.open .profile-menu {
                opacity: 1;
                visibility: visible;
                transform: translateY(0);
            }

            .profile-menu-header {
                padding: 16px;
                background: #f8f9fa;
                border-bottom: 1px solid #e9ecef;
                display: flex;
                align-items: center;
                gap: 12px;
            }

            .profile-menu-avatar {
                width: 44px;
                height: 44px;
                border-radius: 50%;
                background: linear-gradient(135deg, #C9A227, #8B6914);
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: 600;
                color: #fff;
                flex-shrink: 0;
            }

            .profile-menu-info {
                flex: 1;
                min-width: 0;
            }

            .profile-menu-name {
                display: block;
                font-weight: 600;
                color: #1a1a1a;
                font-size: 0.9rem;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .profile-menu-role {
                display: inline-block;
                padding: 2px 8px;
                background: rgba(201, 162, 39, 0.15);
                color: #8B6914;
                font-size: 0.7rem;
                font-weight: 600;
                border-radius: 20px;
                text-transform: uppercase;
                letter-spacing: 0.03em;
                margin-top: 4px;
            }

            .profile-menu-divider {
                height: 1px;
                background: #e9ecef;
                margin: 0;
                border: none;
            }

            .profile-menu-item {
                display: flex;
                align-items: center;
                gap: 12px;
                width: 100%;
                padding: 12px 16px;
                background: transparent;
                border: none;
                cursor: pointer;
                font-size: 0.875rem;
                color: #4a4a4a;
                text-decoration: none;
                transition: background 0.15s ease;
                font-family: inherit;
                text-align: left;
            }

            .profile-menu-item:hover {
                background: #f8f9fa;
            }

            .profile-menu-item svg,
            .profile-menu-item i {
                width: 18px;
                height: 18px;
                opacity: 0.7;
            }

            .profile-menu-item--danger {
                color: #dc3545;
            }

            .profile-menu-item--danger:hover {
                background: rgba(220, 53, 69, 0.08);
            }

            .nav-btn-login {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                padding: 8px 20px;
                background: linear-gradient(135deg, #C9A227, #8B6914);
                color: #fff !important;
                border-radius: 50px;
                font-weight: 600;
                font-size: 0.875rem;
                transition: all 0.2s ease;
                text-decoration: none;
            }

            .nav-btn-login:hover {
                transform: translateY(-2px);
                box-shadow: 0 4px 12px rgba(201, 162, 39, 0.4);
            }
        `;

        const style = document.createElement('style');
        style.id = 'navbar-profile-styles';
        style.textContent = css;
        document.head.appendChild(style);
    }

    function renderNavbar() {
        // No renderizar en páginas de auth
        if (isAuthPage()) return;

        // Buscar contenedor
        const container = document.getElementById('navAuthContainer') || document.getElementById('navbar-root');
        if (!container) return;

        const session = getActiveSession();

        if (!session) {
            container.innerHTML = `
                <a href="/login.html" class="nav-link nav-btn-login" role="menuitem">
                    <i class="fas fa-sign-in-alt"></i> Iniciar Sesión
                </a>
            `;
            return;
        }

        const { rol, usuario } = session;
        const nombre = usuario.nombre || 'Usuario';
        const apellido = usuario.apellido || '';
        const iniciales = getInitials(nombre, apellido);
        const panelUrl = rol === 'profesor' ? '/contenido/profesor.html' : '/contenido/estudiante.html';
        const rolTexto = rol === 'profesor' ? 'Profesor' : 'Estudiante';

        container.innerHTML = `
            <div class="profile-dropdown" id="profile-dropdown">
                <button class="profile-trigger" id="profile-trigger"
                        aria-haspopup="true" aria-expanded="false"
                        title="Tu perfil">
                    <span class="profile-avatar">${iniciales}</span>
                    <span class="profile-nombre">${escapeHtml(nombre)}</span>
                    <span class="profile-caret">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="6 9 12 15 18 9"/>
                        </svg>
                    </span>
                </button>
                <div class="profile-menu" role="menu" aria-label="Menú de usuario">
                    <div class="profile-menu-header">
                        <div class="profile-menu-avatar">${iniciales}</div>
                        <div class="profile-menu-info">
                            <span class="profile-menu-name">${escapeHtml(nombre)} ${escapeHtml(apellido)}</span>
                            <span class="profile-menu-role">${rolTexto}</span>
                        </div>
                    </div>
                    <hr class="profile-menu-divider">
                    <a href="${panelUrl}" class="profile-menu-item" role="menuitem">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="3" width="7" height="7"/>
                            <rect x="14" y="3" width="7" height="7"/>
                            <rect x="14" y="14" width="7" height="7"/>
                            <rect x="3" y="14" width="7" height="7"/>
                        </svg>
                        <span>Ir a mi panel</span>
                    </a>
                    <hr class="profile-menu-divider">
                    <button class="profile-menu-item profile-menu-item--danger" id="btn-profile-logout" role="menuitem">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                            <polyline points="16 17 21 12 16 7"/>
                            <line x1="21" y1="12" x2="9" y2="12"/>
                        </svg>
                        <span>Cerrar sesión</span>
                    </button>
                </div>
            </div>
        `;

        bindEvents();
    }

    function bindEvents() {
        const dropdown = document.getElementById('profile-dropdown');
        const trigger = document.getElementById('profile-trigger');
        const logoutBtn = document.getElementById('btn-profile-logout');

        if (!dropdown || !trigger) return;

        function openDropdown() {
            dropdown.classList.add('open');
            trigger.setAttribute('aria-expanded', 'true');
        }

        function closeDropdown() {
            dropdown.classList.remove('open');
            trigger.setAttribute('aria-expanded', 'false');
        }

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            dropdown.classList.contains('open') ? closeDropdown() : openDropdown();
        });

        document.addEventListener('click', (e) => {
            if (!dropdown.contains(e.target)) closeDropdown();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeDropdown();
        });

        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => {
                // Limpiar todas las sesiones
                Object.values(KEYS).forEach(k => {
                    localStorage.removeItem(k.token);
                    localStorage.removeItem(k.usuario);
                });
                localStorage.removeItem('token');
                localStorage.removeItem('usuario');
                window.location.href = '/login.html';
            });
        }
    }

    function init() {
        injectStyles();
        renderNavbar();
    }

    // Inicializar cuando el DOM esté listo
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // Exponer para debug
    window.__NavbarGlobal = {
        refresh: renderNavbar,
        getSession: getActiveSession
    };
})();
