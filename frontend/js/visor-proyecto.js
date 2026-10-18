/**
 * js/visor-proyecto.js
 * Lógica para visualizar cualquier trabajo estudiantil con la interfaz de Juan Lorenzo.
 */

let TRABAJO_ID = null;
let TRABAJO_AUTOR_ID = null; // id del estudiante dueño del trabajo

const usuarioLogueado = JSON.parse(
    localStorage.getItem("usuario") || sessionStorage.getItem("usuario") || "null"
);

// Estudiante logueado (para detectar autoría y mostrar botón Editar/Responder)
const estudianteLogueado = JSON.parse(
    localStorage.getItem("usuario_estudiante") ||
    sessionStorage.getItem("usuario_estudiante") ||
    "null"
);
const tokenEstudiante = localStorage.getItem("token_estudiante") ||
    sessionStorage.getItem("token_estudiante") ||
    localStorage.getItem("token") || "";

// ¿El estudiante logueado es el autor del trabajo?
function esAutorDelTrabajo() {
    return !!(estudianteLogueado && tokenEstudiante &&
        TRABAJO_AUTOR_ID !== null &&
        String(estudianteLogueado.id) === String(TRABAJO_AUTOR_ID));
}

document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');

    if (!id) {
        window.location.href = '../index.html';
        return;
    }

    TRABAJO_ID = id;

    cargarDetalleProyecto(id);
    setupMobileMenu();
    setupShareBtn();
});

function setupMobileMenu() {
    const menuToggle = document.querySelector('.mobile-menu-toggle');
    const navMenu = document.querySelector('.nav-menu');

    if (!menuToggle || !navMenu) return;

    menuToggle.addEventListener('click', () => {
        const isExpanded = menuToggle.getAttribute('aria-expanded') === 'true';
        menuToggle.setAttribute('aria-expanded', !isExpanded);
        navMenu.classList.toggle('show');
    });

    document.addEventListener('click', (e) => {
        if (!navMenu.contains(e.target) && !menuToggle.contains(e.target)) {
            navMenu.classList.remove('show');
            menuToggle.setAttribute('aria-expanded', 'false');
        }
    });
}

function setupShareBtn() {
    const shareBtn = document.getElementById('shareBtnVisor');
    if (shareBtn) {
        shareBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            const shareData = {
                title: document.title,
                text: 'Mira este proyecto de investigación cultural',
                url: window.location.href
            };

            try {
                if (navigator.share && navigator.canShare(shareData)) {
                    await navigator.share(shareData);
                } else {
                    await navigator.clipboard.writeText(window.location.href);
                    mostrarAlertaComment('General', 'Enlace copiado al portapapeles', 'success');
                }
            } catch (err) {
                console.error('Error al compartir:', err);
            }
        });
    }
}

async function cargarDetalleProyecto(id) {
    try {
        const res = await fetch(`/api/trabajo/${id}`);
        const data = await res.json();

        if (!data.ok) {
            alert('Error al cargar el proyecto: ' + data.error);
            window.location.href = 'rincon-estudiantil.html';
            return;
        }

        const t = data.trabajo;
        TRABAJO_AUTOR_ID = t.estudiante_id;

        // Inyectar Metadatos
        document.title = `${t.titulo} - Soy Patrimonio`;
        document.getElementById('project-title').textContent = t.titulo;
        
        const cat = t.categoria || 'Patrimonio';
        const elsCat = document.querySelectorAll('#project-category');
        elsCat.forEach(el => el.textContent = cat);

        document.getElementById('project-author').textContent = t.estudiante;
        
        const schoolName = t.colegio || 'Institución';
        document.getElementById('breadcrumb-school').textContent = schoolName;
        const pSchoolDetail = document.getElementById('project-school-detail');
        if (pSchoolDetail) pSchoolDetail.textContent = schoolName;

        document.getElementById('breadcrumb-title').textContent = t.titulo;
        
        const descText = t.descripcion || 'Sin descripción detallada.';
        document.getElementById('project-description-short').textContent = descText.substring(0, 150) + (descText.length > 150 ? '...' : '');
        document.getElementById('project-description').textContent = descText;
        
        const date = new Date(t.creado_en).toLocaleDateString('es-CO', { 
            year: 'numeric', month: 'short', day: 'numeric' 
        });
        const pDate = document.getElementById('project-date');
        if(pDate) pDate.textContent = date;

        // Renderizar Media
        renderizarMedia(t.archivo_url, t.titulo);

        // Mostrar Estrellas si existen
        if (t.estrellas > 0) {
            const starBox = document.getElementById('rating-box');
            const starContainer = document.getElementById('project-stars');
            if (starBox && starContainer) {
                starBox.style.display = 'block';
                starContainer.innerHTML = ''.repeat(t.estrellas) + ''.repeat(5 - t.estrellas);
                document.getElementById('profesor-feedback').textContent = t.comentario_prof || '';
            }
        }

        // Botón Editar para el autor (solo si está logueado y el trabajo no está aceptado)
        inyectarBotonEditar(t);

        // Cargar Comentarios
        cargarComentariosVisor();

        // Ocultar Cargando
        setTimeout(() => {
            const overlay = document.getElementById('loadingOverlay');
            if(overlay) overlay.style.opacity = '0';
            setTimeout(() => overlay && (overlay.style.display = 'none'), 500);
        }, 800);

    } catch (error) {
        console.error('Error:', error);
        alert('Error de conexión');
    }
}

