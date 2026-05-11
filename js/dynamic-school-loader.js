/**
 * js/dynamic-school-loader.js
 * Carga dinámica de trabajos estudiantiles para las páginas de los colegios.
 * Estilo: Premium (Explorando la ciudad)
 */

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
            <img src="${thumb}" alt="${t.titulo}" class="proyecto-img" onerror="this.src='/imagenes/soguis2.png'">
            <div class="card-category">${cat}</div>
            ${esVideo ? '<div class="media-icon"><i class="fas fa-play-circle"></i></div>' : ''}
            ${esAudio ? '<div class="media-icon"><i class="fas fa-microphone"></i></div>' : ''}
        </div>
        <div class="card-content">
            <h3>${t.titulo}</h3>
            <p class="card-description">
                ${t.descripcion ? t.descripcion.substring(0, 100) + (t.descripcion.length > 100 ? '...' : '') : 'Sin descripción disponible.'}
            </p>
            <div class="card-meta">
                <span><i class="fas fa-user"></i> ${t.estudiante}</span>
                <span><i class="fas fa-calendar"></i> ${date}</span>
            </div>
            <a href="visor-proyecto.html?id=${t.id}" class="btn-ver-mas">
                Explorar Proyecto <i class="fas fa-arrow-right"></i>
            </a>
        </div>
    `;

    return article;
}
