// js/profesor.js — Panel Profesor v3.0
// Soy Patrimonio · Sogamoso, Boyacá

// ── VERIFICAR SESIÓN ─────────────────────────────────────────
if (typeof Auth !== "undefined" && !Auth.protegerPagina("profesor")) {
    throw new Error("Sesión no válida");
}

const sesion = typeof Auth !== "undefined" ? Auth.getSession("profesor") : null;
const usuario = sesion?.usuario || JSON.parse(
    localStorage.getItem("usuario_profesor") ||
    localStorage.getItem("usuario") ||
    "null"
);
const token = sesion?.token ||
    localStorage.getItem("token_profesor") ||
    localStorage.getItem("token") || "";

if (!usuario || usuario.rol !== "profesor") {
    window.location.href = "/login.html";
    throw new Error("Sesión no válida");
}

// ── HELPERS DE PETICIÓN ───────────────────────────────────────
function authHeaders(extra = {}) {
    return { "Content-Type": "application/json", "Authorization": "Bearer " + token, ...extra };
}

async function apiFetch(url, opciones = {}) {
    const headers = {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token,
        ...(opciones.headers || {})
    };
    const resp = await fetch(url, { ...opciones, headers });
    return resp.json();
}

// ── VARIABLES GLOBALES ────────────────────────────────────────
let trabajoSeleccionado = null;
let estrellasSeleccionadas = 0;
let estudiantesCache = [];
let trabajosCache = [];
let filtroEstAct = "todos";
let filtroTrabAct = "todos";

// ── INICIALIZACIÓN ────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
    initUI();
    initNavigation();
    initModals();
    initMobileMenu();
    initProduccion();
    initFiltros();
    initBusqueda();
    cargarSeccionInicial();
});

// ── INICIALIZAR UI ────────────────────────────────────────────
function initUI() {
    const nombreCompleto = usuario.nombre + " " + (usuario.apellido || "");
    const inicial = usuario.nombre.charAt(0).toUpperCase();

    setText("nombreUsuario", nombreCompleto);
    setText("avatarLetra", inicial);

    // Saludo dinámico por hora
    const hora = new Date().getHours();
    const saludo = hora >= 5 && hora < 12 ? "Buenos días"
        : hora >= 12 && hora < 19 ? "Buenas tardes"
            : "Buenas noches";

    setText("welcomeName", `${saludo}, ${usuario.nombre}`);
    const greetingEl = document.querySelector(".welcome-greeting");
    if (greetingEl) greetingEl.textContent = saludo;

    // Perfil
    const pN = document.getElementById("perfilNombre");
    const pA = document.getElementById("perfilApellido");
    const pT = document.getElementById("perfilTelefono");
    if (pN) pN.value = usuario.nombre || "";
    if (pA) pA.value = usuario.apellido || "";
    if (pT) pT.value = usuario.telefono || "";

    configurarEstrellas();

    // Animaciones de bienvenida WOW
    if (typeof PanelAnimations !== "undefined") {
        setTimeout(() => {
            PanelAnimations.confetti({ count: 30, duration: 2000, spread: 40 });
        }, 500);
    }
}

// ── NAVEGACIÓN ────────────────────────────────────────────────
const TITULOS = {
    dashboard: { title: "Dashboard", subtitle: "Resumen de actividad" },
    estudiantes: { title: "Gestion de Estudiantes", subtitle: "Acepta o rechaza a los estudiantes registrados" },
    trabajos: { title: "Revision de Trabajos", subtitle: "Acepta, rechaza y califica los trabajos enviados" },
    calificaciones: { title: "Calificaciones", subtitle: "Historial de evaluaciones" },
    eventos: { title: "Eventos", subtitle: "Crea eventos con recompensas para tus estudiantes" },
    produccion: { title: "Produccion Cientifica", subtitle: "Gestiona tus publicaciones" },
    mapa: { title: "Mapa Historico", subtitle: "Sube la foto y edita la descripcion de cada sitio del mapa" },
    canjes: { title: "Canjes de Recompensas", subtitle: "Gestiona las solicitudes de recompensas de los estudiantes" },
    gamificacion: { title: "Gamificacion", subtitle: "Configura puntos, monedas, recompensas y avatares" },
    perfil: { title: "Mi Perfil", subtitle: "Informacion personal" }
};

function initNavigation() {
    document.querySelectorAll(".nav-item[data-section]").forEach(item => {
        item.addEventListener("click", () => mostrarSeccion(item.dataset.section));
        item.addEventListener("keydown", e => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); mostrarSeccion(item.dataset.section); }
        });
    });

    // Botones con data-go (quick actions, métricas, etc.)
    document.querySelectorAll("[data-go]").forEach(btn => {
        btn.addEventListener("click", () => mostrarSeccion(btn.dataset.go));
    });

    document.getElementById("btnCerrarSesion")?.addEventListener("click", cerrarSesion);
    document.getElementById("btnGuardarPerfil")?.addEventListener("click", guardarPerfil);
    document.getElementById("btnCambiarPassword")?.addEventListener("click", cambiarPassword);
    document.getElementById("btnRefrescarGlobal")?.addEventListener("click", () => {
        const activa = document.querySelector(".section.active")?.id?.replace("sec-", "") || "dashboard";
        recargarSeccion(activa);
    });
    document.getElementById("btnRecargarMapa")?.addEventListener("click", cargarMapaFotos);
    document.getElementById("btnRecargarDashDesc")?.addEventListener("click", cargarDashDescripciones);
}

function mostrarSeccion(id) {
    if (!TITULOS[id]) id = "dashboard";

    const seccionActual = document.querySelector(".section.active");
    const seccionNueva = document.getElementById("sec-" + id);

    // Actualizar navegación
    document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
    document.querySelector(`.nav-item[data-section="${id}"]`)?.classList.add("active");

    // Transición de página con AdvancedAnimations
    if (seccionActual && seccionNueva && seccionActual !== seccionNueva && typeof AdvancedAnimations !== "undefined") {
        AdvancedAnimations.pageTransition(seccionActual, seccionNueva);
    } else {
        document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
        seccionNueva?.classList.add("active");
    }

    const cab = TITULOS[id];
    setText("pageTitle", cab.title);
    setText("pageSubtitle", cab.subtitle);

    if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
    closeMobileMenu();
    document.querySelector(".content-area")?.scrollTo({ top: 0, behavior: "smooth" });

    recargarSeccion(id);
}

// Exponer para el router del HTML
window.mostrarSeccion = mostrarSeccion;

async function recargarSeccion(id) {
    switch (id) {
        case "dashboard":
            await cargarEstadisticas();
            await cargarUltimosTrabajos();
            await cargarDashDescripciones();
            break;
        case "estudiantes":
            await cargarEstudiantes();
            break;
        case "trabajos":
            await cargarTrabajos();
            break;
        case "eventos":
            await cargarEventos();
            break;
        case "produccion":
            await cargarProducciones();
            break;
        case "mapa":
            await cargarMapaFotos();
            break;
        case "canjes":
            await cargarCanjes();
            break;
        case "gamificacion":
            await cargarConfigGamificacion();
            await cargarRecompensasAdmin();
            await cargarAvataresAdmin();
            break;
    }
}

function cargarSeccionInicial() {
    const hash = (location.hash || "#dashboard").replace("#", "");
    mostrarSeccion(hash);

    window.addEventListener("hashchange", () => mostrarSeccion(location.hash.replace("#", "")));

    // Compatibilidad con el evento del router del HTML
    document.addEventListener("seccionCambiada", e => recargarSeccion(e.detail?.seccion));
}

// ── MENÚ MÓVIL ────────────────────────────────────────────────
function initMobileMenu() {
    const btnMenu = document.getElementById("btnMenuMobile");
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebarBackdrop");

    if (!btnMenu || !sidebar) return;

    // Toggle sidebar
    btnMenu.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleMobileMenu();
    });

    // Cerrar con backdrop
    backdrop?.addEventListener("click", closeMobileMenu);

    // Cerrar con Escape
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && sidebar.classList.contains("open")) {
            closeMobileMenu();
        }
    });

    // Cerrar al hacer click en nav-item del sidebar
    sidebar.querySelectorAll(".nav-item").forEach(item => {
        item.addEventListener("click", () => {
            if (window.innerWidth <= 768) {
                setTimeout(closeMobileMenu, 100);
            }
        });
    });

    // Cerrar al hacer click en enlaces del sidebar
    sidebar.querySelectorAll("a.nav-item, .btn-logout").forEach(link => {
        link.addEventListener("click", () => {
            if (window.innerWidth <= 768) {
                closeMobileMenu();
            }
        });
    });
}

function toggleMobileMenu() {
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebarBackdrop");
    const isOpen = sidebar?.classList.contains("open");

    if (isOpen) {
        closeMobileMenu();
    } else {
        sidebar?.classList.add("open");
        backdrop?.classList.add("visible");
        document.body.style.overflow = "hidden";
    }
}

function closeMobileMenu() {
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebarBackdrop");
    sidebar?.classList.remove("open");
    backdrop?.classList.remove("visible");
    document.body.style.overflow = "";
}

// ── MODALES ───────────────────────────────────────────────────
function initModals() {
    document.getElementById("btnCancelarModal")?.addEventListener("click", cerrarModalTrabajo);
    document.getElementById("btnAceptar")?.addEventListener("click", () => revisarTrabajo("aceptado"));
    document.getElementById("btnRechazar")?.addEventListener("click", () => revisarTrabajo("rechazado"));

    document.addEventListener("keydown", e => { if (e.key === "Escape") cerrarModalTrabajo(); });

    document.getElementById("modalTrabajo")?.addEventListener("click", e => {
        if (e.target === document.getElementById("modalTrabajo")) cerrarModalTrabajo();
    });
    document.getElementById("modalOverlay")?.addEventListener("click", e => {
        if (e.target === document.getElementById("modalOverlay"))
            document.getElementById("modalOverlay").classList.remove("open");
    });
}

function cerrarModalTrabajo() {
    document.getElementById("modalTrabajo")?.classList.remove("open");
    trabajoSeleccionado = null;
    estrellasSeleccionadas = 0;
}

// Alias global de compatibilidad
window.cerrarModal = cerrarModalTrabajo;

// ── ESTRELLAS ─────────────────────────────────────────────────
function configurarEstrellas() {
    const container = document.getElementById("modalEstrellas");
    if (!container) return;

    container.querySelectorAll(".rating-star").forEach((estrella, index) => {
        const valor = index + 1;
        estrella.addEventListener("click", () => setEstrellas(valor));
        estrella.addEventListener("mouseenter", () => previsualizarEstrellas(valor));
    });
    container.addEventListener("mouseleave", () => previsualizarEstrellas(estrellasSeleccionadas));
}

function previsualizarEstrellas(n) {
    document.querySelectorAll("#modalEstrellas .rating-star").forEach((el, i) => {
        el.classList.toggle("active", i < n);
        el.style.background = i < n ? "var(--color-primary)" : "";
        el.style.color = i < n ? "var(--color-obsidiana)" : "";
    });
}

function setEstrellas(n) {
    estrellasSeleccionadas = n;
    previsualizarEstrellas(n);
}

// ── ESTADÍSTICAS (DASHBOARD) ──────────────────────────────────
async function cargarEstadisticas() {
    try {
        const datos = await apiFetch("/api/estadisticas");
        if (!datos.ok) return;
        const e = datos.estadisticas;
        animateNumber("stat-estudiantes", e.exploradores_activos || 0);
        animateNumber("stat-trabajos", e.trabajos_estudiantiles || 0);
        animateNumber("stat-insignias", e.insignias_otorgadas || 0);
        animateNumber("stat-visitantes", e.visitantes_totales || 0);
    } catch (err) {
        console.error("[Dashboard] estadísticas:", err);
    }
}

function animateNumber(id, target) {
    const el = document.getElementById(id);
    if (!el) return;
    const duration = 800;
    const start = performance.now();

    (function update(now) {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(target * eased);
        if (progress < 1) requestAnimationFrame(update);
    })(performance.now());
}

// ── ÚLTIMOS TRABAJOS (DASHBOARD) ──────────────────────────────
async function cargarUltimosTrabajos() {
    const tabla = document.getElementById("tablaUltimosTrabajos");
    const grid = document.getElementById("categoryMetricsGrid");
    if (!tabla && !grid) return;
    if (tabla) tabla.innerHTML = `<tr><td colspan="5" class="empty-state">Cargando...</td></tr>`;
    if (grid)  grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">Cargando...</div>`;

    try {
        const datos = await apiFetch("/api/trabajos");
        const trabajos = datos.ok ? (datos.trabajos || []) : [];

        if (tabla) {
            if (!trabajos.length) {
                tabla.innerHTML = `<tr><td colspan="5" class="empty-state">No hay trabajos recientes</td></tr>`;
            } else {
                tabla.innerHTML = trabajos.slice(0, 8).map(t => `
                    <tr>
                        <td>${escHtml(t.estudiante || "—")}</td>
                        <td>${escHtml(t.titulo)}</td>
                        <td>${escHtml(t.categoria || "—")}</td>
                        <td>${badgeEstado(t.estado)}</td>
                        <td>${formatFecha(t.creado_en)}</td>
                    </tr>
                `).join("");
            }
        }

        renderMetricasPorCategoria(trabajos);
    } catch (err) {
        if (tabla) tabla.innerHTML = `<tr><td colspan="5" class="empty-state">Error al cargar</td></tr>`;
        if (grid)  grid.innerHTML  = `<div class="empty-state" style="grid-column:1/-1">Error al cargar</div>`;
    }
}

