let trabajos = [];
let filtroActual = 'todos';
let busqueda = '';
let estrellasSelec = 0;
let trabajoActual = null;

// ── INIT ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    const usuario = obtenerUsuario();

    if (!usuario || usuario.rol !== 'profesor') {
        location.href = '/login.html';
        return;
    }

    // Configurar UI con datos del usuario
    document.getElementById('nombreSidebar').textContent = `${usuario.nombre} ${usuario.apellido || ''}`;
    document.getElementById('avatarSidebar').textContent = usuario.nombre.charAt(0).toUpperCase();

    // Elementos del perfil (si existen en el DOM)
    const nombreUsuario = document.getElementById('nombreUsuario');
    const avatarLetra = document.getElementById('avatarLetra');
    const colegioUsuario = document.getElementById('colegioUsuario');
    const perfilNombre = document.getElementById('perfilNombre');
    const perfilApellido = document.getElementById('perfilApellido');
    const perfilTelefono = document.getElementById('perfilTelefono');

    if (nombreUsuario) nombreUsuario.textContent = `${usuario.nombre} ${usuario.apellido || ''}`;
    if (avatarLetra) avatarLetra.textContent = usuario.nombre.charAt(0).toUpperCase();
    if (colegioUsuario) colegioUsuario.textContent = usuario.colegio_nombre || '—';
    if (perfilNombre) perfilNombre.value = usuario.nombre;
    if (perfilApellido) perfilApellido.value = usuario.apellido || '';
    if (perfilTelefono) perfilTelefono.value = usuario.telefono || '';

    // Configurar event listeners
    const btnSalir = document.getElementById('btnSalir');
    const btnRefrescar = document.getElementById('btnRefrescar');
    const inputBuscar = document.getElementById('inputBuscar');
    const modalOverlay = document.getElementById('modalOverlay');

    if (btnSalir) btnSalir.addEventListener('click', cerrarSesion);
    if (btnRefrescar) btnRefrescar.addEventListener('click', () => cargarTrabajos(true));
    if (inputBuscar) {
        inputBuscar.addEventListener('input', e => {
            busqueda = e.target.value.trim().toLowerCase();
            renderTabla();
        });
    }

    // Filtros
    document.querySelectorAll('.filtro-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filtro-btn').forEach(b => b.classList.remove('activo'));
            btn.classList.add('activo');
            filtroActual = btn.dataset.filtro;
            renderTabla();
        });
    });

    if (modalOverlay) {
        modalOverlay.addEventListener('click', e => {
            if (e.target === modalOverlay) cerrarModal();
        });
    }

    // Cargar datos iniciales
    cargarTrabajos();
    if (typeof cargarMisTrabajos === 'function') cargarMisTrabajos();
    if (typeof cargarVisitantes === 'function') cargarVisitantes();

    // Auto-refresh cada 30 segundos
    setInterval(() => cargarTrabajos(), 30000);

    // ── Leer sección guardada desde subir-trabajo.html ────
    const seccionPendiente = sessionStorage.getItem('seccionActiva');
    if (seccionPendiente) {
        sessionStorage.removeItem('seccionActiva'); // limpiar
        const navItem = document.querySelector(`[onclick*="mostrarSeccion('${seccionPendiente}')"]`);
        if (typeof mostrarSeccion === 'function') {
            mostrarSeccion(seccionPendiente, navItem);
        }
    }
});

// ── OBTENER USUARIO ───────────────────────────────────────────
function obtenerUsuario() {
    try {
        return JSON.parse(
            localStorage.getItem('usuario') ||
            sessionStorage.getItem('usuario') ||
            'null'
        );
    } catch (e) {
        console.error('Error al obtener usuario:', e);
        return null;
    }
}

function obtenerToken() {
    return localStorage.getItem('token') || sessionStorage.getItem('token') || '';
}

function authHeaders(extra = {}) {
    return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + obtenerToken(), ...extra };
}

