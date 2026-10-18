let estudiantes = [];
let filtroActual = 'todos';
let busqueda = '';

// ── INIT ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {

    // Verificar sesión de profesor
    const usuario = JSON.parse(
        localStorage.getItem('usuario_profesor') ||
        sessionStorage.getItem('usuario_profesor') ||
        localStorage.getItem('usuario') ||
        sessionStorage.getItem('usuario') ||
        'null'
    );

    if (!usuario || usuario.rol !== 'profesor') {
        location.href = '/login.html';
        return;
    }

    // Datos del sidebar
    document.getElementById('nombreSidebar').textContent = usuario.nombre + ' ' + (usuario.apellido || '');
    document.getElementById('avatarSidebar').textContent = usuario.nombre.charAt(0).toUpperCase();

    // Eventos
    document.getElementById('btnSalir').addEventListener('click', cerrarSesion);
    document.getElementById('btnRefrescar').addEventListener('click', cargarEstudiantes);
    document.getElementById('inputBuscar').addEventListener('input', e => {
        busqueda = e.target.value.trim().toLowerCase();
        renderTabla();
    });

    // Filtros
    document.querySelectorAll('.filtro-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filtro-btn').forEach(b => b.classList.remove('activo'));
            btn.classList.add('activo');
            filtroActual = btn.dataset.filtro;
            renderTabla();
        });
    });

    // Cerrar modal al hacer clic fuera
    document.getElementById('modalOverlay').addEventListener('click', e => {
        if (e.target === document.getElementById('modalOverlay')) cerrarModal();
    });

    cargarEstudiantes();

    // Auto-refrescar cada 30 segundos para mostrar nuevos registros
    setInterval(cargarEstudiantes, 30000);
});

// ── LIMPIAR MODALES HUERFANOS ─────────────────────────────────
function limpiarModalesHuerfanos() {
    var overlays = document.querySelectorAll('.modal-overlay');
    overlays.forEach(function(el) {
        if (el.id !== 'modalOverlay') el.remove();
    });
    var spinner = document.getElementById('globalSpinner');
    if (spinner) spinner.style.display = 'none';
    document.body.style.overflow = '';
    document.body.style.pointerEvents = '';
}

// ── CARGAR DESDE LA API ───────────────────────────────────────
async function cargarEstudiantes() {
    var token = localStorage.getItem('token_profesor') || sessionStorage.getItem('token_profesor') || localStorage.getItem('token') || sessionStorage.getItem('token') || '';
    var tbody = document.getElementById('tbodyEstudiantes');

    limpiarModalesHuerfanos();

    if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="sin-datos">Cargando estudiantes...</td></tr>';

    try {
        var res = await fetch('/api/estudiantes', {
            headers: {
                'Authorization': 'Bearer ' + token,
                'Content-Type': 'application/json'
            }
        });

        if (res.status === 401) { cerrarSesion(); return; }

        var data = await res.json();

        if (data.ok) {
            estudiantes = data.estudiantes || [];
            actualizarContadores();
            renderTabla();
        } else {
            mostrarAlerta('Error al cargar estudiantes: ' + (data.error || 'Desconocido'), 'error');
            if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="sin-datos">Error al cargar datos</td></tr>';
        }

    } catch (err) {
        mostrarAlerta('Sin conexión con el servidor.', 'error');
        console.error('[aceptar-estudiantes]', err);
        if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="sin-datos">Error de conexión</td></tr>';
    }
}