function renderizarMedia(url, titulo) {
    const container = document.getElementById('project-media-container');
    if (!container) return;

    if (!url) {
        container.innerHTML = `
            <div class="media-placeholder" style="margin: 0 auto;">
                <i class="fas fa-file-alt" style="font-size: 4rem; color: var(--dorado);"></i>
                <p>Este proyecto se basa en texto de investigación.</p>
            </div>
        `;
        return;
    }

    // Los archivos antiguos (subidos antes de migrar a Supabase Storage)
    // se borraron del disco de Render. Sus URLs empiezan con /uploads/ y
    // ya no existen. Mostrar un mensaje claro en lugar de iframe roto.
    if (url.startsWith('/uploads/')) {
        container.innerHTML = `
            <div class="media-placeholder" style="margin: 0 auto; text-align:center; padding: 40px 20px;">
                <i class="fas fa-cloud-upload-alt" style="font-size: 4rem; color: var(--dorado); margin-bottom: 20px;"></i>
                <h3 style="margin-bottom: 10px;">Archivo no disponible</h3>
                <p style="color:#666; max-width: 480px; margin: 0 auto;">
                    El archivo adjunto de este proyecto ya no está disponible. El autor puede volver a subirlo desde su panel de estudiante.
                </p>
            </div>`;
        return;
    }

    const ext = url.toLowerCase();
    
    if (ext.endsWith('.jpg') || ext.endsWith('.jpeg') || ext.endsWith('.png') || ext.endsWith('.gif')) {
        container.innerHTML = `<img src="${urlSegura(url)}" alt="${escapeHtml(titulo)}" class="main-project-image" style="max-width:100%; border-radius:15px; box-shadow: 0 10px 30px rgba(0,0,0,0.3);">`;
    } else if (ext.endsWith('.mp4') || ext.endsWith('.webm') || ext.endsWith('.ogg')) {
        container.innerHTML = `
            <video class="video-real" controls style="width:100%; max-width:800px; border-radius:15px; margin: 0 auto; display: block; box-shadow: 0 10px 30px rgba(0,0,0,0.3);">
                <source src="${url}" type="video/${ext.split('.').pop()}">
                Tu navegador no soporta video.
            </video>`;
    } else if (ext.endsWith('.mp3') || ext.endsWith('.wav')) {
        container.innerHTML = `
            <div class="media-placeholder" style="margin: 0 auto;">
                <i class="fas fa-music" style="font-size: 4rem; color: var(--dorado); margin-bottom:20px;"></i>
                <audio controls style="width:80%;">
                    <source src="${url}" type="audio/${ext.split('.').pop()}">
                </audio>
            </div>`;
    } else if (ext.endsWith('.pdf')) {
        container.innerHTML = `<iframe src="${url}" class="doc-viewer" title="Visor PDF"></iframe>`;
    } else {
        container.innerHTML = `
            <div class="media-placeholder" style="margin: 0 auto;">
                <i class="fas fa-file-download" style="font-size: 4rem; color: var(--dorado); margin-bottom:20px;"></i>
                <a href="${url}" class="btn btn-secondary" download>Descargar Archivo del Proyecto</a>
            </div>`;
    }
}