// ── CARGAR TRABAJOS ───────────────────────────────────────────
async function cargarTrabajos(mostrarMensaje = false) {
    try {
        const res = await fetch('/api/trabajos');
        if (res.status === 401) {
            cerrarSesion();
            return;
        }
        const data = await res.json();
        if (data.ok) {
            trabajos = data.trabajos;
            actualizarStats();
            renderTabla();
            if (mostrarMensaje) {
                mostrarAlerta('Trabajos actualizados', 'exito');
            }
        } else {
            mostrarAlerta('Error al cargar trabajos: ' + (data.error || ''), 'error');
        }
    } catch (err) {
        console.error('Error de conexión:', err);
        mostrarAlerta('Sin conexión con el servidor.', 'error');
    }
}

// ── RENDER TABLA ──────────────────────────────────────────────
function renderTabla() {
    const tbody = document.getElementById('tbodyTrabajos');
    if (!tbody) return;

    let lista = [...trabajos];

    // Aplicar filtros
    if (filtroActual !== 'todos') {
        lista = lista.filter(t => t.estado === filtroActual);
    }
    if (busqueda) {
        lista = lista.filter(t =>
            (t.titulo || '').toLowerCase().includes(busqueda) ||
            (t.estudiante || '').toLowerCase().includes(busqueda)
        );
    }

    if (lista.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="sin-datos">No hay trabajos que coincidan.</td></tr>`;
        return;
    }

    tbody.innerHTML = lista.map(t => filaHTML(t)).join('');
}

// ── GENERAR FILA ──────────────────────────────────────────────
function filaHTML(t) {
    const fecha = t.creado_en ? new Date(t.creado_en).toLocaleDateString('es-CO', {
        day: '2-digit', month: 'short', year: 'numeric'
    }) : '—';

    const estrellasD = t.estrellas
        ? `<span>${''.repeat(t.estrellas)}</span>`
        : `<span style="color:var(--texto-suave)">—</span>`;

    const verArchivo = t.archivo_url
        ? `<a href="${urlSegura(t.archivo_url)}" target="_blank" class="btn btn-ghost" style="font-size:.75rem">Ver archivo</a>`
        : `<span style="color:var(--texto-suave);font-size:.75rem">Sin archivo</span>`;

    let acciones = '';
    if (t.estado === 'pendiente') {
        acciones = `
            <button class="btn btn-success" onclick="abrirModalRevisar(${t.id})">
                Revisar
            </button>`;
    } else if (t.estado === 'aceptado') {
        acciones = `
            <button class="btn btn-ghost" onclick="abrirModalCalificar(${t.id})">
                ${t.estrellas ? 'Editar nota' : 'Calificar'}
            </button>`;
    } else if (t.estado === 'rechazado') {
        acciones = `<span class="badge rechazado">Rechazado</span>`;
    }

    return `
    <tr id="fila-${t.id}">
        <td><strong style="font-size:.875rem">${escapeHTML(t.titulo || 'Sin título')}</strong></td>
        <td style="color:var(--texto-suave);font-size:.85rem">${escapeHTML(t.estudiante || '—')}</td>
        <td><span class="badge ${t.estado || 'pendiente'}">${t.estado || 'pendiente'}</span></td>
        <td style="color:var(--texto-suave);font-size:.82rem">${escapeHTML(t.categoria || '—')}</td>
        <td style="color:var(--texto-suave);font-size:.82rem">${fecha}</td>
        <td>${estrellasD}</td>
        <td>
            <div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">
                ${verArchivo}
                ${acciones}
            </div>
        </td>
    </tr>`;
}

// ── ESCAPE HTML ───────────────────────────────────────────────
function escapeHTML(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// ── MODAL: REVISAR ────────────────────────────────────────────
function abrirModalRevisar(id) {
    const t = trabajos.find(tr => tr.id === id);
    if (!t) return;

    trabajoActual = t;

    const modalTitulo = document.getElementById('modalTitulo');
    const modalCuerpo = document.getElementById('modalCuerpo');
    const modalAcciones = document.getElementById('modalAcciones');
    const modalOverlay = document.getElementById('modalOverlay');

    if (!modalTitulo || !modalCuerpo || !modalAcciones) return;

    modalTitulo.textContent = 'Revisar trabajo';
    modalCuerpo.innerHTML = `
        <p style="color:var(--texto-suave);font-size:.875rem;margin-bottom:16px;line-height:1.6">
            <strong style="color:var(--texto)">${escapeHTML(t.titulo)}</strong><br>
            Estudiante: ${escapeHTML(t.estudiante || '—')}<br>
            Categoría: ${escapeHTML(t.categoria || '—')}
        </p>
        ${t.descripcion ? `<p style="color:var(--texto-suave);font-size:.85rem;margin-bottom:16px">${escapeHTML(t.descripcion)}</p>` : ''}
        ${t.archivo_url ? `
        <a href="${urlSegura(t.archivo_url)}" target="_blank" class="btn btn-ghost" style="margin-bottom:16px;display:inline-flex">
            Ver archivo adjunto
        </a>` : ''}
        <div class="grupo">
            <label>Comentario para el estudiante</label>
            <textarea id="comentRevision" placeholder="Escribe un comentario o retroalimentación..." rows="4"></textarea>
        </div>
    `;

    modalAcciones.innerHTML = `
        <button class="btn btn-ghost" onclick="cerrarModal()">Cancelar</button>
        <button class="btn btn-danger" onclick="revisarTrabajo(${t.id}, 'rechazado')">
            Rechazar
        </button>
        <button class="btn btn-success" onclick="revisarTrabajo(${t.id}, 'aceptado')">
            Aceptar
        </button>
    `;

    modalOverlay.classList.add('abierto');
}

// ── MODAL: CALIFICAR ──────────────────────────────────────────
function abrirModalCalificar(id) {
    const t = trabajos.find(tr => tr.id === id);
    if (!t) return;

    trabajoActual = t;
    estrellasSelec = t.estrellas || 0;

    const modalTitulo = document.getElementById('modalTitulo');
    const modalCuerpo = document.getElementById('modalCuerpo');
    const modalAcciones = document.getElementById('modalAcciones');
    const modalOverlay = document.getElementById('modalOverlay');

    if (!modalTitulo || !modalCuerpo || !modalAcciones) return;

    modalTitulo.textContent = 'Calificar trabajo';
    modalCuerpo.innerHTML = `
        <p style="color:var(--texto-suave);font-size:.875rem;margin-bottom:16px">
            <strong style="color:var(--texto)">${escapeHTML(t.titulo)}</strong><br>
            Estudiante: ${escapeHTML(t.estudiante || '—')}
        </p>
        <div style="margin-bottom:16px">
            <label style="font-size:.75rem;color:var(--texto-suave);text-transform:uppercase;letter-spacing:.06em;font-weight:600;display:block;margin-bottom:8px">Puntuación</label>
            <div style="display:flex;gap:6px" id="estrellasInput">
                ${[1, 2, 3, 4, 5].map(n => `
                    <button type="button" style="background:none;border:none;font-size:1.5rem;cursor:pointer;color:${n <= estrellasSelec ? '#c8a96e' : '#333'}"
                        onmouseover="hoverEstrella(${n})"
                        onmouseout="resetHover()"
                        onclick="selEstrella(${n})"></button>
                `).join('')}
            </div>
        </div>
        <div class="grupo">
            <label>Comentario (opcional)</label>
            <textarea id="comentCalif" placeholder="Escribe un feedback..." rows="4">${escapeHTML(t.comentario_prof || '')}</textarea>
        </div>
    `;

    modalAcciones.innerHTML = `
        <button class="btn btn-ghost" onclick="cerrarModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="guardarCalificacion(${t.id})">Guardar calificación</button>
    `;

    modalOverlay.classList.add('abierto');
}

// ── ESTRELLAS ─────────────────────────────────────────────────
function hoverEstrella(n) {
    const buttons = document.querySelectorAll('#estrellasInput button');
    buttons.forEach((btn, i) => {
        btn.style.color = i < n ? '#c8a96e' : '#333';
    });
}

function resetHover() {
    const buttons = document.querySelectorAll('#estrellasInput button');
    buttons.forEach((btn, i) => {
        btn.style.color = i < estrellasSelec ? '#c8a96e' : '#333';
    });
}

function selEstrella(n) {
    estrellasSelec = n;
    resetHover();
}

// ── REVISAR TRABAJO ───────────────────────────────────────────
async function revisarTrabajo(id, estado) {
    const comentario = document.getElementById('comentRevision')?.value || '';
    const usuario = obtenerUsuario();

    cerrarModal();

    try {
        const res = await fetch('/api/revisar-trabajo', {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({
                trabajoId: id,
                profesorId: usuario?.id,
                estado,
                comentario
            })
        });

        const data = await res.json();

        if (data.ok) {
            const idx = trabajos.findIndex(t => t.id === id);
            if (idx !== -1) {
                trabajos[idx].estado = estado;
                trabajos[idx].comentario_prof = comentario;
            }
            mostrarAlerta(
                estado === 'aceptado' ? 'Trabajo aceptado.' : 'Trabajo rechazado.',
                estado === 'aceptado' ? 'exito' : 'error'
            );
            actualizarStats();
            renderTabla();
            if (typeof cargarMisTrabajos === 'function') cargarMisTrabajos();
        } else {
            mostrarAlerta('Error: ' + (data.error || ''), 'error');
        }
    } catch (error) {
        console.error('Error:', error);
        mostrarAlerta('Error de conexión.', 'error');
    }
}

// ── GUARDAR CALIFICACIÓN ──────────────────────────────────────
async function guardarCalificacion(id) {
    if (estrellasSelec === 0) {
        mostrarAlerta('Selecciona una puntuación.', 'error');
        return;
    }

    const usuario = obtenerUsuario();
    const comentario = document.getElementById('comentCalif')?.value || '';

    cerrarModal();

    try {
        const res = await fetch(`/api/trabajos/${id}/calificar`, {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({
                estrellas: estrellasSelec,
                comentario,
                profesor_id: usuario?.id
            })
        });

        const data = await res.json();

        if (data.ok) {
            const idx = trabajos.findIndex(t => t.id === id);
            if (idx !== -1) {
                trabajos[idx].estrellas = estrellasSelec;
                trabajos[idx].comentario_prof = comentario;
            }
            mostrarAlerta(`Calificación de ${estrellasSelec} estrella(s) guardada.`, 'exito');
            actualizarStats();
            renderTabla();
            if (typeof cargarMisTrabajos === 'function') cargarMisTrabajos();
        } else {
            mostrarAlerta('Error: ' + (data.error || ''), 'error');
        }
    } catch (error) {
        console.error('Error:', error);
        mostrarAlerta('Error de conexión.', 'error');
    }
}

// ── ACTUALIZAR STATS ──────────────────────────────────────────
function actualizarStats() {
    const pend = trabajos.filter(t => t.estado === 'pendiente').length;
    const acep = trabajos.filter(t => t.estado === 'aceptado').length;
    const rech = trabajos.filter(t => t.estado === 'rechazado').length;
    const calif = trabajos.filter(t => t.estrellas > 0).length;

    const stPend = document.getElementById('stPend');
    const stAcep = document.getElementById('stAcep');
    const stRech = document.getElementById('stRech');
    const stCalif = document.getElementById('stCalif');
    const badgePendTrab = document.getElementById('badgePendTrab');
    const cntPend = document.getElementById('cntPend');

    if (stPend) stPend.textContent = pend;
    if (stAcep) stAcep.textContent = acep;
    if (stRech) stRech.textContent = rech;
    if (stCalif) stCalif.textContent = calif;
    if (badgePendTrab) badgePendTrab.textContent = pend;
    if (cntPend) cntPend.textContent = pend;
}

// ── MODAL ─────────────────────────────────────────────────────
function cerrarModal() {
    const modalOverlay = document.getElementById('modalOverlay');
    if (modalOverlay) modalOverlay.classList.remove('abierto');
    estrellasSelec = 0;
    trabajoActual = null;
}

// ── ALERTA ────────────────────────────────────────────────────
function mostrarAlerta(msg, tipo) {
    const el = document.getElementById('alertaGlobal');
    if (!el) {
        console.log(`${tipo.toUpperCase()}: ${msg}`);
        return;
    }

    el.textContent = msg;
    el.className = `alerta ${tipo}`;
    el.classList.remove('oculto');

    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('oculto'), 3500);
}

// ── CERRAR SESIÓN ─────────────────────────────────────────────
function cerrarSesion() {
    localStorage.removeItem('usuario');
    sessionStorage.removeItem('usuario');
    localStorage.removeItem('token');
    sessionStorage.removeItem('token');
    location.href = '/login.html';
}