// ── RENDER TABLA ─────────────────────────────────────────────
function renderTabla() {
    const tbody = document.getElementById('tbodyEstudiantes');

    let lista = [...estudiantes];

    // Filtro por estado
    if (filtroActual !== 'todos') {
        lista = lista.filter(e => e.estado === filtroActual);
    }

    // Filtro por búsqueda
    if (busqueda) {
        lista = lista.filter(e =>
            (e.nombre + ' ' + e.apellido).toLowerCase().includes(busqueda) ||
            (e.colegio || '').toLowerCase().includes(busqueda)
        );
    }

    if (lista.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="sin-datos">No hay estudiantes que coincidan.</td></tr>`;
        return;
    }

    tbody.innerHTML = lista.map(e => filaHTML(e)).join('');
}

// ── GENERAR FILA ─────────────────────────────────────────────
function filaHTML(e) {
    const iniciales = (e.nombre.charAt(0) + (e.apellido || '').charAt(0)).toUpperCase();
    const fecha = new Date(e.creado_en).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
    const badgeMap = { pendiente: 'pendiente', aceptado: 'aceptado', rechazado: 'rechazado' };

    // Botones según estado — usando delegación de eventos
    var acciones = '';
    if (e.estado === 'pendiente') {
        acciones = '<div class="btn-grupo">' +
            '<button class="btn-exito btn-sm" data-id="' + e.id + '" data-accion="aceptar">' +
            'Aceptar</button>' +
            '<button class="btn-rechazo btn-sm" data-id="' + e.id + '" data-accion="rechazar">' +
            'Rechazar</button>' +
            '</div>';
    } else if (e.estado === 'aceptado') {
        acciones = '<button class="btn-baja btn-sm" data-id="' + e.id + '" data-accion="dar-de-baja">' +
            'Dar de baja</button>';
    } else {
        acciones = '<button class="btn-exito btn-sm" data-id="' + e.id + '" data-accion="aceptar">' +
            '↻ Rehabilitar</button>';
    }

    return `
    <tr class="fila-estudiante fila-${e.estado}" id="fila-${e.id}">
        <td>
            <div class="est-nombre-wrap">
                <div class="mini-avatar">${iniciales}</div>
                <div>
                    <div class="est-nombre-txt">${escapeHTML(e.nombre)} ${escapeHTML(e.apellido || '')}</div>
                </div>
            </div>
        </td>
        <td style="color:var(--texto-suave);font-size:.85rem">${escapeHTML(e.telefono)}</td>
        <td style="color:var(--texto-suave);font-size:.85rem">${escapeHTML(e.colegio || '—')}</td>
        <td style="color:var(--texto-suave);font-size:.82rem">${fecha}</td>
        <td><span class="badge ${badgeMap[e.estado] || 'pendiente'}">${e.estado}</span></td>
        <td><div class="fila-acciones">${acciones}</div></td>
    </tr>`;
}

// ── CONFIRMAR ACCIÓN (abre modal) ─────────────────────────────
function confirmarAccion(id, accion) {
    const e = estudiantes.find(est => est.id === id);
    if (!e) return;

    const nombreCompleto = `${e.nombre} ${e.apellido || ''}`;

    const mensajes = {
        'aceptar': `¿Aceptar a <strong>${nombreCompleto}</strong> en la plataforma?`,
        'rechazar': `¿Rechazar a <strong>${nombreCompleto}</strong>? Escribe el motivo:`,
        'dar-de-baja': `¿Dar de baja a <strong>${nombreCompleto}</strong>?`
    };

    const titulos = {
        'aceptar': 'Aceptar estudiante',
        'rechazar': 'Rechazar estudiante',
        'dar-de-baja': 'Dar de baja'
    };

    let campMotivo = '';
    if (accion === 'rechazar' || accion === 'dar-de-baja') {
        campMotivo = `
        <div class="grupo" style="margin-top:14px">
            <label>Motivo (opcional)</label>
            <textarea id="motivoAccion" placeholder="Escribe el motivo..."></textarea>
        </div>`;
    }

    document.getElementById('modalTitulo').textContent = titulos[accion];
    document.getElementById('modalCuerpo').innerHTML = `
        <p style="color:var(--texto-suave);font-size:.875rem;line-height:1.6">
            ${mensajes[accion]}
        </p>
        ${campMotivo}
    `;

    const colorBtn = (accion === 'aceptar') ? 'btn-success' : 'btn-danger';
    const textoBtn = { 'aceptar': 'Sí, aceptar', 'rechazar': 'Sí, rechazar', 'dar-de-baja': 'Sí, dar de baja' };

    document.getElementById('modalAcciones').innerHTML = `
        <button class="btn btn-ghost" onclick="cerrarModal()">Cancelar</button>
        <button class="btn ${colorBtn}" onclick="ejecutarAccion(${id}, '${accion}')">
            ${textoBtn[accion]}
        </button>
    `;

    document.getElementById('modalOverlay').classList.add('abierto');
}

// ── EJECUTAR ACCIÓN → API ─────────────────────────────────────
async function ejecutarAccion(id, accion) {
    const usuario = JSON.parse(localStorage.getItem('usuario_profesor') || localStorage.getItem('usuario') || sessionStorage.getItem('usuario') || '{}');
    const motivo = document.getElementById('motivoAccion')?.value || '';

    // Endpoint según acción
    const endpointMap = {
        'aceptar': `/api/estudiantes/${id}/aceptar`,
        'rechazar': `/api/estudiantes/${id}/rechazar`,
        'dar-de-baja': `/api/dar-de-baja`
    };

    cerrarModal();

    try {
        const token = localStorage.getItem('token_profesor') || sessionStorage.getItem('token_profesor') || localStorage.getItem('token') || sessionStorage.getItem('token') || '';
        
        const bodyData = (accion === 'dar-de-baja') 
            ? { solicitanteId: usuario.id, objetivoId: id, motivo }
            : { motivo, profesor_id: usuario.id };

        const res = await fetch(endpointMap[accion], {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + token
            },
            body: JSON.stringify(bodyData)
        });

        if (res.status === 401) { cerrarSesion(); return; }

        const data = await res.json();

        if (data.ok) {
            // Actualizar estado local sin recargar toda la lista
            const idx = estudiantes.findIndex(e => e.id === id);
            if (idx !== -1) {
                estudiantes[idx].estado = (accion === 'aceptar') ? 'aceptado' : 'rechazado';
            }

            const msgs = {
                'aceptar': 'Estudiante aceptado correctamente.',
                'rechazar': 'Estudiante rechazado.',
                'dar-de-baja': 'Estudiante dado de baja.'
            };

            mostrarAlerta(msgs[accion], accion === 'aceptar' ? 'exito' : 'error');
            actualizarContadores();
            renderTabla();

        } else {
            mostrarAlerta('Error: ' + (data.error || 'No se pudo completar la acción.'), 'error');
        }

    } catch (err) {
        mostrarAlerta('Error de conexión con el servidor.', 'error');
        console.error('[ejecutarAccion]', err);
    }
}

// ── CONTADORES ────────────────────────────────────────────────
function actualizarContadores() {
    const pendientes = estudiantes.filter(e => e.estado === 'pendiente').length;
    const aceptados = estudiantes.filter(e => e.estado === 'aceptado').length;
    const rechazados = estudiantes.filter(e => e.estado === 'rechazado').length;
    const total = estudiantes.length;

    document.getElementById('badgePendientes').textContent = pendientes;
    document.getElementById('cntPend').textContent = pendientes;

    var stPend = document.getElementById('stPend');
    var stAcep = document.getElementById('stAcep');
    var stRech = document.getElementById('stRech');
    var stTotal = document.getElementById('stTotal');

    if (stPend) stPend.textContent = pendientes;
    if (stAcep) stAcep.textContent = aceptados;
    if (stRech) stRech.textContent = rechazados;
    if (stTotal) stTotal.textContent = total;
}

// ── MODAL ─────────────────────────────────────────────────────
function cerrarModal() {
    document.getElementById('modalOverlay').classList.remove('abierto');
}

// ── ALERTA GLOBAL ─────────────────────────────────────────────
function mostrarAlerta(msg, tipo) {
    const el = document.getElementById('alertaGlobal');
    el.textContent = msg;
    el.className = `alerta ${tipo}`;
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.add('oculto'), 3500);
}

function cerrarSesion() {
    localStorage.removeItem("usuario_profesor");
    sessionStorage.removeItem("usuario_profesor");
    localStorage.removeItem("token_profesor");
    sessionStorage.removeItem("token_profesor");

    if (!localStorage.getItem("usuario_estudiante")) {
        localStorage.removeItem('usuario');
        sessionStorage.removeItem('usuario');
        localStorage.removeItem('token');
        sessionStorage.removeItem('token');
    }
    location.href = '/login.html';
}

// ── DELEGACIÓN DE EVENTOS (un solo listener) ──────────────────
document.addEventListener('click', function(e) {
    var btn = e.target.closest('[data-accion]');
    if (!btn) return;
    var id = parseInt(btn.dataset.id, 10);
    var accion = btn.dataset.accion;
    if (id && accion) {
        confirmarAccion(id, accion);
    }
});