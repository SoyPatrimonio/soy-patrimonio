// js/estudiante.js — Panel del estudiante v2.0

// Proteger página usando Auth module
if (typeof Auth !== "undefined" && !Auth.protegerPagina("estudiante")) {
 throw new Error("Sesión no válida");
}

const sesion = typeof Auth !== "undefined" ? Auth.getSession("estudiante") : null;
const usuario = sesion?.usuario || JSON.parse(
 localStorage.getItem("usuario_estudiante") ||
 localStorage.getItem("usuario") ||
 "null"
);
const token = sesion?.token || localStorage.getItem("token_estudiante") || localStorage.getItem("token") || "";

if (!usuario || usuario.rol !== "estudiante") {
 window.location.href = "/login.html";
 throw new Error("Sesión no válida");
}

function authHeaders(extra = {}) {
 return { "Content-Type": "application/json", "Authorization": "Bearer " + token, ...extra };
}

let archivoSeleccionadoGlobal = null;

// ── INICIAR ───────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
 initUI();
 initNavigation();
 initFileUpload();
 initMobileMenu();
 cargarMisTrabajos();
 cargarVisitantes();
 cargarEstadisticas();
 cargarNotificaciones();
 cargarMisProyectosGrid();
 initGamificacion();
 initRankingTabs();
 cargarForos();
 initEventosEstudiante();
 verificarNotificacionesRecompensa();

 setInterval(cargarNotificaciones, 30000);
});

// ── GAMIFICACIÓN ──────────────────────────────────────────────
function initGamificacion() {
 // Cargar valores desde cache inmediatamente para evitar parpadeo
 const cached = localStorage.getItem("gamificacion_cache_" + usuario.id);
 if (cached) {
   try {
     const data = JSON.parse(cached);
     const headerMonedas = document.getElementById("headerMonedasCount");
     const gamMonedas = document.getElementById("gam-monedas");
     const gamPuntos = document.getElementById("gam-puntos");
     if (headerMonedas && data.monedas_total) headerMonedas.textContent = data.monedas_total;
     if (gamMonedas && data.monedas_total) gamMonedas.textContent = data.monedas_total;
     if (gamPuntos && data.puntos_total) gamPuntos.textContent = data.puntos_total;
   } catch(e) {}
 }

 if (typeof Gamificacion !== "undefined" && usuario) {
   Gamificacion.init(usuario, token);

   // Actualizar datos de gamificación en la UI cuando el perfil esté listo
   setTimeout(() => {
     actualizarUIGamificacion();
   }, 500);
 }

 // Verificar si hay bonus de login pendiente (se guarda en login.js)
 verificarBonusLogin();
}

function verificarBonusLogin() {
 const bonusData = localStorage.getItem("pendiente_bonus_login");
 if (bonusData) {
   try {
     const bonus = JSON.parse(bonusData);
     localStorage.removeItem("pendiente_bonus_login");

     if (bonus.monedas > 0) {
       // Animacion de bienvenida WOW
       setTimeout(() => {
         if (typeof PanelAnimations !== "undefined") {
           PanelAnimations.achievement('🎁', '¡Bienvenido de vuelta!', 'Recibiste tu bonus de entrada diaria');
           PanelAnimations.confetti({ count: 40, duration: 2500 });
         }
       }, 800);

       // Animacion de monedas
       if (typeof CoinAnimation !== "undefined") {
         setTimeout(() => {
           CoinAnimation.show(bonus.monedas, "Bonus de entrada diaria", bonus.monedas_total);
           actualizarMonedasUI(bonus.monedas_total);
         }, 1500);
       }

       // Verificar si subio de nivel
       if (bonus.subio_nivel && typeof PanelAnimations !== "undefined") {
         setTimeout(() => PanelAnimations.levelUp(bonus.nivel_nuevo), 4500);
       }
     }
   } catch (e) {
     localStorage.removeItem("pendiente_bonus_login");
   }
 }
}

function actualizarMonedasUI(total) {
 const headerMonedas = document.getElementById("headerMonedasCount");
 const headerCoins = document.getElementById("headerCoins");
 const gamMonedas = document.getElementById("gam-monedas");
 const shopMonedas = document.getElementById("shop-monedas");
 const rewardsMonedas = document.getElementById("rewards-monedas");

 // Guardar en cache para persistir entre cambios de menú
 try {
   const cached = localStorage.getItem("gamificacion_cache_" + usuario.id);
   const data = cached ? JSON.parse(cached) : {};
   data.monedas_total = total;
   localStorage.setItem("gamificacion_cache_" + usuario.id, JSON.stringify(data));
 } catch(e) {}

 // Animar el contador del header
 if (headerMonedas) {
   const currentValue = parseInt(headerMonedas.textContent) || 0;
   if (total !== currentValue && typeof CoinAnimation !== "undefined") {
     CoinAnimation.updateHeader(total - currentValue, total);
   } else {
     headerMonedas.textContent = total;
   }
 }

 // Actualizar otros elementos
 if (gamMonedas) gamMonedas.textContent = total;
 if (shopMonedas) shopMonedas.textContent = total;
 if (rewardsMonedas) rewardsMonedas.textContent = total;
}

function actualizarUIGamificacion() {
 const perfil = Gamificacion.getPerfil();
 if (!perfil) {
   // Si no hay perfil, intentar cargar desde localStorage para no perder valores
   const cached = localStorage.getItem("gamificacion_cache_" + usuario.id);
   if (cached) {
     try {
       const data = JSON.parse(cached);
       const headerMonedas = document.getElementById("headerMonedasCount");
       const gamMonedas = document.getElementById("gam-monedas");
       if (headerMonedas && data.monedas_total) headerMonedas.textContent = data.monedas_total;
       if (gamMonedas && data.monedas_total) gamMonedas.textContent = data.monedas_total;
     } catch(e) {}
   }
   return;
 }

 // Guardar en cache para persistir entre cambios de menú
 localStorage.setItem("gamificacion_cache_" + usuario.id, JSON.stringify({
   monedas_total: perfil.monedas_total || 0,
   puntos_total: perfil.puntos_total || 0,
   racha_dias: perfil.racha_dias || 0,
   nivel: perfil.nivel || 1
 }));

 // Actualizar barra de gamificacion (gam-puntos, gam-monedas, gam-racha)
 const gamPuntos = document.getElementById("gam-puntos");
 const gamMonedas = document.getElementById("gam-monedas");
 const gamRacha = document.getElementById("gam-racha");
 if (gamPuntos) animateNumber("gam-puntos", perfil.puntos_total || 0);
 if (gamMonedas) animateNumber("gam-monedas", perfil.monedas_total || 0);
 if (gamRacha) gamRacha.textContent = perfil.racha_dias || 0;

 // Actualizar monedas en header y tienda
 const headerMonedas = document.getElementById("headerMonedasCount");
 const shopMonedas = document.getElementById("shop-monedas");
 if (headerMonedas) animateNumber("headerMonedasCount", perfil.monedas_total || 0);
 if (shopMonedas) shopMonedas.textContent = perfil.monedas_total || 0;

 // Actualizar puntos/monedas en recompensas
 const rewardsPuntos = document.getElementById("rewards-puntos");
 const rewardsMonedas = document.getElementById("rewards-monedas");
 if (rewardsPuntos) rewardsPuntos.textContent = perfil.puntos_total || 0;
 if (rewardsMonedas) rewardsMonedas.textContent = perfil.monedas_total || 0;

 // Actualizar tarjeta de perfil
 const gamNombre = document.getElementById("gam-nombre");
 const gamTitulo = document.getElementById("gam-titulo");
 const gamColegio = document.getElementById("gam-colegio");
 const gamAvatar = document.getElementById("gam-avatar");
 const gamLevelBadge = document.getElementById("gam-level-badge");

 if (gamNombre) gamNombre.textContent = `${perfil.nombre || ""} ${perfil.apellido || ""}`.trim();
 if (gamTitulo) gamTitulo.textContent = perfil.nivel_nombre || "Aprendiz";
 if (gamColegio) gamColegio.textContent = perfil.colegio || "";
 if (gamLevelBadge) gamLevelBadge.textContent = perfil.nivel || 1;

 // Actualizar avatar con imagen si existe
 if (gamAvatar) {
   if (perfil.avatar_url) {
     gamAvatar.innerHTML = `<img src="${urlSegura(perfil.avatar_url)}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;" onerror="this.parentElement.textContent='${escapeHtml((perfil.nombre || 'E').charAt(0).toUpperCase())}'">`;
     gamAvatar.style.background = "transparent";
   } else {
     gamAvatar.textContent = (perfil.nombre || "E").charAt(0).toUpperCase();
   }
 }

 // Actualizar avatar en sidebar
 actualizarAvatarUI(perfil);

 // Actualizar avatar en sección de perfil
 actualizarAvatarPerfil(perfil);

 // Actualizar stats en tarjeta
 const statPuntos = document.getElementById("gam-stat-puntos");
 const statMonedas = document.getElementById("gam-stat-monedas");
 const statRacha = document.getElementById("gam-stat-racha");
 const statTrabajos = document.getElementById("gam-stat-trabajos");

 if (statPuntos) statPuntos.textContent = perfil.puntos_total || 0;
 if (statMonedas) statMonedas.textContent = perfil.monedas_total || 0;
 if (statRacha) statRacha.textContent = perfil.racha_dias || 0;
 if (statTrabajos) statTrabajos.textContent = perfil.trabajos_aceptados || 0;

 // Actualizar barra de progreso
 const progressNivel = document.getElementById("gam-progress-nivel");
 const progressXp = document.getElementById("gam-progress-xp");
 const progressFill = document.getElementById("gam-progress-fill");

 if (progressNivel) progressNivel.textContent = `Nivel ${perfil.nivel} - ${perfil.nivel_nombre}`;

 if (progressXp && perfil.puntos_siguiente_nivel) {
   progressXp.textContent = `${perfil.puntos_total || 0} / ${perfil.puntos_siguiente_nivel} XP`;
 }

 if (progressFill && perfil.puntos_siguiente_nivel) {
   const umbrales = [0, 0, 100, 300, 600, 1000, 1500, 2500, 5000];
   const puntosAnterior = umbrales[perfil.nivel - 1] || 0;
   const puntosNecesarios = perfil.puntos_siguiente_nivel - puntosAnterior;
   const puntosProg = (perfil.puntos_total || 0) - puntosAnterior;
   const porcentaje = Math.min(100, Math.max(0, (puntosProg / puntosNecesarios) * 100));
   progressFill.style.width = porcentaje + "%";
 }

 // Actualizar UI mejorada del panel v2
 if (typeof window.updateEnhancedStudentUI === 'function') {
   window.updateEnhancedStudentUI({
     nombre: perfil.nombre || usuario.nombre,
     puntos: perfil.puntos_total || 0,
     monedas: perfil.monedas_total || 0,
     racha: perfil.racha_dias || 0,
     nivel: perfil.nivel || 1,
     totalTrabajos: perfil.trabajos_aceptados || 0,
     notificacionesNoLeidas: 0
   });
 }
}