// ── MÉTRICAS POR CATEGORÍA (DASHBOARD) ────────────────────────
function renderMetricasPorCategoria(trabajos) {
    const grid = document.getElementById("categoryMetricsGrid");
    if (!grid) return;

    if (!trabajos || !trabajos.length) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">Aún no hay proyectos</div>`;
        return;
    }

    const conteo = {};
    for (const t of trabajos) {
        const cat = (t.categoria || "Sin categoría").trim() || "Sin categoría";
        conteo[cat] = (conteo[cat] || 0) + 1;
    }

    const total = trabajos.length;
    const lista = Object.entries(conteo)
        .map(([nombre, n]) => ({ nombre, n, pct: Math.round((n / total) * 100) }))
        .sort((a, b) => b.n - a.n);

    grid.innerHTML = lista.map(c => `
        <div class="course-metric-item">
            <div class="course-metric-progress">
                <svg viewBox="0 0 36 36">
                    <circle class="track" cx="18" cy="18" r="15.9"/>
                    <circle class="fill"  cx="18" cy="18" r="15.9" stroke-dasharray="${c.pct}, 100"/>
                </svg>
                <span class="course-metric-percent">${c.pct}%</span>
            </div>
            <div class="course-metric-info">
                <div class="course-metric-name">${escHtml(c.nombre)}</div>
                <div class="course-metric-details">${c.n} ${c.n === 1 ? "proyecto" : "proyectos"}</div>
            </div>
        </div>
    `).join("");
}

// ── ESTUDIANTES ───────────────────────────────────────────────
async function cargarEstudiantes() {
    const tbody = document.getElementById("tbodyEstudiantes");
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Cargando estudiantes...</td></tr>`;

    try {
        const datos = await apiFetch("/api/estudiantes");
        if (!datos.ok) throw new Error(datos.error);
        estudiantesCache = datos.estudiantes || [];
        actualizarContadoresEstudiantes();
        filtrarYRenderizarEstudiantes();
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-state">Error: ${escHtml(err.message)}</td></tr>`;
    }
}

function actualizarContadoresEstudiantes() {
    const pend = estudiantesCache.filter(e => e.estado === "pendiente").length;
    const acep = estudiantesCache.filter(e => e.estado === "aceptado").length;
    const rech = estudiantesCache.filter(e => e.estado === "rechazado").length;

    setText("stPend", pend);
    setText("stAcep", acep);
    setText("stRech", rech);
    setText("stTotal", estudiantesCache.length);

    const badgeSide = document.getElementById("badgePendientes");
    const badgeFilt = document.getElementById("cntPend");
    if (badgeSide) { badgeSide.textContent = pend; badgeSide.style.display = pend ? "" : "none"; }
    if (badgeFilt) badgeFilt.textContent = pend;

    const totalMonedas = estudiantesCache.reduce((sum, e) => sum + (e.monedas_total || 0), 0);
    const statMonedas = document.getElementById("stat-monedas");
    if (statMonedas) {
        if (typeof animateNumber === "function") {
            animateNumber("stat-monedas", totalMonedas);
        } else {
            statMonedas.textContent = totalMonedas.toLocaleString();
        }
    }
}

function filtrarYRenderizarEstudiantes() {
    const busqueda = (document.getElementById("inputBuscar")?.value || "").toLowerCase().trim();
    const lista = estudiantesCache.filter(e => {
        if (filtroEstAct !== "todos" && e.estado !== filtroEstAct) return false;
        if (busqueda) {
            return `${e.nombre} ${e.apellido || ""} ${e.colegio || ""}`.toLowerCase().includes(busqueda);
        }
        return true;
    });
    renderizarEstudiantes(lista);
}

function renderizarEstudiantes(lista) {
    const tbody = document.getElementById("tbodyEstudiantes");
    if (!tbody) return;

    if (!lista.length) {
        tbody.innerHTML = `<tr><td colspan="8" class="empty-state">No hay estudiantes en este filtro</td></tr>`;
        return;
    }

    tbody.innerHTML = lista.map(est => `
        <tr data-id="${est.id}">
            <td>
                <div style="display:flex;align-items:center;gap:var(--space-3)">
                    <div style="width:32px;height:32px;border-radius:50%;
                                background:var(--color-primary-subtle);
                                display:flex;align-items:center;justify-content:center;
                                color:var(--color-tierra);font-weight:600;font-size:var(--text-sm);">
                        ${escHtml((est.nombre || "E")[0].toUpperCase())}
                    </div>
                    <span style="font-weight:500">${escHtml(est.nombre + " " + (est.apellido || ""))}</span>
                </div>
            </td>
            <td>${escHtml(est.colegio || "—")}</td>
            <td>
                <div style="display:flex;flex-direction:column;gap:4px;">
                    <div style="display:flex;align-items:center;gap:6px;" title="Monedas virtuales">
                        <svg viewBox="0 0 24 24" fill="none" stroke="#C9A227" stroke-width="2" style="width:16px;height:16px">
                            <circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>
                        </svg>
                        <span style="font-weight:600;color:#C9A227">${est.monedas_total || 0}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;" title="Puntos XP">
                        <svg viewBox="0 0 24 24" fill="none" stroke="#6366F1" stroke-width="2" style="width:14px;height:14px">
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                        </svg>
                        <span style="font-weight:500;color:#6366F1;font-size:0.85em">${est.puntos_total || 0} XP</span>
                    </div>
                </div>
            </td>
            <td>
                <div style="display:flex;align-items:center;gap:6px;" title="Trabajos subidos">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2" style="width:16px;height:16px">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                        <polyline points="14 2 14 8 20 8"/>
                    </svg>
                    <span style="font-weight:600;color:#10b981">${est.trabajos_subidos || 0}</span>
                </div>
            </td>
            <td>${formatFecha(est.creado_en)}</td>
            <td>${badgeEstado(est.estado)}</td>
            <td class="text-right">
                <div style="display:flex;gap:var(--space-2);justify-content:flex-end">
                    ${est.estado === "pendiente" ? `
                        <button class="btn btn-success btn-sm" onclick="accionEstudiante(${est.id},'aceptar')">Aceptar</button>
                        <button class="btn btn-danger  btn-sm" onclick="accionEstudiante(${est.id},'rechazar')">Rechazar</button>
                    ` : est.estado === "aceptado" ? `
                        <button class="btn btn-danger btn-sm" onclick="accionEstudiante(${est.id},'rechazar')">Dar de baja</button>
                    ` : `
                        <button class="btn btn-ghost btn-sm" disabled>Sin acciones</button>
                    `}
                </div>
            </td>
        </tr>
    `).join("");
}

window.accionEstudiante = async function (id, accion) {
    if (!confirm(`¿Seguro que deseas ${accion === "aceptar" ? "aceptar" : "rechazar"} este estudiante?`)) return;
    try {
        const datos = await apiFetch(`/api/estudiantes/${id}/${accion}`, {
            method: "POST",
            body: JSON.stringify({ profesorId: usuario.id })
        });
        if (!datos.ok) throw new Error(datos.error);

        // Animaciones WOW
        if (typeof PanelAnimations !== "undefined") {
            if (accion === "aceptar") {
                PanelAnimations.confetti({ count: 40, duration: 2500 });
                PanelAnimations.toast('¡Estudiante aceptado!', 'success');
            } else {
                PanelAnimations.toast('Estudiante rechazado', 'warning');
            }
        }

        mostrarAlertaGlobal("alertaGlobalEst",
            `Estudiante ${accion === "aceptar" ? "aceptado" : "rechazado"} correctamente`, "success");
        await cargarEstudiantes();
    } catch (err) {
        mostrarAlertaGlobal("alertaGlobalEst", err.message, "error");
    }
};

// ── TRABAJOS ──────────────────────────────────────────────────
async function cargarTrabajos() {
    const tbody = document.getElementById("tbodyTrabajos");
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Cargando trabajos...</td></tr>`;

    try {
        const datos = await apiFetch("/api/trabajos");
        if (!datos.ok) throw new Error(datos.error);
        trabajosCache = datos.trabajos || [];
        actualizarContadoresTrabajos();
        filtrarYRenderizarTrabajos();
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">Error: ${escHtml(err.message)}</td></tr>`;
    }
}

function actualizarContadoresTrabajos() {
    const pend = trabajosCache.filter(t => t.estado === "pendiente").length;
    const acep = trabajosCache.filter(t => t.estado === "aceptado").length;
    const rech = trabajosCache.filter(t => t.estado === "rechazado").length;
    const calif = trabajosCache.filter(t => t.estrellas > 0).length;

    setText("stPendT", pend);
    setText("stAcepT", acep);
    setText("stRechT", rech);
    setText("stCalif", calif);

    const badgeSide = document.getElementById("badgePendTrab");
    const badgeFilt = document.getElementById("cntPendT");
    const badgePub = document.getElementById("cntPubl");
    if (badgeSide) { badgeSide.textContent = pend; badgeSide.style.display = pend ? "" : "none"; }
    if (badgeFilt) badgeFilt.textContent = pend;
    if (badgePub) badgePub.textContent = acep;
}

function filtrarYRenderizarTrabajos() {
    const busqueda = (document.getElementById("inputBuscarTrab")?.value || "").toLowerCase().trim();
    const estadoFiltro = filtroTrabAct === "publicados" ? "aceptado" : filtroTrabAct;

    const lista = trabajosCache.filter(t => {
        if (estadoFiltro !== "todos" && t.estado !== estadoFiltro) return false;
        if (busqueda) {
            return `${t.titulo || ""} ${t.estudiante || ""}`.toLowerCase().includes(busqueda);
        }
        return true;
    });
    renderizarTrabajos(lista);
}

