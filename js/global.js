document.addEventListener('DOMContentLoaded', function () {
    // Usar UI.initMenuHamburguesa si está disponible, sino usar initMobileMenu
    if (typeof window.UI !== 'undefined' && typeof window.UI.initMenuHamburguesa === 'function') {
        window.UI.initMenuHamburguesa();
    } else {
        initMobileMenu();
    }
    initTimeline();
    initImageHandling();
});

// ============================================
// Service Worker: registro + auto-recarga al actualizar
// ============================================
// Se registra en todas las páginas (no solo en home) y, cuando detecta una
// versión nueva del SW, recarga la pestaña UNA sola vez para que el visitante
// vea inmediatamente los cambios sin necesidad de hard-refresh ni incógnito.
if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
        navigator.serviceWorker.register('/sw.js').catch(function () { /* sin red */ });
    });
    var reloadingForSW = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (reloadingForSW) return;
        reloadingForSW = true;
        window.location.reload();
    });
}

// Cerrar submenús al cambiar tamaño de ventana
window.addEventListener('resize', function() {
    if (window.innerWidth > 768) {
        closeAllSubmenus();
        const navContainer = document.querySelector('.nav-container');
        const toggle = document.querySelector('.mobile-menu-toggle');
        if (navContainer) navContainer.classList.remove('active');
        if (toggle) {
            toggle.classList.remove('active');
            toggle.setAttribute('aria-expanded', 'false');
        }
    }
});

// ============================================
// MENU MOVIL — Funciona en toda la web
// ============================================
function initMobileMenu() {
    const toggle = document.querySelector('.mobile-menu-toggle');
    const navContainer = document.querySelector('.nav-container');
    const navMenu = document.querySelector('.nav-menu');

    if (!toggle) return;

    const targetElement = navContainer || navMenu;
    if (!targetElement) return;

    function closeMenu() {
        targetElement.classList.remove('active');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.classList.remove('active');
        closeAllSubmenus();
    }

    function openMenu() {
        targetElement.classList.add('active');
        toggle.setAttribute('aria-expanded', 'true');
        toggle.classList.add('active');
    }

    toggle.addEventListener('click', function(e) {
        e.stopPropagation();
        const expandido = this.getAttribute('aria-expanded') === 'true';
        if (expandido) {
            closeMenu();
        } else {
            openMenu();
        }
    });

    // Manejar submenús en móvil
    initMobileSubmenus(closeMenu);

    // Cerrar al hacer clic fuera del menú
    document.addEventListener('click', function(e) {
        if (window.innerWidth <= 768) {
            if (!toggle.contains(e.target) && !targetElement.contains(e.target)) {
                closeMenu();
            }
        }
    });

    // Cerrar al hacer click en el backdrop (::before del nav-container)
    targetElement.addEventListener('click', function(e) {
        if (e.target === targetElement) {
            closeMenu();
        }
    });

    // Cerrar al presionar Escape
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && targetElement.classList.contains('active')) {
            closeMenu();
        }
    });
}

