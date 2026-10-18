// ============================================
// PARTÍCULAS DE FONDO
// ============================================
function createParticles() {
    const container = document.querySelector('.particles-container');
    if (!container) return;

    const colors = ['rgba(231, 76, 60, 0.1)', 'rgba(52, 152, 219, 0.1)', 'rgba(46, 204, 113, 0.1)'];
    container.innerHTML = '';

    for (let i = 0; i < 12; i++) {
        const particle = document.createElement('div');
        particle.className = 'floating-element';

        const size = Math.random() * 40 + 20;
        particle.style.width = `${size}px`;
        particle.style.height = `${size}px`;
        particle.style.background = colors[Math.floor(Math.random() * colors.length)];
        particle.style.left = `${Math.random() * 100}%`;
        particle.style.top = `${Math.random() * 100}%`;
        particle.style.animationDelay = `${Math.random() * 5}s`;
        particle.style.animationDuration = `${Math.random() * 3 + 3}s`;

        container.appendChild(particle);
    }
}

// Navegación suave
document.addEventListener('click', function (e) {
    if (e.target.matches('a[href^="#"]')) {
        const targetId = e.target.getAttribute('href');
        if (targetId === '#') return;

        const targetElement = document.querySelector(targetId);
        if (targetElement) {
            e.preventDefault();
            window.scrollTo({
                top: targetElement.offsetTop - 80,
                behavior: 'smooth'
            });
        }
    }
});

// Cambiar estilo del header al hacer scroll
window.addEventListener('scroll', function () {
    const header = document.querySelector('.modern-header');
    if (header) {
        if (window.scrollY > 100) {
            header.style.background = 'rgba(44, 62, 80, 0.95)';
            header.style.backdropFilter = 'blur(10px)';
        } else {
            header.style.background = 'linear-gradient(135deg, #2c3e50 0%, #4a6fa5 100%)';
            header.style.backdropFilter = 'blur(10px)';
        }
    }
});

// ============================================
// GALERÍA Y LIGHTBOX
// ============================================

let currentLightboxIndex = 0;
let galleryImages = [];

function initGallery() {
    const cards = document.querySelectorAll('.gallery-card');
    
    // Animación de entrada con IntersectionObserver
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

    cards.forEach((card, index) => {
        card.style.transitionDelay = `${index * 0.1}s`;
        card.style.transitionDuration = '0.6s';
        card.style.transitionProperty = 'opacity, transform';
        card.style.transitionTimingFunction = 'cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        observer.observe(card);
    });

    // Recopilar imágenes para el lightbox
    const zoomBtns = document.querySelectorAll('.gallery-zoom-btn');
    galleryImages = Array.from(zoomBtns).map(btn => ({
        img: btn.dataset.img,
        title: btn.dataset.title,
        year: btn.dataset.year
    }));

    // Eventos de click para cada botón de zoom
    zoomBtns.forEach((btn, index) => {
        btn.addEventListener('click', function (e) {
            e.stopPropagation();
            openLightbox(index);
        });
    });

    // También abrir al hacer click en la imagen
    cards.forEach((card, index) => {
        card.addEventListener('click', function () {
            openLightbox(index);
        });
    });
}