function renderizarTrabajos(lista) {
    const tbody = document.getElementById("tbodyTrabajos");
    if (!tbody) return;

    if (!lista.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No hay trabajos en este filtro</td></tr>`;
        return;
    }

    tbody.innerHTML = lista.map(t => `
        <tr data-id="${t.id}">
            <td>
                <div style="font-weight:500;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
                     title="${escAttr(t.titulo)}">${escHtml(t.titulo || "—")}</div>
                ${t.descripcion ? `<div style="font-size:var(--text-xs);color:var(--text-muted);
                    max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                    ${escHtml(t.descripcion)}</div>` : ""}
            </td>
            <td>${escHtml(t.estudiante || "—")}</td>
            <td>
                <span style="font-size:var(--text-xs);background:rgba(201,162,39,0.1);
                             color:var(--color-tierra);padding:2px 8px;border-radius:99px;">
                    ${escHtml(t.categoria || "—")}
                </span>
            </td>
            <td>${formatFecha(t.creado_en)}</td>
            <td>${badgeEstado(t.estado)}</td>
            <td>${renderEstrellas(t.estrellas)}</td>
            <td class="text-right">
                <div style="display:flex;gap:var(--space-2);justify-content:flex-end">
                    <button class="btn btn-ghost btn-sm" onclick="abrirModal(${t.id})">Revisar</button>
                    ${t.archivo_url
            ? (String(t.archivo_url).startsWith("/uploads/")
                ? `<button type="button" class="btn btn-secondary btn-sm"
                                  onclick="avisarArchivoNoDisponible()"
                                  title="Archivo antiguo ya no disponible">Ver</button>`
                : `<a href="${escAttr(t.archivo_url)}" target="_blank" rel="noopener"
                              class="btn btn-secondary btn-sm">Ver</a>`)
            : ""}
                </div>
            </td>
        </tr>
    `).join("");
}

// ── MODAL REVISAR TRABAJO ─────────────────────────────────────
window.avisarArchivoNoDisponible = function () {
    const msg = "El archivo adjunto de este trabajo ya no está disponible. Pídele al estudiante que lo vuelva a subir desde su panel.";
    if (typeof PanelAnimations !== "undefined" && PanelAnimations.toast) {
        PanelAnimations.toast(msg, "warning");
    } else {
        alert(msg);
    }
};

window.abrirModal = function (idOTrabajo) {
    // Acepta ID numérico o el objeto trabajo completo
    const trabajo = typeof idOTrabajo === "object"
        ? idOTrabajo
        : trabajosCache.find(t => t.id === idOTrabajo);

    if (!trabajo) return;

    trabajoSeleccionado = trabajo;
    estrellasSeleccionadas = trabajo.estrellas || 0;

    setText("modalTrabTitulo", trabajo.titulo || "Revisar trabajo");
    setText("modalTrabDesc", trabajo.descripcion || "Sin descripción");

    const comentarioEl = document.getElementById("modalComentario");
    if (comentarioEl) comentarioEl.value = trabajo.comentario_prof || "";

    const alertaEl = document.getElementById("alertaModal");
    if (alertaEl) { alertaEl.textContent = ""; alertaEl.classList.add("hidden"); }

    setEstrellas(estrellasSeleccionadas);
    document.getElementById("modalTrabajo")?.classList.add("open");
};

async function revisarTrabajo(estado) {
    if (!trabajoSeleccionado) {
        mostrarAlertaModal("No hay trabajo seleccionado", "error");
        return;
    }

    const comentario = document.getElementById("modalComentario")?.value.trim() || "";

    if (estado === "aceptado" && estrellasSeleccionadas < 1) {
        mostrarAlertaModal("Debes seleccionar entre 1 y 5 estrellas para aceptar", "error");
        return;
    }

    const btnAceptar = document.getElementById("btnAceptar");
    const btnRechazar = document.getElementById("btnRechazar");
    if (btnAceptar) btnAceptar.disabled = true;
    if (btnRechazar) btnRechazar.disabled = true;

    try {
        const datos = await apiFetch("/api/revisar-trabajo", {
            method: "POST",
            body: JSON.stringify({
                trabajoId: trabajoSeleccionado.id,
                profesorId: usuario.id,
                estado,
                comentario,
                estrellas: estado === "aceptado" ? estrellasSeleccionadas : 0
            })
        });

        if (!datos.ok) throw new Error(datos.error || "Error al procesar");

        // Animaciones WOW
        if (typeof PanelAnimations !== "undefined") {
            if (estado === "aceptado") {
                PanelAnimations.celebrate('medium');
                PanelAnimations.toast(`¡Trabajo calificado con ${estrellasSeleccionadas} estrella${estrellasSeleccionadas !== 1 ? "s" : ""}!`, 'success');
            } else {
                PanelAnimations.toast('Trabajo rechazado', 'warning');
            }
        }

        mostrarAlertaModal(
            estado === "aceptado"
                ? `Trabajo aceptado con ${estrellasSeleccionadas} estrella${estrellasSeleccionadas !== 1 ? "s" : ""}`
                : "Trabajo rechazado",
            "success"
        );

        setTimeout(async () => {
            cerrarModalTrabajo();
            await cargarEstadisticas();
            await cargarTrabajos();
            await cargarUltimosTrabajos();
        }, 1500);

    } catch (err) {
        mostrarAlertaModal(err.message, "error");
    } finally {
        if (btnAceptar) btnAceptar.disabled = false;
        if (btnRechazar) btnRechazar.disabled = false;
    }
}

function mostrarAlertaModal(msg, tipo = "error") {
    const el = document.getElementById("alertaModal");
    if (!el) return;
    el.textContent = msg;
    el.className = `alert alert-${tipo}`;
    el.classList.remove("hidden");
    setTimeout(() => el.classList.add("hidden"), 3000);
}

// ── FILTROS ───────────────────────────────────────────────────
function initFiltros() {
    document.querySelectorAll(".filtro-est").forEach(btn => {
        btn.addEventListener("click", function () {
            filtroEstAct = this.dataset.filtro;
            document.querySelectorAll(".filtro-est").forEach(b => {
                b.classList.remove("activo", "btn-primary");
                b.classList.add("btn-ghost");
            });
            this.classList.add("activo", "btn-primary");
            this.classList.remove("btn-ghost");
            filtrarYRenderizarEstudiantes();
        });
    });

    document.querySelectorAll(".filtro-trab").forEach(btn => {
        btn.addEventListener("click", function () {
            filtroTrabAct = this.dataset.filtro;
            document.querySelectorAll(".filtro-trab").forEach(b => {
                b.classList.remove("activo", "btn-primary");
                b.classList.add("btn-ghost");
            });
            this.classList.add("activo", "btn-primary");
            this.classList.remove("btn-ghost");
            filtrarYRenderizarTrabajos();
        });
    });
}

function initBusqueda() {
    document.getElementById("inputBuscar")?.addEventListener("input", filtrarYRenderizarEstudiantes);
    document.getElementById("inputBuscarTrab")?.addEventListener("input", filtrarYRenderizarTrabajos);
}

// ── PRODUCCIÓN CIENTÍFICA ─────────────────────────────────────
function initProduccion() {
    document.getElementById("formProduccion")?.addEventListener("submit", e => {
        e.preventDefault();
        guardarProduccion();
    });
    document.getElementById("btnCancelarProduccion")?.addEventListener("click", resetFormProduccion);
    document.getElementById("btnRecargarProduccion")?.addEventListener("click", cargarProducciones);
}

async function cargarProducciones() {
    const container = document.getElementById("listaProduccion");
    if (!container) return;
    container.innerHTML = `<div class="empty-state"><h4 class="empty-state-title">Cargando...</h4></div>`;

    try {
        const datos = await apiFetch("/api/produccion-cientifica");

        if (!datos.ok || !datos.publicaciones?.length) {
            container.innerHTML = `
                <div class="empty-state">
                    <h4 class="empty-state-title">Sin publicaciones</h4>
                    <p class="empty-state-description">Añade tu primera publicación usando el formulario de arriba.</p>
                </div>`;
            return;
        }

        container.innerHTML = `
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:var(--space-4);">
                ${datos.publicaciones.map(p => {
            const fecha = formatFecha(p.creado_en);
            const img = p.imagen_url
                ? `<img src="${escAttr(p.imagen_url)}" alt="${escAttr(p.titulo)}"
                               style="width:100%;height:140px;object-fit:cover;border-radius:var(--radius);
                                      margin-bottom:var(--space-3);">`
                : `<div style="width:100%;height:140px;background:var(--color-primary-subtle);
                               border-radius:var(--radius);margin-bottom:var(--space-3);
                               display:flex;align-items:center;justify-content:center;
                               color:var(--text-muted);font-size:var(--text-sm);">Sin imagen</div>`;
            const desc = p.descripcion
                ? escHtml(p.descripcion.substring(0, 140)) + (p.descripcion.length > 140 ? "…" : "")
                : "";
            return `
                        <article class="card" style="padding:var(--space-4);">
                            ${img}
                            <h4 style="font-family:var(--font-display);font-size:1.05rem;
                                       color:var(--text-primary);margin:0 0 var(--space-2);">
                                ${escHtml(p.titulo)}
                            </h4>
                            <p style="font-size:var(--text-sm);color:var(--text-secondary);
                                      margin:0 0 var(--space-2);min-height:2.6em;">${desc}</p>
                            <p style="font-size:var(--text-xs);color:var(--text-muted);
                                      margin:0 0 var(--space-3);">${fecha}</p>
                            <div style="display:flex;gap:var(--space-2);">
                                <button class="btn btn-ghost btn-sm"  data-accion="editar"   data-id="${p.id}">Editar</button>
                                <button class="btn btn-danger btn-sm" data-accion="eliminar" data-id="${p.id}">Eliminar</button>
                            </div>
                        </article>
                    `;
        }).join("")}
            </div>`;

        // Delegación de eventos en tarjetas (evita onclick en el HTML)
        container.querySelectorAll("button[data-accion]").forEach(btn => {
            btn.addEventListener("click", () => {
                const id = Number(btn.dataset.id);
                const pub = datos.publicaciones.find(x => x.id === id);
                if (!pub) return;
                if (btn.dataset.accion === "editar") editarProduccion(pub);
                if (btn.dataset.accion === "eliminar") eliminarProduccionConfirm(pub);
            });
        });

    } catch (err) {
        container.innerHTML = `<div class="empty-state"><p class="empty-state-description">Error al cargar publicaciones.</p></div>`;
    }
}

function editarProduccion(pub) {
    document.getElementById("produccionId").value = pub.id;
    document.getElementById("prodTitulo").value = pub.titulo || "";
    document.getElementById("prodDescripcion").value = pub.descripcion || "";
    document.getElementById("prodImagen").value = "";

    setText("tituloFormProduccion", "Editar publicación");

    const btnG = document.getElementById("btnGuardarProduccion");
    if (btnG) btnG.textContent = "Actualizar";

    document.getElementById("btnCancelarProduccion").style.display = "";
    document.getElementById("sec-produccion")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetFormProduccion() {
    document.getElementById("formProduccion")?.reset();
    document.getElementById("produccionId").value = "";
    setText("tituloFormProduccion", "Nueva publicación");

    const btnG = document.getElementById("btnGuardarProduccion");
    if (btnG) btnG.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
            <polyline points="17 21 17 13 7 13 7 21"/>
            <polyline points="7 3 7 8 15 8"/>
        </svg> Publicar`;

    document.getElementById("btnCancelarProduccion").style.display = "none";
}

async function guardarProduccion() {
    const id = document.getElementById("produccionId").value;
    const titulo = document.getElementById("prodTitulo").value.trim();
    const descripcion = document.getElementById("prodDescripcion").value.trim();
    const archivo = document.getElementById("prodImagen").files[0];

    if (!titulo) { mostrarAlertaProduccion("El título es obligatorio", "error"); return; }

    const fd = new FormData();
    fd.append("titulo", titulo);
    fd.append("descripcion", descripcion);
    fd.append("profesor_id", usuario.id);
    if (archivo) fd.append("imagen", archivo);

    const btnG = document.getElementById("btnGuardarProduccion");
    if (btnG) btnG.disabled = true;

    try {
        const url = id ? `/api/produccion-cientifica/${id}` : "/api/produccion-cientifica";
        const method = id ? "PUT" : "POST";
        // FormData: NO se pasa Content-Type (el browser agrega el boundary)
        const resp = await fetch(url, {
            method,
            headers: { "Authorization": "Bearer " + token },
            body: fd
        });
        const datos = await resp.json();

        if (datos.ok) {
            // Animaciones WOW
            if (typeof PanelAnimations !== "undefined") {
                PanelAnimations.celebrate('medium');
                PanelAnimations.toast(id ? '¡Publicación actualizada!' : '¡Publicación creada!', 'success');
            }
            mostrarAlertaProduccion(id ? "Publicación actualizada" : "Publicación creada", "success");
            resetFormProduccion();
            await cargarProducciones();
        } else {
            if (typeof PanelAnimations !== "undefined") {
                PanelAnimations.shakeError(document.getElementById("formProduccion"));
            }
            mostrarAlertaProduccion(datos.error || "Error al guardar", "error");
        }
    } catch (err) {
        mostrarAlertaProduccion("Error de conexión", "error");
    } finally {
        if (btnG) btnG.disabled = false;
    }
}

async function eliminarProduccionConfirm(pub) {
    if (!confirm(`¿Eliminar "${pub.titulo}"? Esta acción no se puede deshacer.`)) return;
    try {
        const datos = await apiFetch(`/api/produccion-cientifica/${pub.id}`, {
            method: "DELETE",
            body: JSON.stringify({ profesor_id: usuario.id })
        });
        if (datos.ok) {
            mostrarAlertaProduccion("Publicación eliminada", "success");
            await cargarProducciones();
        } else {
            mostrarAlertaProduccion(datos.error || "No se pudo eliminar", "error");
        }
    } catch (err) {
        mostrarAlertaProduccion("Error de conexión", "error");
    }
}

function mostrarAlertaProduccion(msg, tipo = "success") {
    const el = document.getElementById("alertaProduccion");
    if (!el) return;
    el.innerHTML = `<div class="alert alert-${tipo}">${escHtml(msg)}</div>`;
    setTimeout(() => { el.innerHTML = ""; }, 3500);
}

// ── MAPA HISTÓRICO: foto y descripción por sitio ──────────────
// Los ids deben coincidir con los del backend y con mapa-historico.html/js.
// La `descripcion` es la original del HTML: sirve para precargar el cuadro de
// texto cuando el profesor todavía no ha escrito una descripción propia.
const SITIOS_MAPA = [
    { id: "templo-sol", nombre: "Templo del Sol", descripcion: "El Templo del Sol era el centro religioso más importante del Imperio Muisca. Según la tradición, era el lugar donde el Cacique de Sogamoso, conocido como el 'Iraca', ejercía su autoridad religiosa sobre todos los muiscas. Fue destruido por los españoles en 1537 y posteriormente se construyó la Catedral en su lugar." },
    { id: "catedral", nombre: "Catedral de Sogamoso", descripcion: "La Catedral de Santiago Apóstol de Sogamoso, construida sobre las ruinas del Templo del Sol, es uno de los edificios religiosos más importantes de Boyacá. Su arquitectura combina elementos coloniales y republicanos, reflejando la historia de la ciudad desde la conquista hasta la actualidad." },
    { id: "parque-laguito", nombre: "Parque El Laguito", descripcion: "El Parque El Laguito es un espacio natural y recreativo en el corazón de Sogamoso. Con su lago artificial, áreas verdes y senderos peatonales, es un lugar ideal para el esparcimiento familiar y actividades al aire libre." },
    { id: "museo", nombre: "Museo Arqueológico", descripcion: "El Museo Arqueológico de Sogamoso, también conocido como Museo del Oro Templo del Sol, alberga una de las colecciones más importantes de artefactos muiscas. Incluye objetos de oro, cerámica y textiles que muestran la riqueza cultural del pueblo muisca." },
    { id: "teatro", nombre: "Teatro Sogamoso", descripcion: "El Teatro Sogamoso es el principal escenario cultural de la ciudad. Con capacidad para más de 500 personas, acoge obras teatrales, conciertos, conferencias y eventos culturales de toda índole." },
    { id: "biblioteca", nombre: "Biblioteca Municipal", descripcion: "La Biblioteca Municipal de Sogamoso es un centro cultural y educativo que promueve la lectura y el aprendizaje en la comunidad. Ofrece servicios de préstamo de libros, salas de estudio y actividades culturales." },
    { id: "plaza-6-septiembre", nombre: "Plaza 6 de Septiembre", descripcion: "La Plaza 6 de Septiembre conmemora importantes eventos históricos de Sogamoso. Es un espacio público que sirve como punto de encuentro ciudadano y escenario de actividades culturales y cívicas." },
    { id: "plaza-villa", nombre: "Plaza de la Villa", descripcion: "El Parque Principal de Sogamoso, conocido como Parque de la Villa, es el corazón de la ciudad desde la época colonial. Rodeado de edificios históricos, ha sido testigo de importantes eventos históricos y es el punto de encuentro social y cultural de los sogamoseños." }
];

async function cargarMapaFotos() {
    const cont = document.getElementById("listaMapaFotos");
    if (!cont) return;
    cont.innerHTML = `<div class="empty-state"><h4 class="empty-state-title">Cargando sitios...</h4></div>`;

    let fotos = {};
    let descripciones = {};
    try {
        const datos = await apiFetch("/api/mapa-historico/fotos");
        if (datos.ok) {
            fotos = datos.fotos || {};
            descripciones = datos.descripciones || {};
        }
    } catch (e) { /* si falla, se muestran los sitios sin foto ni descripción */ }

    cont.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:var(--space-4);">${
        SITIOS_MAPA.map(s => {
            const url = fotos[s.id];
            // El profesor escribió una descripción propia; si no, se muestra la original.
            const descPersonalizada = descripciones[s.id];
            const descActual = descPersonalizada || s.descripcion || "";
            const media = url
                ? `<img src="${escHtml(url)}" alt="${escHtml(s.nombre)}" style="width:100%;height:150px;object-fit:cover;border-radius:var(--radius-md,10px);">`
                : `<div style="width:100%;height:150px;display:flex;align-items:center;justify-content:center;background:var(--surface-2,#f1f1f4);color:var(--text-muted);border-radius:var(--radius-md,10px);font-size:var(--text-sm);">Sin foto</div>`;
            return `
            <div class="card" style="padding:var(--space-4);">
                ${media}
                <h4 style="margin:var(--space-3) 0 var(--space-2);font-size:var(--text-base);">${escHtml(s.nombre)}</h4>
                <input type="file" accept="image/*" id="fileMapa-${s.id}" class="form-input" style="margin-bottom:var(--space-2);font-size:var(--text-xs);">
                <div style="display:flex;gap:var(--space-2);margin-bottom:var(--space-3);">
                    <button class="btn btn-primary btn-sm" type="button" data-accion="subir" data-id="${s.id}">${url ? "Cambiar foto" : "Subir foto"}</button>
                    ${url ? `<button class="btn btn-ghost btn-sm" type="button" data-accion="quitar" data-id="${s.id}">Quitar</button>` : ""}
                </div>
                <label for="descMapa-${s.id}" style="display:block;font-size:var(--text-xs);color:var(--text-muted);margin-bottom:var(--space-1);">Descripción del sitio</label>
                <textarea id="descMapa-${s.id}" class="form-input" rows="4" placeholder="Escribe la descripción que verán los visitantes..." style="width:100%;font-size:var(--text-xs);resize:vertical;margin-bottom:var(--space-2);">${escHtml(descActual)}</textarea>
                <div style="display:flex;gap:var(--space-2);">
                    <button class="btn btn-primary btn-sm" type="button" data-accion="guardar-desc" data-id="${s.id}">Guardar descripción</button>
                    <button class="btn btn-ghost btn-sm" type="button" data-accion="restaurar-desc" data-id="${s.id}" style="${descPersonalizada ? "" : "display:none;"}">Restaurar original</button>
                </div>
            </div>`;
        }).join("")
    }</div>`;

    cont.querySelectorAll("button[data-accion]").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.id;
            if (btn.dataset.accion === "subir") subirFotoMapa(id);
            if (btn.dataset.accion === "quitar") quitarFotoMapa(id);
            if (btn.dataset.accion === "guardar-desc") guardarDescripcionMapa(id);
            if (btn.dataset.accion === "restaurar-desc") restaurarDescripcionMapa(id);
        });
    });
}

async function subirFotoMapa(id) {
    const input = document.getElementById("fileMapa-" + id);
    if (!input || !input.files || !input.files[0]) {
        mostrarAlertaMapa("Selecciona una imagen primero", "error");
        return;
    }
    const fd = new FormData();
    fd.append("imagen", input.files[0]);
    try {
        // FormData: usar fetch directo con el token (el browser pone el boundary)
        const resp = await fetch("/api/mapa-historico/fotos/" + id, {
            method: "POST",
            headers: { "Authorization": "Bearer " + token },
            body: fd
        });
        const datos = await resp.json();
        if (datos.ok) {
            mostrarAlertaMapa("Foto actualizada", "success");
            await cargarMapaFotos();
        } else {
            mostrarAlertaMapa(datos.error || "No se pudo subir la foto", "error");
        }
    } catch (e) {
        mostrarAlertaMapa("Error de conexión", "error");
    }
}

async function quitarFotoMapa(id) {
    if (!confirm("¿Quitar la foto de este sitio?")) return;
    try {
        const datos = await apiFetch("/api/mapa-historico/fotos/" + id, { method: "DELETE" });
        if (datos.ok) {
            mostrarAlertaMapa("Foto quitada", "success");
            await cargarMapaFotos();
        } else {
            mostrarAlertaMapa(datos.error || "No se pudo quitar la foto", "error");
        }
    } catch (e) {
        mostrarAlertaMapa("Error de conexión", "error");
    }
}

// ── Núcleo compartido de descripciones del mapa ───────────────
// Lo usan tanto la sección "Mapa Histórico" como el Dashboard, cada uno con
// sus propios ids de textarea, su alerta y su función para recargar la lista.

// Guarda/actualiza la descripción de un sitio. La verán los visitantes en el
// popup del mapa, en lugar de la descripción original.
async function guardarDescSitio(id, inputId, alertaFn, recargarFn) {
    const input = document.getElementById(inputId);
    const texto = input ? input.value.trim() : "";
    if (!texto) { alertaFn("Escribe una descripción primero", "error"); return; }
    try {
        const datos = await apiFetch("/api/mapa-historico/descripciones/" + id, {
            method: "POST",
            body: JSON.stringify({ descripcion: texto })
        });
        if (datos.ok) {
            alertaFn("Descripción guardada", "success");
            await recargarFn();
        } else {
            alertaFn(datos.error || "No se pudo guardar la descripción", "error");
        }
    } catch (e) {
        alertaFn("Error de conexión", "error");
    }
}

// Quita la descripción personalizada y vuelve a mostrar la original del sitio.
async function restaurarDescSitio(id, alertaFn, recargarFn) {
    if (!confirm("¿Volver a la descripción original de este sitio?")) return;
    try {
        const datos = await apiFetch("/api/mapa-historico/descripciones/" + id, { method: "DELETE" });
        if (datos.ok) {
            alertaFn("Descripción original restaurada", "success");
            await recargarFn();
        } else {
            alertaFn(datos.error || "No se pudo restaurar la descripción", "error");
        }
    } catch (e) {
        alertaFn("Error de conexión", "error");
    }
}

// Sección "Mapa Histórico" (foto + descripción por sitio).
function guardarDescripcionMapa(id) { return guardarDescSitio(id, "descMapa-" + id, mostrarAlertaMapa, cargarMapaFotos); }
function restaurarDescripcionMapa(id) { return restaurarDescSitio(id, mostrarAlertaMapa, cargarMapaFotos); }

function mostrarAlertaMapa(msg, tipo = "success") {
    const el = document.getElementById("alertaMapa");
    if (!el) return;
    el.innerHTML = `<div class="alert alert-${tipo}">${escHtml(msg)}</div>`;
    setTimeout(() => { el.innerHTML = ""; }, 3500);
}

// ── DASHBOARD: edición rápida de descripciones del mapa ────────
// Solo texto (sin fotos). Reutiliza los mismos endpoints y el núcleo de arriba.
async function cargarDashDescripciones() {
    const cont = document.getElementById("listaDashDesc");
    if (!cont) return;
    cont.innerHTML = `<div class="empty-state"><h4 class="empty-state-title">Cargando sitios...</h4></div>`;

    let descripciones = {};
    try {
        const datos = await apiFetch("/api/mapa-historico/fotos");
        if (datos.ok) descripciones = datos.descripciones || {};
    } catch (e) { /* si falla, se muestran las descripciones originales */ }

    cont.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:var(--space-4);">${
        SITIOS_MAPA.map(s => {
            const descPersonalizada = descripciones[s.id];
            const descActual = descPersonalizada || s.descripcion || "";
            return `
            <div class="card" style="padding:var(--space-4);">
                <h4 style="margin:0 0 var(--space-2);font-size:var(--text-base);">${escHtml(s.nombre)}</h4>
                <label for="descDash-${s.id}" style="display:block;font-size:var(--text-xs);color:var(--text-muted);margin-bottom:var(--space-1);">Descripción del sitio</label>
                <textarea id="descDash-${s.id}" class="form-input" rows="4" placeholder="Escribe la descripción que verán los visitantes..." style="width:100%;font-size:var(--text-xs);resize:vertical;margin-bottom:var(--space-2);">${escHtml(descActual)}</textarea>
                <div style="display:flex;gap:var(--space-2);">
                    <button class="btn btn-primary btn-sm" type="button" data-accion="guardar-desc" data-id="${s.id}">Guardar descripción</button>
                    <button class="btn btn-ghost btn-sm" type="button" data-accion="restaurar-desc" data-id="${s.id}" style="${descPersonalizada ? "" : "display:none;"}">Restaurar original</button>
                </div>
            </div>`;
        }).join("")
    }</div>`;

    cont.querySelectorAll("button[data-accion]").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.id;
            if (btn.dataset.accion === "guardar-desc") guardarDashDescripcion(id);
            if (btn.dataset.accion === "restaurar-desc") restaurarDashDescripcion(id);
        });
    });
}

