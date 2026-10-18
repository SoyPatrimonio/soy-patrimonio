// js/aceptar-trabajos.js

let trabajos = [];
let filtroActual = 'todos';
let busqueda = '';
let estrellasSelec = 0;
let trabajoActualId = null;
let profesorActual = null; // Almacena el usuario profesor activo

// ── INIT ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {

    profesorActual = JSON.parse(
        localStorage.getItem('usuario_profesor') ||
        sessionStorage.getItem('usuario_profesor') ||
        localStorage.getItem('usuario') ||
        sessionStorage.getItem('usuario') ||
        'null'
    );

    if (!profesorActual || profesorActual.rol !== 'profesor') {
        location.href = '/login.html';
        return;
    }

    document.getElementById('nombreSidebar').textContent = profesorActual.nombre + ' ' + (profesorActual.apellido || '');
    document.getElementById('avatarSidebar').textContent = profesorActual.nombre.charAt(0).toUpperCase();

    // Mostrar info del colegio asignado
    const infoColegio = document.getElementById('infoColegio');
    if (infoColegio) {
        if (profesorActual.colegio_id) {
            const nombresColegios = { 1: 'Colegio Inseandes', 2: 'Colegio Sugamuxi', 3: 'San Martín de Tours' };
            const nombreColegio = nombresColegios[profesorActual.colegio_id] || `Colegio ID ${profesorActual.colegio_id}`;
            infoColegio.textContent = `Mostrando trabajos de: ${nombreColegio}`;
            infoColegio.style.display = 'block';
        } else {
            infoColegio.textContent = 'No tienes un colegio asignado — mostrando todos los trabajos de la plataforma.';
            infoColegio.style.display = 'block';
            infoColegio.style.borderColor = 'var(--advertencia)';
            infoColegio.style.background = 'rgba(224,168,92,0.08)';
        }
    }

    document.getElementById('btnSalir').addEventListener('click', cerrarSesion);
    document.getElementById('btnRefrescar').addEventListener('click', cargarTrabajos);

    document.getElementById('inputBuscar').addEventListener('input', e => {
        busqueda = e.target.value.trim().toLowerCase();
        renderTabla();
    });

    document.querySelectorAll('.filtro-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filtro-btn').forEach(b => b.classList.remove('activo'));
            btn.classList.add('activo');
            filtroActual = btn.dataset.filtro;
            renderTabla();
        });
    });

    document.getElementById('modalOverlay').addEventListener('click', e => {
        if (e.target === document.getElementById('modalOverlay')) cerrarModal();
    });

    cargarTrabajos();
    setInterval(cargarTrabajos, 30000);
});

// ── CARGAR TRABAJOS ───────────────────────────────────────────
async function cargarTrabajos() {
    const token = localStorage.getItem('token_profesor') || sessionStorage.getItem('token_profesor') || localStorage.getItem('token') || sessionStorage.getItem('token') || '';

    // Construir URL con filtro de colegio si el profesor tiene uno asignado
    let url = '/api/trabajos';
    if (profesorActual && profesorActual.colegio_id) {
        url += `?colegio_id=${profesorActual.colegio_id}`;
    }

    try {
        const res = await fetch(url, {
            headers: { 'Authorization': 'Bearer ' + token }
        });
        const data = await res.json();

        if (data.ok) {
            trabajos = data.trabajos;
            actualizarStats();
            renderTabla();
        } else {
            mostrarAlerta('Error: ' + (data.error || 'No se pudieron cargar los trabajos'), 'error');
        }
    } catch (err) {
        mostrarAlerta('Sin conexión con el servidor.', 'error');
        console.error('[cargarTrabajos]', err);
    }
}

// ── RENDER TABLA ──────────────────────────────────────────────
function renderTabla() {
    const tbody = document.getElementById('tbodyTrabajos');
    let lista = [...trabajos];

    if (filtroActual === 'publicados') {
        // Mis Publicados: trabajos aceptados revisados por este profesor
        const miId = profesorActual ? profesorActual.id : null;
        lista = lista.filter(t =>
            t.estado === 'aceptado' && miId && String(t.revisado_por) === String(miId)
        );
    } else if (filtroActual !== 'todos') {
        lista = lista.filter(t => t.estado === filtroActual);
    }

    if (busqueda) {
        lista = lista.filter(t =>
            t.titulo.toLowerCase().includes(busqueda) ||
            (t.estudiante || '').toLowerCase().includes(busqueda)
        );
    }

    if (lista.length === 0) {
        const msg = filtroActual === 'publicados'
            ? 'No has publicado ningún trabajo aún.'
            : 'No hay trabajos que coincidan.';
        tbody.innerHTML = `<tr><td colspan="7" class="sin-datos">${msg}</td></tr>`;
        return;
    }

    tbody.innerHTML = lista.map(t => filaHTML(t)).join('');
}

