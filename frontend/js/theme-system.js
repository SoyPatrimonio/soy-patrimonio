/**
 * Theme System - Soy Patrimonio v2.0
 * Sistema profesional de gestión de temas (claro/oscuro)
 * Con transiciones suaves y persistencia
 */

const ThemeSystem = (function() {
    "use strict";

    const STORAGE_KEY = 'soy-patrimonio-theme';
    const TRANSITION_CLASS = 'theme-transitioning';
    let currentTheme = 'light';

    // Detectar preferencia del sistema
    function getSystemPreference() {
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            return 'dark';
        }
        return 'light';
    }

    // Obtener tema guardado o preferencia del sistema
    function getSavedTheme() {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved && (saved === 'light' || saved === 'dark')) {
            return saved;
        }
        return getSystemPreference();
    }

    // Aplicar tema con transición suave
    function applyTheme(theme, animate = true) {
        const root = document.documentElement;
        const body = document.body;

        if (animate) {
            body.classList.add(TRANSITION_CLASS);
        }

        if (theme === 'dark') {
            root.setAttribute('data-theme', 'dark');
            body.classList.add('dark-mode');
        } else {
            root.removeAttribute('data-theme');
            body.classList.remove('dark-mode');
        }

        currentTheme = theme;
        localStorage.setItem(STORAGE_KEY, theme);

        // Actualizar íconos de toggle si existen
        updateToggleIcons(theme);

        // Disparar evento personalizado
        window.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));

        if (animate) {
            setTimeout(() => {
                body.classList.remove(TRANSITION_CLASS);
            }, 400);
        }
    }

    // Alternar entre temas
    function toggle() {
        const newTheme = currentTheme === 'light' ? 'dark' : 'light';
        applyTheme(newTheme);
        return newTheme;
    }

    // Actualizar íconos de los botones de toggle
    function updateToggleIcons(theme) {
        const toggleBtns = document.querySelectorAll('[data-theme-toggle]');
        toggleBtns.forEach(btn => {
            const sunIcon = btn.querySelector('.icon-sun');
            const moonIcon = btn.querySelector('.icon-moon');

            if (sunIcon && moonIcon) {
                if (theme === 'dark') {
                    sunIcon.style.display = 'block';
                    moonIcon.style.display = 'none';
                } else {
                    sunIcon.style.display = 'none';
                    moonIcon.style.display = 'block';
                }
            }

            btn.setAttribute('aria-label',
                theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'
            );
        });
    }

    // Crear botón de toggle
    function createToggleButton() {
        const btn = document.createElement('button');
        btn.className = 'theme-toggle-btn';
        btn.setAttribute('data-theme-toggle', '');
        btn.setAttribute('aria-label', 'Cambiar tema');
        btn.innerHTML = `
            <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="display: none;">
                <circle cx="12" cy="12" r="5"/>
                <line x1="12" y1="1" x2="12" y2="3"/>
                <line x1="12" y1="21" x2="12" y2="23"/>
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
                <line x1="1" y1="12" x2="3" y2="12"/>
                <line x1="21" y1="12" x2="23" y2="12"/>
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
            </svg>
            <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
            </svg>
        `;
        btn.addEventListener('click', toggle);
        return btn;
    }

    // Inicializar sistema
    function init() {
        // Aplicar tema inicial sin animación
        const initialTheme = getSavedTheme();
        applyTheme(initialTheme, false);

        // Escuchar cambios en preferencia del sistema
        if (window.matchMedia) {
            window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
                if (!localStorage.getItem(STORAGE_KEY)) {
                    applyTheme(e.matches ? 'dark' : 'light');
                }
            });
        }

        // Vincular botones de toggle existentes
        document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
            btn.addEventListener('click', toggle);
        });

        console.log('[ThemeSystem] Inicializado con tema:', initialTheme);
    }

    // Auto-inicializar cuando DOM esté listo
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // API pública
    return {
        init,
        toggle,
        setTheme: applyTheme,
        getTheme: () => currentTheme,
        createToggleButton
    };
})();

// Exportar para uso global
window.ThemeSystem = ThemeSystem;