function guardarDashDescripcion(id) { return guardarDescSitio(id, "descDash-" + id, mostrarAlertaDashDesc, cargarDashDescripciones); }
function restaurarDashDescripcion(id) { return restaurarDescSitio(id, mostrarAlertaDashDesc, cargarDashDescripciones); }

function mostrarAlertaDashDesc(msg, tipo = "success") {
    const el = document.getElementById("alertaDashDesc");
    if (!el) return;
    el.innerHTML = `<div class="alert alert-${tipo}">${escHtml(msg)}</div>`;
    setTimeout(() => { el.innerHTML = ""; }, 3500);
}

// ── PERFIL ────────────────────────────────────────────────────
async function guardarPerfil() {
    const nombre = document.getElementById("perfilNombre")?.value.trim();
    const apellido = document.getElementById("perfilApellido")?.value.trim();

    if (!nombre || !apellido) {
        mostrarAlertaGlobal("alertaPerfil", "Nombre y apellido son obligatorios", "error");
        return;
    }

    try {
        const datos = await apiFetch("/api/actualizar-perfil", {
            method: "POST",
            body: JSON.stringify({ usuarioId: usuario.id, nombre, apellido })
        });

        if (datos.ok) {
            // Actualizar objeto en memoria y storage
            usuario.nombre = nombre;
            usuario.apellido = apellido;
            localStorage.setItem("usuario_profesor", JSON.stringify(usuario));
            localStorage.setItem("usuario", JSON.stringify(usuario));

            // Refrescar sidebar
            setText("nombreUsuario", nombre + " " + apellido);
            setText("avatarLetra", nombre.charAt(0).toUpperCase());

            mostrarAlertaGlobal("alertaPerfil", "Perfil actualizado correctamente", "success");
        } else {
            mostrarAlertaGlobal("alertaPerfil", datos.error || "Error al actualizar", "error");
        }
    } catch (err) {
        mostrarAlertaGlobal("alertaPerfil", "Error de conexión", "error");
    }
}