// ── COMENTARIOS LOCALIZADOS (Igual a Juan Lorenzo) ────────────
async function cargarComentariosVisor() {
    if (!TRABAJO_ID) return;
    
    const listaGeneral = document.getElementById('listaComentarios');
    const listaProyecto = document.getElementById('listaComentarios-sobre-el-proyecto');
    const listaInvestigador = document.getElementById('listaComentarios-sobre-el-investigador');
    const listaVideo = document.getElementById('listaComentarios-media-del-proyecto');

    try {
        const res = await fetch(`/api/comentarios-visitantes?trabajo_id=${TRABAJO_ID}`);
        const datos = await res.json();

        const emptyMsg = `
            <div style="text-align:center; padding:20px; color:#999;">
                <i class="fas fa-comment-slash" style="font-size:2rem; margin-bottom:10px; opacity:0.5;"></i>
                <p style="font-size: 0.9rem;">Sé el primero en comentar aquí</p>
            </div>`;

        if (!datos.ok || !datos.comentarios || datos.comentarios.length === 0) {
            if (listaGeneral) listaGeneral.innerHTML = emptyMsg;
            if (listaProyecto) listaProyecto.innerHTML = emptyMsg;
            if (listaInvestigador) listaInvestigador.innerHTML = emptyMsg;
            if (listaVideo) listaVideo.innerHTML = emptyMsg;
            return;
        }

        const sections = {
            'sobre-el-proyecto': [],
            'sobre-el-investigador': [],
            'media-del-proyecto': [],
            'general': []
        };

        // Mapa de respuestas por parent_id (cada respuesta del estudiante
        // vive bajo el comentario al que respondió).
        const respuestasPorPadre = {};
        const regex = /^\[(.*?)\]\s*(.*)$/s;

        // Primera pasada: separar respuestas (con parent_id) de comentarios padre.
        const padres = [];
        datos.comentarios.forEach(c => {
            if (c.parent_id) {
                if (!respuestasPorPadre[c.parent_id]) respuestasPorPadre[c.parent_id] = [];
                respuestasPorPadre[c.parent_id].push(c);
            } else {
                padres.push(c);
            }
        });

        // Segunda pasada: clasificar cada padre por sección.
        padres.forEach(c => {
            const text = c.comentario;
            const match = text.match(regex);
            if (match && match[1] && sections[match[1]]) {
                const sec = match[1];
                sections[sec].push({ ...c, comentario: match[2] });
            } else {
                sections['general'].push(c);
            }
        });

        // Ordena respuestas por fecha asc (las más viejas primero, como un hilo).
        Object.keys(respuestasPorPadre).forEach(k => {
            respuestasPorPadre[k].sort((a, b) =>
                new Date(a.creado_en) - new Date(b.creado_en));
        });

        const renderLista = (arr) => arr.map(c =>
            renderComentario(c, respuestasPorPadre[c.id] || [])).join('');

        if (listaGeneral) listaGeneral.innerHTML = sections['general'].length ? renderLista(sections['general']) : emptyMsg;
        if (listaProyecto) listaProyecto.innerHTML = sections['sobre-el-proyecto'].length ? renderLista(sections['sobre-el-proyecto']) : emptyMsg;
        if (listaInvestigador) listaInvestigador.innerHTML = sections['sobre-el-investigador'].length ? renderLista(sections['sobre-el-investigador']) : emptyMsg;
        if (listaVideo) listaVideo.innerHTML = sections['media-del-proyecto'].length ? renderLista(sections['media-del-proyecto']) : emptyMsg;

    } catch (e) {
        console.error('Error cargando comentarios:', e);
    }
}