// ── GENERAR FILA ──────────────────────────────────────────────
function filaHTML(t) {
    const fecha = new Date(t.creado_en).toLocaleDateString('es-CO', {
        day: '2-digit', month: 'short', year: 'numeric'
    });

    const estrellasD = t.estrellas && t.estrellas > 0
        ? `<span style="color:var(--acento);font-weight:600">${t.estrellas}/5</span>`
        : '<span style="color:var(--texto-suave)">—</span>';

    let acciones = '';
    if (t.estado === 'pendiente') {
        acciones = `
            <button class="btn-exito btn-sm" onclick="abrirModalAceptar(${t.id})">Aceptar</button>
            <button class="btn-rechazo btn-sm" onclick="abrirModalRechazar(${t.id})">Rechazar</button>
            <button class="btn btn-ghost btn-sm" onclick="abrirModalVer(${t.id})">Ver</button>`;
    } else if (t.estado === 'aceptado') {
        acciones = `
            <button class="btn btn-primary btn-sm" onclick="abrirModalCalificar(${t.id})">
                ${t.estrellas && t.estrellas > 0 ? 'Editar nota' : 'Calificar'}
            </button>
            <button class="btn btn-ghost btn-sm" onclick="abrirModalVer(${t.id})">Ver</button>
            <a class="btn btn-ghost btn-sm" href="visor-proyecto.html?id=${t.id}" target="_blank"
               style="font-size:0.75rem;color:var(--acento);text-decoration:none;" title="Ver página pública">
                Publicado
            </a>`;
    } else {
        acciones = `<button class="btn btn-ghost btn-sm" onclick="abrirModalVer(${t.id})">Ver detalle</button>`;
    }

    return `
    <tr class="fila-trabajo fila-${t.estado}" id="fila-${t.id}">
        <td>
            <span style="font-weight:600;color:var(--texto);cursor:pointer"
                  onclick="abrirModalVer(${t.id})">${escapeHtml(t.titulo)}</span>
        </td>
        <td style="color:var(--texto-suave);font-size:.85rem">${escapeHtml(t.estudiante || '—')}</td>
        <td style="color:var(--texto-suave);font-size:.82rem">${escapeHtml(t.categoria || '—')}</td>
        <td style="color:var(--texto-suave);font-size:.82rem">${fecha}</td>
        <td><span class="badge ${t.estado}">${t.estado === 'aceptado' ? 'ACEPTADO' : (t.estado === 'pendiente' ? 'PENDIENTE' : 'RECHAZADO')}</span></td>
        <td style="font-size:.9rem">${estrellasD}</td>
        <td><div class="fila-acciones">${acciones}</div></td>
    </tr>`;
}