// ── CAMBIAR CONTRASEÑA ────────────────────────────────────────
async function cambiarPassword() {
    const actual = document.getElementById("passActual")?.value.trim();
    const nueva = document.getElementById("passNueva")?.value.trim();
    const confirm = document.getElementById("passConfirm")?.value.trim();
    const btn = document.getElementById("btnCambiarPassword");

    const setMsg = (msg, tipo) => mostrarAlertaGlobal("alertaPassword", msg, tipo);

    if (!actual || !nueva || !confirm) return setMsg("Todos los campos son obligatorios", "error");
    if (!/^\d{7,15}$/.test(nueva)) return setMsg("La nueva contraseña debe tener entre 7 y 15 dígitos", "error");
    if (nueva !== confirm) return setMsg("La confirmación no coincide", "error");
    if (actual === nueva) return setMsg("La nueva contraseña debe ser distinta a la actual", "error");

    if (btn) { btn.disabled = true; btn.textContent = "Actualizando..."; }
    try {
        const datos = await apiFetch("/api/password/cambiar", {
            method: "POST",
            body: JSON.stringify({ usuario_id: usuario.id, password_actual: actual, nueva_password: nueva })
        });
        if (datos.ok) {
            setMsg("Contraseña actualizada correctamente", "success");
            ["passActual","passNueva","passConfirm"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
        } else {
            setMsg(datos.error || "No se pudo actualizar la contraseña", "error");
        }
    } catch (err) {
        setMsg("Error de conexión", "error");
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = "Actualizar contraseña"; }
    }
}

// ── CERRAR SESIÓN ─────────────────────────────────────────────
function cerrarSesion() {
    const t = localStorage.getItem("token_profesor") || localStorage.getItem("token") || token;
    if (t) {
        fetch("/api/logout", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": "Bearer " + t },
            body: JSON.stringify({ token: t })
        }).catch(() => { });
    }

    if (typeof Auth !== "undefined") {
        Auth.clearSession("profesor");
    } else {
        localStorage.removeItem("usuario_profesor");
        localStorage.removeItem("token_profesor");
        localStorage.removeItem("refresh_profesor");
        if (!localStorage.getItem("usuario_estudiante")) {
            localStorage.removeItem("usuario");
            localStorage.removeItem("token");
        }
    }
    window.location.href = "/login.html";
}

// Exponer para el botón del HTML
window.cerrarSesion = cerrarSesion;

// ── UTILIDADES ────────────────────────────────────────────────
function escHtml(text) {
    if (text == null) return "";
    const d = document.createElement("div");
    d.textContent = String(text);
    return d.innerHTML;
}

function escAttr(text) {
    if (!text) return "";
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val ?? "";
}

function formatFecha(iso) {
    if (!iso) return "—";
    try {
        return new Date(iso).toLocaleDateString("es-CO", {
            year: "numeric", month: "short", day: "numeric"
        });
    } catch { return iso; }
}

function badgeEstado(estado) {
    const mapa = {
        pendiente: { cls: "warning", label: "Pendiente" },
        aceptado: { cls: "success", label: "Aceptado" },
        rechazado: { cls: "error", label: "Rechazado" }
    };
    const e = mapa[estado] || { cls: "secondary", label: estado || "—" };
    return `<span class="badge badge-${e.cls}">${e.label}</span>`;
}

function renderEstrellas(n) {
    if (!n) return `<span style="color:var(--text-muted);font-size:var(--text-xs)">Sin calificar</span>`;
    return Array.from({ length: 5 }, (_, i) => `
        <svg viewBox="0 0 24 24" width="13" height="13"
             fill="${i < n ? "#C9A227" : "none"}" stroke="#C9A227" stroke-width="2"
             style="display:inline;vertical-align:middle">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02
                             12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>`).join("");
}

function mostrarAlertaGlobal(contenedorId, mensaje, tipo = "error") {
    const el = document.getElementById(contenedorId);
    if (!el) return;
    el.className = `alert alert-${tipo}`;
    el.textContent = mensaje;
    el.classList.remove("hidden");
    setTimeout(() => el.classList.add("hidden"), 5000);
}

// ── GESTIÓN DE CANJES DE RECOMPENSAS ──────────────────────────
let canjesCache = [];
let filtroCanjeAct = "pendiente";

async function cargarCanjes(estado = null) {
    const tbody = document.getElementById("tbodyCanjes");
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Cargando...</td></tr>';

    try {
        const filtro = estado || filtroCanjeAct;
        let url = "/api/gamificacion/canjes";
        if (filtro && filtro !== "todos") url += `?estado=${filtro}`;

        const data = await apiFetch(url);

        if (!data.ok) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Error al cargar canjes</td></tr>';
            return;
        }

        canjesCache = data.canjes || [];
        actualizarEstadisticasCanjes();
        renderizarCanjes(canjesCache);
    } catch (err) {
        console.error("Error cargando canjes:", err);
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Error de conexión</td></tr>';
    }
}

function actualizarEstadisticasCanjes() {
    // apiFetch añade la cabecera Authorization; el endpoint ya exige sesión.
    apiFetch("/api/gamificacion/canjes").then(data => {
        if (!data.ok) return;
        const canjes = data.canjes || [];
        const pendientes = canjes.filter(c => c.estado === "pendiente").length;
        const aprobados = canjes.filter(c => c.estado === "aprobado").length;
        const entregados = canjes.filter(c => c.estado === "entregado").length;

        setText("canjesPendientes", pendientes);
        setText("canjesAprobados", aprobados);
        setText("canjesEntregados", entregados);

        const badge = document.getElementById("badgeCanjes");
        if (badge) {
            badge.textContent = pendientes;
            badge.style.display = pendientes > 0 ? "inline-flex" : "none";
        }
    }).catch(() => {});
}

function renderizarCanjes(canjes) {
    const tbody = document.getElementById("tbodyCanjes");
    if (!tbody) return;

    if (!canjes || canjes.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No hay solicitudes de canje</td></tr>';
        return;
    }

    tbody.innerHTML = canjes.map(c => {
        const fecha = new Date(c.creado_en).toLocaleDateString("es-CO", {
            day: "numeric", month: "short", year: "numeric"
        });

        const estadoBadge = {
            pendiente: '<span class="badge badge-warning">Pendiente</span>',
            aprobado: '<span class="badge badge-info">Aprobado</span>',
            rechazado: '<span class="badge badge-error">Rechazado</span>',
            entregado: '<span class="badge badge-success">Entregado</span>'
        }[c.estado] || '<span class="badge">' + c.estado + '</span>';

        let acciones = "";
        if (c.estado === "pendiente") {
            acciones = `
                <button class="btn btn-success btn-sm" onclick="gestionarCanje(${c.id}, 'aprobado')">Aprobar</button>
                <button class="btn btn-ghost btn-sm" onclick="gestionarCanje(${c.id}, 'rechazado')">Rechazar</button>
            `;
        } else if (c.estado === "aprobado") {
            acciones = `
                <button class="btn btn-primary btn-sm" onclick="gestionarCanje(${c.id}, 'entregado')">Marcar Entregado</button>
            `;
        }

        return `
            <tr>
                <td><strong>${escHtml(c.estudiante)}</strong></td>
                <td>
                    <div style="display:flex;align-items:center;gap:var(--space-2)">
                        <span style="width:24px;height:24px;border-radius:var(--radius-sm);background:${c.color || '#C9A227'};display:flex;align-items:center;justify-content:center;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" width="14" height="14">
                                <polyline points="20 12 20 22 4 22 4 12"/>
                                <rect x="2" y="7" width="20" height="5"/>
                            </svg>
                        </span>
                        ${escHtml(c.recompensa_nombre)}
                    </div>
                </td>
                <td>
                    ${c.puntos_gastados > 0 ? `<span style="color:var(--color-xp)">${c.puntos_gastados} pts</span>` : ""}
                    ${c.monedas_gastadas > 0 ? `<span style="color:var(--color-coin)">${c.monedas_gastadas} mon</span>` : ""}
                </td>
                <td>${fecha}</td>
                <td>${estadoBadge}</td>
                <td class="text-right">${acciones}</td>
            </tr>
        `;
    }).join("");
}

window.gestionarCanje = async function(canjeId, nuevoEstado) {
    let nota = "";
    if (nuevoEstado === "rechazado") {
        nota = prompt("Motivo del rechazo (opcional):");
        if (nota === null) return;
    }

    try {
        const data = await apiFetch(`/api/gamificacion/canjes/${canjeId}/gestionar`, {
            method: "POST",
            body: JSON.stringify({ estado: nuevoEstado, nota_profesor: nota || null })
        });

        if (data.ok) {
            // Animaciones WOW
            if (typeof PanelAnimations !== "undefined") {
                if (nuevoEstado === "entregado") {
                    PanelAnimations.celebrate('big');
                    PanelAnimations.toast('¡Recompensa entregada!', 'success');
                } else if (nuevoEstado === "aprobado") {
                    PanelAnimations.confetti({ count: 50, duration: 2500 });
                    PanelAnimations.toast('Canje aprobado', 'success');
                } else {
                    PanelAnimations.toast('Canje rechazado', 'warning');
                }
            }
            await cargarCanjes();
        } else {
            alert("Error: " + (data.error || "No se pudo gestionar el canje"));
        }
    } catch (err) {
        alert("Error de conexión");
    }
};

// Inicializar filtros de canjes
document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".filtro-canje").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".filtro-canje").forEach(b => b.classList.remove("activo", "btn-primary"));
            document.querySelectorAll(".filtro-canje").forEach(b => b.classList.add("btn-ghost"));
            btn.classList.add("activo", "btn-primary");
            btn.classList.remove("btn-ghost");
            filtroCanjeAct = btn.dataset.filtro;
            cargarCanjes(filtroCanjeAct);
        });
    });

    // Cargar badge de canjes pendientes al iniciar
    actualizarEstadisticasCanjes();

    // Inicializar tabs de gamificación
    initTabsGamificacion();
    initGamificacionEventos();
});

// ── GESTIÓN DE GAMIFICACIÓN ──────────────────────────────────
let configGamCache = [];
let recompensasAdminCache = [];
let avataresAdminCache = [];

function initTabsGamificacion() {
    document.querySelectorAll(".tab-gam").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".tab-gam").forEach(b => {
                b.classList.remove("activo", "btn-primary");
                b.classList.add("btn-ghost");
            });
            btn.classList.add("activo", "btn-primary");
            btn.classList.remove("btn-ghost");

            const tab = btn.dataset.tab;
            document.querySelectorAll(".gam-panel").forEach(p => p.style.display = "none");
            document.getElementById("panel-" + tab).style.display = "";
        });
    });
}

function initGamificacionEventos() {
    document.getElementById("btnGuardarConfig")?.addEventListener("click", guardarConfigGamificacion);
    document.getElementById("btnNuevaRecompensa")?.addEventListener("click", () => abrirModalRecompensa());
    document.getElementById("btnNuevoAvatar")?.addEventListener("click", () => abrirModalAvatar());
    document.getElementById("btnGuardarRecompensa")?.addEventListener("click", guardarRecompensa);
    document.getElementById("btnGuardarAvatar")?.addEventListener("click", guardarAvatar);

    document.getElementById("modalRecompensa")?.addEventListener("click", e => {
        if (e.target === document.getElementById("modalRecompensa")) cerrarModalRecompensa();
    });
    document.getElementById("modalAvatar")?.addEventListener("click", e => {
        if (e.target === document.getElementById("modalAvatar")) cerrarModalAvatar();
    });

    document.getElementById("avatarImagen")?.addEventListener("change", previsualizarAvatar);

    document.getElementById("avatarMonedas")?.addEventListener("input", e => {
        if ((parseInt(e.target.value) || 0) > 0) {
            document.getElementById("avatarGratis").checked = false;
        }
    });
    document.getElementById("avatarGratis")?.addEventListener("change", e => {
        if (e.target.checked) document.getElementById("avatarMonedas").value = 0;
    });
}

// ── CONFIGURACIÓN DE PUNTOS/MONEDAS ──────────────────────────
async function cargarConfigGamificacion() {
    try {
        const data = await apiFetch("/api/gamificacion/config");
        if (!data.ok) return;

        configGamCache = data.config || [];
        renderizarConfigGamificacion();
        cargarEstadisticasGamificacion();
    } catch (err) {
        console.error("Error cargando config gamificación:", err);
    }
}