// ============================================
// SUBMENUS MÓVIL — Desplegables táctiles
// ============================================
function initMobileSubmenus(closeMenuCallback) {
    // Submenús de primer nivel (nav-item con submenu)
    const itemsWithSubmenu = document.querySelectorAll('.nav-item[aria-haspopup="true"]');

    itemsWithSubmenu.forEach(function(item) {
        const link = item.querySelector('.nav-link');
        const submenu = item.querySelector('.submenu');

        if (!link || !submenu) return;

        link.addEventListener('click', function(e) {
            // Solo interceptar en móvil (cuando el menú hamburguesa está visible)
            if (window.innerWidth <= 768) {
                e.preventDefault();
                e.stopPropagation();

                // Cerrar otros submenús del mismo nivel
                itemsWithSubmenu.forEach(function(otherItem) {
                    if (otherItem !== item) {
                        otherItem.classList.remove('submenu-open');
                    }
                });

                // Toggle este submenú
                item.classList.toggle('submenu-open');
            }
        });
    });

    // Submenús de tercer nivel
    const itemsWithThirdLevel = document.querySelectorAll('.submenu-item.has-submenu');

    itemsWithThirdLevel.forEach(function(item) {
        const link = item.querySelector('.submenu-link');
        const thirdLevel = item.querySelector('.submenu-third-level');

        if (!link || !thirdLevel) return;

        link.addEventListener('click', function(e) {
            // Solo interceptar en móvil
            if (window.innerWidth <= 768) {
                e.preventDefault();
                e.stopPropagation();

                // Cerrar otros submenús del mismo nivel
                itemsWithThirdLevel.forEach(function(otherItem) {
                    if (otherItem !== item) {
                        otherItem.classList.remove('submenu-open');
                    }
                });

                // Toggle este submenú
                item.classList.toggle('submenu-open');
            }
        });
    });

    // Cerrar menú al hacer click en enlaces finales (que no tienen submenú)
    const allMenuLinks = document.querySelectorAll('.nav-menu a.nav-link, .submenu-link, .submenu-link-third-level');

    allMenuLinks.forEach(function(link) {
        // Verificar si el enlace tiene un submenú asociado
        const parentItem = link.closest('.nav-item') || link.closest('.submenu-item');
        const hasSubmenu = parentItem && (parentItem.querySelector('.submenu') || parentItem.querySelector('.submenu-third-level'));
        const isSubmenuTrigger = link.querySelector('.fa-chevron-down') || link.querySelector('.submenu-arrow');

        // Solo añadir listener si es un enlace final (sin submenú)
        if (!isSubmenuTrigger && (!hasSubmenu || link.classList.contains('submenu-link-third-level'))) {
            link.addEventListener('click', function() {
                if (window.innerWidth <= 768 && closeMenuCallback) {
                    // Pequeño delay para permitir la navegación
                    setTimeout(closeMenuCallback, 100);
                }
            });
        }
    });

    // También cerrar al hacer click en enlaces de submenú que no tienen tercer nivel
    const submenuLinksWithoutChildren = document.querySelectorAll('.submenu-link:not(.submenu-item.has-submenu > .submenu-link)');

    submenuLinksWithoutChildren.forEach(function(link) {
        // Verificar que no sea un trigger de tercer nivel
        if (!link.querySelector('.submenu-arrow') && !link.closest('.submenu-item.has-submenu')) {
            link.addEventListener('click', function() {
                if (window.innerWidth <= 768 && closeMenuCallback) {
                    setTimeout(closeMenuCallback, 100);
                }
            });
        }
    });
}

function closeAllSubmenus() {
    document.querySelectorAll('.submenu-open').forEach(function(item) {
        item.classList.remove('submenu-open');
    });
}

// ============================================
// TIMELINE — Animaciones al hacer scroll
// ============================================
function initTimeline() {
    const timelineEvents = document.querySelectorAll('.timeline-event');

    if (!timelineEvents.length) return;

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, {
        threshold: 0.15,
        rootMargin: '0px 0px -80px 0px'
    });

    timelineEvents.forEach((event, index) => {
        // Stagger delay for sequential animation
        event.style.transitionDelay = `${index * 0.1}s`;
        observer.observe(event);
    });
}

// ============================================
// IMÁGENES — Manejo de errores y lazy loading
// ============================================
function initImageHandling() {
    const images = document.querySelectorAll('.timeline-media img');

    images.forEach(img => {
        img.addEventListener('error', function () {
            console.warn(`Error cargando imagen: ${this.src}`);

            const parent = this.parentElement;
            if (parent) {
                const placeholder = document.createElement('div');
                placeholder.style.cssText = `
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    min-height: 200px;
                    background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
                    color: #999;
                    font-size: 1rem;
                    font-weight: 500;
                    text-align: center;
                    padding: 20px;
                `;
                placeholder.innerHTML = '<i class="fas fa-image" style="font-size: 2rem; margin-right: 10px;"></i> Imagen no disponible';
                parent.innerHTML = '';
                parent.appendChild(placeholder);
            }
        });

        // Lazy loading nativo
        if ('loading' in HTMLImageElement.prototype) {
            img.loading = 'lazy';
        }
    });
}