// ── MODAL ACEPTAR ─────────────────────────────────────────────
function abrirModalAceptar(id) {
    const t = trabajos.find(tr => tr.id === id);
    if (!t) return;

    trabajoActualId = id;
    estrellasSelec = 0;

    document.getElementById('modalTitulo').textContent = 'Aceptar trabajo';
    document.getElementById('modalCuerpo').innerHTML = `
        <p style="color:var(--texto-suave);font-size:.875rem;margin-bottom:20px;line-height:1.6">
            <strong style="color:var(--texto)">${escapeHtml(t.titulo)}</strong><br>
            <span style="font-size:.8rem">Estudiante: ${escapeHtml(t.estudiante)}</span>
        </p>
        <div style="margin-bottom:18px">
            <label style="font-size:.7rem;color:var(--texto-suave);text-transform:uppercase;
                          letter-spacing:.06em;font-weight:600;display:block;margin-bottom:8px">
                Calificación con estrellas * (OBLIGATORIO)
            </label>
            <div style="display:flex;gap:8px;margin-bottom:8px" id="estrellasInputAceptar">
            </div>
            <p style="font-size:.8rem;color:var(--advertencia)" id="lblEstrellaAceptar">
                Selecciona una puntuación de 1 a 5 estrellas
            </p>
        </div>
        <div class="grupo">
            <label>Comentario para el estudiante (opcional)</label>
            <textarea id="comentAceptar" rows="3" placeholder="Escribe un feedback..."></textarea>
        </div>
    `;

    const container = document.getElementById('estrellasInputAceptar');
    container.innerHTML = '';
    for (let i = 1; i <= 5; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'estrella-aceptar';
        btn.setAttribute('data-valor', i);
        btn.textContent = String(i);
        btn.style.cssText = 'font-size:1.3rem;cursor:pointer;background:var(--fondo);border:2px solid var(--borde);border-radius:8px;width:44px;height:44px;padding:0;line-height:1;color:var(--borde);font-weight:700;transition:all 0.2s';
        btn.onclick = (function (val) {
            return function () {
                estrellasSelec = val;
                actualizarEstrellasAceptar(val);
                const lbl = document.getElementById('lblEstrellaAceptar');
                if (lbl) {
                    const labels = ['', 'Muy deficiente', 'Deficiente', 'Regular', 'Bueno', 'Excelente'];
                    lbl.textContent = `${labels[val]} (${val}/5)`;
                    lbl.style.color = 'var(--exito)';
                }
            };
        })(i);
        btn.onmouseenter = (function (val) {
            return function () { previsualizarEstrellasAceptar(val); };
        })(i);
        container.appendChild(btn);
    }

    container.onmouseleave = () => previsualizarEstrellasAceptar(estrellasSelec);

    document.getElementById('modalAcciones').innerHTML = `
        <button class="btn btn-ghost" onclick="cerrarModal()">Cancelar</button>
        <button class="btn btn-success" onclick="aceptarConEstrellas()">Aceptar trabajo</button>
    `;
    document.getElementById('modalOverlay').classList.add('abierto');
}

function previsualizarEstrellasAceptar(n) {
    document.querySelectorAll('#estrellasInputAceptar .estrella-aceptar').forEach(btn => {
        const valor = parseInt(btn.getAttribute('data-valor'));
        btn.style.color = valor <= n ? 'var(--acento)' : 'var(--borde)';
    });
}

function actualizarEstrellasAceptar(n) {
    document.querySelectorAll('#estrellasInputAceptar .estrella-aceptar').forEach(btn => {
        const valor = parseInt(btn.getAttribute('data-valor'));
        btn.style.color = valor <= n ? 'var(--acento)' : 'var(--borde)';
    });
}