function renderizarConfigGamificacion() {
    const containerPuntos = document.getElementById("configPuntos");
    const containerMonedas = document.getElementById("configMonedas");
    const containerNiveles = document.getElementById("configNiveles");

    const puntos = configGamCache.filter(c => c.clave.startsWith("pts_"));
    const monedas = configGamCache.filter(c => c.clave.startsWith("mon_"));
    const niveles = configGamCache.filter(c => c.clave.startsWith("nivel_"));

    if (containerPuntos) {
        containerPuntos.innerHTML = puntos.map(c => renderConfigItem(c, "puntos")).join("");
    }
    if (containerMonedas) {
        containerMonedas.innerHTML = monedas.map(c => renderConfigItem(c, "monedas")).join("");
    }
    if (containerNiveles) {
        containerNiveles.innerHTML = niveles.map(c => renderConfigItem(c, "nivel")).join("");
    }
}

function renderConfigItem(config, tipo) {
    const label = config.descripcion || config.clave.replace(/_/g, " ");
    return `
        <div class="config-item">
            <div class="config-item-info">
                <div class="config-item-label">${escHtml(label)}</div>
                <div class="config-item-desc">${escHtml(config.clave)}</div>
            </div>
            <input type="number" class="config-item-input ${tipo}"
                   data-clave="${escAttr(config.clave)}"
                   value="${config.valor}"
                   min="0">
        </div>
    `;
}

async function guardarConfigGamificacion() {
    const inputs = document.querySelectorAll(".config-item-input");
    const cambios = [];

    inputs.forEach(input => {
        const clave = input.dataset.clave;
        const nuevoValor = parseInt(input.value) || 0;
        const original = configGamCache.find(c => c.clave === clave);
        if (original && parseInt(original.valor) !== nuevoValor) {
            cambios.push({ clave, valor: nuevoValor });
        }
    });

    if (cambios.length === 0) {
        mostrarAlertaGamificacion("alertaConfigGam", "No hay cambios para guardar", "info");
        return;
    }

    const btn = document.getElementById("btnGuardarConfig");
    if (btn) btn.disabled = true;

    try {
        for (const cambio of cambios) {
            await apiFetch("/api/gamificacion/config", {
                method: "PUT",
                body: JSON.stringify(cambio)
            });
        }
        mostrarAlertaGamificacion("alertaConfigGam", `${cambios.length} configuración(es) actualizada(s)`, "success");
        await cargarConfigGamificacion();
    } catch (err) {
        mostrarAlertaGamificacion("alertaConfigGam", "Error al guardar: " + err.message, "error");
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function cargarEstadisticasGamificacion() {
    try {
        const [recomp, avatares] = await Promise.all([
            apiFetch("/api/gamificacion/recompensas"),
            apiFetch("/api/gamificacion/tienda")
        ]);

        setText("gamRecompensas", recomp.ok ? (recomp.recompensas?.length || 0) : "—");
        setText("gamAvatares", avatares.ok ? (avatares.avatares?.length || 0) : "—");

        const totalPuntos = configGamCache
            .filter(c => c.clave.startsWith("pts_"))
            .reduce((acc, c) => acc + parseInt(c.valor || 0), 0);
        const totalMonedas = configGamCache
            .filter(c => c.clave.startsWith("mon_"))
            .reduce((acc, c) => acc + parseInt(c.valor || 0), 0);

        setText("gamTotalPuntos", totalPuntos);
        setText("gamTotalMonedas", totalMonedas);
    } catch (err) {
        console.error("Error cargando estadísticas gam:", err);
    }
}

// ── GESTIÓN DE RECOMPENSAS ───────────────────────────────────
async function cargarRecompensasAdmin() {
    const container = document.getElementById("listaRecompensasAdmin");
    if (!container) return;

    try {
        const data = await apiFetch("/api/gamificacion/recompensas");
        if (!data.ok) {
            container.innerHTML = '<p style="color:var(--text-muted)">Error al cargar recompensas</p>';
            return;
        }

        recompensasAdminCache = data.recompensas || [];

        if (recompensasAdminCache.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <p class="empty-state-description">No hay recompensas creadas. Crea la primera.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = recompensasAdminCache.map(r => `
            <div class="admin-item-card ${r.activo ? "" : "inactive"}">
                <div class="admin-item-icon" style="background: ${r.color || "#C9A227"}">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="20 12 20 22 4 22 4 12"/>
                        <rect x="2" y="7" width="20" height="5"/>
                    </svg>
                </div>
                <div class="admin-item-content">
                    <div class="admin-item-name">
                        ${escHtml(r.nombre)}
                        <span class="badge badge-${r.activo ? "success" : "secondary"}">${r.activo ? "Activa" : "Inactiva"}</span>
                    </div>
                    <div class="admin-item-desc">${escHtml(r.descripcion || "Sin descripción")}</div>
                    <div class="admin-item-prices">
                        ${r.costo_puntos > 0 ? `<span class="puntos">${r.costo_puntos} pts</span>` : ""}
                        ${r.costo_monedas > 0 ? `<span class="monedas">${r.costo_monedas} monedas</span>` : ""}
                        ${r.costo_puntos === 0 && r.costo_monedas === 0 ? `<span class="gratis">Gratis</span>` : ""}
                        <span style="color:var(--text-muted)">Stock: ${r.stock === -1 ? "∞" : r.stock}</span>
                    </div>
                    <div class="admin-item-actions">
                        <button class="btn btn-ghost btn-sm" onclick="editarRecompensa(${r.id})">Editar</button>
                        <button class="btn btn-${r.activo ? "danger" : "success"} btn-sm" onclick="toggleRecompensa(${r.id}, ${r.activo})">
                            ${r.activo ? "Quitar del catálogo" : "Volver a publicar"}
                        </button>
                    </div>
                </div>
            </div>
        `).join("");
    } catch (err) {
        container.innerHTML = '<p style="color:var(--text-muted)">Error de conexión</p>';
    }
}

function abrirModalRecompensa(recompensa = null) {
    document.getElementById("recompensaId").value = recompensa?.id || "";
    document.getElementById("recompNombre").value = recompensa?.nombre || "";
    document.getElementById("recompDescripcion").value = recompensa?.descripcion || "";
    document.getElementById("recompPuntos").value = recompensa?.costo_puntos || 0;
    document.getElementById("recompMonedas").value = recompensa?.costo_monedas || 0;
    document.getElementById("recompTipo").value = recompensa?.tipo || "academica";
    document.getElementById("recompStock").value = recompensa?.stock ?? -1;
    document.getElementById("recompColor").value = recompensa?.color || "#C9A227";
    document.getElementById("recompIcono").value = recompensa?.icono || "";

    setText("modalRecompTitulo", recompensa ? "Editar Recompensa" : "Nueva Recompensa");
    document.getElementById("modalRecompensa").classList.add("open");
}

window.cerrarModalRecompensa = function() {
    document.getElementById("modalRecompensa").classList.remove("open");
};

window.editarRecompensa = function(id) {
    const r = recompensasAdminCache.find(x => x.id === id);
    if (r) abrirModalRecompensa(r);
};

window.toggleRecompensa = async function(id, activo) {
    const r = recompensasAdminCache.find(x => x.id === id);
    if (!r) return;

    if (activo && !confirm(`¿Quitar "${r.nombre}" del catálogo?\n\nLos estudiantes ya no podrán canjearla, pero los canjes históricos se conservan. Puedes volver a publicarla cuando quieras.`)) {
        return;
    }

    try {
        await apiFetch(`/api/gamificacion/recompensas/${id}`, {
            method: "PUT",
            body: JSON.stringify({ ...r, activo: activo ? 0 : 1 })
        });
        await cargarRecompensasAdmin();
        mostrarAlertaGamificacion(
            "alertaRecompGam",
            activo ? `"${r.nombre}" quitada del catálogo` : `"${r.nombre}" publicada de nuevo`,
            "success"
        );
    } catch (err) {
        alert("Error: " + err.message);
    }
};

async function guardarRecompensa() {
    const id = document.getElementById("recompensaId").value;
    const nombre = document.getElementById("recompNombre").value.trim();
    const descripcion = document.getElementById("recompDescripcion").value.trim();
    const costo_puntos = parseInt(document.getElementById("recompPuntos").value) || 0;
    const costo_monedas = parseInt(document.getElementById("recompMonedas").value) || 0;
    const tipo = document.getElementById("recompTipo").value;
    const stock = parseInt(document.getElementById("recompStock").value) ?? -1;
    const color = document.getElementById("recompColor").value;
    const icono = document.getElementById("recompIcono").value.trim();

    if (!nombre) {
        alert("El nombre es obligatorio");
        return;
    }

    const body = { nombre, descripcion, costo_puntos, costo_monedas, tipo, stock, color, icono, activo: 1 };

    try {
        if (id) {
            await apiFetch(`/api/gamificacion/recompensas/${id}`, { method: "PUT", body: JSON.stringify(body) });
        } else {
            await apiFetch("/api/gamificacion/recompensas", {
                method: "POST",
                body: JSON.stringify({ ...body, profesor_id: usuario.id })
            });
        }
        cerrarModalRecompensa();
        await cargarRecompensasAdmin();
        mostrarAlertaGamificacion("alertaRecompGam", id ? "Recompensa actualizada" : "Recompensa creada", "success");
    } catch (err) {
        alert("Error: " + err.message);
    }
}

// ── GESTIÓN DE AVATARES ──────────────────────────────────────
async function cargarAvataresAdmin() {
    const container = document.getElementById("listaAvataresAdmin");
    if (!container) return;

    try {
        // Endpoint admin: incluye también los avatares inactivos para poder
        // reactivarlos o seguir editándolos. /tienda solo devuelve activo=1.
        const data = await apiFetch("/api/gamificacion/avatares");
        if (!data.ok) {
            container.innerHTML = '<p style="color:var(--text-muted)">Error al cargar avatares</p>';
            return;
        }

        avataresAdminCache = data.avatares || [];

        if (avataresAdminCache.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <p class="empty-state-description">No hay avatares. Crea el primero.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = avataresAdminCache.map(a => `
            <div class="admin-item-card ${a.activo ? "" : "inactive"}">
                <div class="admin-item-avatar">
                    <img src="${escAttr(a.imagen_url || "/imagenes/avatares/default.svg")}"
                         alt="${escAttr(a.nombre)}"
                         onerror="this.src='/imagenes/avatares/default.svg'">
                </div>
                <div class="admin-item-content">
                    <div class="admin-item-name">
                        ${escHtml(a.nombre)}
                        ${a.es_gratis ? '<span class="badge badge-success">Gratis</span>' : ""}
                        ${!a.activo ? '<span class="badge" style="background:var(--color-warning,#f59e0b);color:#fff;">Inactivo</span>' : ""}
                    </div>
                    <div class="admin-item-desc">${escHtml(a.descripcion || "Sin descripción")}</div>
                    <div class="admin-item-prices">
                        ${!a.es_gratis && a.costo_monedas > 0 ? `<span class="monedas">${a.costo_monedas} monedas</span>` : ""}
                        ${a.es_gratis ? `<span class="gratis">Gratis</span>` : ""}
                    </div>
                    <div class="admin-item-actions">
                        <button class="btn btn-ghost btn-sm" onclick="editarAvatar(${a.id})">Editar</button>
                        <button class="btn btn-ghost btn-sm" onclick="toggleActivoAvatar(${a.id})">${a.activo ? "Desactivar" : "Activar"}</button>
                        ${a.activo ? `<button class="btn btn-ghost btn-sm" style="color:var(--color-danger)" onclick="eliminarAvatar(${a.id})">Eliminar</button>` : ""}
                    </div>
                </div>
            </div>
        `).join("");
    } catch (err) {
        container.innerHTML = '<p style="color:var(--text-muted)">Error de conexión</p>';
    }
}

function abrirModalAvatar(avatar = null) {
    document.getElementById("avatarId").value = avatar?.id || "";
    document.getElementById("avatarNombre").value = avatar?.nombre || "";
    document.getElementById("avatarDescripcion").value = avatar?.descripcion || "";
    document.getElementById("avatarMonedas").value = avatar?.costo_monedas || 0;
    document.getElementById("avatarGratis").checked = avatar?.es_gratis || false;
    document.getElementById("avatarImagen").value = "";

    const preview = document.getElementById("avatarPreview");
    if (avatar?.imagen_url) {
        preview.querySelector("img").src = avatar.imagen_url;
        preview.style.display = "";
    } else {
        preview.style.display = "none";
    }

    setText("modalAvatarTitulo", avatar ? "Editar Avatar" : "Nuevo Avatar");
    const alertaModal = document.getElementById("alertaAvatarModal");
    if (alertaModal) { alertaModal.classList.add("hidden"); alertaModal.textContent = ""; }
    document.getElementById("modalAvatar").classList.add("open");
}

window.cerrarModalAvatar = function() {
    document.getElementById("modalAvatar").classList.remove("open");
};

window.editarAvatar = function(id) {
    const a = avataresAdminCache.find(x => x.id === id);
    if (a) abrirModalAvatar(a);
};

window.toggleActivoAvatar = async function(id) {
    const a = avataresAdminCache.find(x => x.id === id);
    if (!a) return;
    const nuevoActivo = a.activo ? 0 : 1;

    const fd = new FormData();
    fd.append("activo", nuevoActivo);

    try {
        const resp = await fetch(`/api/gamificacion/avatares/${id}`, {
            method: "PUT",
            headers: { "Authorization": "Bearer " + token },
            body: fd
        });
        const data = await resp.json();
        if (data.ok) {
            await cargarAvataresAdmin();
            mostrarAlertaGamificacion("alertaAvatarGam", nuevoActivo ? "Avatar activado" : "Avatar desactivado", "success");
        } else {
            alert("Error: " + (data.error || "No se pudo actualizar"));
        }
    } catch (err) {
        alert("Error de conexión");
    }
};

window.eliminarAvatar = async function(id) {
    const a = avataresAdminCache.find(x => x.id === id);
    if (!a) return;
    if (!confirm(`¿Eliminar el avatar "${a.nombre}"? Los estudiantes que ya lo tengan lo conservarán, pero dejará de aparecer en la tienda.`)) return;

    try {
        const resp = await fetch(`/api/gamificacion/avatares/${id}`, {
            method: "DELETE",
            headers: { "Authorization": "Bearer " + token }
        });
        const data = await resp.json();
        if (data.ok) {
            await cargarAvataresAdmin();
            mostrarAlertaGamificacion("alertaAvatarGam", "Avatar eliminado", "success");
        } else {
            alert("Error: " + (data.error || "No se pudo eliminar"));
        }
    } catch (err) {
        alert("Error de conexión");
    }
};

function previsualizarAvatar() {
    const input = document.getElementById("avatarImagen");
    const preview = document.getElementById("avatarPreview");

    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = e => {
            preview.querySelector("img").src = e.target.result;
            preview.style.display = "";
        };
        reader.readAsDataURL(input.files[0]);
    }
}

async function guardarAvatar() {
    const id = document.getElementById("avatarId").value;
    const nombre = document.getElementById("avatarNombre").value.trim();
    const descripcion = document.getElementById("avatarDescripcion").value.trim();
    const costo_monedas = parseInt(document.getElementById("avatarMonedas").value) || 0;
    const gratisChecked = document.getElementById("avatarGratis").checked;
    const es_gratis = costo_monedas > 0 ? 0 : (gratisChecked ? 1 : 0);
    const archivo = document.getElementById("avatarImagen").files[0];

    const mostrarErrorModal = (texto) => {
        const el = document.getElementById("alertaAvatarModal");
        if (!el) { alert("Error: " + texto); return; }
        el.className = "alert alert-error";
        el.textContent = texto;
        el.classList.remove("hidden");
    };

    if (!nombre) {
        mostrarErrorModal("El nombre es obligatorio");
        return;
    }

    const fd = new FormData();
    fd.append("nombre", nombre);
    fd.append("descripcion", descripcion);
    fd.append("costo_monedas", costo_monedas);
    fd.append("es_gratis", es_gratis);
    if (archivo) fd.append("imagen", archivo);

    try {
        const url = id ? `/api/gamificacion/avatares/${id}` : "/api/gamificacion/avatares";
        const method = id ? "PUT" : "POST";

        const resp = await fetch(url, {
            method,
            headers: { "Authorization": "Bearer " + token },
            body: fd
        });
        const data = await resp.json();

        if (data.ok) {
            cerrarModalAvatar();
            await cargarAvataresAdmin();
            mostrarAlertaGamificacion("alertaAvatarGam", id ? "Avatar actualizado" : "Avatar creado", "success");
        } else {
            console.error("Error al guardar avatar:", data);
            mostrarErrorModal(data.error || "No se pudo guardar el avatar");
        }
    } catch (err) {
        console.error("Error de red al guardar avatar:", err);
        mostrarErrorModal("Error de conexion: " + (err.message || err));
    }
}

function mostrarAlertaGamificacion(contenedorId, mensaje, tipo = "error") {
    const el = document.getElementById(contenedorId);
    if (!el) return;
    el.className = `alert alert-${tipo}`;
    el.textContent = mensaje;
    el.classList.remove("hidden");
    setTimeout(() => el.classList.add("hidden"), 4000);
}

// ══════════════════════════════════════════════════════════════════
// EVENTOS - Sistema de eventos con recompensas
// ══════════════════════════════════════════════════════════════════

let eventosCache = [];
let filtroEventoActual = "activo";
let participacionSeleccionada = null;

function initEventos() {
    // Form de crear evento
    document.getElementById("formEvento")?.addEventListener("submit", guardarEvento);
    document.getElementById("btnCancelarEvento")?.addEventListener("click", cancelarEdicionEvento);

    // Filtros
    document.querySelectorAll(".filtro-evento").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".filtro-evento").forEach(b => b.classList.remove("activo"));
            btn.classList.add("activo");
            filtroEventoActual = btn.dataset.filtro;
            renderizarEventos();
        });
    });

    // Botones del modal de participante
    document.getElementById("btnAceptarParticipacion")?.addEventListener("click", () => revisarParticipacion("aceptado"));
    document.getElementById("btnRechazarParticipacion")?.addEventListener("click", () => revisarParticipacion("rechazado"));

    // Quitar archivo del evento (durante edición)
    document.getElementById("btnQuitarArchivoEvento")?.addEventListener("click", () => {
        const actualBox = document.getElementById("eventoArchivoActual");
        if (actualBox) actualBox.style.display = "none";
        // Marcar para que guardarEvento mande archivo_url=null
        let flag = document.getElementById("eventoArchivoQuitar");
        if (!flag) {
            flag = document.createElement("input");
            flag.type = "hidden";
            flag.id = "eventoArchivoQuitar";
            document.getElementById("formEvento").appendChild(flag);
        }
        flag.value = "1";
    });

    // Si el profesor escoge un nuevo archivo, limpiar la marca de "quitar"
    document.getElementById("eventoArchivo")?.addEventListener("change", () => {
        const flag = document.getElementById("eventoArchivoQuitar");
        if (flag) flag.value = "";
    });
}

