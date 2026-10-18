/**
 * js/dynamic-school-loader.js
 * Carga dinámica de trabajos estudiantiles para las páginas de los colegios.
 * Estilo: Premium (Explorando la ciudad)
 *
 * Cuando el archivo subido es un PDF, se renderiza su primera página en un
 * canvas usando pdf.js (cargado bajo demanda desde cdnjs) y se usa como
 * portada de la tarjeta — así cada proyecto muestra realmente lo que el
 * estudiante subió, no un placeholder genérico.
 */

// === PDF.js: carga perezosa una sola vez por página ===
var PDFJS_VERSION = '3.11.174';
var PDFJS_CDN_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + PDFJS_VERSION;
var pdfJsReadyPromise = null;

function ensurePdfJs() {
    if (pdfJsReadyPromise) return pdfJsReadyPromise;
    pdfJsReadyPromise = new Promise((resolve, reject) => {
        if (window.pdfjsLib) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_CDN_BASE + '/pdf.worker.min.js';
            return resolve(window.pdfjsLib);
        }
        const s = document.createElement('script');
        s.src = PDFJS_CDN_BASE + '/pdf.min.js';
        s.async = true;
        s.onload = () => {
            try {
                window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_CDN_BASE + '/pdf.worker.min.js';
                resolve(window.pdfjsLib);
            } catch (e) { reject(e); }
        };
        s.onerror = () => reject(new Error('No se pudo cargar pdf.js'));
        document.head.appendChild(s);
    });
    return pdfJsReadyPromise;
}

/**
 * Renderiza la primera página de un PDF a un data URL JPEG y lo asigna
 * al `<img>` indicado. Cachea el resultado en localStorage para que la
 * segunda visita en adelante sea instantánea (no descarga ni procesa el
 * PDF de nuevo). Si falla, deja el placeholder que ya estaba puesto.
 */
const PDF_THUMB_PREFIX = 'pdfthumb:';
async function renderPdfThumbnail(pdfUrl, imgEl) {
    // 1) Caché local: si ya generamos esta miniatura antes, la usamos al instante.
    const cacheKey = PDF_THUMB_PREFIX + pdfUrl;
    try {
        const cached = localStorage.getItem(cacheKey);
        if (cached && cached.startsWith('data:image/')) {
            imgEl.src = cached;
            return;
        }
    } catch (e) { /* localStorage deshabilitada o llena, seguimos */ }

    try {
        const pdfjsLib = await ensurePdfJs();
        const doc = await pdfjsLib.getDocument({ url: pdfUrl }).promise;
        const page = await doc.getPage(1);
        // Ancho objetivo ~500px: nítido en la tarjeta y razonable en tamaño.
        const base = page.getViewport({ scale: 1 });
        const scale = 500 / base.width;
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        imgEl.src = dataUrl;
        // Guardar para la próxima visita. Si la cuota se llena, limpiamos las
        // entradas viejas de miniaturas y reintentamos.
        try {
            localStorage.setItem(cacheKey, dataUrl);
        } catch (e) {
            try {
                Object.keys(localStorage)
                    .filter(k => k.startsWith(PDF_THUMB_PREFIX))
                    .forEach(k => localStorage.removeItem(k));
                localStorage.setItem(cacheKey, dataUrl);
            } catch (e2) { /* sin espacio: simplemente no se cachea */ }
        }
    } catch (e) {
        console.warn('Miniatura PDF falló:', pdfUrl, (e && e.message) || e);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const grid = document.getElementById('proyectos-dinamicos-grid');
    if (!grid) return;

    // Obtener ID del colegio desde el atributo data-colegio-id del body
    const colegioId = document.body.getAttribute('data-colegio-id');
    if (!colegioId) {
        console.error('Error: data-colegio-id no definido en el body');
        return;
    }

    cargarProyectosColegio(colegioId, grid);
});

/**
 * Obtiene y renderiza los trabajos aceptados de un colegio
 */