function openLightbox(index) {
    const lightbox = document.getElementById('galleryLightbox');
    if (!lightbox || galleryImages.length === 0) return;

    currentLightboxIndex = index;
    updateLightboxContent();
    lightbox.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeLightbox() {
    const lightbox = document.getElementById('galleryLightbox');
    if (!lightbox) return;

    lightbox.classList.remove('active');
    document.body.style.overflow = 'auto';
}

function updateLightboxContent() {
    const data = galleryImages[currentLightboxIndex];
    if (!data) return;

    const img = document.getElementById('lightboxImage');
    const title = document.getElementById('lightboxTitle');
    const year = document.getElementById('lightboxYear');
    const counter = document.getElementById('lightboxCounter');

    if (img) {
        img.src = data.img;
        img.alt = data.title;
    }
    if (title) title.textContent = data.title;
    if (year) year.innerHTML = `<i class="fas fa-calendar-alt"></i> ${data.year}`;
    if (counter) counter.textContent = `${currentLightboxIndex + 1} / ${galleryImages.length}`;
}

function navigateLightbox(direction) {
    currentLightboxIndex += direction;
    
    // Loop
    if (currentLightboxIndex >= galleryImages.length) currentLightboxIndex = 0;
    if (currentLightboxIndex < 0) currentLightboxIndex = galleryImages.length - 1;

    updateLightboxContent();
}

// ============================================
// ANIMACIÓN DE NÚMEROS CONTADORES
// ============================================
function animateCounters() {
    const statNumbers = document.querySelectorAll('.stat-number');
    
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const target = entry.target;
                const finalText = target.textContent;
                const finalNumber = parseInt(finalText);
                
                if (!isNaN(finalNumber)) {
                    let current = 0;
                    const increment = Math.ceil(finalNumber / 30);
                    const suffix = finalText.replace(/[0-9]/g, '');
                    
                    const timer = setInterval(() => {
                        current += increment;
                        if (current >= finalNumber) {
                            current = finalNumber;
                            clearInterval(timer);
                        }
                        target.textContent = current + suffix;
                    }, 40);
                }
                
                observer.unobserve(target);
            }
        });
    }, { threshold: 0.5 });

    statNumbers.forEach(num => observer.observe(num));
}

// ============================================
// MANEJO DE ERRORES DE IMAGEN - Oculta la tarjeta completa
// ============================================
function initImageErrorHandling() {
    const images = document.querySelectorAll('.gallery-card-image img');

    images.forEach(img => {
        // Verificar si la imagen ya falló
        if (img.complete && img.naturalWidth === 0) {
            hideCard(img);
            return;
        }

        img.addEventListener('error', function () {
            hideCard(this);
        });
    });

    // Verificar si quedan tarjetas visibles, si no, mostrar estado vacío
    setTimeout(checkEmptyState, 500);
}

function hideCard(imgElement) {
    const card = imgElement.closest('.gallery-card');
    if (card) {
        card.style.display = 'none';
        card.setAttribute('data-hidden', 'true');
    }
}

function checkEmptyState() {
    const grid = document.getElementById('galleryGrid');
    if (!grid) return;

    const visibleCards = grid.querySelectorAll('.gallery-card:not([data-hidden="true"])');

    if (visibleCards.length === 0) {
        renderEmptyState(grid);
    }
}

function renderEmptyState(container) {
    const emptyState = document.createElement('div');
    emptyState.className = 'gallery-empty-state';
    emptyState.innerHTML = `
        <svg width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" style="color: #9ca3af; margin-bottom: 20px;">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
            <circle cx="8.5" cy="8.5" r="1.5"/>
            <polyline points="21 15 16 10 5 21"/>
        </svg>
        <h3 style="color: #374151; font-size: 1.5rem; margin-bottom: 8px;">Sin imágenes disponibles</h3>
        <p style="color: #6b7280; font-size: 1rem; max-width: 400px;">
            Pronto agregaremos más contenido sobre la producción científica del proyecto Soy Patrimonio.
        </p>
    `;
    emptyState.style.cssText = `
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 60px 20px;
        text-align: center;
        grid-column: 1 / -1;
    `;
    container.appendChild(emptyState);
}

