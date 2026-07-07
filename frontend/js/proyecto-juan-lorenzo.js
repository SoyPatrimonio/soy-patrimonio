// js/proyecto-juan-lorenzo.js — Página de proyecto con comentarios reales

// ID del trabajo para este proyecto (se puede pasar dinámicamente)
const TRABAJO_ID = 1; // Cambiar al ID real del trabajo en la BD

// Detectar usuario autenticado (opcional para responder)
const usuarioLogueado = JSON.parse(
    localStorage.getItem("usuario") || sessionStorage.getItem("usuario") || "null"
);

class ProyectoPage {
    constructor() {
        this.isMobile = window.matchMedia('(max-width: 768px)').matches;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.animateElements();
        this.setupVideoPlayer();
        this.setupMobileMenu();
        this.cargarComentarios();
    }

    setupEventListeners() {
        const shareBtn = document.getElementById('shareBtn');
        if (shareBtn) {
            shareBtn.addEventListener('click', (e) => this.handleShare(e));
        }
        window.addEventListener('scroll', () => this.handleScroll());
        window.addEventListener('resize', () => this.handleResize());
    }

    setupMobileMenu() {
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

    setupVideoPlayer() {
        const video = document.querySelector('.video-real');
        if (!video) return;

        video.addEventListener('error', () => {
            const videoContainer = document.querySelector('.video-container');
            if (videoContainer) {
                videoContainer.innerHTML = `
                    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:60px 20px;color:#999;">
                        <i class="fas fa-exclamation-triangle" style="font-size:3rem;margin-bottom:16px;"></i>
                        <h3>Video no disponible</h3>
                        <p>El contenido de video no se puede cargar en este momento.</p>
                        <button onclick="location.reload()" class="btn btn-primary" style="margin-top:16px;">
                            <i class="fas fa-redo"></i> Reintentar
                        </button>
                    </div>
                `;
            }
        });
    }

    animateElements() {
        if (!('IntersectionObserver' in window)) {
            document.querySelectorAll('.content-card, .video-section, .proyecto-hero, .comments-section')
                .forEach(el => el.classList.add('animate-in'));
            return;
        }

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('animate-in');
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

        document.querySelectorAll('.content-card, .video-section, .proyecto-hero, .comments-section').forEach(el => {
            observer.observe(el);
        });
    }

    async handleShare(e) {
        e.preventDefault();
        const shareData = {
            title: document.title,
            text: 'Mira este proyecto de investigación sobre patrimonio cultural',
            url: window.location.href
        };

        try {
            if (navigator.share && navigator.canShare(shareData)) {
                await navigator.share(shareData);
            } else {
                await navigator.clipboard.writeText(window.location.href);
                this.showNotification('Enlace copiado al portapapeles', 'success');
            }
        } catch (err) {
            if (err.name !== 'AbortError') {
                console.error('Error al compartir:', err);
            }
        }
    }

    handleScroll() {
        const header = document.querySelector('.modern-header');
        if (!header) return;
        if (window.scrollY > 100) {
            header.style.backgroundColor = 'rgba(44, 62, 80, 0.95)';
            header.style.backdropFilter = 'blur(10px)';
        } else {
            header.style.backgroundColor = '';
            header.style.backdropFilter = '';
        }
    }

    handleResize() {
        this.isMobile = window.matchMedia('(max-width: 768px)').matches;
    }

    // ── COMENTARIOS ────────────────────────────────────────────
    async cargarComentarios() {
        const listaGeneral = document.getElementById('listaComentarios');
        const listaProyecto = document.getElementById('listaComentarios-sobre-el-proyecto');
        const listaInvestigador = document.getElementById('listaComentarios-sobre-el-investigador');
        const listaVideo = document.getElementById('listaComentarios-video-del-proyecto');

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
                'video-del-proyecto': [],
                'general': []
            };

            const regex = /^\[(.*?)\]\s*(.*)$/s;
            datos.comentarios.forEach(c => {
                let text = c.comentario;
                const match = text.match(regex);
                if (match && match[1]) {
                    const sec = match[1];
                    const commentCopy = { ...c, comentario: match[2] };
                    if (sections[sec]) {
                        sections[sec].push(commentCopy);
                    } else {
                        sections['general'].push(c);
                    }
                } else {
                    sections['general'].push(c);
                }
            });

            if (listaGeneral) listaGeneral.innerHTML = sections['general'].length ? sections['general'].map(c => this.renderComentario(c)).join('') : emptyMsg;
            if (listaProyecto) listaProyecto.innerHTML = sections['sobre-el-proyecto'].length ? sections['sobre-el-proyecto'].map(c => this.renderComentario(c)).join('') : emptyMsg;
            if (listaInvestigador) listaInvestigador.innerHTML = sections['sobre-el-investigador'].length ? sections['sobre-el-investigador'].map(c => this.renderComentario(c)).join('') : emptyMsg;
            if (listaVideo) listaVideo.innerHTML = sections['video-del-proyecto'].length ? sections['video-del-proyecto'].map(c => this.renderComentario(c)).join('') : emptyMsg;

        } catch (e) {
            console.error('Error cargando comentarios:', e);
            const errMsg = '<p style="color:#999; text-align:center; padding:20px;">Error al cargar comentarios</p>';
            if (listaGeneral) listaGeneral.innerHTML = errMsg;
            if (listaProyecto) listaProyecto.innerHTML = errMsg;
            if (listaInvestigador) listaInvestigador.innerHTML = errMsg;
            if (listaVideo) listaVideo.innerHTML = errMsg;
        }
    }

    renderComentario(c) {
        const avatarColor = c.avatar_color || this.getRandomColor(c.nombre);
        const inicial = c.nombre ? c.nombre.charAt(0).toUpperCase() : '?';
        const tiempoRel = this.tiempoRelativo(new Date(c.creado_en));
        const esRespuesta = c.es_respuesta_estudiante;

        let responderBtn = '';
        if (usuarioLogueado && !esRespuesta) {
            responderBtn = `
                <button onclick="app.responderComentario('${this.escapeAttr(c.nombre)}')" 
                        style="background:none;border:none;color:var(--accent-color, #c8a96e);cursor:pointer;font-size:0.8rem;padding:4px 0;font-weight:500;">
                    <i class="fas fa-reply"></i> Responder
                </button>`;
        }

        return `
        <div class="comment-item" style="display:flex; gap:14px; padding:18px; margin-bottom:12px; 
                    background:${esRespuesta ? 'rgba(200,169,110,0.06)' : '#fff'}; 
                    border-radius:12px; border:1px solid ${esRespuesta ? 'rgba(200,169,110,0.2)' : '#f0f0f0'};
                    ${esRespuesta ? 'margin-left:40px;' : ''}
                    box-shadow: 0 1px 4px rgba(0,0,0,0.04); transition: transform 0.2s;"
             onmouseenter="this.style.transform='translateY(-1px)'" 
             onmouseleave="this.style.transform='none'">
            <div style="width:42px; height:42px; border-radius:50%; background:${avatarColor}; 
                        display:flex; align-items:center; justify-content:center; color:#fff; 
                        font-weight:700; font-size:1rem; flex-shrink:0; box-shadow:0 2px 8px rgba(0,0,0,0.12);">
                ${inicial}
            </div>
            <div style="flex:1; min-width:0;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                    <strong style="color:var(--primary-color, #2c3e50); font-size:0.9rem;">
                        ${this.escapeHtml(c.nombre)}
                        ${esRespuesta ? '<span style="font-size:0.7rem;background:rgba(200,169,110,0.15);color:var(--accent-color,#c8a96e);padding:2px 8px;border-radius:10px;margin-left:6px;">Autor</span>' : ''}
                    </strong>
                    <span style="color:#999; font-size:0.75rem;">
                        <i class="fas fa-clock" style="margin-right:3px;"></i>${tiempoRel}
                    </span>
                </div>
                <p style="color:#555; font-size:0.88rem; line-height:1.6; margin:0; word-break:break-word;">${this.escapeHtml(c.comentario)}</p>
                ${responderBtn}
            </div>
        </div>`;
    }

    async responderComentario(nombreVisitante) {
        const respuesta = prompt(`Responder a ${nombreVisitante}:`);
        if (!respuesta || !respuesta.trim()) return;

        try {
            const res = await fetch('/api/comentarios', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    trabajo_id: TRABAJO_ID,
                    nombre: usuarioLogueado.nombre + ' ' + (usuarioLogueado.apellido || ''),
                    comentario: respuesta.trim(),
                    es_respuesta_estudiante: true
                })
            });
            const datos = await res.json();
            if (datos.ok) {
                this.showNotification('Respuesta enviada', 'success');
                this.cargarComentarios();
            } else {
                this.showNotification('Error: ' + (datos.error || ''), 'error');
            }
        } catch (e) {
            this.showNotification('Error de conexión', 'error');
        }
    }

    tiempoRelativo(fecha) {
        const ahora = new Date();
        const diff = ahora - fecha;
        const mins = Math.floor(diff / 60000);
        const hrs = Math.floor(diff / 3600000);
        const dias = Math.floor(diff / 86400000);

        if (mins < 1) return 'Ahora mismo';
        if (mins < 60) return `Hace ${mins} min`;
        if (hrs < 24) return `Hace ${hrs}h`;
        if (dias < 7) return `Hace ${dias} día${dias > 1 ? 's' : ''}`;
        if (dias < 30) return `Hace ${Math.floor(dias / 7)} semana${Math.floor(dias / 7) > 1 ? 's' : ''}`;
        return fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    getRandomColor(name) {
        const colores = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12', '#9b59b6', '#1abc9c', '#e67e22', '#2c3e50', '#d35400', '#8e44ad'];
        let hash = 0;
        if (name) {
            for (let i = 0; i < name.length; i++) {
                hash = name.charCodeAt(i) + ((hash << 5) - hash);
            }
        }
        return colores[Math.abs(hash) % colores.length];
    }

    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    escapeAttr(text) {
        if (!text) return '';
        return text.replace(/'/g, "\\'").replace(/"/g, '\\"');
    }

    showNotification(message, type = 'info') {
        const existing = document.querySelectorAll('.notification');
        existing.forEach(n => n.remove());

        const notification = document.createElement('div');
        notification.className = `notification notification--${type}`;
        notification.setAttribute('role', 'alert');

        const icons = { success: 'check-circle', error: 'exclamation-circle', info: 'info-circle' };

        notification.innerHTML = `
            <i class="fas fa-${icons[type] || 'info-circle'}"></i>
            <span>${message}</span>
            <button class="notification__close" aria-label="Cerrar" onclick="this.parentElement.remove()">
                <i class="fas fa-times"></i>
            </button>
        `;

        Object.assign(notification.style, {
            position: 'fixed', bottom: '20px', right: '20px', zIndex: '9999',
            padding: '14px 20px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '10px',
            background: type === 'success' ? '#2ecc71' : type === 'error' ? '#e74c3c' : '#3498db',
            color: '#fff', fontWeight: '500', fontSize: '0.9rem',
            boxShadow: '0 8px 24px rgba(0,0,0,0.2)', animation: 'slideInRight 0.3s ease'
        });

        document.body.appendChild(notification);
        setTimeout(() => { if (notification.parentNode) notification.remove(); }, 5000);
    }
}