function renderRespuestaHija(c) {
    const avatarColor = c.avatar_color || '#c8a96e';
    const inicial = c.nombre ? c.nombre.charAt(0).toUpperCase() : 'A';
    const tiempoRel = tiempoRelativo(new Date(c.creado_en));
    return `
    <div class="comment-reply" style="display:flex;gap:12px;padding:14px;margin-top:10px;margin-left:40px;
                background:rgba(200,169,110,0.08);border-left:3px solid #c8a96e;border-radius:10px;">
        <div style="width:34px;height:34px;border-radius:50%;background:${avatarColor};
                    display:flex;align-items:center;justify-content:center;color:#fff;
                    font-weight:700;font-size:0.85rem;flex-shrink:0;">
            ${inicial}
        </div>
        <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;flex-wrap:wrap;gap:6px;">
                <strong style="color:#2c3e50;font-size:0.85rem;">
                    ${escapeHtml(c.nombre)}
                    <span style="font-size:0.68rem;background:#c8a96e;color:#fff;padding:2px 8px;border-radius:10px;margin-left:6px;font-weight:600;">
                        <i class="fas fa-check-circle"></i> Autor
                    </span>
                </strong>
                <span style="color:#999;font-size:0.72rem;">
                    <i class="fas fa-clock" style="margin-right:3px;"></i>${tiempoRel}
                </span>
            </div>
            <p style="color:#444;font-size:0.85rem;line-height:1.55;margin:0;word-break:break-word;">${escapeHtml(c.comentario)}</p>
        </div>
    </div>`;
}

function renderComentario(c, respuestas) {
    respuestas = respuestas || [];
    const avatarColor = c.avatar_color || getRandomColor(c.nombre);
    const inicial = c.nombre ? c.nombre.charAt(0).toUpperCase() : '?';
    const tiempoRel = tiempoRelativo(new Date(c.creado_en));
    const esRespuesta = c.es_respuesta_estudiante;
    const yaRespondio = respuestas.length > 0;

    // Solo el autor del trabajo puede responder, y solo si todavía no respondió
    // este comentario (un hilo simple, no múltiples respuestas).
    let responderBtn = '';
    if (esAutorDelTrabajo() && !esRespuesta && !yaRespondio) {
        responderBtn = `
            <button type="button" onclick="abrirRespuestaAutor(${c.id})"
                    class="btn-responder-autor"
                    style="background:none;border:none;color:#c8a96e;cursor:pointer;font-size:0.8rem;padding:4px 0;font-weight:600;margin-top:4px;">
                <i class="fas fa-reply"></i> Responder como autor
            </button>
            <div id="respuesta-form-${c.id}" style="display:none;margin-top:10px;background:#fafafa;border:1px solid #ececec;border-radius:10px;padding:12px;">
                <textarea id="respuesta-texto-${c.id}" rows="2" placeholder="Tu respuesta..."
                          style="width:100%;padding:8px 10px;border:1px solid #ddd;border-radius:8px;font-size:0.88rem;font-family:inherit;resize:vertical;box-sizing:border-box;"></textarea>
                <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px;">
                    <button type="button" onclick="cerrarRespuestaAutor(${c.id})"
                            style="padding:6px 14px;border:1px solid #ddd;background:#fff;border-radius:8px;cursor:pointer;font-size:0.82rem;">
                        Cancelar
                    </button>
                    <button type="button" onclick="enviarRespuestaAutor(${c.id})"
                            id="btn-enviar-resp-${c.id}"
                            style="padding:6px 14px;background:#c8a96e;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:0.82rem;font-weight:600;">
                        <i class="fas fa-paper-plane"></i> Publicar
                    </button>
                </div>
            </div>`;
    }

    return `
    <div class="comment-item" style="display:flex; gap:14px; padding:18px; margin-bottom:12px;
                background:${esRespuesta ? 'rgba(200,169,110,0.06)' : '#fff'};
                border-radius:12px; border:1px solid ${esRespuesta ? 'rgba(200,169,110,0.2)' : '#f0f0f0'};
                ${esRespuesta ? 'margin-left:40px;' : ''}
                box-shadow: 0 1px 4px rgba(0,0,0,0.04);">
        <div style="width:42px; height:42px; border-radius:50%; background:${avatarColor};
                    display:flex; align-items:center; justify-content:center; color:#fff;
                    font-weight:700; font-size:1rem; flex-shrink:0; box-shadow:0 2px 8px rgba(0,0,0,0.12);">
            ${inicial}
        </div>
        <div style="flex:1; min-width:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <strong style="color:var(--primary-color, #2c3e50); font-size:0.9rem;">
                    ${escapeHtml(c.nombre)}
                    ${esRespuesta ? '<span style="font-size:0.7rem;background:rgba(200,169,110,0.15);color:var(--accent-color,#c8a96e);padding:2px 8px;border-radius:10px;margin-left:6px;">Autor</span>' : ''}
                </strong>
                <span style="color:#999; font-size:0.75rem;">
                    <i class="fas fa-clock" style="margin-right:3px;"></i>${tiempoRel}
                </span>
            </div>
            <p style="color:#555; font-size:0.88rem; line-height:1.6; margin:0; word-break:break-word;">${escapeHtml(c.comentario)}</p>
            ${responderBtn}
        </div>
    </div>
    ${respuestas.map(r => renderRespuestaHija(r)).join('')}`;
}