// Inicializar eventos al cargar
document.addEventListener("DOMContentLoaded", initEventos);

async function cargarEventos() {
    const container = document.getElementById("listaEventos");
    if (!container) return;
    container.innerHTML = `<div class="empty-state"><h4 class="empty-state-title">Cargando eventos...</h4></div>`;

    try {
        const resp = await fetch("/api/eventos/profesor", { headers: authHeaders() });
        const data = await resp.json();

        if (!data.ok) throw new Error(data.error);

        eventosCache = data.eventos || [];
        actualizarContadoresEventos();
        renderizarEventos();
    } catch (err) {
        container.innerHTML = `<div class="empty-state"><h4 class="empty-state-title">Error al cargar</h4><p class="empty-state-description">${escHtml(err.message)}</p></div>`;
    }
}

function actualizarContadoresEventos() {
    const activos = eventosCache.filter(e => e.estado === "activo").length;
    const pendientes = eventosCache.reduce((sum, e) => sum + (e.pendientes_revision || 0), 0);
    const completados = eventosCache.reduce((sum, e) => sum + (e.completados || 0), 0);

    setText("eventosActivos", activos);
    setText("eventosPendientes", pendientes);
    setText("eventosCompletados", completados);

    const badgeEventos = document.getElementById("badgeEventos");
    if (badgeEventos) {
        badgeEventos.textContent = pendientes;
        badgeEventos.style.display = pendientes > 0 ? "" : "none";
    }
}

function renderizarEventos() {
    const container = document.getElementById("listaEventos");
    if (!container) return;

    let lista = eventosCache;
    if (filtroEventoActual !== "todos") {
        lista = lista.filter(e => e.estado === filtroEventoActual);
    }

    if (!lista.length) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                        <line x1="16" y1="2" x2="16" y2="6"/>
                        <line x1="8" y1="2" x2="8" y2="6"/>
                        <line x1="3" y1="10" x2="21" y2="10"/>
                    </svg>
                </div>
                <h4 class="empty-state-title">No hay eventos ${filtroEventoActual === "todos" ? "" : filtroEventoActual + "s"}</h4>
                <p class="empty-state-description">Crea un nuevo evento usando el formulario de arriba.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = lista.map(ev => {
        const fechaInicio = new Date(ev.fecha_inicio);
        const fechaFin = new Date(ev.fecha_fin);
        const ahora = new Date();
        const estaActivo = ev.estado === "activo" && fechaFin >= ahora;

        return `
            <div class="evento-card" data-id="${ev.id}" style="background: var(--bg-elevated); border: 1px solid var(--border-default); border-radius: var(--radius-lg); padding: var(--space-5); margin-bottom: var(--space-4);">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-4); flex-wrap: wrap;">
                    <div style="flex: 1; min-width: 200px;">
                        <div style="display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-2);">
                            <h4 style="margin: 0; font-size: var(--text-lg); color: var(--text-primary);">${escHtml(ev.titulo)}</h4>
                            ${badgeEstadoEvento(ev.estado, estaActivo)}
                        </div>
                        <p style="margin: 0 0 var(--space-3); color: var(--text-secondary); font-size: var(--text-sm);">${escHtml(ev.descripcion || "Sin descripcion")}</p>
                        <div style="display: flex; gap: var(--space-4); flex-wrap: wrap; font-size: var(--text-sm); color: var(--text-tertiary);">
                            <span title="Fecha inicio"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px;vertical-align:middle;margin-right:4px;"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>${formatFechaCorta(fechaInicio)}</span>
                            <span title="Fecha fin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px;vertical-align:middle;margin-right:4px;"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>${formatFechaCorta(fechaFin)}</span>
                            <span title="Participantes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px;vertical-align:middle;margin-right:4px;"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>${ev.total_participantes || 0}${ev.max_participantes ? '/' + ev.max_participantes : ''}</span>
                        </div>
                    </div>
                    <div style="display: flex; flex-direction: column; align-items: flex-end; gap: var(--space-3);">
                        <div style="display: flex; align-items: center; gap: var(--space-3);">
                            <div style="text-align: center; padding: var(--space-2) var(--space-3); background: var(--color-primary-subtle); border-radius: var(--radius-md);">
                                <div style="font-size: var(--text-lg); font-weight: 700; color: var(--color-primary);">${ev.monedas_recompensa}</div>
                                <div style="font-size: var(--text-xs); color: var(--text-tertiary);">monedas</div>
                            </div>
                            <div style="text-align: center; padding: var(--space-2) var(--space-3); background: rgba(52, 211, 153, 0.1); border-radius: var(--radius-md);">
                                <div style="font-size: var(--text-lg); font-weight: 700; color: #10b981;">${ev.puntos_recompensa}</div>
                                <div style="font-size: var(--text-xs); color: var(--text-tertiary);">puntos</div>
                            </div>
                        </div>
                        ${ev.pendientes_revision > 0 ? `<span style="background: var(--color-warning); color: white; padding: 2px 10px; border-radius: 20px; font-size: var(--text-xs); font-weight: 600;">${ev.pendientes_revision} pendientes</span>` : ''}
                    </div>
                </div>
                ${ev.archivo_url ? `
                    <div style="margin-top: var(--space-3); padding: var(--space-2) var(--space-3); background: var(--color-primary-subtle); border-radius: var(--radius-md); display:flex; align-items:center; gap:8px; font-size: var(--text-sm);">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                            <polyline points="14 2 14 8 20 8"/>
                        </svg>
                        <a href="${escHtml(ev.archivo_url)}" target="_blank" rel="noopener" style="color: var(--color-primary); text-decoration: none;">
                            ${escHtml(ev.archivo_url.split('/').pop())}
                        </a>
                    </div>
                ` : ''}
                <div style="display: flex; justify-content: flex-end; gap: var(--space-2); margin-top: var(--space-4); padding-top: var(--space-3); border-top: 1px solid var(--border-subtle);">
                    ${ev.pendientes_revision > 0 ? `<button class="btn btn-warning btn-sm" onclick="verParticipantes(${ev.id})">Revisar Participantes</button>` : ''}
                    <button class="btn btn-ghost btn-sm" onclick="verParticipantes(${ev.id})">Ver Participantes</button>
                    <button class="btn btn-ghost btn-sm" onclick="editarEvento(${ev.id})">Editar</button>
                    ${ev.estado === 'activo' ? `<button class="btn btn-ghost btn-sm" onclick="finalizarEvento(${ev.id})">Finalizar</button>` : ''}
                    <button class="btn btn-danger btn-sm" onclick="eliminarEvento(${ev.id})">Eliminar</button>
                </div>
            </div>
        `;
    }).join("");
}

