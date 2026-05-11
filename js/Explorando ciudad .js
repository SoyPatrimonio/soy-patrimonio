/**
 * Explorando la Ciudad — JS Optimizado
 * - Sin skeleton/loader si los datos cargan rápido (< 200ms)
 * - Manejo de errores de imagen que oculta el contenedor
 * - Animaciones suaves con IntersectionObserver
 */

document.addEventListener('DOMContentLoaded', function () {
    const startTime = performance.now();

    // Ocultar loader solo si pasa más de 200ms
    const loader = document.getElementById('loader');
    if (loader) {
        const elapsed = performance.now() - startTime;
        if (elapsed < 200) {
            // Contenido cargó rápido, ocultar loader inmediatamente sin animación
            loader.style.display = 'none';
        } else {
            // Contenido tardó, hacer fade out
            loader.style.opacity = '0';
            loader.addEventListener('transitionend', function handler() {
                loader.style.display = 'none';
                loader.removeEventListener('transitionend', handler);
            });
        }
    }

    initTimeline();
    initImageHandling();
    initFilterChips();
    initCardHover();
});

// ============================================
// TIMELINE — Animaciones al hacer scroll
// ============================================
function initTimeline() {
    const timelineEvents = document.querySelectorAll('.timeline-event, .lugar-card, .gallery-card');

    if (!timelineEvents.length) return;

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                entry.target.style.animationPlayState = 'running';
                observer.unobserve(entry.target);
            }
        });
    }, {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    });

    timelineEvents.forEach((event, index) => {
        event.style.transitionDelay = `${Math.min(index * 0.08, 0.4)}s`;
        observer.observe(event);
    });
}

// ============================================
// IMÁGENES — Ocultar contenedor si falla la carga
// ============================================
function initImageHandling() {
    const images = document.querySelectorAll('.timeline-media img, .lugar-card img, .card-image img');
    let loadedCount = 0;
    const totalImages = images.length;
    const firstThreeLoaded = [];

    images.forEach((img, index) => {
        // Primeras 3 imágenes: loading eager + fetchpriority high
        if (index < 3) {
            img.loading = 'eager';
            img.fetchPriority = 'high';
        } else {
            img.loading = 'lazy';
        }

        // Añadir alt descriptivo si no existe
        if (!img.alt || img.alt.trim() === '') {
            const card = img.closest('.lugar-card, .timeline-event');
            const title = card?.querySelector('h3, .card-title')?.textContent;
            img.alt = title ? `${title}, Sogamoso` : 'Lugar de Sogamoso';
        }

        // Manejo de errores - ocultar contenedor completo
        img.addEventListener('error', function () {
            const container = this.closest('.timeline-event, .lugar-card, .gallery-card');
            if (container) {
                container.style.display = 'none';
                container.setAttribute('data-failed', 'true');
            }
        });

        // Tracking de carga
        img.addEventListener('load', function () {
            loadedCount++;
        });
    });
}

// ============================================
// FILTROS POR CATEGORÍA (chips interactivos)
// ============================================
function initFilterChips() {
    const filterContainer = document.querySelector('.filter-chips, .category-filters');
    if (!filterContainer) return;

    const chips = filterContainer.querySelectorAll('.filter-chip, .category-chip');
    const cards = document.querySelectorAll('.lugar-card, .timeline-event[data-category]');

    chips.forEach(chip => {
        chip.addEventListener('click', function () {
            // Actualizar estado activo
            chips.forEach(c => c.classList.remove('active'));
            this.classList.add('active');

            const category = this.getAttribute('data-category');

            // Filtrar tarjetas
            cards.forEach(card => {
                const cardCategory = card.getAttribute('data-category');
                if (category === 'all' || cardCategory === category) {
                    card.style.display = '';
                    card.classList.remove('hidden');
                } else {
                    card.style.display = 'none';
                    card.classList.add('hidden');
                }
            });
        });
    });
}

// ============================================
// HOVER EN TARJETAS — Elevación + zoom
// ============================================
function initCardHover() {
    const cards = document.querySelectorAll('.lugar-card, .timeline-event');

    cards.forEach(card => {
        const img = card.querySelector('img');

        card.addEventListener('mouseenter', function () {
            this.style.transform = 'translateY(-4px)';
            this.style.boxShadow = '0 12px 24px rgba(0, 0, 0, 0.12)';
            if (img) {
                img.style.transform = 'scale(1.05)';
            }
        });

        card.addEventListener('mouseleave', function () {
            this.style.transform = '';
            this.style.boxShadow = '';
            if (img) {
                img.style.transform = '';
            }
        });
    });

    // Añadir estilos de transición
    const style = document.createElement('style');
    style.textContent = `
        .lugar-card, .timeline-event {
            transition: transform 0.3s ease, box-shadow 0.3s ease;
        }
        .lugar-card img, .timeline-event img {
            transition: transform 0.3s ease;
        }
        @media (prefers-reduced-motion: reduce) {
            .lugar-card, .timeline-event, .lugar-card img, .timeline-event img {
                transition: none;
            }
        }
    `;
    document.head.appendChild(style);
}