async function cargarProyectosColegio(id, container) {
    try {
        container.innerHTML = `
            <div class="loading-state" style="grid-column: 1/-1; text-align: center; padding: 40px;">
                <i class="fas fa-spinner fa-spin" style="font-size: 2rem; color: var(--dorado);"></i>
                <p style="margin-top: 15px; color: var(--gris-texto);">Explorando proyectos...</p>
            </div>
        `;

        const response = await fetch(`/api/trabajos/colegio/${id}`);
        const data = await response.json();

        if (!data.ok || !data.trabajos || data.trabajos.length === 0) {
            container.innerHTML = `
                <div class="no-results" style="grid-column: 1/-1; text-align: center; padding: 60px;">
                    <i class="fas fa-search" style="font-size: 3rem; color: #ddd; margin-bottom: 20px;"></i>
                    <h3 style="color: var(--verde-oscuro); margin-bottom: 10px;">Aún no hay proyectos publicados</h3>
                    <p style="color: var(--gris-texto);">Vuelve pronto para descubrir el talento de nuestros estudiantes.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = ''; // Limpiar cargando

        // Si hay algún PDF, empezamos a bajar pdf.js en paralelo con el render
        // de tarjetas para que esté listo antes — quita ~300ms de espera.
        const hayPdfs = data.trabajos.some(t => t.archivo_url && /\.pdf$/i.test(t.archivo_url));
        if (hayPdfs) ensurePdfJs().catch(() => { /* se reintenta al renderizar */ });

        data.trabajos.forEach((trabajo, index) => {
            const card = crearTarjetaProyecto(trabajo, index);
            container.appendChild(card);
        });

        // Actualizar contador si existe (ej: Sugamuxi)
        const counter = document.getElementById('results-count');
        if (counter) counter.textContent = data.trabajos.length;

    } catch (error) {
        console.error('Error al cargar proyectos:', error);
        container.innerHTML = '<p class="error-msg">Error de conexión al cargar los proyectos.</p>';
    }
}

/**
 * Genera el elemento HTML de una tarjeta de proyecto
 */
function crearTarjetaProyecto(t, index) {
    const article = document.createElement('article');
    article.className = 'proyecto-card anim-fade-up';
    article.style.animationDelay = `${index * 0.1}s`;

    // Determinar categoría y color
    const cat = t.categoria || 'Patrimonio';
    const esVideo = t.archivo_url && (t.archivo_url.endsWith('.mp4') || t.archivo_url.endsWith('.webm'));
    const esAudio = t.archivo_url && (t.archivo_url.endsWith('.mp3') || t.archivo_url.endsWith('.wav'));
    const esDoc = t.archivo_url && (t.archivo_url.endsWith('.pdf') || t.archivo_url.endsWith('.docx') || t.archivo_url.endsWith('.doc'));

    // Imagen por defecto si no hay o si es audio/video
    let thumb = t.archivo_url && !esVideo && !esAudio && !esDoc ? t.archivo_url : '/imagenes/soguis2.png';
    if (esVideo) thumb = '/imagenes/soguis2.png'; // Placeholder para videos

    const date = new Date(t.creado_en).toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });

    article.innerHTML = `
        <div class="card-image-container">
            <img src="${urlSegura(thumb)}" alt="${escapeHTML(t.titulo)}" class="proyecto-img" onerror="this.src='/imagenes/soguis2.png'">
            <div class="card-category">${cat}</div>
            ${esVideo ? '<div class="media-icon"><i class="fas fa-play-circle"></i></div>' : ''}
            ${esAudio ? '<div class="media-icon"><i class="fas fa-microphone"></i></div>' : ''}
        </div>
        <div class="card-content">
            <h3>${escapeHTML(t.titulo)}</h3>
            <p class="card-description">
                ${t.descripcion ? escapeHTML(t.descripcion.substring(0, 100)) + (t.descripcion.length > 100 ? '...' : '') : 'Sin descripción disponible.'}
            </p>
            <div class="card-meta">
                <span><i class="fas fa-user"></i> ${escapeHTML(t.estudiante)}</span>
                <span><i class="fas fa-calendar"></i> ${date}</span>
            </div>
            <a href="visor-proyecto.html?id=${t.id}" class="btn-ver-mas">
                Explorar Proyecto <i class="fas fa-arrow-right"></i>
            </a>
        </div>
    `;

    // Si el archivo es un PDF, reemplazamos el placeholder por una miniatura
    // real de la primera página renderizada en el navegador.
    if (t.archivo_url && /\.pdf$/i.test(t.archivo_url)) {
        const imgEl = article.querySelector('.proyecto-img');
        if (imgEl) renderPdfThumbnail(t.archivo_url, imgEl);
    }

    return article;
}