function initRankingTabs() {
 document.querySelectorAll(".ranking-tab").forEach(tab => {
   tab.addEventListener("click", () => {
     document.querySelectorAll(".ranking-tab").forEach(t => t.classList.remove("active"));
     tab.classList.add("active");

     const tipo = tab.dataset.ranking;
     if (tipo === "colegio" && usuario.colegio_id) {
       Gamificacion.cargarRanking(usuario.colegio_id);
     } else {
       Gamificacion.cargarRanking();
     }
   });
 });
}

// ── INICIALIZAR UI ────────────────────────────────────────────
function initUI() {
 const nombreCompleto = usuario.nombre + " " + (usuario.apellido || "");
 const inicial = usuario.nombre.charAt(0).toUpperCase();

 const nombreEl = document.getElementById("nombreUsuario");
 const avatarEl = document.getElementById("avatarLetra");
 if (nombreEl) nombreEl.textContent = nombreCompleto;
 if (avatarEl) avatarEl.textContent = inicial;

 // Cargar avatar desde localStorage inmediatamente
 cargarAvatarDesdeStorage();

 // Welcome banner
 const welcomeEl = document.getElementById("welcomeName");
 const schoolEl = document.getElementById("welcomeSchool");
 if (welcomeEl) welcomeEl.textContent = `Hola, ${usuario.nombre}`;
 if (schoolEl) schoolEl.textContent = usuario.colegio_nombre || "Estudiante de Sogamoso";

 // Perfil
 const perfilNombre = document.getElementById("perfilNombre");
 const perfilApellido = document.getElementById("perfilApellido");
 const perfilTelefono = document.getElementById("perfilTelefono");
 if (perfilNombre) perfilNombre.value = usuario.nombre;
 if (perfilApellido) perfilApellido.value = usuario.apellido || "";
 if (perfilTelefono) perfilTelefono.value = usuario.telefono || "";

 // Colegio en formulario
 const colegioTrabajo = document.getElementById("colegioTrabajo");
 if (colegioTrabajo) {
 colegioTrabajo.innerHTML = `<option value="${escapeHtml(usuario.colegio_id)}">${escapeHtml(usuario.colegio_nombre || "Mi Colegio")}</option>`;
 colegioTrabajo.value = usuario.colegio_id;
 }

 // Animacion de bienvenida WOW
 if (typeof PanelAnimations !== "undefined") {
   setTimeout(() => {
     PanelAnimations.confetti({ count: 25, duration: 2000, spread: 35 });
   }, 600);
 }

 // Inicializar UI mejorada con datos básicos del usuario
 if (typeof window.updateEnhancedStudentUI === 'function') {
   const cached = localStorage.getItem("gamificacion_cache_" + usuario.id);
   let cachedData = {};
   if (cached) {
     try { cachedData = JSON.parse(cached); } catch(e) {}
   }
   window.updateEnhancedStudentUI({
     nombre: usuario.nombre,
     puntos: cachedData.puntos_total || 0,
     monedas: cachedData.monedas_total || 0,
     racha: cachedData.racha_dias || 0,
     nivel: cachedData.nivel || 1,
     totalTrabajos: 0
   });
 }
}

// ── NAVEGACIÓN ────────────────────────────────────────────────
function initNavigation() {
 // Nav items con data-section
 document.querySelectorAll("[data-section]").forEach(item => {
 item.addEventListener("click", (e) => {
 if (item.tagName === "A" && item.href) return;
 e.preventDefault();
 const section = item.getAttribute("data-section");
 mostrarSeccion(section);
 });
 item.addEventListener("keydown", (e) => {
 if (e.key === "Enter" || e.key === " ") {
 e.preventDefault();
 const section = item.getAttribute("data-section");
 mostrarSeccion(section);
 }
 });
 });

 // Cerrar sesión
 const btnLogout = document.getElementById("btnCerrarSesion");
 if (btnLogout) btnLogout.addEventListener("click", cerrarSesion);

 // Guardar perfil
 const btnGuardar = document.getElementById("btnGuardarPerfil");
 if (btnGuardar) btnGuardar.addEventListener("click", guardarPerfil);

 // Cambiar contraseña
 const btnPass = document.getElementById("btnCambiarPassword");
 if (btnPass) btnPass.addEventListener("click", cambiarPassword);

 // Subir trabajo
 const btnSubir = document.getElementById("btnSubirTrabajo");
 if (btnSubir) btnSubir.addEventListener("click", subirTrabajo);

 // Marcar todas como leídas
 const btnMarcar = document.getElementById("btnMarcarLeidas");
 if (btnMarcar) btnMarcar.addEventListener("click", marcarTodasLeidas);
}