// Global para los HTML's onClick
window.enviarComentarioGlobal = async function(seccion = 'general') {
    let nombreId, emailId, textoId, alertaId;

    if (seccion === 'general') {
        nombreId = 'commentNombre';
        emailId = 'commentEmail';
        textoId = 'commentTexto';
        alertaId = 'commentAlerta';
    } else {
        nombreId = `commentNombre-${seccion}`;
        emailId = `commentEmail-${seccion}`;
        textoId = `commentTexto-${seccion}`;
        alertaId = `commentAlerta-${seccion}`;
    }

    const nombreElement = document.getElementById(nombreId);
    const emailElement = document.getElementById(emailId);
    const textoElement = document.getElementById(textoId);

    if (!nombreElement || !textoElement) return;

    const nombre = nombreElement.value.trim();
    const email = emailElement ? emailElement.value.trim() : '';
    const comentario = textoElement.value.trim();

    if (!nombre) {
        mostrarAlertaComment(alertaId, 'Por favor ingresa tu nombre', 'error');
        return;
    }
    if (!comentario) {
        mostrarAlertaComment(alertaId, 'Por favor escribe un comentario', 'error');
        return;
    }

    const payloadComentario = seccion === 'general' ? comentario : `[${seccion}] ${comentario}`;

    try {
        const res = await fetch('/api/comentarios', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                trabajo_id: TRABAJO_ID,
                nombre,
                email: email || null,
                comentario: payloadComentario
            })
        });
        const datos = await res.json();

        if (datos.ok) {
            mostrarAlertaComment(alertaId, '¡Gracias por tu comentario!', 'success');
            nombreElement.value = '';
            if (emailElement) emailElement.value = '';
            textoElement.value = '';
            cargarComentariosVisor();
        } else {
            mostrarAlertaComment(alertaId, 'Error: ' + (datos.error || 'No se pudo enviar'), 'error');
        }
    } catch (e) {
        mostrarAlertaComment(alertaId, 'Error de conexión con el servidor', 'error');
    }
};

window.abrirRespuestaAutor = function (comentarioId) {
    const form = document.getElementById(`respuesta-form-${comentarioId}`);
    if (!form) return;
    form.style.display = 'block';
    const ta = document.getElementById(`respuesta-texto-${comentarioId}`);
    if (ta) ta.focus();
};

window.cerrarRespuestaAutor = function (comentarioId) {
    const form = document.getElementById(`respuesta-form-${comentarioId}`);
    if (!form) return;
    form.style.display = 'none';
    const ta = document.getElementById(`respuesta-texto-${comentarioId}`);
    if (ta) ta.value = '';
};

window.enviarRespuestaAutor = async function (comentarioId) {
    if (!esAutorDelTrabajo()) {
        alert('Solo el autor del trabajo puede responder');
        return;
    }

    const ta = document.getElementById(`respuesta-texto-${comentarioId}`);
    const btn = document.getElementById(`btn-enviar-resp-${comentarioId}`);
    if (!ta) return;

    const respuesta = ta.value.trim();
    if (!respuesta) {
        ta.focus();
        return;
    }

    const nombreAutor = `${estudianteLogueado.nombre || ''} ${estudianteLogueado.apellido || ''}`.trim() || 'Autor';

    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Enviando...';
    }

    try {
        const res = await fetch('/api/comentarios', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + tokenEstudiante
            },
            body: JSON.stringify({
                trabajo_id: TRABAJO_ID,
                nombre: nombreAutor,
                comentario: respuesta,
                parent_id: comentarioId,
                es_respuesta_estudiante: true
            })
        });
        const datos = await res.json();
        if (datos.ok) {
            cargarComentariosVisor();
        } else {
            alert('Error: ' + (datos.error || 'No se pudo responder'));
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-paper-plane"></i> Publicar';
            }
        }
    } catch (e) {
        alert('Error de conexión');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-paper-plane"></i> Publicar';
        }
    }
};