// ============================================
// CARGA DINÁMICA DE IMÁGENES DESDE API
// Filtra imágenes sin URL válida antes de renderizar
// ============================================
async function cargarImagenesDinamicas() {
    const grid = document.getElementById('galleryGrid');
    if (!grid) return;

    try {
        const res = await fetch('/api/produccion-cientifica/imagenes');
        const data = await res.json();

        if (!data.ok || !data.imagenes || data.imagenes.length === 0) {
            checkEmptyState();
            return;
        }

        // Filtrar solo imágenes con URL válida
        const imagenesValidas = data.imagenes.filter(img =>
            img.url && img.url.trim() !== '' && !img.url.includes('undefined')
        );

        if (imagenesValidas.length === 0) {
            checkEmptyState();
            return;
        }

        // Deduplicar por nombre base (sin extensión) para que .jpg y .webp del mismo archivo cuenten como uno solo
        const baseDe = (s) => decodeURIComponent(s.split('/').pop()).replace(/\.[^.]+$/, '').toLowerCase().trim();
        const existingBases = new Set(
            Array.from(grid.querySelectorAll('img')).map(img => baseDe(img.src))
        );

        imagenesValidas.forEach((img) => {
            const baseNuevo = baseDe(img.url);
            if (existingBases.has(baseNuevo)) return;
            existingBases.add(baseNuevo);

            const article = document.createElement('article');
            article.className = 'gallery-card';
            article.setAttribute('data-year', img.año || '');
            article.innerHTML = `
                <div class="gallery-card-image">
                    <img src="${urlSegura(img.url)}" alt="${escapeHTML(img.titulo || 'Imagen')}" loading="lazy" onerror="hideCard(this)">
                    <div class="gallery-card-overlay">
                        <button class="gallery-zoom-btn" aria-label="Ver imagen ampliada"
                            data-img="${urlSegura(img.url)}"
                            data-title="${escapeHTML(img.titulo || '')}"
                            data-year="${escapeHTML(img.año || '')}">
                            <i class="fas fa-search-plus"></i>
                        </button>
                    </div>
                    <div class="gallery-card-badge">
                        <i class="fas fa-camera"></i> Evento
                    </div>
                </div>
                <div class="gallery-card-info">
                    <span class="gallery-card-year"><i class="fas fa-calendar-alt"></i> ${escapeHTML(img.año || 'N/A')}</span>
                    <h3>${escapeHTML(img.titulo || 'Sin título')}</h3>
                    <p>Registro fotográfico del proyecto Soy Patrimonio.</p>
                </div>
            `;
            grid.appendChild(article);
        });

        // Re-inicializar galería
        initGallery();
        initImageErrorHandling();

    } catch (err) {
        console.warn('No se pudieron cargar imágenes dinámicas:', err);
        checkEmptyState();
    }
}

// ============================================
// INICIALIZACIÓN
// ============================================
document.addEventListener('DOMContentLoaded', function () {
    // Crear partículas
    createParticles();

    // Cargar imágenes dinámicas (complementa las del HTML)
    cargarImagenesDinamicas();

    // Inicializar galería
    initGallery();

    // Animación de contadores
    animateCounters();

    // Manejo de errores de imagen
    initImageErrorHandling();

    // Lightbox: Cerrar
    const closeBtn = document.getElementById('lightboxClose');
    if (closeBtn) closeBtn.addEventListener('click', closeLightbox);

    const backdrop = document.querySelector('.lightbox-backdrop');
    if (backdrop) backdrop.addEventListener('click', closeLightbox);

    // Lightbox: Navegación
    const prevBtn = document.getElementById('lightboxPrev');
    if (prevBtn) prevBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        navigateLightbox(-1);
    });

    const nextBtn = document.getElementById('lightboxNext');
    if (nextBtn) nextBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        navigateLightbox(1);
    });

    // Lightbox: Teclado
    document.addEventListener('keydown', function (e) {
        const lightbox = document.getElementById('galleryLightbox');
        if (!lightbox || !lightbox.classList.contains('active')) return;

        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'ArrowLeft') navigateLightbox(-1);
        if (e.key === 'ArrowRight') navigateLightbox(1);
    });

    // Ajustar hero según tamaño de imagen
    const heroImage = document.getElementById('heroImage');
    if (heroImage) {
        heroImage.addEventListener('load', function () {
            const hero = document.querySelector('.hero');
            if (hero) {
                const maxHeight = Math.min(this.naturalHeight, 600);
                hero.style.minHeight = Math.max(maxHeight * 0.6, 300) + 'px';
            }
        });

        if (heroImage.complete) {
            heroImage.dispatchEvent(new Event('load'));
        }
    }
});