function badgeEstadoEvento(estado, estaActivo) {
    if (estado === "activo" && estaActivo) {
        return `<span style="background: rgba(16, 185, 129, 0.1); color: #10b981; padding: 2px 10px; border-radius: 20px; font-size: var(--text-xs); font-weight: 600;">Activo</span>`;
    }
    if (estado === "activo" && !estaActivo) {
        return `<span style="background: rgba(245, 158, 11, 0.1); color: #f59e0b; padding: 2px 10px; border-radius: 20px; font-size: var(--text-xs); font-weight: 600;">Vencido</span>`;
    }
    if (estado === "finalizado") {
        return `<span style="background: rgba(107, 114, 128, 0.1); color: #6b7280; padding: 2px 10px; border-radius: 20px; font-size: var(--text-xs); font-weight: 600;">Finalizado</span>`;
    }
    return `<span style="background: rgba(239, 68, 68, 0.1); color: #ef4444; padding: 2px 10px; border-radius: 20px; font-size: var(--text-xs); font-weight: 600;">Cancelado</span>`;
}

function formatFechaCorta(fecha) {
    return fecha.toLocaleDateString("es-CO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

async function guardarEvento(e) {
    e.preventDefault();

    const id = document.getElementById("eventoId").value;
    const titulo = document.getElementById("eventoTitulo").value.trim();
    const descripcion = document.getElementById("eventoDescripcion").value.trim();
    const monedas_recompensa = parseInt(document.getElementById("eventoMonedas").value) || 10;
    const puntos_recompensa = parseInt(document.getElementById("eventoPuntos").value) || 5;
    const fecha_inicio = document.getElementById("eventoFechaInicio").value;
    const fecha_fin = document.getElementById("eventoFechaFin").value;
    const max_participantes = document.getElementById("eventoMaxPart").value ? parseInt(document.getElementById("eventoMaxPart").value) : null;

    if (!titulo || !fecha_inicio || !fecha_fin) {
        mostrarAlertaEvento("Completa todos los campos requeridos", "error");
        return;
    }

    if (new Date(fecha_fin) <= new Date(fecha_inicio)) {
        mostrarAlertaEvento("La fecha de fin debe ser posterior a la fecha de inicio", "error");
        return;
    }

    // Subir archivo del evento (si el profesor seleccionó uno) antes de crear/editar
    let archivo_url; // undefined => no se modifica en edición
    const inputArchivo = document.getElementById("eventoArchivo");
    if (inputArchivo && inputArchivo.files && inputArchivo.files.length > 0) {
        try {
            const fd = new FormData();
            fd.append("archivo", inputArchivo.files[0]);
            const upResp = await fetch("/api/eventos/upload-archivo", {
                method: "POST",
                headers: { "Authorization": "Bearer " + token },
                body: fd
            });
            const upData = await upResp.json();
            if (!upData.ok) {
                mostrarAlertaEvento("Error subiendo archivo: " + (upData.error || ""), "error");
                return;
            }
            archivo_url = upData.archivo_url;
        } catch (err) {
            mostrarAlertaEvento("No se pudo subir el archivo del evento", "error");
            return;
        }
    } else if (id && document.getElementById("eventoArchivoQuitar")?.value === "1") {
        archivo_url = null;
    }

    try {
        const url = id ? `/api/eventos/${id}` : "/api/eventos/crear";
        const method = id ? "PUT" : "POST";

        const body = { titulo, descripcion, monedas_recompensa, puntos_recompensa, fecha_inicio, fecha_fin, max_participantes };
        if (archivo_url !== undefined) body.archivo_url = archivo_url;

        const resp = await fetch(url, {
            method,
            headers: authHeaders(),
            body: JSON.stringify(body)
        });
        const data = await resp.json();

        if (data.ok) {
            mostrarAlertaEvento(id ? "Evento actualizado" : "Evento creado exitosamente", "success");
            limpiarFormEvento();
            await cargarEventos();

            if (typeof PanelAnimations !== "undefined" && !id) {
                PanelAnimations.confetti({ count: 30, duration: 2000 });
            }
        } else {
            mostrarAlertaEvento(data.error || "Error al guardar", "error");
        }
    } catch (err) {
        mostrarAlertaEvento("Error de conexion", "error");
    }
}

function limpiarFormEvento() {
    document.getElementById("eventoId").value = "";
    document.getElementById("eventoTitulo").value = "";
    document.getElementById("eventoDescripcion").value = "";
    document.getElementById("eventoMonedas").value = "10";
    document.getElementById("eventoPuntos").value = "5";
    document.getElementById("eventoFechaInicio").value = "";
    document.getElementById("eventoFechaFin").value = "";
    document.getElementById("eventoMaxPart").value = "";
    const inpArch = document.getElementById("eventoArchivo");
    if (inpArch) inpArch.value = "";
    const actualBox = document.getElementById("eventoArchivoActual");
    if (actualBox) actualBox.style.display = "none";
    document.getElementById("tituloFormEvento").textContent = "Crear Nuevo Evento";
    document.getElementById("btnGuardarEvento").innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Crear Evento`;
    document.getElementById("btnCancelarEvento").style.display = "none";
}

function cancelarEdicionEvento() {
    limpiarFormEvento();
}

function editarEvento(id) {
    const ev = eventosCache.find(e => e.id === id);
    if (!ev) return;

    document.getElementById("eventoId").value = ev.id;
    document.getElementById("eventoTitulo").value = ev.titulo;
    document.getElementById("eventoDescripcion").value = ev.descripcion || "";
    document.getElementById("eventoMonedas").value = ev.monedas_recompensa;
    document.getElementById("eventoPuntos").value = ev.puntos_recompensa;
    document.getElementById("eventoFechaInicio").value = ev.fecha_inicio.slice(0, 16);
    document.getElementById("eventoFechaFin").value = ev.fecha_fin.slice(0, 16);
    document.getElementById("eventoMaxPart").value = ev.max_participantes || "";

    // Mostrar archivo actual si existe
    const inpArch = document.getElementById("eventoArchivo");
    if (inpArch) inpArch.value = "";
    const actualBox = document.getElementById("eventoArchivoActual");
    const actualLink = document.getElementById("eventoArchivoLink");
    if (actualBox && actualLink) {
        if (ev.archivo_url) {
            actualLink.href = ev.archivo_url;
            actualLink.textContent = ev.archivo_url.split("/").pop();
            actualBox.style.display = "block";
        } else {
            actualBox.style.display = "none";
        }
    }

    document.getElementById("tituloFormEvento").textContent = "Editar Evento";
    document.getElementById("btnGuardarEvento").innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg> Guardar Cambios`;
    document.getElementById("btnCancelarEvento").style.display = "";

    document.getElementById("sec-eventos")?.scrollTo({ top: 0, behavior: "smooth" });
}

async function finalizarEvento(id) {
    if (!confirm("Finalizar este evento? Los estudiantes ya no podran participar.")) return;

    try {
        const resp = await fetch(`/api/eventos/${id}`, {
            method: "PUT",
            headers: authHeaders(),
            body: JSON.stringify({ estado: "finalizado" })
        });
        const data = await resp.json();

        if (data.ok) {
            mostrarAlertaEvento("Evento finalizado", "success");
            await cargarEventos();
        } else {
            mostrarAlertaEvento(data.error || "Error", "error");
        }
    } catch (err) {
        mostrarAlertaEvento("Error de conexion", "error");
    }
}

async function eliminarEvento(id) {
    if (!confirm("Eliminar este evento? Esta accion no se puede deshacer.")) return;

    try {
        const resp = await fetch(`/api/eventos/${id}`, {
            method: "DELETE",
            headers: authHeaders()
        });
        const data = await resp.json();

        if (data.ok) {
            mostrarAlertaEvento("Evento eliminado", "success");
            await cargarEventos();
        } else {
            mostrarAlertaEvento(data.error || "Error", "error");
        }
    } catch (err) {
        mostrarAlertaEvento("Error de conexion", "error");
    }
}

async function verParticipantes(eventoId) {
    const modal = document.getElementById("modalEventoParticipante");
    const body = document.getElementById("modalEventoParticipanteBody");
    if (!modal || !body) return;

    body.innerHTML = `<div class="empty-state"><p>Cargando participantes...</p></div>`;
    modal.classList.add("open");

    try {
        const resp = await fetch(`/api/eventos/${eventoId}`, { headers: authHeaders() });
        const data = await resp.json();

        if (!data.ok) throw new Error(data.error);

        const evento = data.evento;
        const participantes = data.participantes;

        document.getElementById("modalEventoParticipanteTitulo").textContent = `Participantes - ${evento.titulo}`;

        if (!participantes.length) {
            body.innerHTML = `<div class="empty-state"><p>Aun no hay participantes en este evento.</p></div>`;
            document.querySelector(".modal-footer").style.display = "none";
            return;
        }

        document.querySelector(".modal-footer").style.display = "none";

        body.innerHTML = `
            <div style="max-height: 400px; overflow-y: auto;">
                ${participantes.map(p => `
                    <div class="participante-item" data-id="${p.id}" style="display: flex; align-items: center; justify-content: space-between; padding: var(--space-3); border-bottom: 1px solid var(--border-subtle);">
                        <div style="display: flex; align-items: center; gap: var(--space-3);">
                            <div style="width: 40px; height: 40px; border-radius: 50%; background: var(--color-primary-subtle); display: flex; align-items: center; justify-content: center; font-weight: 600; color: var(--color-tierra);">
                                ${(p.nombre || "E")[0].toUpperCase()}
                            </div>
                            <div>
                                <div style="font-weight: 500;">${escHtml(p.nombre + " " + (p.apellido || ""))}</div>
                                <div style="font-size: var(--text-sm); color: var(--text-tertiary);">${escHtml(p.colegio || "Sin colegio")}</div>
                            </div>
                        </div>
                        <div style="display: flex; align-items: center; gap: var(--space-3);">
                            ${badgeEstadoParticipante(p.estado)}
                            ${p.estado === "completado" ? `
                                <button class="btn btn-success btn-sm" onclick="revisarParticipanteIndividual(${p.id}, ${evento.monedas_recompensa}, ${evento.puntos_recompensa}, '${escHtml(evento.titulo)}', 'aceptado')">Aceptar</button>
                                <button class="btn btn-danger btn-sm" onclick="revisarParticipanteIndividual(${p.id}, 0, 0, '${escHtml(evento.titulo)}', 'rechazado')">Rechazar</button>
                            ` : ''}
                            ${p.estado === "aceptado" ? `<span style="color: var(--color-primary); font-weight: 600;">+${p.monedas_otorgadas} mon</span>` : ''}
                        </div>
                    </div>
                `).join("")}
            </div>
        `;
    } catch (err) {
        body.innerHTML = `<div class="empty-state"><p>Error: ${escHtml(err.message)}</p></div>`;
    }
}

function badgeEstadoParticipante(estado) {
    const estilos = {
        inscrito: "background: rgba(59, 130, 246, 0.1); color: #3b82f6;",
        completado: "background: rgba(245, 158, 11, 0.1); color: #f59e0b;",
        aceptado: "background: rgba(16, 185, 129, 0.1); color: #10b981;",
        rechazado: "background: rgba(239, 68, 68, 0.1); color: #ef4444;"
    };
    const textos = { inscrito: "Inscrito", completado: "Pendiente", aceptado: "Aceptado", rechazado: "Rechazado" };
    return `<span style="${estilos[estado] || ''} padding: 2px 10px; border-radius: 20px; font-size: var(--text-xs); font-weight: 600;">${textos[estado] || estado}</span>`;
}

async function revisarParticipanteIndividual(participacionId, monedas, puntos, eventoTitulo, estado) {
    const accion = estado === "aceptado" ? "aceptar y otorgar recompensa" : "rechazar";
    if (!confirm(`Deseas ${accion} a este participante?`)) return;

    try {
        const resp = await fetch(`/api/eventos/revisar/${participacionId}`, {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ estado, comentario: "" })
        });
        const data = await resp.json();

        if (data.ok) {
            mostrarAlertaEvento(data.mensaje, "success");
            cerrarModalEventoParticipante();
            await cargarEventos();
        } else {
            mostrarAlertaEvento(data.error || "Error", "error");
        }
    } catch (err) {
        mostrarAlertaEvento("Error de conexion", "error");
    }
}

function cerrarModalEventoParticipante() {
    const modal = document.getElementById("modalEventoParticipante");
    if (modal) modal.classList.remove("open");
    participacionSeleccionada = null;
}

window.cerrarModalEventoParticipante = cerrarModalEventoParticipante;

function mostrarAlertaEvento(mensaje, tipo = "error") {
    const el = document.getElementById("alertaEvento");
    if (!el) return;
    el.className = `alert alert-${tipo}`;
    el.textContent = mensaje;
    el.style.display = "";
    setTimeout(() => el.style.display = "none", 4000);
}

// Exponer funciones globalmente
window.editarEvento = editarEvento;
window.finalizarEvento = finalizarEvento;
window.eliminarEvento = eliminarEvento;
window.verParticipantes = verParticipantes;
window.revisarParticipanteIndividual = revisarParticipanteIndividual;