// ── ACEPTAR TRABAJO (CORREGIDO - ESPERA RESPUESTA DEL SERVIDOR) ──
async function aceptarConEstrellas() {
    if (estrellasSelec === 0 || estrellasSelec < 1 || estrellasSelec > 5) {
        mostrarAlerta('Debes seleccionar entre 1 y 5 estrellas para aceptar el trabajo', 'error');
        return;
    }

    const usuario = JSON.parse(localStorage.getItem('usuario_profesor') || localStorage.getItem('usuario') || sessionStorage.getItem('usuario') || '{}');
    const comentario = document.getElementById('comentAceptar')?.value || '';

    if (!usuario.id) {
        mostrarAlerta('Error: No se encontró el usuario', 'error');
        return;
    }

    // Deshabilitar botón mientras se procesa
    const btnAceptar = document.querySelector('.btn-success');
    if (btnAceptar) {
        btnAceptar.disabled = true;
        btnAceptar.textContent = "Procesando...";
    }

    try {
        const payload = {
            trabajoId: trabajoActualId,
            profesorId: usuario.id,
            estado: 'aceptado',
            comentario: comentario,
            estrellas: estrellasSelec
        };

        console.log(' Enviando al servidor:', JSON.stringify(payload));

        const tokenAPI = localStorage.getItem('token_profesor') || sessionStorage.getItem('token_profesor') || localStorage.getItem('token') || sessionStorage.getItem('token') || '';
        const res = await fetch('/api/revisar-trabajo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tokenAPI },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        console.log(' Respuesta del servidor:', data);

        if (data.ok) {
            // Actualizar localmente SOLO si el servidor respondió OK
            const idx = trabajos.findIndex(t => t.id === trabajoActualId);
            if (idx !== -1) {
                trabajos[idx].estado = 'aceptado';
                trabajos[idx].estrellas = estrellasSelec;
                trabajos[idx].comentario_prof = comentario;
            }

            actualizarStats();
            renderTabla();
            cerrarModal();
            mostrarAlerta(`Trabajo aceptado con ${estrellasSelec} estrella(s)`, 'exito');
        } else {
            mostrarAlerta('Error: ' + (data.error || 'Error desconocido'), 'error');
        }
    } catch (error) {
        console.error(' Error de conexión:', error);
        mostrarAlerta('Error de conexión con el servidor', 'error');
    } finally {
        if (btnAceptar) {
            btnAceptar.disabled = false;
            btnAceptar.textContent = "Aceptar trabajo";
        }
    }

    estrellasSelec = 0;
    trabajoActualId = null;
}

// ── MODAL CALIFICAR ─────────────────────────────────────────
function abrirModalCalificar(id) {
    const t = trabajos.find(tr => tr.id === id);
    if (!t) return;

    trabajoActualId = id;
    estrellasSelec = t.estrellas || 0;

    console.log('Abriendo modal calificar - estrellas actuales:', estrellasSelec);

    document.getElementById('modalTitulo').textContent = 'Calificar trabajo';
    document.getElementById('modalCuerpo').innerHTML = `
        <p style="color:var(--texto-suave);font-size:.875rem;margin-bottom:20px;line-height:1.6">
            <strong style="color:var(--texto)">${escapeHtml(t.titulo)}</strong><br>
            <span style="font-size:.8rem">Estudiante: ${escapeHtml(t.estudiante)}</span>
        </p>
        <div style="margin-bottom:18px">
            <label style="font-size:.7rem;color:var(--texto-suave);text-transform:uppercase;
                          letter-spacing:.06em;font-weight:600;display:block;margin-bottom:8px">
                Puntuación (1 a 5 estrellas)
            </label>
            <div style="display:flex;gap:8px;margin-bottom:8px" id="estrellasInputCalificar">
            </div>
            <p style="font-size:.8rem;color:${estrellasSelec > 0 ? 'var(--exito)' : 'var(--advertencia)'}" id="lblEstrellaCalif">
                ${estrellasSelec > 0 ? `${estrellasSelec}/5 estrellas` : 'Selecciona una puntuación de 1 a 5 estrellas'}
            </p>
        </div>
        <div class="grupo">
            <label>Comentario para el estudiante</label>
            <textarea id="comentCalif" rows="3" placeholder="Escribe un feedback...">${escapeHtml(t.comentario_prof || '')}</textarea>
        </div>
    `;

    const container = document.getElementById('estrellasInputCalificar');
    container.innerHTML = '';
    for (let i = 1; i <= 5; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'estrella-calificar';
        btn.setAttribute('data-valor', i);
        btn.textContent = String(i);
        btn.style.cssText = `font-size:1.3rem;cursor:pointer;background:var(--fondo);border:2px solid var(--borde);border-radius:8px;width:44px;height:44px;padding:0;line-height:1;font-weight:700;color:${i <= estrellasSelec ? 'var(--acento)' : 'var(--borde)'};transition:all 0.2s`;
        btn.onclick = (function (val) {
            return function () {
                estrellasSelec = val;
                console.log('Estrella clickeada, nuevo valor:', val);
                actualizarEstrellasCalificar(val);
                const lbl = document.getElementById('lblEstrellaCalif');
                if (lbl) {
                    lbl.textContent = `${val}/5 estrellas`;
                    lbl.style.color = 'var(--exito)';
                }
            };
        })(i);
        btn.onmouseenter = (function (val) {
            return function () { previsualizarEstrellasCalificar(val); };
        })(i);
        container.appendChild(btn);
    }

    container.onmouseleave = () => previsualizarEstrellasCalificar(estrellasSelec);

    document.getElementById('modalAcciones').innerHTML = `
        <button class="btn btn-ghost" onclick="cerrarModal()">Cancelar</button>
        <button class="btn btn-primary" onclick="guardarCalificacion()">Guardar calificación</button>
    `;
    document.getElementById('modalOverlay').classList.add('abierto');
}

function previsualizarEstrellasCalificar(n) {
    document.querySelectorAll('#estrellasInputCalificar .estrella-calificar').forEach(btn => {
        const valor = parseInt(btn.getAttribute('data-valor'));
        btn.style.color = valor <= n ? 'var(--acento)' : 'var(--borde)';
    });
}

function actualizarEstrellasCalificar(n) {
    document.querySelectorAll('#estrellasInputCalificar .estrella-calificar').forEach(btn => {
        const valor = parseInt(btn.getAttribute('data-valor'));
        btn.style.color = valor <= n ? 'var(--acento)' : 'var(--borde)';
    });
}

// ── GUARDAR CALIFICACION (CORREGIDO) ─────────────────────────
async function guardarCalificacion() {
    console.log('Guardando calificación - estrellasSelec vale:', estrellasSelec);

    if (estrellasSelec === 0 || estrellasSelec < 1 || estrellasSelec > 5) {
        mostrarAlerta('Selecciona una puntuación de 1 a 5 estrellas', 'error');
        return;
    }

    const usuario = JSON.parse(localStorage.getItem('usuario_profesor') || localStorage.getItem('usuario') || sessionStorage.getItem('usuario') || '{}');
    const comentario = document.getElementById('comentCalif')?.value || '';

    if (!trabajoActualId) {
        mostrarAlerta('Error: No se pudo identificar el trabajo', 'error');
        return;
    }

    // Deshabilitar botón mientras se procesa
    const btnGuardar = document.querySelector('.btn-primary');
    if (btnGuardar) {
        btnGuardar.disabled = true;
        btnGuardar.textContent = "Guardando...";
    }

    try {
        const payload = {
            trabajoId: trabajoActualId,
            profesorId: usuario.id,
            estado: 'aceptado',
            comentario: comentario,
            estrellas: estrellasSelec
        };

        console.log(' Enviando calificación:', JSON.stringify(payload));

        const tokenAPI = localStorage.getItem('token_profesor') || sessionStorage.getItem('token_profesor') || localStorage.getItem('token') || sessionStorage.getItem('token') || '';
        const res = await fetch('/api/revisar-trabajo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tokenAPI },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        console.log(' Respuesta:', data);

        if (data.ok) {
            const idx = trabajos.findIndex(t => t.id === trabajoActualId);
            if (idx !== -1) {
                trabajos[idx].estrellas = estrellasSelec;
                trabajos[idx].comentario_prof = comentario;
            }

            actualizarStats();
            renderTabla();
            cerrarModal();
            mostrarAlerta(`Calificación de ${estrellasSelec} estrella(s) guardada`, 'exito');
        } else {
            mostrarAlerta('Error: ' + (data.error || 'Error desconocido'), 'error');
        }
    } catch (error) {
        console.error(' Error:', error);
        mostrarAlerta('Error de conexión con el servidor', 'error');
    } finally {
        if (btnGuardar) {
            btnGuardar.disabled = false;
            btnGuardar.textContent = "Guardar calificación";
        }
    }

    estrellasSelec = 0;
    trabajoActualId = null;
}

// ── MODAL RECHAZAR ────────────────────────────────────────────
function abrirModalRechazar(id) {
    const t = trabajos.find(tr => tr.id === id);
    if (!t) return;

    trabajoActualId = id;

    document.getElementById('modalTitulo').textContent = 'Rechazar trabajo';
    document.getElementById('modalCuerpo').innerHTML = `
        <p style="color:var(--texto-suave);font-size:.875rem;margin-bottom:16px;line-height:1.6">
            ¿Seguro que deseas rechazar <strong style="color:var(--texto)">"${escapeHtml(t.titulo)}"</strong>?
        </p>
        <div class="grupo">
            <label>Motivo del rechazo (recomendado)</label>
            <textarea id="motivoRechazo" rows="3" placeholder="Explica al estudiante por qué se rechaza..."></textarea>
        </div>
    `;
    document.getElementById('modalAcciones').innerHTML = `
        <button class="btn btn-ghost" onclick="cerrarModal()">Cancelar</button>
        <button class="btn btn-danger" onclick="rechazarConMotivo()">Confirmar rechazo</button>
    `;
    document.getElementById('modalOverlay').classList.add('abierto');
}

async function rechazarConMotivo() {
    const usuario = JSON.parse(localStorage.getItem('usuario_profesor') || localStorage.getItem('usuario') || sessionStorage.getItem('usuario') || '{}');
    const comentario = document.getElementById('motivoRechazo')?.value || '';

    const btnRechazar = document.querySelector('.btn-danger');
    if (btnRechazar) {
        btnRechazar.disabled = true;
        btnRechazar.textContent = "Procesando...";
    }

    try {
        const tokenAPI = localStorage.getItem('token_profesor') || sessionStorage.getItem('token_profesor') || localStorage.getItem('token') || sessionStorage.getItem('token') || '';
        const res = await fetch('/api/revisar-trabajo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tokenAPI },
            body: JSON.stringify({
                trabajoId: trabajoActualId,
                profesorId: usuario.id,
                estado: 'rechazado',
                comentario: comentario,
                estrellas: 0
            })
        });

        const data = await res.json();

        if (data.ok) {
            const idx = trabajos.findIndex(t => t.id === trabajoActualId);
            if (idx !== -1) {
                trabajos[idx].estado = 'rechazado';
                trabajos[idx].comentario_prof = comentario;
            }
            actualizarStats();
            renderTabla();
            cerrarModal();
            mostrarAlerta(' Trabajo rechazado.', 'error');
        } else {
            mostrarAlerta('Error: ' + (data.error || ''), 'error');
        }
    } catch (error) {
        console.error('Error:', error);
        mostrarAlerta('Error de conexión.', 'error');
    } finally {
        if (btnRechazar) {
            btnRechazar.disabled = false;
            btnRechazar.textContent = "Confirmar rechazo";
        }
    }

    trabajoActualId = null;
}

// ── MODAL VER ─────────────────────────────────────────────────
function abrirModalVer(id) {
    const t = trabajos.find(tr => tr.id === id);
    if (!t) return;

    const fecha = new Date(t.creado_en).toLocaleDateString('es-CO', {
        day: '2-digit', month: 'long', year: 'numeric'
    });

    // Archivos antiguos (/uploads/...) ya no existen en Render → mostrar aviso
    // en vez de un enlace roto, para que el profesor sepa que tiene que pedir
    // al estudiante que vuelva a subirlo.
    const archivoBloque = !t.archivo_url ? '' :
        t.archivo_url.startsWith('/uploads/') ? `
        <div style="background:#fff8e1;border:1px solid #f0c879;border-radius:8px;
                    padding:12px 16px;margin-bottom:18px;color:#7a5b00;font-size:.85rem">
            <strong>Archivo no disponible.</strong> Pídele al estudiante que lo vuelva a subir
            desde su panel para poder calificarlo.
        </div>` : `
        <a href="${urlSegura(t.archivo_url)}" target="_blank"
           style="display:flex;align-items:center;gap:12px;background:rgba(255,255,255,.03);
                  border:1px solid var(--borde);border-radius:8px;padding:12px 16px;
                  margin-bottom:18px;text-decoration:none">
            <svg width="20" height="20" fill="none" stroke="var(--acento)" stroke-width="2" viewBox="0 0 24 24">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
            </svg>
            <div>
                <div style="font-size:.875rem;font-weight:500;color:var(--texto)">Ver archivo</div>
                <div style="font-size:.75rem;color:var(--texto-suave)">Clic para abrir</div>
            </div>
        </a>`;

    document.getElementById('modalTitulo').textContent = t.titulo;
    document.getElementById('modalCuerpo').innerHTML = `
        ${archivoBloque}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px">
            <div>
                <label style="font-size:.7rem;color:var(--texto-suave);text-transform:uppercase;
                              letter-spacing:.06em;font-weight:600;display:block;margin-bottom:3px">Estudiante</label>
                <p style="font-size:.875rem;color:var(--texto)">${escapeHtml(t.estudiante || '—')}</p>
            </div>
            <div>
                <label style="font-size:.7rem;color:var(--texto-suave);text-transform:uppercase;
                              letter-spacing:.06em;font-weight:600;display:block;margin-bottom:3px">Categoría</label>
                <p style="font-size:.875rem;color:var(--texto)">${escapeHtml(t.categoria || '—')}</p>
            </div>
            <div>
                <label style="font-size:.7rem;color:var(--texto-suave);text-transform:uppercase;
                              letter-spacing:.06em;font-weight:600;display:block;margin-bottom:3px">Fecha</label>
                <p style="font-size:.875rem;color:var(--texto)">${fecha}</p>
            </div>
            <div>
                <label style="font-size:.7rem;color:var(--texto-suave);text-transform:uppercase;
                              letter-spacing:.06em;font-weight:600;display:block;margin-bottom:3px">Estado</label>
                <span class="badge ${t.estado}">${t.estado === 'aceptado' ? 'ACEPTADO' : (t.estado === 'pendiente' ? 'PENDIENTE' : 'RECHAZADO')}</span>
            </div>
        </div>
        ${t.descripcion ? `
        <div style="margin-bottom:16px">
            <label style="font-size:.7rem;color:var(--texto-suave);text-transform:uppercase;
                          letter-spacing:.06em;font-weight:600;display:block;margin-bottom:6px">Descripción</label>
            <p style="font-size:.875rem;color:var(--texto-suave);line-height:1.7">${escapeHtml(t.descripcion)}</p>
        </div>` : ''}
        ${t.comentario_prof ? `
        <div style="margin-bottom:16px">
            <label style="font-size:.7rem;color:var(--texto-suave);text-transform:uppercase;
                          letter-spacing:.06em;font-weight:600;display:block;margin-bottom:6px">Tu comentario</label>
            <p style="font-size:.875rem;color:var(--texto-suave);line-height:1.7">${escapeHtml(t.comentario_prof)}</p>
        </div>` : ''}
        ${t.estrellas && t.estrellas > 0 ? `
        <div>
            <label style="font-size:.7rem;color:var(--texto-suave);text-transform:uppercase;
                          letter-spacing:.06em;font-weight:600;display:block;margin-bottom:4px">Calificación</label>
            <p style="font-size:1.2rem;color:var(--acento);font-weight:600">${t.estrellas}/5
                <span style="color:var(--texto-suave);font-size:.85rem;font-weight:400">(Calificación)</span></p>
        </div>` : ''}
    `;

    let btns = `<button class="btn btn-ghost" onclick="cerrarModal()">Cerrar</button>`;
    if (t.estado === 'pendiente') {
        btns += `
            <button class="btn btn-danger"  onclick="cerrarModal();abrirModalRechazar(${t.id})">Rechazar</button>
            <button class="btn btn-success" onclick="cerrarModal();abrirModalAceptar(${t.id})">Aceptar</button>`;
    } else if (t.estado === 'aceptado') {
        btns += `
            <button class="btn btn-primary" onclick="cerrarModal();abrirModalCalificar(${t.id})">
                ${t.estrellas && t.estrellas > 0 ? 'Editar calificación' : 'Calificar'}
            </button>`;
    }

    document.getElementById('modalAcciones').innerHTML = btns;
    document.getElementById('modalOverlay').classList.add('abierto');
}

// ── STATS ─────────────────────────────────────────────────────
function actualizarStats() {
    const pend = trabajos.filter(t => t.estado === 'pendiente').length;
    const acep = trabajos.filter(t => t.estado === 'aceptado').length;
    const rech = trabajos.filter(t => t.estado === 'rechazado').length;
    const calif = trabajos.filter(t => t.estrellas > 0).length;

    // Mis Publicados: aceptados por este profesor
    const miId = profesorActual ? profesorActual.id : null;
    const publ = miId ? trabajos.filter(t => t.estado === 'aceptado' && String(t.revisado_por) === String(miId)).length : acep;

    document.getElementById('stPend').textContent = pend;
    document.getElementById('stAcep').textContent = acep;
    document.getElementById('stRech').textContent = rech;
    document.getElementById('stCalif').textContent = calif;
    const badgePend = document.getElementById('badgePendTrab');
    if (badgePend) badgePend.textContent = pend;
    const cntPend = document.getElementById('cntPend');
    if (cntPend) cntPend.textContent = pend;
    const cntPubl = document.getElementById('cntPubl');
    if (cntPubl) cntPubl.textContent = publ;
}

// ── MODAL ─────────────────────────────────────────────────────
function cerrarModal() {
    document.getElementById('modalOverlay').classList.remove('abierto');
    trabajoActualId = null;
}

// ── ALERTA ────────────────────────────────────────────────────
function mostrarAlerta(msg, tipo) {
    const el = document.getElementById('alertaGlobal');
    el.textContent = msg;
    el.className = `alerta ${tipo}`;
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('oculto'), 3500);
}

// ── ESCAPE HTML ───────────────────────────────────────────────
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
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