function mostrarSeccion(id) {
 const seccionActual = document.querySelector(".section.active");
 const seccionNueva = document.getElementById("sec-" + id);

 // Actualizar navegación
 document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
 const navItem = document.querySelector(`.nav-item[data-section="${id}"]`);
 if (navItem) navItem.classList.add("active");

 // Transición de página con AdvancedAnimations
 if (seccionActual && seccionNueva && seccionActual !== seccionNueva && typeof AdvancedAnimations !== "undefined") {
   AdvancedAnimations.pageTransition(seccionActual, seccionNueva, () => {
     // Re-inicializar tilt en badges de la nueva sección
     AdvancedAnimations.initBadgeTilt();
   });
 } else {
   document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
   if (seccionNueva) seccionNueva.classList.add("active");
 }

 const titles = {
 inicio: { title: "Mi Panel", subtitle: "Resumen de tu actividad" },
 subir: { title: "Subir Trabajo", subtitle: "Comparte tu investigacion" },
 trabajos: { title: "Mis Trabajos", subtitle: "Estado de tus proyectos" },
 visitantes: { title: "Comentarios", subtitle: "Feedback de visitantes" },
 notificaciones: { title: "Notificaciones", subtitle: "Actualizaciones recientes" },
 eventos: { title: "Eventos", subtitle: "Participa y gana recompensas" },
 ranking: { title: "Ranking", subtitle: "Posicion entre estudiantes" },
 tienda: { title: "Tienda", subtitle: "Personaliza tu perfil" },
 recompensas: { title: "Recompensas", subtitle: "Canjea tus puntos" },
 foros: { title: "Foros", subtitle: "Participa en discusiones" },
 perfil: { title: "Mi Perfil", subtitle: "Informacion personal" }
 };

 const titleEl = document.getElementById("pageTitle");
 const subtitleEl = document.getElementById("pageSubtitle");
 if (titleEl && titles[id]) titleEl.textContent = titles[id].title;
 if (subtitleEl && titles[id]) subtitleEl.textContent = titles[id].subtitle;

 closeMobileMenu();

 // Cargar datos especificos
 if (id === "trabajos") cargarMisTrabajos();
 if (id === "visitantes") cargarVisitantes();
 if (id === "notificaciones") cargarNotificaciones();
 if (id === "eventos") cargarEventosEstudiante();
 if (id === "foros") cargarForos();
 if (id === "ranking" && typeof Gamificacion !== "undefined") {
   Gamificacion.cargarPerfil().then(() => {
     actualizarUIGamificacion();
     Gamificacion.cargarRanking();
   });
 }
 if (id === "tienda" && typeof Gamificacion !== "undefined") {
   Gamificacion.cargarPerfil().then(() => {
     actualizarUIGamificacion();
     Gamificacion.cargarTienda();
   });
 }
 if (id === "recompensas" && typeof Gamificacion !== "undefined") {
   Gamificacion.cargarPerfil().then(() => {
     actualizarUIGamificacion();
     Gamificacion.cargarRecompensas();
     Gamificacion.cargarHistorial();
   });
 }
 if (id === "perfil" && typeof Gamificacion !== "undefined") {
   Gamificacion.cargarPerfil().then(() => {
     actualizarUIGamificacion();
     const perfil = Gamificacion.getPerfil();
     if (perfil) actualizarAvatarPerfil(perfil);
   });
 }
 if (id === "inicio" && typeof Gamificacion !== "undefined") {
   Gamificacion.cargarPerfil().then(() => actualizarUIGamificacion());
 }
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

// ── FILE UPLOAD ───────────────────────────────────────────────
function initFileUpload() {
 const zona = document.getElementById("zonaArchivo");
 const input = document.getElementById("archivoInput");
 const btnLimpiar = document.getElementById("btnLimpiarArchivo");

 if (zona && input) {
 zona.addEventListener("click", () => input.click());
 zona.addEventListener("dragover", (e) => {
 e.preventDefault();
 zona.classList.add("dragover");
 });
 zona.addEventListener("dragleave", () => zona.classList.remove("dragover"));
 zona.addEventListener("drop", (e) => {
 e.preventDefault();
 zona.classList.remove("dragover");
 if (e.dataTransfer.files.length) seleccionarArchivo(e.dataTransfer.files[0]);
 });
 input.addEventListener("change", (e) => {
 if (e.target.files.length) seleccionarArchivo(e.target.files[0]);
 });
 }

 if (btnLimpiar) btnLimpiar.addEventListener("click", limpiarArchivo);
}

function seleccionarArchivo(file) {
 if (!file) return;
 archivoSeleccionadoGlobal = file;

 const nombre = document.getElementById("archivoNombre");
 const tamano = document.getElementById("archivoTamano");
 const info = document.getElementById("archivoInfo");
 const zona = document.getElementById("zonaArchivo");

 if (nombre) nombre.textContent = file.name;
 if (tamano) tamano.textContent = formatBytes(file.size);
 if (info) info.classList.add("visible");
 if (zona) zona.style.display = "none";
}

function limpiarArchivo() {
 archivoSeleccionadoGlobal = null;
 const input = document.getElementById("archivoInput");
 const info = document.getElementById("archivoInfo");
 const zona = document.getElementById("zonaArchivo");

 if (input) input.value = "";
 if (info) info.classList.remove("visible");
 if (zona) zona.style.display = "block";
}

function formatBytes(bytes) {
 if (bytes < 1024) return bytes + " B";
 if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
 return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

// ── ESTADÍSTICAS ──────────────────────────────────────────────
async function cargarEstadisticas() {
 try {
 const res = await fetch("/api/mis-trabajos/" + usuario.id);
 const datos = await res.json();

 if (datos.ok && datos.trabajos) {
 const trabajos = datos.trabajos;
 const aceptados = trabajos.filter(t => t.estado === "aceptado" || t.estado === "Aceptado");
 const estrellas = aceptados.reduce((sum, t) => sum + (t.estrellas || 0), 0);

 animateNumber("stat-total", trabajos.length);
 animateNumber("stat-badges", aceptados.length);
 animateNumber("stat-estrellas", estrellas);
 }
 } catch (e) {
 console.error("Error cargando estadísticas:", e);
 }
}

function animateNumber(id, target) {
 const el = document.getElementById(id);
 if (!el) return;

 const currentValue = parseInt(el.textContent) || 0;

 // Usar PanelAnimations si está disponible
 if (typeof PanelAnimations !== "undefined" && PanelAnimations.animateCounter) {
   PanelAnimations.animateCounter(el, currentValue, target, 800);

   // Agregar efecto visual si el número aumentó
   if (target > currentValue) {
     el.classList.add('counter-animated', 'updated');
     setTimeout(() => el.classList.remove('updated'), 500);
   }
   return;
 }

 // Fallback
 const duration = 600;
 const start = performance.now();

 function update(now) {
 const elapsed = now - start;
 const progress = Math.min(elapsed / duration, 1);
 const eased = 1 - Math.pow(1 - progress, 3);
 el.textContent = Math.round(target * eased);
 if (progress < 1) requestAnimationFrame(update);
 }

 requestAnimationFrame(update);
}

// ── MIS PROYECTOS GRID ────────────────────────────────────────
async function cargarMisProyectosGrid() {
 const grid = document.getElementById("gridMisProyectos");
 if (!grid) return;

 try {
 const res = await fetch("/api/mis-trabajos/" + usuario.id);
 const datos = await res.json();

 if (!datos.ok || !datos.trabajos || datos.trabajos.length === 0) {
 grid.innerHTML = `
 <div class="empty-state">
 <div class="empty-state-icon">
 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
 <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
 <polyline points="14 2 14 8 20 8"/>
 </svg>
 </div>
 <h4 class="empty-state-title">Sin proyectos aún</h4>
 <p class="empty-state-description">Sube tu primer proyecto sobre el patrimonio de Sogamoso.</p>
 </div>
 `;
 return;
 }

 const proyectos = datos.trabajos.slice(0, 3);
 grid.innerHTML = proyectos.map(t => {
 const estadoClass = t.estado === "aceptado" ? "accepted" : t.estado === "rechazado" ? "rejected" : "pending";
 const estadoText = t.estado === "aceptado" ? "Aceptado" : t.estado === "rechazado" ? "Rechazado" : "Pendiente";
 const estrellas = t.estrellas || 0;

 return `
 <div class="project-card">
 <div class="project-card-image">
 <img src="${urlSegura(t.archivo_url) || '/imagenes/placeholder-proyecto.jpg'}" alt="${escapeHtml(t.titulo)}" loading="lazy" onerror="this.src='/imagenes/placeholder-proyecto.jpg'">
 </div>
 <div class="project-card-content">
 <span class="project-card-category">${escapeHtml(t.categoria || 'General')}</span>
 <h4 class="project-card-title">${escapeHtml(t.titulo)}</h4>
 </div>
 <div class="project-card-footer">
 <span class="project-status ${estadoClass}">${estadoText}</span>
 ${estrellas > 0 ? `
 <div class="project-stars">
 ${Array(5).fill(0).map((_, i) => `
 <svg viewBox="0 0 24 24" fill="${i < estrellas ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" class="${i >= estrellas ? 'empty' : ''}">
 <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
 </svg>
 `).join('')}
 </div>
 ` : ''}
 </div>
 </div>
 `;
 }).join("");
 } catch (e) {
 console.error("Error cargando proyectos:", e);
 }
}

// ── MIS TRABAJOS (TABLA) ──────────────────────────────────────
async function cargarMisTrabajos() {
 const tbody = document.getElementById("tablaTrabajos");
 if (!tbody) return;
 tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Cargando...</td></tr>';

 try {
 const res = await fetch("/api/mis-trabajos/" + usuario.id);
 const datos = await res.json();

 if (!datos.ok || datos.trabajos.length === 0) {
 tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No has subido trabajos aún</td></tr>';
 return;
 }

 tbody.innerHTML = datos.trabajos.map(t => {
 const estadoClass = t.estado === "aceptado" ? "accepted" : t.estado === "rechazado" ? "rejected" : "pending";
 const estadoText = t.estado === "aceptado" ? "Aceptado" : t.estado === "rechazado" ? "Rechazado" : "Pendiente";
 const estrellas = t.estrellas || 0;

 const estrellasHtml = estrellas > 0 ?
 `<span style="color:var(--color-primary);font-weight:600;">${estrellas}/5</span>` :
 '<span style="color:var(--text-muted);">—</span>';

 const comentario = t.comentario_prof ?
 `<span style="font-size:var(--text-xs);color:var(--text-secondary);">${escapeHtml(t.comentario_prof.substring(0, 50))}${t.comentario_prof.length > 50 ? '...' : ''}</span>` :
 '<span style="color:var(--text-muted);">—</span>';

 const fecha = new Date(t.creado_en).toLocaleDateString("es-CO", { day: "numeric", month: "short" });

 let acciones = '';
 if (t.estado === "aceptado") {
 acciones = `<a href="visor-proyecto.html?id=${t.id}" class="btn btn-ghost btn-sm" target="_blank">Ver</a>`;
 } else {
 acciones = `<button class="btn btn-ghost btn-sm" onclick="corregirTrabajo('${escapeAttr(t.titulo)}', '${escapeAttr(t.descripcion)}', '${escapeAttr(t.categoria)}')">Editar</button>`;
 }

 return `
 <tr>
 <td><strong>${escapeHtml(t.titulo)}</strong></td>
 <td>${escapeHtml(t.categoria || '—')}</td>
 <td><span class="badge ${estadoClass}">${estadoText}</span></td>
 <td>${estrellasHtml}</td>
 <td>${comentario}</td>
 <td>${fecha}</td>
 <td>${acciones}</td>
 </tr>
 `;
 }).join("");
 } catch (e) {
 tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Error al cargar</td></tr>';
 }
}

window.escapeAttr = function(str) {
 if (!str) return '';
 return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\n/g, '\\n').replace(/\r/g, '');
};

window.corregirTrabajo = function(titulo, descripcion, categoria) {
 mostrarSeccion('subir');
 descripcion = descripcion.replace(/\\n/g, '\n');

 const tituloInput = document.getElementById('tituloTrabajo');
 const descInput = document.getElementById('descripcionTrabajo');
 const catInput = document.getElementById('categoriaTrabajo');

 if (tituloInput) tituloInput.value = titulo + ' (Corrección)';
 if (descInput) descInput.value = descripcion;
 if (catInput && categoria) catInput.value = categoria;

 mostrarAlertaSubir("Modifica los datos y sube el archivo corregido.", "success");
 if (tituloInput) tituloInput.focus();
};

// ── COMENTARIOS VISITANTES ────────────────────────────────────
async function cargarVisitantes() {
 const tbody = document.getElementById("tablaVisitantes");
 if (!tbody) return;
 tbody.innerHTML = '<tr><td colspan="4" class="empty-state">Cargando...</td></tr>';

 try {
 const res = await fetch("/api/comentarios-visitantes?estudiante_id=" + usuario.id);
 const datos = await res.json();

 if (!datos.ok || datos.comentarios.length === 0) {
 tbody.innerHTML = '<tr><td colspan="4" class="empty-state">No hay comentarios aún</td></tr>';
 return;
 }

 tbody.innerHTML = datos.comentarios.map(c => {
 const match = (c.comentario || "").match(/^\[(.*?)\]\s*(.*)$/s);
 const tagId = match ? `[${match[1]}] ` : '';
 const comentarioLimpio = match ? match[2] : c.comentario;

 return `
 <tr>
 <td>
 <div style="display:flex;align-items:center;gap:var(--space-2);">
 <div style="width:32px;height:32px;border-radius:50%;background:${c.avatar_color || '#3B5998'};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:600;font-size:var(--text-xs);">
 ${c.nombre ? c.nombre.charAt(0).toUpperCase() : '?'}
 </div>
 <span>${escapeHtml(c.nombre)}</span>
 </div>
 </td>
 <td style="max-width:300px;">${escapeHtml(comentarioLimpio)}</td>
 <td style="font-size:var(--text-xs);">${tiempoRelativo(new Date(c.creado_en))}</td>
 <td>
 <button class="btn btn-ghost btn-sm btn-responder" data-trabajo-id="${c.trabajo_id}" data-nombre="${escapeHtml(c.nombre)}" data-tag="${tagId}">
 Responder
 </button>
 </td>
 </tr>
 `;
 }).join("");
 } catch (e) {
 tbody.innerHTML = '<tr><td colspan="4" class="empty-state">Error al cargar</td></tr>';
 }
}

async function responderComentario(trabajo_id, nombreVisitante, tagId = '') {
 const respuesta = prompt(`Responder a ${nombreVisitante}:`);
 if (!respuesta || !respuesta.trim()) return;

 try {
 const res = await fetch("/api/comentarios", {
 method: "POST",
 headers: authHeaders(),
 body: JSON.stringify({
 trabajo_id,
 nombre: usuario.nombre + " " + (usuario.apellido || "") + " (Autor)",
 comentario: tagId + respuesta.trim(),
 es_respuesta_estudiante: true,
 estudiante_id: usuario.id
 })
 });
 const datos = await res.json();
 if (datos.ok) {
   cargarVisitantes();

   // Animaciones WOW
   if (typeof PanelAnimations !== "undefined") {
     PanelAnimations.toast('¡Respuesta enviada!', 'success');
     PanelAnimations.confetti({ count: 25, duration: 2000 });
   }

   // Mostrar animacion de monedas si hay recompensa
   if (datos.recompensa && datos.recompensa.monedas > 0 && typeof CoinAnimation !== "undefined") {
     setTimeout(() => {
       CoinAnimation.show(datos.recompensa.monedas, "Respondiste a un visitante", datos.recompensa.monedas_total);
     }, 400);
     actualizarMonedasUI(datos.recompensa.monedas_total);

     if (datos.recompensa.subio_nivel && typeof PanelAnimations !== "undefined") {
       setTimeout(() => PanelAnimations.levelUp(datos.recompensa.nivel_nuevo), 3000);
     }
   }
 }
 } catch (e) {
 console.error("Error respondiendo:", e);
 }
}

// ── NOTIFICACIONES ────────────────────────────────────────────
// IDs de notificaciones para las que YA se mostró la lluvia de monedas.
// Se PERSISTE en localStorage (por usuario): la notificación del bono diario
// sigue "no leída" en la BD hasta que el estudiante la abra, así que sin esta
// persistencia la animación de monedas se repetía en cada recarga aunque las
// monedas no se vuelven a otorgar.
function keyMonedasAnimadas() {
 return "monedas_animadas_" + (usuario && usuario.id ? usuario.id : "anon");
}
function cargarIdsAnimados() {
 try {
   const raw = localStorage.getItem(keyMonedasAnimadas());
   const arr = raw ? JSON.parse(raw) : [];
   return new Set(arr.map(String));
 } catch (e) {
   return new Set();
 }
}
function guardarIdsAnimados() {
 try {
   // Conservar solo los últimos 200 IDs para no crecer sin límite
   const arr = Array.from(ultimasNotificacionesIds).slice(-200);
   localStorage.setItem(keyMonedasAnimadas(), JSON.stringify(arr));
 } catch (e) {}
}
let ultimasNotificacionesIds = cargarIdsAnimados();

async function cargarNotificaciones() {
 try {
 const res = await fetch("/api/notificaciones/" + usuario.id);
 const datos = await res.json();

 const badge = document.getElementById("badgeNotificaciones");
 if (badge) {
 const noLeidas = datos.ok ? datos.notificaciones.filter(n => !n.leida).length : 0;
 badge.textContent = noLeidas;
 badge.style.display = noLeidas > 0 ? "flex" : "none";
 }

 const lista = document.getElementById("listaNotificaciones");
 const ultimasLista = document.getElementById("ultimasNotificaciones");

 if (!datos.ok || datos.notificaciones.length === 0) {
 if (lista) lista.innerHTML = '<div class="empty-state"><p class="empty-state-description">No tienes notificaciones</p></div>';
 if (ultimasLista) ultimasLista.innerHTML = '<div class="empty-state"><p class="empty-state-description">No hay notificaciones recientes</p></div>';
 return;
 }

 // Verificar notificaciones nuevas de recompensa y mostrar lluvia de monedas
 let hayNuevas = false;
 datos.notificaciones.forEach(n => {
   const idStr = String(n.id);
   if (!ultimasNotificacionesIds.has(idStr)) {
     ultimasNotificacionesIds.add(idStr);
     hayNuevas = true;
     // Mostrar animacion para cualquier notificacion de recompensa no leída
     if (!n.leida && (n.tipo === "recompensa" || n.tipo === "evento_aceptado" || n.tipo === "trabajo_aceptado")) {
       mostrarLluviaMonedas(n);
       // Marcar como leída en el servidor para que no se repita la animación al recargar,
       // aunque el localStorage se haya borrado o cambiado de dispositivo.
       fetch("/api/notificaciones/leer", {
         method: "POST",
         headers: authHeaders(),
         body: JSON.stringify({ usuario_id: usuario.id, notificacion_id: n.id })
       }).catch(() => {});
     }
   }
 });
 // Persistir para que la animación no se repita al recargar la página
 if (hayNuevas) guardarIdsAnimados();

 const renderNotificaciones = (notifs) => `
 <div class="notification-list">
 ${notifs.map(n => {
 const iconClass = (n.tipo === "trabajo_aceptado" || n.tipo === "evento_aceptado" || n.tipo === "recompensa") ? "success" : (n.tipo === "trabajo_rechazado" || n.tipo === "evento_rechazado") ? "warning" : "info";
 const mensaje = n.mensaje || generarMensajeDesde(n.tipo);

 return `
 <div class="notification-item ${n.leida ? '' : 'unread'}" onclick="marcarLeida(${n.id})">
 <div class="notification-icon ${iconClass}">
 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
 <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
 </svg>
 </div>
 <div class="notification-content">
 <p class="notification-message">${escapeHtml(mensaje)}</p>
 <p class="notification-time">${tiempoRelativo(new Date(n.creado_en))}</p>
 </div>
 </div>
 `;
 }).join("")}
 </div>
 `;

 if (lista) lista.innerHTML = renderNotificaciones(datos.notificaciones);
 if (ultimasLista) ultimasLista.innerHTML = renderNotificaciones(datos.notificaciones.slice(0, 3));

 } catch (e) {
 console.error("Error cargando notificaciones:", e);
 }
}

function mostrarLluviaMonedas(notificacion) {
 try {
   const datos = typeof notificacion.datos === "string" ? JSON.parse(notificacion.datos) : notificacion.datos;
   if (!datos) return;

   const monedas = datos.monedas || 0;
   const puntos = datos.puntos || 0;

   if (monedas > 0 && typeof CoinAnimation !== "undefined") {
     const perfil = typeof Gamificacion !== "undefined" ? Gamificacion.getPerfil() : null;
     const totalMonedas = (perfil?.monedas_total || 0);

     setTimeout(() => {
       CoinAnimation.show(monedas, notificacion.titulo || "Recompensa recibida", totalMonedas + monedas);

       if (typeof PanelAnimations !== "undefined") {
         PanelAnimations.achievement('$', notificacion.titulo || "Recompensa", `+${monedas} monedas${puntos > 0 ? `, +${puntos} puntos` : ''}`);
       }

       if (typeof Gamificacion !== "undefined") {
         Gamificacion.cargarPerfil();
       }
     }, 300);
   }
 } catch (e) {
   console.error("Error mostrando lluvia de monedas:", e);
 }
}

window.marcarLeida = async function(notificacion_id) {
 try {
 await fetch("/api/notificaciones/leer", {
 method: "POST",
 headers: authHeaders(),
 body: JSON.stringify({ usuario_id: usuario.id, notificacion_id })
 });
 cargarNotificaciones();
 } catch (e) {}
};

async function marcarTodasLeidas() {
 try {
 await fetch("/api/notificaciones/leer", {
 method: "POST",
 headers: authHeaders(),
 body: JSON.stringify({ usuario_id: usuario.id })
 });
 cargarNotificaciones();
 } catch (e) {}
}

function tiempoRelativo(fecha) {
 const diff = Date.now() - fecha;
 const minutos = Math.floor(diff / 60000);
 const horas = Math.floor(diff / 3600000);
 const dias = Math.floor(diff / 86400000);

 if (minutos < 1) return "Ahora";
 if (minutos < 60) return `Hace ${minutos}m`;
 if (horas < 24) return `Hace ${horas}h`;
 if (dias < 7) return `Hace ${dias}d`;
 return fecha.toLocaleDateString("es-CO");
}

function generarMensajeDesde(tipo) {
 const mensajes = {
 "trabajo_aceptado": "¡Tu trabajo ha sido aceptado!",
 "trabajo_rechazado": "Tu trabajo necesita cambios.",
 "nueva_calificacion": "Nueva calificación recibida.",
 "comentario_nuevo": "Nuevo comentario en tu trabajo.",
 "insignia_otorgada": "¡Nueva insignia obtenida!"
 };
 return mensajes[tipo] || "Nueva notificación";
}

// ── SUBIR TRABAJO ─────────────────────────────────────────────
async function subirTrabajo() {
 const titulo = document.getElementById("tituloTrabajo")?.value.trim();
 const descripcion = document.getElementById("descripcionTrabajo")?.value.trim();
 const categoria = document.getElementById("categoriaTrabajo")?.value;
 const btnSubir = document.getElementById("btnSubirTrabajo");
 const progresoWrap = document.getElementById("progresoWrap");
 const progresoFill = document.getElementById("progresoFill");

 if (!titulo) {
 mostrarAlertaSubir("El título es obligatorio", "error");
 return;
 }
 if (!categoria) {
 mostrarAlertaSubir("Selecciona una categoría", "error");
 return;
 }

 if (btnSubir) {
 btnSubir.disabled = true;
 btnSubir.innerHTML = '<span>Enviando...</span>';
 }

 const formData = new FormData();
 formData.append("titulo", titulo);
 formData.append("descripcion", descripcion || "");
 formData.append("categoria", categoria);
 formData.append("estudiante_id", usuario.id);
 formData.append("colegio_id", usuario.colegio_id);
 if (archivoSeleccionadoGlobal) formData.append("archivo", archivoSeleccionadoGlobal);

 if (archivoSeleccionadoGlobal && progresoWrap) {
 progresoWrap.classList.add("visible");
 }

 try {
 const resultado = await new Promise((resolve, reject) => {
 const xhr = new XMLHttpRequest();
 xhr.open("POST", "/api/subir-trabajo");
 if (token) xhr.setRequestHeader("Authorization", "Bearer " + token);

 xhr.upload.onprogress = (e) => {
 if (e.lengthComputable && progresoFill) {
 progresoFill.style.width = Math.round((e.loaded / e.total) * 100) + "%";
 }
 };

 xhr.onload = () => {
 try { resolve(JSON.parse(xhr.responseText)); }
 catch (e) { reject(new Error("Error al parsear")); }
 };
 xhr.onerror = () => reject(new Error("Error de red"));
 xhr.send(formData);
 });

 if (resultado.ok) {
 mostrarAlertaSubir("Trabajo enviado. El profesor lo revisara pronto.", "success");
 document.getElementById("tituloTrabajo").value = "";
 document.getElementById("descripcionTrabajo").value = "";
 document.getElementById("categoriaTrabajo").value = "";
 limpiarArchivo();
 if (progresoWrap) progresoWrap.classList.remove("visible");
 cargarEstadisticas();
 cargarMisTrabajos();
 cargarMisProyectosGrid();

 // Mostrar animaciones WOW
 if (typeof PanelAnimations !== "undefined") {
   PanelAnimations.celebrate('medium');
   PanelAnimations.toast('¡Trabajo enviado con éxito!', 'success');
 }

 // Mostrar animacion de monedas si hay recompensa
 if (resultado.recompensa && resultado.recompensa.monedas > 0 && typeof CoinAnimation !== "undefined") {
   setTimeout(() => {
     CoinAnimation.show(resultado.recompensa.monedas, "Subiste un trabajo", resultado.recompensa.monedas_total);
   }, 500);
   actualizarMonedasUI(resultado.recompensa.monedas_total);

   // Verificar si subio de nivel
   if (resultado.recompensa.subio_nivel && typeof PanelAnimations !== "undefined") {
     setTimeout(() => {
       PanelAnimations.levelUp(resultado.recompensa.nivel_nuevo);
     }, 3500);
   }
 }
 } else {
 mostrarAlertaSubir(resultado.error || "Error al subir", "error");
 }
 } catch (e) {
 mostrarAlertaSubir("Error de conexión", "error");
 } finally {
 if (btnSubir) {
 btnSubir.disabled = false;
 btnSubir.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/><path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/></svg> Enviar trabajo`;
 }
 }
}

function mostrarAlertaSubir(msg, tipo) {
 const alerta = document.getElementById("alertaSubir");
 if (!alerta) return;
 alerta.textContent = msg;
 alerta.className = `alert ${tipo}`;
 setTimeout(() => { alerta.className = ""; alerta.textContent = ""; }, 4000);
}

// ── PERFIL ────────────────────────────────────────────────────
async function guardarPerfil() {
 const nombre = document.getElementById("perfilNombre")?.value.trim();
 const apellido = document.getElementById("perfilApellido")?.value.trim();
 const alerta = document.getElementById("alertaPerfil");

 if (!nombre || !apellido) {
 if (alerta) { alerta.textContent = "Nombre y apellido obligatorios"; alerta.className = "alert error"; }
 return;
 }

 try {
 const res = await fetch("/api/actualizar-perfil", {
 method: "POST",
 headers: authHeaders(),
 body: JSON.stringify({ usuarioId: usuario.id, nombre, apellido })
 });
 const datos = await res.json();

 if (datos.ok) {
 usuario.nombre = nombre;
 usuario.apellido = apellido;
 localStorage.setItem("usuario_estudiante", JSON.stringify(usuario));
 localStorage.setItem("usuario", JSON.stringify(usuario));

 document.getElementById("nombreUsuario").textContent = nombre + " " + apellido;
 document.getElementById("avatarLetra").textContent = nombre.charAt(0).toUpperCase();
 if (alerta) { alerta.textContent = "Perfil actualizado"; alerta.className = "alert success"; }
 } else {
 if (alerta) { alerta.textContent = datos.error; alerta.className = "alert error"; }
 }
 } catch (e) {
 if (alerta) { alerta.textContent = "Error de conexión"; alerta.className = "alert error"; }
 }

 setTimeout(() => { if (alerta) alerta.className = ""; }, 3000);
}

// ── CAMBIAR CONTRASEÑA ────────────────────────────────────────
async function cambiarPassword() {
 const actual = document.getElementById("passActual")?.value.trim();
 const nueva = document.getElementById("passNueva")?.value.trim();
 const confirm = document.getElementById("passConfirm")?.value.trim();
 const alerta = document.getElementById("alertaPassword");
 const btn = document.getElementById("btnCambiarPassword");

 const setMsg = (msg, tipo) => { if (alerta) { alerta.textContent = msg; alerta.className = "alert " + tipo; } };

 if (!actual || !nueva || !confirm) return setMsg("Todos los campos son obligatorios", "error");
 if (!/^\d{7,15}$/.test(nueva)) return setMsg("La nueva contraseña debe tener entre 7 y 15 dígitos", "error");
 if (nueva !== confirm) return setMsg("La confirmación no coincide", "error");
 if (actual === nueva) return setMsg("La nueva contraseña debe ser distinta a la actual", "error");

 if (btn) { btn.disabled = true; btn.textContent = "Actualizando..."; }
 try {
   const res = await fetch("/api/password/cambiar", {
     method: "POST",
     headers: authHeaders(),
     body: JSON.stringify({ usuario_id: usuario.id, password_actual: actual, nueva_password: nueva })
   });
   const datos = await res.json();
   if (datos.ok) {
     setMsg("Contraseña actualizada", "success");
     ["passActual","passNueva","passConfirm"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
   } else {
     setMsg(datos.error || "No se pudo actualizar", "error");
   }
 } catch (e) {
   setMsg("Error de conexión", "error");
 } finally {
   if (btn) { btn.disabled = false; btn.textContent = "Actualizar contraseña"; }
   setTimeout(() => { if (alerta) alerta.className = ""; }, 3500);
 }
}

// ── AVATAR UI ─────────────────────────────────────────────────
function actualizarAvatarUI(perfil) {
 const sidebarAvatar = document.getElementById("avatarLetra");
 if (sidebarAvatar) {
   if (perfil.avatar_url) {
     // Guardar en localStorage para persistencia
     localStorage.setItem("avatar_url_" + usuario.id, perfil.avatar_url);
     sidebarAvatar.innerHTML = `<img src="${urlSegura(perfil.avatar_url)}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;" onerror="this.parentElement.textContent='${escapeHtml((perfil.nombre || 'E').charAt(0).toUpperCase())}'">`;
     sidebarAvatar.style.background = "transparent";
   } else {
     sidebarAvatar.textContent = (perfil.nombre || "E").charAt(0).toUpperCase();
   }
 }
}

function cargarAvatarDesdeStorage() {
 const avatarUrl = localStorage.getItem("avatar_url_" + usuario.id);
 const sidebarAvatar = document.getElementById("avatarLetra");
 if (avatarUrl && sidebarAvatar) {
   const inicial = (usuario.nombre || "E").charAt(0).toUpperCase();
   sidebarAvatar.innerHTML = `<img src="${avatarUrl}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;" onerror="this.parentElement.textContent='${inicial}'">`;
   sidebarAvatar.style.background = "transparent";
 }
}

function actualizarAvatarPerfil(perfil) {
 const avatarImg = document.getElementById("perfilAvatarImg");
 const avatarInicial = document.getElementById("perfilAvatarInicial");
 const avatarPreview = document.getElementById("perfilAvatarPreview");

 if (avatarImg && avatarInicial) {
   if (perfil.avatar_url) {
     avatarImg.src = perfil.avatar_url;
     avatarImg.style.display = "block";
     avatarInicial.style.display = "none";
     if (avatarPreview) avatarPreview.style.background = "transparent";
   } else {
     avatarImg.style.display = "none";
     avatarInicial.textContent = (perfil.nombre || "E").charAt(0).toUpperCase();
     avatarInicial.style.display = "flex";
   }
 }
}

// ── CERRAR SESIÓN ─────────────────────────────────────────────
function cerrarSesion() {
 if (typeof Auth !== "undefined") {
 Auth.clearSession("estudiante");
 } else {
 localStorage.removeItem("usuario_estudiante");
 localStorage.removeItem("token_estudiante");
 localStorage.removeItem("refresh_estudiante");
 if (!localStorage.getItem("usuario_profesor")) {
 localStorage.removeItem("usuario");
 localStorage.removeItem("token");
 }
 }
 window.location.href = "/login.html";
}

// ── UTILIDADES ────────────────────────────────────────────────
function escapeHtml(text) {
 if (!text) return '';
 const div = document.createElement('div');
 div.textContent = text;
 return div.innerHTML;
}

// ── DELEGACIÓN DE EVENTOS ─────────────────────────────────────
document.addEventListener('click', function(e) {
 const btn = e.target.closest('.btn-responder');
 if (btn && btn.dataset.trabajoId) {
 responderComentario(parseInt(btn.dataset.trabajoId, 10), btn.dataset.nombre || 'Visitante', btn.dataset.tag || '');
 }
});

// ── FOROS ─────────────────────────────────────────────────────
let foroActualId = null;

async function cargarForos() {
 const container = document.getElementById("listaForos");
 if (!container) return;

 try {
   const res = await fetch("/api/foros");
   const data = await res.json();

   if (!data.ok || !data.foros || data.foros.length === 0) {
     container.innerHTML = `
       <div class="empty-state">
         <div class="empty-state-icon">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
             <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
           </svg>
         </div>
         <h4 class="empty-state-title">No hay foros disponibles</h4>
         <p class="empty-state-description">Cuando el profesor cree un foro, aparecera aqui.</p>
       </div>`;
     return;
   }

   container.innerHTML = data.foros.map(f => {
     const fecha = new Date(f.creado_en).toLocaleDateString("es-CO", {
       day: "numeric", month: "short", year: "numeric"
     });
     return `
       <div class="foro-card" onclick="abrirForo(${f.id}, '${escapeHtml(f.titulo)}', '${escapeHtml(f.descripcion || "")}')">
         <div class="foro-card-header">
           <div>
             <h4 class="foro-card-title">${escapeHtml(f.titulo)}</h4>
             <p class="foro-card-desc">${escapeHtml(f.descripcion || "Sin descripcion")}</p>
           </div>
           <span class="foro-badge">${f.total_publicaciones || 0} respuestas</span>
         </div>
         <div class="foro-card-meta">
           <span class="foro-card-meta-item">
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
               <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
               <line x1="16" y1="2" x2="16" y2="6"/>
               <line x1="8" y1="2" x2="8" y2="6"/>
               <line x1="3" y1="10" x2="21" y2="10"/>
             </svg>
             ${fecha}
           </span>
           <span class="foro-card-meta-item">
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
               <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
               <circle cx="12" cy="7" r="4"/>
             </svg>
             ${escapeHtml(f.autor || "Profesor")}
           </span>
         </div>
       </div>`;
   }).join("");
 } catch (err) {
   console.error("Error cargando foros:", err);
   container.innerHTML = `<div class="empty-state"><p class="empty-state-description">Error al cargar foros</p></div>`;
 }
}

async function abrirForo(foroId, titulo, descripcion) {
 foroActualId = foroId;
 const modal = document.getElementById("modalForo");
 document.getElementById("modalForoTitulo").textContent = titulo;
 document.getElementById("modalForoDescripcion").textContent = descripcion || "";
 document.getElementById("respuestaForo").value = "";
 modal.classList.add("open");

 await cargarPublicacionesForo(foroId);

 document.getElementById("btnEnviarRespuesta").onclick = () => enviarRespuestaForo(foroId);
}

function cerrarModalForo() {
 document.getElementById("modalForo").classList.remove("open");
 foroActualId = null;
}

async function cargarPublicacionesForo(foroId) {
 const container = document.getElementById("publicacionesForo");

 try {
   const res = await fetch(`/api/foros/${foroId}/publicaciones`);
   const data = await res.json();

   if (!data.ok || !data.publicaciones || data.publicaciones.length === 0) {
     container.innerHTML = `
       <div class="empty-state" style="padding: var(--space-4);">
         <p class="empty-state-description">Se el primero en responder a este foro.</p>
       </div>`;
     return;
   }

   container.innerHTML = data.publicaciones.map(p => renderPublicacion(p)).join("");
 } catch (err) {
   console.error("Error cargando publicaciones:", err);
   container.innerHTML = `<div class="empty-state"><p class="empty-state-description">Error al cargar publicaciones</p></div>`;
 }
}

function renderPublicacion(pub, esRespuesta = false) {
 const fechaObj = new Date(pub.creado_en);
 const fecha = fechaObj.toLocaleDateString("es-CO", {
   day: "numeric", month: "short", year: "numeric"
 });
 const hora = fechaObj.toLocaleTimeString("es-CO", {
   hour: "2-digit", minute: "2-digit"
 });
 const nombreAutor = pub.autor_nombre || pub.autor || "Anonimo";
 const inicial = nombreAutor.charAt(0).toUpperCase();
 const rolClass = pub.autor_rol === "profesor" ? "profesor" : "estudiante";
 const rolTexto = pub.autor_rol === "profesor" ? "Profesor" : "Estudiante";

 let avatarHtml = `<span>${inicial}</span>`;
 if (pub.avatar_url) {
   avatarHtml = `<img src="${urlSegura(pub.avatar_url)}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:50%;" onerror="this.parentElement.innerHTML='<span>${escapeHtml(inicial)}</span>'">`;
 }

 let respuestasHtml = "";
 if (pub.respuestas && pub.respuestas.length > 0) {
   respuestasHtml = pub.respuestas.map(r => renderPublicacion(r, true)).join("");
 }

 return `
   <div class="publicacion-item ${esRespuesta ? 'respuesta' : ''}">
     <div class="publicacion-header">
       <div class="publicacion-avatar">${avatarHtml}</div>
       <div class="publicacion-info">
         <span class="publicacion-autor">
           ${escapeHtml(nombreAutor)}
           <span class="publicacion-rol ${rolClass}">${rolTexto}</span>
         </span>
         <span class="publicacion-fecha">${fecha} a las ${hora}</span>
       </div>
     </div>
     <div class="publicacion-contenido">${escapeHtml(pub.contenido)}</div>
   </div>
   ${respuestasHtml}`;
}

async function enviarRespuestaForo(foroId) {
 const textarea = document.getElementById("respuestaForo");
 const contenido = textarea.value.trim();

 if (!contenido) {
   alert("Escribe una respuesta antes de enviar.");
   return;
 }

 const btn = document.getElementById("btnEnviarRespuesta");
 btn.disabled = true;
 btn.innerHTML = "Enviando...";

 try {
   const res = await fetch(`/api/foros/${foroId}/publicaciones`, {
     method: "POST",
     headers: authHeaders(),
     body: JSON.stringify({
       autor_id: usuario.id,
       contenido: contenido
     })
   });

   const data = await res.json();

   if (data.ok) {
     textarea.value = "";
     await cargarPublicacionesForo(foroId);
     await cargarForos();

     // Animaciones WOW
     if (typeof PanelAnimations !== "undefined") {
       PanelAnimations.toast('¡Publicación enviada!', 'success');
       PanelAnimations.confetti({ count: 30, duration: 2500 });
     }

     // Mostrar animacion de monedas si hay recompensa
     if (data.recompensa && data.recompensa.monedas > 0 && typeof CoinAnimation !== "undefined") {
       setTimeout(() => {
         CoinAnimation.show(data.recompensa.monedas, "Participaste en el foro", data.recompensa.monedas_total);
       }, 400);
       actualizarMonedasUI(data.recompensa.monedas_total);

       if (data.recompensa.subio_nivel && typeof PanelAnimations !== "undefined") {
         setTimeout(() => PanelAnimations.levelUp(data.recompensa.nivel_nuevo), 3000);
       }
     }
   } else {
     alert("Error: " + (data.error || "No se pudo enviar"));
   }
 } catch (err) {
   console.error("Error enviando respuesta:", err);
   alert("Error al enviar la respuesta");
 } finally {
   btn.disabled = false;
   btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg> Enviar respuesta`;
 }
}

// ══════════════════════════════════════════════════════════════════
// EVENTOS - Sistema de eventos para estudiantes
// ══════════════════════════════════════════════════════════════════

let eventosEstCache = [];
let misEventosCache = [];
let eventoSeleccionadoId = null;

function initEventosEstudiante() {
 document.getElementById("btnRefrescarEventos")?.addEventListener("click", cargarEventosEstudiante);
 document.getElementById("btnEnviarEvento")?.addEventListener("click", completarEvento);
}

async function cargarEventosEstudiante() {
 const container = document.getElementById("listaEventosEst");
 if (!container) return;
 container.innerHTML = `<div class="empty-state"><p class="empty-state-description">Cargando eventos...</p></div>`;

 try {
   const resp = await fetch("/api/eventos/disponibles/estudiante", { headers: authHeaders() });
   const data = await resp.json();

   if (!data.ok) throw new Error(data.error);

   eventosEstCache = data.eventos || [];
   renderizarEventosEstudiante();
   await cargarMisEventos();
 } catch (err) {
   container.innerHTML = `<div class="empty-state"><p class="empty-state-description">Error: ${escapeHtml(err.message)}</p></div>`;
 }
}

function renderizarEventosEstudiante() {
 const container = document.getElementById("listaEventosEst");
 if (!container) return;

 const disponibles = eventosEstCache.filter(e => !e.mi_estado || e.mi_estado === null);

 if (!disponibles.length) {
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
       <h4 class="empty-state-title">No hay eventos disponibles</h4>
       <p class="empty-state-description">Tu profesor creara eventos pronto. Sigue participando para ganar monedas.</p>
     </div>
   `;
   return;
 }

 container.innerHTML = disponibles.map(ev => {
   const fechaInicio = new Date(ev.fecha_inicio);
   const fechaFin = new Date(ev.fecha_fin);

   return `
     <div class="evento-card-est" style="background: var(--bg-elevated); border: 1px solid var(--border-default); border-radius: var(--radius-lg); padding: var(--space-4); margin-bottom: var(--space-3);">
       <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-3); flex-wrap: wrap;">
         <div style="flex: 1; min-width: 200px;">
           <h4 style="margin: 0 0 var(--space-2); font-size: var(--text-base); color: var(--text-primary);">${escapeHtml(ev.titulo)}</h4>
           <p style="margin: 0 0 var(--space-2); color: var(--text-secondary); font-size: var(--text-sm);">${escapeHtml(ev.descripcion || "Sin descripcion")}</p>
           <div style="font-size: var(--text-xs); color: var(--text-tertiary);">
             Prof. ${escapeHtml((ev.profesor_nombre || "") + " " + (ev.profesor_apellido || ""))} |
             ${fechaInicio.toLocaleDateString("es-CO", { day: "numeric", month: "short" })} - ${fechaFin.toLocaleDateString("es-CO", { day: "numeric", month: "short" })}
           </div>
           ${ev.archivo_url ? `
             <div style="margin-top: var(--space-2); font-size: var(--text-xs);">
               <a href="${escapeHtml(ev.archivo_url)}" target="_blank" rel="noopener" style="color: var(--color-primary); display:inline-flex; align-items:center; gap:4px;">
                 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                 ${escapeHtml(ev.archivo_url.split('/').pop())}
               </a>
             </div>
           ` : ''}
         </div>
         <div style="display: flex; flex-direction: column; align-items: flex-end; gap: var(--space-2);">
           <div style="display: flex; gap: var(--space-2);">
             <div style="text-align: center; padding: var(--space-1) var(--space-2); background: var(--color-primary-subtle); border-radius: var(--radius-sm);">
               <span style="font-weight: 700; color: var(--color-primary);">${ev.monedas_recompensa}</span>
               <span style="font-size: var(--text-xs); color: var(--text-tertiary);"> mon</span>
             </div>
             <div style="text-align: center; padding: var(--space-1) var(--space-2); background: rgba(52, 211, 153, 0.1); border-radius: var(--radius-sm);">
               <span style="font-weight: 700; color: #10b981;">${ev.puntos_recompensa}</span>
               <span style="font-size: var(--text-xs); color: var(--text-tertiary);"> pts</span>
             </div>
           </div>
           <button class="btn btn-primary btn-sm" onclick="inscribirseEvento(${ev.id})">Inscribirse</button>
         </div>
       </div>
     </div>
   `;
 }).join("");
}

async function cargarMisEventos() {
 const container = document.getElementById("misEventos");
 if (!container) return;

 try {
   const resp = await fetch("/api/eventos/mis-eventos/estudiante", { headers: authHeaders() });
   const data = await resp.json();

   if (!data.ok) throw new Error(data.error);

   misEventosCache = data.participaciones || [];
   renderizarMisEventos();
 } catch (err) {
   container.innerHTML = `<div class="empty-state"><p class="empty-state-description">Error: ${escapeHtml(err.message)}</p></div>`;
 }
}

function renderizarMisEventos() {
 const container = document.getElementById("misEventos");
 if (!container) return;

 if (!misEventosCache.length) {
   container.innerHTML = `<div class="empty-state"><p class="empty-state-description">No te has inscrito a ningun evento aun.</p></div>`;
   return;
 }

 container.innerHTML = misEventosCache.map(p => {
   const estadoStyles = {
     inscrito: "background: rgba(59, 130, 246, 0.1); color: #3b82f6;",
     completado: "background: rgba(245, 158, 11, 0.1); color: #f59e0b;",
     aceptado: "background: rgba(16, 185, 129, 0.1); color: #10b981;",
     rechazado: "background: rgba(239, 68, 68, 0.1); color: #ef4444;"
   };
   const estadoTextos = { inscrito: "Inscrito", completado: "Pendiente de revision", aceptado: "Completado", rechazado: "Rechazado" };

   return `
     <div style="display: flex; justify-content: space-between; align-items: center; padding: var(--space-3); border-bottom: 1px solid var(--border-subtle);">
       <div>
         <div style="font-weight: 500;">${escapeHtml(p.titulo)}</div>
         <div style="font-size: var(--text-sm); color: var(--text-tertiary);">Prof. ${escapeHtml((p.profesor_nombre || "") + " " + (p.profesor_apellido || ""))}</div>
       </div>
       <div style="display: flex; align-items: center; gap: var(--space-3);">
         <span style="${estadoStyles[p.estado] || ''} padding: 4px 12px; border-radius: 20px; font-size: var(--text-xs); font-weight: 600;">${estadoTextos[p.estado] || p.estado}</span>
         ${p.estado === "inscrito" ? `<button class="btn btn-success btn-sm" onclick="abrirModalCompletar(${p.evento_id}, '${escapeHtml(p.titulo)}', '${escapeHtml(p.descripcion || "")}', ${p.monedas_recompensa}, ${p.puntos_recompensa})">Completar</button>` : ''}
         ${p.estado === "aceptado" ? `<span style="color: var(--color-primary); font-weight: 600;">+${p.monedas_otorgadas} mon</span>` : ''}
       </div>
     </div>
   `;
 }).join("");
}

async function inscribirseEvento(eventoId) {
 try {
   const resp = await fetch(`/api/eventos/inscribirse/${eventoId}`, {
     method: "POST",
     headers: authHeaders()
   });
   const data = await resp.json();

   if (data.ok) {
     if (typeof PanelAnimations !== "undefined") {
       PanelAnimations.toast('Te has inscrito al evento', 'success');
     }
     await cargarEventosEstudiante();
   } else {
     alert("Error: " + (data.error || "No se pudo inscribir"));
   }
 } catch (err) {
   alert("Error de conexion");
 }
}

function abrirModalCompletar(eventoId, titulo, descripcion, monedas, puntos) {
 eventoSeleccionadoId = eventoId;
 document.getElementById("modalCompletarEventoTitulo").textContent = titulo;
 document.getElementById("modalCompletarEventoDesc").textContent = descripcion || "Completa este evento para ganar recompensas.";
 document.getElementById("modalEventoMonedas").textContent = monedas;
 document.getElementById("modalEventoPuntos").textContent = puntos;
 document.getElementById("comentarioEvento").value = "";
 document.getElementById("modalCompletarEvento").classList.add("open");
}

function cerrarModalCompletarEvento() {
 document.getElementById("modalCompletarEvento")?.classList.remove("open");
 eventoSeleccionadoId = null;
}
window.cerrarModalCompletarEvento = cerrarModalCompletarEvento;

async function completarEvento() {
 if (!eventoSeleccionadoId) return;

 const comentario = document.getElementById("comentarioEvento").value.trim();
 const btn = document.getElementById("btnEnviarEvento");

 btn.disabled = true;
 btn.innerHTML = "Enviando...";

 try {
   const resp = await fetch(`/api/eventos/completar/${eventoSeleccionadoId}`, {
     method: "POST",
     headers: authHeaders(),
     body: JSON.stringify({ comentario })
   });
   const data = await resp.json();

   if (data.ok) {
     cerrarModalCompletarEvento();
     if (typeof PanelAnimations !== "undefined") {
       PanelAnimations.toast('Evento marcado como completado', 'success');
       PanelAnimations.confetti({ count: 30, duration: 2000 });
     }
     await cargarEventosEstudiante();
   } else {
     alert("Error: " + (data.error || "No se pudo completar"));
   }
 } catch (err) {
   alert("Error de conexion");
 } finally {
   btn.disabled = false;
   btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="20 6 9 17 4 12"/></svg> Marcar como Completado`;
 }
}

// ══════════════════════════════════════════════════════════════════
// LLUVIA DE MONEDAS - Verificar notificaciones de recompensas
// ══════════════════════════════════════════════════════════════════

function verificarNotificacionesRecompensa() {
 const pendientes = localStorage.getItem("pendiente_recompensa_evento");
 if (pendientes) {
   try {
     const data = JSON.parse(pendientes);
     localStorage.removeItem("pendiente_recompensa_evento");

     if (data.monedas > 0 && typeof CoinAnimation !== "undefined") {
       setTimeout(() => {
         CoinAnimation.show(data.monedas, data.mensaje || "Evento completado", data.monedas_total);
         actualizarMonedasUI(data.monedas_total);
       }, 500);
     }
   } catch (e) {
     localStorage.removeItem("pendiente_recompensa_evento");
   }
 }
}

async function procesarNotificacionRecompensa(notificacion) {
 if (!notificacion) return;

 const tipo = notificacion.tipo;
 const datos = typeof notificacion.datos === "string" ? JSON.parse(notificacion.datos) : notificacion.datos;

 // Procesar cualquier tipo de notificacion de recompensa
 if ((tipo === "recompensa" || tipo === "evento_aceptado" || tipo === "trabajo_aceptado" || tipo === "foro_recompensa") && datos) {
   const monedas = datos.monedas || 0;
   const puntos = datos.puntos || 0;

   if (monedas > 0 && typeof CoinAnimation !== "undefined") {
     const totalMonedas = datos.monedas_total || monedas;

     CoinAnimation.show(monedas, notificacion.titulo || "Recompensa recibida", totalMonedas);
     actualizarMonedasUI(totalMonedas);

     if (typeof PanelAnimations !== "undefined") {
       PanelAnimations.achievement('$', notificacion.titulo || "Recompensa", `+${monedas} monedas${puntos > 0 ? `, +${puntos} puntos` : ''}`);
     }

     // Actualizar perfil de gamificacion
     if (typeof Gamificacion !== "undefined") {
       Gamificacion.cargarPerfil();
     }
   }
 }
}

// Exponer funciones globalmente
window.inscribirseEvento = inscribirseEvento;
window.abrirModalCompletar = abrirModalCompletar;
window.completarEvento = completarEvento;
