// js/gamificacion.js — Sistema de Gamificación · Soy Patrimonio
// Puntos, Monedas, Niveles, Ranking, Tienda y Recompensas

"use strict";

const Gamificacion = (function () {
    // Estado interno
    let perfil = null;
    let usuario = null;
    let token = "";

    // Nombres de nivel
    const NIVEL_NOMBRES = [
        "", "Aprendiz", "Explorador Novato", "Explorador",
        "Investigador", "Guardián", "Sabio", "Maestro", "Leyenda"
    ];

    // Colores por nivel
    const NIVEL_COLORES = [
        "", "#94A3B8", "#60A5FA", "#34D399",
        "#A78BFA", "#F472B6", "#FBBF24", "#F97316", "#EF4444"
    ];

    // Inicializar módulo
    function init(usuarioData, tokenData) {
        usuario = usuarioData;
        token = tokenData;

        if (!usuario || !usuario.id) {
            console.warn("[Gamificacion] Usuario no válido");
            return;
        }

        cargarPerfil();
        registrarLoginDiario();
    }

    // Headers de autenticación
    function authHeaders() {
        return {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + token
        };
    }

    // ─────────────────────────────────────────────────────────────
    // PERFIL
    // ─────────────────────────────────────────────────────────────

    async function cargarPerfil() {
        try {
            const res = await fetch(`/api/gamificacion/perfil/${usuario.id}`, { headers: authHeaders() });
            const data = await res.json();

            if (data.ok) {
                perfil = data.perfil;
                actualizarUIGamificacion();
                return perfil;
            }
        } catch (err) {
            console.error("[Gamificacion] Error cargando perfil:", err);
        }
        return null;
    }

    function getPerfil() {
        return perfil;
    }

    // ─────────────────────────────────────────────────────────────
    // LOGIN DIARIO
    // ─────────────────────────────────────────────────────────────

    async function registrarLoginDiario() {
        try {
            const res = await fetch("/api/gamificacion/login-diario", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({ usuario_id: usuario.id })
            });
            const data = await res.json();

            if (data.ok && data.puntos > 0) {
                // Usar AdvancedAnimations si está disponible
                if (typeof AdvancedAnimations !== "undefined") {
                    AdvancedAnimations.gainXP(data.puntos, {
                        currentXP: perfil?.puntos_total || 0,
                        maxXP: perfil?.puntos_siguiente_nivel || 100
                    });
                    if (data.monedas > 0) {
                        setTimeout(() => {
                            AdvancedAnimations.gainCoins(data.monedas);
                        }, 1500);
                    }
                } else {
                    mostrarToast("Login Diario", `+${data.puntos} puntos, +${data.monedas} monedas`, "points");
                }

                // Animación de subida de nivel
                if (data.subio_nivel) {
                    setTimeout(() => {
                        if (typeof AdvancedAnimations !== "undefined") {
                            AdvancedAnimations.levelUp(data.nivel_nuevo, {
                                levelName: NIVEL_NOMBRES[data.nivel_nuevo] || `Nivel ${data.nivel_nuevo}`
                            });
                        } else if (typeof PanelAnimations !== "undefined") {
                            PanelAnimations.levelUp(data.nivel_nuevo);
                        }
                    }, 2500);
                }

                // Animación de racha
                if (data.bonus_racha) {
                    setTimeout(() => {
                        if (typeof AdvancedAnimations !== "undefined") {
                            AdvancedAnimations.streakAnimation(data.racha);
                        } else if (typeof PanelAnimations !== "undefined") {
                            PanelAnimations.achievement('🔥', `¡Racha de ${data.racha} días!`, `Bonus: +${data.bonus_racha.puntos} puntos`);
                        } else {
                            mostrarToast(
                                `Racha de ${data.racha} días`,
                                `Bonus: +${data.bonus_racha.puntos} puntos`,
                                "streak"
                            );
                        }
                    }, 4500);
                }

                cargarPerfil();
            }
        } catch (err) {
            console.error("[Gamificacion] Error registrando login:", err);
        }
    }

    // ─────────────────────────────────────────────────────────────
    // ACTUALIZAR UI
    // ─────────────────────────────────────────────────────────────

    function actualizarUIGamificacion() {
        if (!perfil) return;

        // Barra de gamificación
        const puntosEl = document.getElementById("gam-puntos");
        const monedasEl = document.getElementById("gam-monedas");
        const nivelEl = document.getElementById("gam-nivel");
        const rachaEl = document.getElementById("gam-racha");
        const nivelNombreEl = document.getElementById("gam-nivel-nombre");
        const nivelBarraEl = document.getElementById("gam-nivel-barra");
        const nivelXpEl = document.getElementById("gam-nivel-xp");

        if (puntosEl) puntosEl.textContent = formatNumber(perfil.puntos_total || 0);
        if (monedasEl) monedasEl.textContent = formatNumber(perfil.monedas_total || 0);
        if (nivelEl) nivelEl.textContent = perfil.nivel || 1;
        if (rachaEl) rachaEl.textContent = perfil.racha_dias || 0;
        if (nivelNombreEl) nivelNombreEl.textContent = perfil.nivel_nombre || NIVEL_NOMBRES[perfil.nivel || 1];

        // Barra de progreso de nivel
        if (nivelBarraEl && perfil.puntos_siguiente_nivel) {
            const nivelActual = perfil.nivel || 1;
            const puntosActuales = perfil.puntos_total || 0;
            const puntosNivelAnterior = getPuntosNivelAnterior(nivelActual);
            const puntosNecesarios = perfil.puntos_siguiente_nivel - puntosNivelAnterior;
            const puntosProg = puntosActuales - puntosNivelAnterior;
            const porcentaje = Math.min(100, Math.max(0, (puntosProg / puntosNecesarios) * 100));
            nivelBarraEl.style.width = porcentaje + "%";
        }

        if (nivelXpEl && perfil.puntos_siguiente_nivel) {
            nivelXpEl.textContent = `${perfil.puntos_total || 0} / ${perfil.puntos_siguiente_nivel}`;
        }

        // Tarjeta de perfil (si existe)
        actualizarTarjetaPerfil();
    }

    function getPuntosNivelAnterior(nivel) {
        const umbrales = [0, 0, 100, 300, 600, 1000, 1500, 2500, 5000];
        return umbrales[nivel - 1] || 0;
    }

    function actualizarTarjetaPerfil() {
        const card = document.getElementById("gam-profile-card");
        if (!card || !perfil) return;

        const avatarEl = card.querySelector(".gam-avatar");
        const nivelBadge = card.querySelector(".gam-level-badge");
        const nombreEl = card.querySelector(".gam-profile-info h3");
        const tituloEl = card.querySelector(".gam-profile-title");
        const escuelaEl = card.querySelector(".gam-profile-school");

        if (avatarEl) {
            if (perfil.avatar_url) {
                avatarEl.innerHTML = `<img src="${urlSegura(perfil.avatar_url)}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;" onerror="this.parentElement.textContent='${escapeHtml((perfil.nombre || "E").charAt(0).toUpperCase())}'">`;
                avatarEl.style.background = "transparent";
            } else {
                avatarEl.textContent = (perfil.nombre || "E").charAt(0).toUpperCase();
                avatarEl.style.background = `linear-gradient(135deg, ${NIVEL_COLORES[perfil.nivel] || "#C9A227"}, ${NIVEL_COLORES[perfil.nivel - 1] || "#8B7019"})`;
            }
        }

        // Actualizar avatar en sidebar
        actualizarAvatarSidebar();

        if (nivelBadge) nivelBadge.textContent = perfil.nivel || 1;
        if (nombreEl) nombreEl.textContent = `${perfil.nombre || ""} ${perfil.apellido || ""}`.trim();
        if (tituloEl) tituloEl.textContent = perfil.nivel_nombre || NIVEL_NOMBRES[perfil.nivel || 1];
        if (escuelaEl) escuelaEl.textContent = perfil.colegio || "";

        // Stats boxes
        const statPuntos = card.querySelector(".gam-stat-box-value.points");
        const statMonedas = card.querySelector(".gam-stat-box-value.coins");
        const statRacha = card.querySelector(".gam-stat-box-value.streak");
        const statTrabajos = card.querySelector(".gam-stat-box-value.works");

        if (statPuntos) statPuntos.textContent = formatNumber(perfil.puntos_total || 0);
        if (statMonedas) statMonedas.textContent = formatNumber(perfil.monedas_total || 0);
        if (statRacha) statRacha.textContent = perfil.racha_dias || 0;
        if (statTrabajos) statTrabajos.textContent = perfil.trabajos_aceptados || 0;

        // Progress bar
        const progressFill = card.querySelector(".gam-progress-fill");
        const progressLevel = card.querySelector(".gam-progress-level");
        const progressXp = card.querySelector(".gam-progress-xp");

        if (progressLevel) progressLevel.textContent = `Nivel ${perfil.nivel} - ${perfil.nivel_nombre}`;

        if (progressFill && perfil.puntos_siguiente_nivel) {
            const puntosNivelAnterior = getPuntosNivelAnterior(perfil.nivel);
            const puntosNecesarios = perfil.puntos_siguiente_nivel - puntosNivelAnterior;
            const puntosProg = (perfil.puntos_total || 0) - puntosNivelAnterior;
            const porcentaje = Math.min(100, Math.max(0, (puntosProg / puntosNecesarios) * 100));
            progressFill.style.width = porcentaje + "%";
        }

        if (progressXp && perfil.puntos_siguiente_nivel) {
            progressXp.textContent = `${perfil.puntos_total || 0} / ${perfil.puntos_siguiente_nivel} XP`;
        }
    }

    // ─────────────────────────────────────────────────────────────
    // RANKING
    // ─────────────────────────────────────────────────────────────

    async function cargarRanking(colegioId = null, limit = 20) {
        try {
            let url = `/api/gamificacion/ranking?limit=${limit}`;
            if (colegioId) url += `&colegio_id=${colegioId}`;

            const res = await fetch(url, { headers: authHeaders() });
            const data = await res.json();

            if (data.ok) {
                renderizarRanking(data.ranking);
                return data.ranking;
            }
        } catch (err) {
            console.error("[Gamificacion] Error cargando ranking:", err);
        }
        return [];
    }

    function renderizarRanking(ranking) {
        const container = document.getElementById("ranking-list");
        if (!container) return;

        if (!ranking || ranking.length === 0) {
            container.innerHTML = `
                <div class="empty-state" style="padding: var(--space-6);">
                    <p class="empty-state-description">No hay estudiantes en el ranking todavía</p>
                </div>
            `;
            return;
        }

        container.innerHTML = ranking.map((r, i) => {
            const posClass = i === 0 ? "gold" : i === 1 ? "silver" : i === 2 ? "bronze" : "";
            const isMe = usuario && r.id === usuario.id;

            return `
                <div class="ranking-item ${isMe ? "is-me" : ""}">
                    <div class="ranking-position ${posClass}">${r.posicion_global || i + 1}</div>
                    <div class="ranking-avatar" style="background: ${NIVEL_COLORES[r.nivel] || "#3B5998"}">
                        ${(r.nombre_completo || "?").charAt(0).toUpperCase()}
                    </div>
                    <div class="ranking-info">
                        <div class="ranking-name">${escapeHtml(r.nombre_completo)}${isMe ? " (Tú)" : ""}</div>
                        <div class="ranking-school">${escapeHtml(r.colegio || "")}</div>
                    </div>
                    <div class="ranking-stats">
                        <span class="points">
                            <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                            </svg>
                            ${formatNumber(r.puntos_total || 0)}
                        </span>
                        <span class="level">Nv.${r.nivel || 1}</span>
                    </div>
                </div>
            `;
        }).join("");
    }

    // ─────────────────────────────────────────────────────────────
    // TIENDA
    // ─────────────────────────────────────────────────────────────

    async function cargarTienda() {
        try {
            const res = await fetch("/api/gamificacion/tienda", { headers: authHeaders() });
            const data = await res.json();

            if (data.ok) {
                renderizarTienda(data.avatares, data.marcos);
                return data;
            }
        } catch (err) {
            console.error("[Gamificacion] Error cargando tienda:", err);
        }
        return null;
    }

    function renderizarTienda(avatares, marcos) {
        const avataresContainer = document.getElementById("shop-avatares");
        const marcosContainer = document.getElementById("shop-marcos");

        if (avataresContainer) {
            avataresContainer.innerHTML = (avatares || []).map(a => renderShopItem(a, "avatar")).join("");
        }

        if (marcosContainer) {
            marcosContainer.innerHTML = (marcos || []).map(m => renderShopItem(m, "marco")).join("");
        }
    }

    function renderShopItem(item, tipo) {
        const owned = item.desbloqueado;
        const equipped = (tipo === "avatar" && perfil?.avatar_id === item.id) ||
            (tipo === "marco" && perfil?.marco_id === item.id);
        const precio = item.es_gratis ? "Gratis" : `${item.costo_monedas} monedas`;

        let statusText = "";
        let statusClass = "";
        if (equipped) {
            statusText = "Equipado";
            statusClass = "equipped";
        } else if (owned) {
            statusText = "Desbloqueado";
            statusClass = "owned";
        }

        return `
            <div class="shop-item ${owned ? "owned" : ""} ${equipped ? "equipped" : ""}"
                 data-id="${item.id}" data-tipo="${tipo}" data-owned="${owned}"
                 onclick="Gamificacion.handleShopClick(${item.id}, '${tipo}', ${owned}, ${equipped})">
                <div class="shop-item-preview">
                    <img src="${urlSegura(item.imagen_url) || "/imagenes/avatares/default.svg"}"
                         alt="${escapeHtml(item.nombre)}"
                         onerror="this.src='/imagenes/avatares/default.svg'">
                </div>
                <div class="shop-item-name">${escapeHtml(item.nombre)}</div>
                <div class="shop-item-price">
                    <svg viewBox="0 0 24 24" fill="currentColor">
                        <circle cx="12" cy="12" r="10"/>
                        <path fill="#fff" d="M12 6v6l4 2"/>
                    </svg>
                    ${precio}
                </div>
                ${statusText ? `<div class="shop-item-status ${statusClass}">${statusText}</div>` : ""}
            </div>
        `;
    }

    async function handleShopClick(itemId, tipo, owned, equipped) {
        if (equipped) {
            mostrarToast("Ya equipado", "Este elemento ya está equipado", "info");
            return;
        }

        if (owned) {
            // Equipar
            await equiparItem(itemId, tipo);
        } else {
            // Comprar
            mostrarModalCompra(itemId, tipo);
        }
    }

    async function comprarItem(itemId, tipo) {
        try {
            const res = await fetch("/api/gamificacion/tienda/comprar", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    usuario_id: usuario.id,
                    tipo: tipo,
                    item_id: itemId
                })
            });

            const data = await res.json();

            if (data.ok) {
                // Animaciones avanzadas de compra
                if (typeof AdvancedAnimations !== "undefined") {
                    AdvancedAnimations.achievementComplete({
                        icon: '🛒',
                        name: '¡Compra exitosa!',
                        description: data.mensaje
                    });
                } else if (typeof PanelAnimations !== "undefined") {
                    PanelAnimations.celebrate('medium');
                    PanelAnimations.achievement('🛒', '¡Compra exitosa!', data.mensaje);
                }
                mostrarToast("Compra exitosa", data.mensaje, "coins");
                await cargarPerfil();
                await cargarTienda();
            } else {
                if (typeof PanelAnimations !== "undefined") {
                    PanelAnimations.shakeError(document.querySelector('.gam-modal'));
                }
                mostrarToast("Error", data.error, "error");
            }
        } catch (err) {
            mostrarToast("Error", "No se pudo completar la compra", "error");
        }

        cerrarModal();
    }

    async function equiparItem(itemId, tipo) {
        try {
            const res = await fetch("/api/gamificacion/tienda/equipar", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    usuario_id: usuario.id,
                    tipo: tipo,
                    item_id: itemId
                })
            });

            const data = await res.json();

            if (data.ok) {
                // Animaciones avanzadas de equipar
                if (typeof AdvancedAnimations !== "undefined") {
                    AdvancedAnimations.unlockBadge({
                        icon: '✨',
                        name: '¡Nuevo look!',
                        description: data.mensaje
                    });
                } else if (typeof PanelAnimations !== "undefined") {
                    PanelAnimations.confetti({ count: 40, duration: 2500 });
                    PanelAnimations.toast('¡Nuevo look equipado!', 'success');
                }
                mostrarToast("Equipado", data.mensaje, "level");
                await cargarPerfil();
                await cargarTienda();
            } else {
                mostrarToast("Error", data.error, "error");
            }
        } catch (err) {
            mostrarToast("Error", "No se pudo equipar el elemento", "error");
        }
    }

    // ─────────────────────────────────────────────────────────────
    // RECOMPENSAS
    // ─────────────────────────────────────────────────────────────

    async function cargarRecompensas() {
        try {
            const res = await fetch("/api/gamificacion/recompensas", { headers: authHeaders() });
            const data = await res.json();

            if (data.ok) {
                renderizarRecompensas(data.recompensas);
                return data.recompensas;
            }
        } catch (err) {
            console.error("[Gamificacion] Error cargando recompensas:", err);
        }
        return [];
    }

    function renderizarRecompensas(recompensas) {
        const container = document.getElementById("rewards-list");
        if (!container) return;

        if (!recompensas || recompensas.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <p class="empty-state-description">No hay recompensas disponibles</p>
                </div>
            `;
            return;
        }

        container.innerHTML = recompensas.map(r => {
            const puedeComprar = (perfil?.puntos_total || 0) >= r.costo_puntos &&
                (perfil?.monedas_total || 0) >= r.costo_monedas;

            return `
                <div class="reward-card">
                    <div class="reward-icon" style="background: ${r.color || "#C9A227"}">
                        ${getRewardIcon(r.icono)}
                    </div>
                    <div class="reward-content">
                        <div class="reward-name">${escapeHtml(r.nombre)}</div>
                        <div class="reward-description">${escapeHtml(r.descripcion || "")}</div>
                        <div class="reward-cost">
                            ${r.costo_puntos > 0 ? `
                                <span class="points">
                                    <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
                                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                                    </svg>
                                    ${formatNumber(r.costo_puntos)} pts
                                </span>
                            ` : ""}
                            ${r.costo_monedas > 0 ? `
                                <span class="coins">
                                    <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
                                        <circle cx="12" cy="12" r="10"/>
                                    </svg>
                                    ${formatNumber(r.costo_monedas)} monedas
                                </span>
                            ` : ""}
                        </div>
                        <button class="reward-btn" ${!puedeComprar ? "disabled" : ""}
                                onclick="Gamificacion.canjearRecompensa(${r.id})">
                            ${puedeComprar ? "Canjear" : "Puntos insuficientes"}
                        </button>
                    </div>
                </div>
            `;
        }).join("");
    }

    function getRewardIcon(icono) {
        const icons = {
            clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
            "book-open": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
            film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="17" x2="22" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/></svg>',
            award: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>',
            star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
            compass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
            gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>'
        };
        if (icons[icono]) return icons[icono];
        // Si el icono es un emoji o cualquier carácter, mostrarlo tal cual
        if (icono && typeof icono === "string" && icono.trim()) {
            return `<span style="font-size:1.6em;line-height:1;">${escapeHtml(icono.trim())}</span>`;
        }
        return icons.gift;
    }

    async function canjearRecompensa(recompensaId) {
        const confirmado = confirm("¿Deseas canjear esta recompensa? El profesor deberá aprobarla.");
        if (!confirmado) return;

        try {
            const res = await fetch("/api/gamificacion/canjear", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({
                    estudiante_id: usuario.id,
                    recompensa_id: recompensaId
                })
            });

            const data = await res.json();

            if (data.ok) {
                // Animaciones avanzadas de canje
                if (typeof AdvancedAnimations !== "undefined") {
                    AdvancedAnimations.achievementComplete({
                        icon: '🎁',
                        name: '¡Canje solicitado!',
                        description: 'El profesor revisará tu solicitud'
                    });
                } else if (typeof PanelAnimations !== "undefined") {
                    PanelAnimations.celebrate('big');
                    PanelAnimations.achievement('🎁', '¡Canje solicitado!', 'El profesor revisará tu solicitud');
                }
                mostrarToast("Canje solicitado", data.mensaje, "level");
                await cargarPerfil();
                await cargarRecompensas();
            } else {
                mostrarToast("Error", data.error, "error");
            }
        } catch (err) {
            mostrarToast("Error", "No se pudo solicitar el canje", "error");
        }
    }

    // ─────────────────────────────────────────────────────────────
    // HISTORIAL
    // ─────────────────────────────────────────────────────────────

    async function cargarHistorial(limit = 20) {
        try {
            const res = await fetch(`/api/gamificacion/historial/${usuario.id}?limit=${limit}`, { headers: authHeaders() });
            const data = await res.json();

            if (data.ok) {
                renderizarHistorial(data.historial);
                return data.historial;
            }
        } catch (err) {
            console.error("[Gamificacion] Error cargando historial:", err);
        }
        return [];
    }

    function renderizarHistorial(historial) {
        const container = document.getElementById("history-list");
        if (!container) return;

        if (!historial || historial.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <p class="empty-state-description">No hay movimientos todavía</p>
                </div>
            `;
            return;
        }

        container.innerHTML = historial.map(h => {
            const isPositive = h.cantidad > 0;
            const tipo = h.tipo === "puntos" ? "pts" : "monedas";
            const fecha = new Date(h.creado_en);

            return `
                <div class="history-item">
                    <div class="history-icon ${isPositive ? "positive" : "negative"}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                            ${isPositive
                    ? '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>'
                    : '<polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/>'}
                        </svg>
                    </div>
                    <div class="history-info">
                        <div class="history-action">${escapeHtml(h.concepto || h.detalle || h.accion)}</div>
                        <div class="history-date">${formatDate(fecha)}</div>
                    </div>
                    <div class="history-amount ${isPositive ? "positive" : "negative"}">
                        ${isPositive ? "+" : ""}${h.cantidad} ${tipo}
                    </div>
                </div>
            `;
        }).join("");
    }

    // ─────────────────────────────────────────────────────────────
    // TOAST Y MODALES
    // ─────────────────────────────────────────────────────────────

    function mostrarToast(titulo, mensaje, tipo = "points") {
        const existing = document.querySelector(".achievement-toast");
        if (existing) existing.remove();

        const icons = {
            points: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
            coins: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/></svg>',
            level: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20V10"/><path d="M18 20V4"/><path d="M6 20v-4"/></svg>',
            streak: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v10l3 3"/><circle cx="12" cy="14" r="8"/></svg>',
            error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
            info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
        };

        const toast = document.createElement("div");
        toast.className = "achievement-toast";
        toast.innerHTML = `
            <div class="achievement-toast-icon">${icons[tipo] || icons.info}</div>
            <div class="achievement-toast-content">
                <h4>${escapeHtml(titulo)}</h4>
                <p>${escapeHtml(mensaje)}</p>
            </div>
        `;

        document.body.appendChild(toast);

        setTimeout(() => {
            toast.remove();
        }, 5000);
    }

    function mostrarModalCompra(itemId, tipo) {
        let modal = document.getElementById("gam-modal");
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "gam-modal";
            modal.className = "gam-modal";
            modal.innerHTML = `
                <div class="gam-modal-content">
                    <div class="gam-modal-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                        </svg>
                    </div>
                    <h3>Confirmar compra</h3>
                    <p>¿Deseas comprar este elemento?</p>
                    <div class="gam-modal-actions">
                        <button class="btn-cancel" onclick="Gamificacion.cerrarModal()">Cancelar</button>
                        <button class="btn-confirm" id="gam-modal-confirm">Comprar</button>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);
        }

        const confirmBtn = modal.querySelector("#gam-modal-confirm");
        confirmBtn.onclick = () => comprarItem(itemId, tipo);

        setTimeout(() => modal.classList.add("active"), 10);
    }

    function cerrarModal() {
        const modal = document.getElementById("gam-modal");
        if (modal) {
            modal.classList.remove("active");
        }
    }

    // ─────────────────────────────────────────────────────────────
    // UTILIDADES
    // ─────────────────────────────────────────────────────────────

    function formatNumber(num) {
        if (num >= 1000000) return (num / 1000000).toFixed(1) + "M";
        if (num >= 1000) return (num / 1000).toFixed(1) + "K";
        return num.toString();
    }

    function formatDate(date) {
        const now = new Date();
        const diff = now - date;
        const mins = Math.floor(diff / 60000);
        const hours = Math.floor(diff / 3600000);
        const days = Math.floor(diff / 86400000);

        if (mins < 1) return "Ahora";
        if (mins < 60) return `Hace ${mins}m`;
        if (hours < 24) return `Hace ${hours}h`;
        if (days < 7) return `Hace ${days}d`;

        return date.toLocaleDateString("es-CO", { day: "numeric", month: "short" });
    }

    function escapeHtml(text) {
        if (!text) return "";
        const div = document.createElement("div");
        div.textContent = text;
        return div.innerHTML;
    }

    function actualizarAvatarSidebar() {
        if (!perfil) return;

        const sidebarAvatar = document.getElementById("avatarLetra");
        if (sidebarAvatar) {
            if (perfil.avatar_url) {
                sidebarAvatar.innerHTML = `<img src="${urlSegura(perfil.avatar_url)}" alt="Avatar" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;" onerror="this.parentElement.textContent='${escapeHtml((perfil.nombre || "E").charAt(0).toUpperCase())}'">`;
                sidebarAvatar.style.background = "transparent";
            } else {
                sidebarAvatar.textContent = (perfil.nombre || "E").charAt(0).toUpperCase();
            }
        }

        // Actualizar avatar en sección de perfil si existe
        const perfilAvatar = document.getElementById("perfilAvatarImg");
        if (perfilAvatar && perfil.avatar_url) {
            perfilAvatar.src = perfil.avatar_url;
            perfilAvatar.style.display = "block";
        }
    }

    function getAvatarUrl() {
        return perfil?.avatar_url || null;
    }

    // ─────────────────────────────────────────────────────────────
    // API PÚBLICA
    // ─────────────────────────────────────────────────────────────

    return {
        init,
        getPerfil,
        getAvatarUrl,
        cargarPerfil,
        cargarRanking,
        cargarTienda,
        cargarRecompensas,
        cargarHistorial,
        canjearRecompensa,
        handleShopClick,
        cerrarModal,
        mostrarToast,
        actualizarAvatarSidebar,
        NIVEL_NOMBRES,
        NIVEL_COLORES
    };
})();

// Exportar para uso global
window.Gamificacion = Gamificacion;