// Utilidades
function mostrarAlertaComment(alertaId, msg, tipo) {
    const alerta = document.getElementById(alertaId);
    if (!alerta && alertaId === 'General') {
        alert(msg);
        return;
    }
    if (!alerta) return;
    
    alerta.textContent = msg;
    alerta.style.display = 'block';
    alerta.style.background = tipo === 'success' ? '#f0faf4' : '#fdf0f0';
    alerta.style.color = tipo === 'success' ? '#1e6e3a' : '#b03a2e';
    alerta.style.border = tipo === 'success' ? '1px solid #a9dfbf' : '1px solid #f5c6c2';
    setTimeout(() => { alerta.style.display = 'none'; }, 5000);
}

function tiempoRelativo(fecha) {
    const ahora = new Date();
    const diff = ahora - fecha;
    const mins = Math.floor(diff / 60000);
    const hrs = Math.floor(diff / 3600000);
    const dias = Math.floor(diff / 86400000);

    if (mins < 1) return 'Ahora mismo';
    if (mins < 60) return `Hace ${mins} min`;
    if (hrs < 24) return `Hace ${hrs}h`;
    if (dias < 7) return `Hace ${dias} día${dias > 1 ? 's' : ''}`;
    return fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getRandomColor(name) {
    const colores = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6', '#1abc9c', '#e67e22', '#2c3e50'];
    let hash = 0;
    if (name) {
        for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colores[Math.abs(hash) % colores.length];
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function escapeAttr(text) {
    if (!text) return '';
    return text.replace(/'/g, "\\'").replace(/"/g, '\\"');
}

// ── EDITAR TRABAJO (solo para el autor logueado) ───────────────
function inyectarBotonEditar(trabajo) {
    if (!estudianteLogueado) return;
    if (String(estudianteLogueado.id) !== String(trabajo.estudiante_id)) return;
    if (trabajo.estado === 'aceptado') return; // Los publicados no se editan

    // Añadir botón Editar en el contenedor de acciones
    const btnContainer = document.querySelector('.btn-container');
    if (!btnContainer) return;

    const btnEditar = document.createElement('button');
    btnEditar.className = 'btn btn-primary';
    btnEditar.style.cssText = 'background:var(--accent-color,#c8a96e);color:#000;border:none;cursor:pointer;';
    btnEditar.innerHTML = '<i class="fas fa-edit"></i> Editar mi trabajo';
    btnEditar.onclick = () => abrirModalEditar(trabajo);
    btnContainer.insertBefore(btnEditar, btnContainer.firstChild);

    // Inyectar modal de edición en el DOM
    const modalHtml = `
    <div id="modalEditarTrabajo" style="position:fixed;inset:0;background:rgba(0,0,0,0.75);z-index:9500;
         display:none;align-items:center;justify-content:center;padding:20px;">
        <div style="background:#fff;border-radius:18px;padding:2rem;max-width:560px;width:100%;
                    max-height:88vh;overflow-y:auto;box-shadow:0 20px 60px rgba(0,0,0,0.3);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1.2rem;">
                <h3 style="font-family:'Playfair Display',serif;font-size:1.4rem;color:#2c3e50;margin:0;">
                    Editar Trabajo
                </h3>
                <button onclick="cerrarModalEditar()" style="background:none;border:none;font-size:1.4rem;
                        cursor:pointer;color:#999;line-height:1;"></button>
            </div>
            <div id="alertaEditarTrabajo" style="display:none;padding:10px 14px;border-radius:8px;
                 margin-bottom:14px;font-size:0.85rem;"></div>
            <div style="margin-bottom:14px;">
                <label style="font-size:0.82rem;font-weight:600;color:#555;display:block;margin-bottom:5px;">
                    Título *
                </label>
                <input type="text" id="editTrabTitulo"
                       style="width:100%;padding:9px 12px;border:1.5px solid #ddd;border-radius:8px;
                              font-size:0.92rem;box-sizing:border-box;outline:none;"
                       onfocus="this.style.borderColor='#c8a96e'" onblur="this.style.borderColor='#ddd'">
            </div>
            <div style="margin-bottom:14px;">
                <label style="font-size:0.82rem;font-weight:600;color:#555;display:block;margin-bottom:5px;">
                    Descripción
                </label>
                <textarea id="editTrabDescripcion" rows="5"
                          style="width:100%;padding:9px 12px;border:1.5px solid #ddd;border-radius:8px;
                                 font-size:0.92rem;resize:vertical;box-sizing:border-box;outline:none;
                                 font-family:inherit;"
                          onfocus="this.style.borderColor='#c8a96e'" onblur="this.style.borderColor='#ddd'"></textarea>
            </div>
            <div style="margin-bottom:20px;">
                <label style="font-size:0.82rem;font-weight:600;color:#555;display:block;margin-bottom:5px;">
                    Categoría
                </label>
                <select id="editTrabCategoria"
                        style="width:100%;padding:9px 12px;border:1.5px solid #ddd;border-radius:8px;
                               font-size:0.92rem;box-sizing:border-box;background:#fff;">
                    <option value="">-- Selecciona --</option>
                    <option value="Historia">Historia</option>
                    <option value="Cultura">Cultura</option>
                    <option value="Patrimonio">Patrimonio</option>
                    <option value="Arte">Arte</option>
                    <option value="Ciencia">Ciencia</option>
                    <option value="Geografía">Geografía</option>
                    <option value="Tradiciones">Tradiciones</option>
                    <option value="Otro">Otro</option>
                </select>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:12px;">
                <button onclick="cerrarModalEditar()"
                        style="padding:9px 22px;border:1.5px solid #ddd;background:none;border-radius:8px;
                               cursor:pointer;font-size:0.9rem;">
                    Cancelar
                </button>
                <button onclick="guardarEdicionTrabajo()" id="btnGuardarEdicionTrabajo"
                        style="padding:9px 22px;background:#c8a96e;color:#000;border:none;border-radius:8px;
                               cursor:pointer;font-size:0.9rem;font-weight:600;">
                    Guardar cambios
                </button>
            </div>
        </div>
    </div>`;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
}

let _editTrabajoId = null;
let _editEstudianteId = null;

function abrirModalEditar(trabajo) {
    _editTrabajoId = trabajo.id;
    _editEstudianteId = trabajo.estudiante_id;

    document.getElementById('editTrabTitulo').value = trabajo.titulo || '';
    document.getElementById('editTrabDescripcion').value = trabajo.descripcion || '';
    document.getElementById('editTrabCategoria').value = trabajo.categoria || '';

    const alerta = document.getElementById('alertaEditarTrabajo');
    if (alerta) alerta.style.display = 'none';

    document.getElementById('modalEditarTrabajo').style.display = 'flex';
}

window.cerrarModalEditar = function () {
    const modal = document.getElementById('modalEditarTrabajo');
    if (modal) modal.style.display = 'none';
};

window.guardarEdicionTrabajo = async function () {
    const titulo = document.getElementById('editTrabTitulo').value.trim();
    const descripcion = document.getElementById('editTrabDescripcion').value.trim();
    const categoria = document.getElementById('editTrabCategoria').value;
    const alerta = document.getElementById('alertaEditarTrabajo');
    const btn = document.getElementById('btnGuardarEdicionTrabajo');

    function mostrarAlertaEdit(msg, tipo) {
        alerta.textContent = msg;
        alerta.style.display = 'block';
        alerta.style.background = tipo === 'exito' ? '#f0faf4' : '#fdf0f0';
        alerta.style.color = tipo === 'exito' ? '#1e6e3a' : '#b03a2e';
        alerta.style.border = tipo === 'exito' ? '1px solid #a9dfbf' : '1px solid #f5c6c2';
    }

    if (!titulo) {
        mostrarAlertaEdit('El título es obligatorio', 'error');
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Guardando...';

    try {
        const formData = new FormData();
        formData.append('titulo', titulo);
        formData.append('descripcion', descripcion);
        formData.append('categoria', categoria);
        formData.append('estudiante_id', _editEstudianteId);

        const res = await fetch(`/api/trabajo/${_editTrabajoId}`, {
            method: 'PUT',
            headers: { 'Authorization': 'Bearer ' + tokenEstudiante },
            body: formData
        });

        const datos = await res.json();

        if (datos.ok) {
            mostrarAlertaEdit(' Trabajo actualizado correctamente', 'exito');
            setTimeout(() => {
                cerrarModalEditar();
                location.reload();
            }, 1200);
        } else {
            mostrarAlertaEdit('Error: ' + (datos.error || 'No se pudo actualizar'), 'error');
        }
    } catch (e) {
        mostrarAlertaEdit('Error de conexión con el servidor', 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Guardar cambios';
    }
};