// ── Función global para enviar comentarios ────────────────────
async function enviarComentarioProyecto(seccion = 'general') {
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
    const alertaElement = document.getElementById(alertaId);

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
            if (window.app) window.app.cargarComentarios();
        } else {
            mostrarAlertaComment(alertaId, 'Error: ' + (datos.error || 'No se pudo enviar'), 'error');
        }
    } catch (e) {
        mostrarAlertaComment(alertaId, 'Error de conexión con el servidor', 'error');
    }
}

function mostrarAlertaComment(alertaId, msg, tipo) {
    const alerta = document.getElementById(alertaId);
    if (!alerta) return;
    alerta.textContent = msg;
    alerta.style.display = 'block';
    alerta.style.background = tipo === 'success' ? '#f0faf4' : '#fdf0f0';
    alerta.style.color = tipo === 'success' ? '#1e6e3a' : '#b03a2e';
    alerta.style.border = tipo === 'success' ? '1px solid #a9dfbf' : '1px solid #f5c6c2';
    setTimeout(() => { alerta.style.display = 'none'; }, 5000);
}

// ── Inicialización ────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.classList.remove('no-js');
    document.documentElement.classList.add('js');

    try {
        const app = new ProyectoPage();
        window.app = app;
    } catch (error) {
        console.error('Error al inicializar:', error);
    }
});

// CSS animation injection
const styleSheet = document.createElement('style');
styleSheet.textContent = `
    @keyframes slideInRight {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    .notification__close {
        background: none; border: none; color: inherit; cursor: pointer; padding: 2px; font-size: 1rem;
    }
`;
document.head.appendChild(styleSheet);