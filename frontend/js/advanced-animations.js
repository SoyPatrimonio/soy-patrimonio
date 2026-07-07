/**
 * Advanced Animations System - Soy Patrimonio v2.0
 * Sistema de animaciones profesionales con GSAP, Confetti y Lottie
 * Gamificación impactante y fluida
 */

const AdvancedAnimations = (function() {
    "use strict";

    let gsapLoaded = false;
    let confettiLoaded = false;

    // Configuración de partículas para celebraciones
    const CONFETTI_DEFAULTS = {
        spread: 360,
        ticks: 100,
        gravity: 0.8,
        decay: 0.94,
        startVelocity: 30,
        colors: ['#D97706', '#FBBF24', '#F59E0B', '#6366F1', '#10B981', '#F43F5E']
    };

    // Colores por tipo de logro
    const ACHIEVEMENT_COLORS = {
        gold: ['#FFD700', '#FFA500', '#FBBF24', '#D97706'],
        xp: ['#6366F1', '#818CF8', '#A78BFA', '#4F46E5'],
        level: ['#10B981', '#34D399', '#6EE7B7', '#059669'],
        streak: ['#F43F5E', '#FB7185', '#FDA4AF', '#E11D48'],
        coin: ['#F59E0B', '#FBBF24', '#FCD34D', '#D97706']
    };

    // ═══════════════════════════════════════════════════════════════
    // INICIALIZACIÓN
    // ═══════════════════════════════════════════════════════════════

    async function init() {
        await loadDependencies();
        setupGSAPDefaults();
        console.log('[AdvancedAnimations] Sistema inicializado');
    }

    async function loadDependencies() {
        // GSAP ya está cargado via npm, verificar disponibilidad
        if (typeof gsap !== 'undefined') {
            gsapLoaded = true;
        }

        // canvas-confetti
        if (typeof confetti !== 'undefined') {
            confettiLoaded = true;
        }
    }

    function setupGSAPDefaults() {
        if (!gsapLoaded || typeof gsap === 'undefined') return;

        gsap.defaults({
            ease: "power3.out",
            duration: 0.6
        });

        // Registrar efectos personalizados
        gsap.registerEffect({
            name: "fadeIn",
            effect: (targets, config) => {
                return gsap.from(targets, {
                    duration: config.duration || 0.5,
                    opacity: 0,
                    y: config.y || 20,
                    stagger: config.stagger || 0.1,
                    ease: "power2.out"
                });
            },
            extendTimeline: true
        });

        gsap.registerEffect({
            name: "pulse",
            effect: (targets) => {
                return gsap.to(targets, {
                    scale: 1.1,
                    duration: 0.15,
                    yoyo: true,
                    repeat: 1,
                    ease: "power2.inOut"
                });
            },
            extendTimeline: true
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // ANIMACIÓN: SUBIDA DE NIVEL (BURST + PARTÍCULAS)
    // ═══════════════════════════════════════════════════════════════

    function levelUp(newLevel, options = {}) {
        const {
            element = null,
            levelName = `Nivel ${newLevel}`,
            callback = null
        } = options;

        // Crear overlay de celebración
        const overlay = createCelebrationOverlay();
        document.body.appendChild(overlay);

        // Crear elemento de nivel central
        const levelDisplay = document.createElement('div');
        levelDisplay.className = 'level-up-display';
        levelDisplay.innerHTML = `
            <div class="level-up-ring"></div>
            <div class="level-up-ring level-up-ring-2"></div>
            <div class="level-up-ring level-up-ring-3"></div>
            <div class="level-up-number">${newLevel}</div>
            <div class="level-up-text">NIVEL</div>
            <div class="level-up-name">${levelName}</div>
        `;
        overlay.appendChild(levelDisplay);

        // Inyectar estilos si no existen
        injectLevelUpStyles();

        // Timeline de animación con GSAP
        if (gsapLoaded && typeof gsap !== 'undefined') {
            const tl = gsap.timeline({
                onComplete: () => {
                    setTimeout(() => {
                        overlay.classList.add('fade-out');
                        setTimeout(() => overlay.remove(), 500);
                        if (callback) callback();
                    }, 1500);
                }
            });

            // Secuencia épica
            tl.from(overlay, { opacity: 0, duration: 0.3 })
              .from('.level-up-ring', {
                  scale: 0,
                  opacity: 0,
                  stagger: 0.1,
                  duration: 0.6,
                  ease: "back.out(1.7)"
              })
              .from('.level-up-number', {
                  scale: 0,
                  rotation: -180,
                  duration: 0.8,
                  ease: "elastic.out(1, 0.5)"
              }, "-=0.3")
              .from('.level-up-text', { y: 20, opacity: 0, duration: 0.4 }, "-=0.4")
              .from('.level-up-name', { y: 20, opacity: 0, duration: 0.4 }, "-=0.2")
              .to('.level-up-ring', {
                  rotation: 360,
                  duration: 2,
                  ease: "none",
                  repeat: -1,
                  stagger: { each: 0.2, from: "end" }
              }, 0);

            // Confetti burst
            setTimeout(() => fireworksBurst(), 400);
        } else {
            // Fallback sin GSAP
            levelDisplay.style.animation = 'levelUpFallback 2s ease-out';
            setTimeout(() => {
                overlay.remove();
                if (callback) callback();
            }, 3000);
        }

        // Reproducir sonido si está disponible
        playSound('levelUp');
    }

    // ═══════════════════════════════════════════════════════════════
    // ANIMACIÓN: DESBLOQUEO DE BADGE (3D + BRILLO METÁLICO)
    // ═══════════════════════════════════════════════════════════════

    function unlockBadge(badgeData, options = {}) {
        const {
            element = null,
            callback = null
        } = options;

        const overlay = createCelebrationOverlay('badge');
        document.body.appendChild(overlay);

        const badgeDisplay = document.createElement('div');
        badgeDisplay.className = 'badge-unlock-display';
        badgeDisplay.innerHTML = `
            <div class="badge-unlock-glow"></div>
            <div class="badge-unlock-card">
                <div class="badge-unlock-shine"></div>
                <div class="badge-unlock-icon">
                    ${badgeData.icon || '🏆'}
                </div>
                <div class="badge-unlock-label">NUEVO BADGE</div>
                <div class="badge-unlock-name">${badgeData.name || 'Badge Desbloqueado'}</div>
                <div class="badge-unlock-desc">${badgeData.description || ''}</div>
            </div>
        `;
        overlay.appendChild(badgeDisplay);

        injectBadgeUnlockStyles();

        if (gsapLoaded && typeof gsap !== 'undefined') {
            const tl = gsap.timeline({
                onComplete: () => {
                    setTimeout(() => {
                        overlay.classList.add('fade-out');
                        setTimeout(() => overlay.remove(), 500);
                        if (callback) callback();
                    }, 2000);
                }
            });

            tl.from(overlay, { opacity: 0, duration: 0.3 })
              .from('.badge-unlock-glow', {
                  scale: 0,
                  opacity: 0,
                  duration: 0.8,
                  ease: "expo.out"
              })
              .from('.badge-unlock-card', {
                  rotationY: -90,
                  scale: 0.5,
                  opacity: 0,
                  duration: 1,
                  ease: "back.out(1.4)"
              }, "-=0.4")
              .to('.badge-unlock-shine', {
                  x: '200%',
                  duration: 0.8,
                  ease: "power2.inOut"
              }, "-=0.3")
              .from('.badge-unlock-icon', {
                  scale: 0,
                  rotation: -360,
                  duration: 0.6,
                  ease: "elastic.out(1, 0.6)"
              }, "-=0.6");
        }

        // Confetti dorado
        setTimeout(() => {
            if (confettiLoaded && typeof confetti !== 'undefined') {
                confetti({
                    ...CONFETTI_DEFAULTS,
                    particleCount: 80,
                    colors: ACHIEVEMENT_COLORS.gold
                });
            }
        }, 600);

        playSound('badge');
    }

    // ═══════════════════════════════════════════════════════════════
    // ANIMACIÓN: GANANCIA DE XP (CONTADOR ANIMADO + BARRA LÍQUIDA)
    // ═══════════════════════════════════════════════════════════════

    function gainXP(amount, options = {}) {
        const {
            targetElement = null,
            currentXP = 0,
            maxXP = 100,
            callback = null
        } = options;

        // Toast de XP ganado
        const toast = createXPToast(amount);
        document.body.appendChild(toast);

        if (gsapLoaded && typeof gsap !== 'undefined') {
            gsap.from(toast, {
                x: 100,
                opacity: 0,
                duration: 0.5,
                ease: "back.out(1.7)"
            });

            // Animar contador
            const counter = toast.querySelector('.xp-toast-amount');
            if (counter) {
                gsap.from(counter, {
                    textContent: 0,
                    duration: 1,
                    ease: "power2.out",
                    snap: { textContent: 1 },
                    onUpdate: function() {
                        counter.textContent = `+${Math.round(this.targets()[0].textContent)}`;
                    }
                });
            }

            // Actualizar barra de XP si existe
            if (targetElement) {
                const progressFill = targetElement.querySelector('.gam-progress-fill, .level-bar-fill, .xp-fill');
                if (progressFill) {
                    const newPercent = Math.min(((currentXP + amount) / maxXP) * 100, 100);
                    gsap.to(progressFill, {
                        width: `${newPercent}%`,
                        duration: 1.2,
                        ease: "power2.out"
                    });
                }
            }

            // Remover toast
            gsap.to(toast, {
                x: 100,
                opacity: 0,
                duration: 0.4,
                delay: 2.5,
                onComplete: () => {
                    toast.remove();
                    if (callback) callback();
                }
            });
        } else {
            toast.style.animation = 'slideInRight 0.5s ease-out';
            setTimeout(() => {
                toast.style.animation = 'slideOutRight 0.4s ease-in forwards';
                setTimeout(() => {
                    toast.remove();
                    if (callback) callback();
                }, 400);
            }, 2500);
        }

        playSound('xp');
    }

    // ═══════════════════════════════════════════════════════════════
    // ANIMACIÓN: GANANCIA DE MONEDAS (LLUVIA DE MONEDAS)
    // ═══════════════════════════════════════════════════════════════

    function gainCoins(amount, options = {}) {
        const {
            sourceElement = null,
            targetElement = null,
            callback = null
        } = options;

        // Determinar posición origen
        let startX = window.innerWidth / 2;
        let startY = window.innerHeight / 2;

        if (sourceElement) {
            const rect = sourceElement.getBoundingClientRect();
            startX = rect.left + rect.width / 2;
            startY = rect.top + rect.height / 2;
        }

        // Crear contenedor de monedas
        const container = document.createElement('div');
        container.className = 'coins-animation-container';
        container.style.cssText = `
            position: fixed;
            inset: 0;
            pointer-events: none;
            z-index: 99999;
            overflow: hidden;
        `;
        document.body.appendChild(container);

        // Generar monedas
        const coinCount = Math.min(amount, 20);
        const coins = [];

        for (let i = 0; i < coinCount; i++) {
            const coin = document.createElement('div');
            coin.className = 'animated-coin';
            coin.innerHTML = '$';
            coin.style.cssText = `
                position: absolute;
                width: 40px;
                height: 40px;
                background: linear-gradient(145deg, #f4d03f 0%, #C9A227 45%, #8a6914 100%);
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: bold;
                font-size: 18px;
                color: #1a1a2e;
                box-shadow: 0 4px 15px rgba(201, 162, 39, 0.5);
                left: ${startX}px;
                top: ${startY}px;
                transform: translate(-50%, -50%);
            `;
            container.appendChild(coin);
            coins.push(coin);
        }

        if (gsapLoaded && typeof gsap !== 'undefined') {
            coins.forEach((coin, i) => {
                const angle = (i / coinCount) * Math.PI * 2;
                const distance = 80 + Math.random() * 60;
                const targetX = startX + Math.cos(angle) * distance;
                const targetY = startY + Math.sin(angle) * distance - 100;

                gsap.timeline()
                    .to(coin, {
                        x: targetX - startX,
                        y: targetY - startY,
                        rotation: 360 + Math.random() * 360,
                        duration: 0.6,
                        ease: "power2.out",
                        delay: i * 0.03
                    })
                    .to(coin, {
                        y: '+=200',
                        opacity: 0,
                        duration: 0.8,
                        ease: "power2.in"
                    });
            });

            setTimeout(() => {
                container.remove();
                if (callback) callback();
            }, 2000);
        } else {
            setTimeout(() => {
                container.remove();
                if (callback) callback();
            }, 1500);
        }

        // Toast de monedas
        showCoinToast(amount);
        playSound('coin');
    }

    // ═══════════════════════════════════════════════════════════════
    // ANIMACIÓN: RACHA DE DÍAS (LLAMA ANIMADA)
    // ═══════════════════════════════════════════════════════════════

    function streakAnimation(days, options = {}) {
        const {
            element = null,
            callback = null
        } = options;

        const toast = document.createElement('div');
        toast.className = 'streak-toast';
        toast.innerHTML = `
            <div class="streak-flame" style="--intensity: ${Math.min(days / 30, 1)}">
                <div class="flame-inner"></div>
                <div class="flame-outer"></div>
            </div>
            <div class="streak-content">
                <div class="streak-days">${days}</div>
                <div class="streak-label">DÍAS DE RACHA</div>
            </div>
        `;
        document.body.appendChild(toast);

        injectStreakStyles();

        if (gsapLoaded && typeof gsap !== 'undefined') {
            gsap.from(toast, {
                y: -100,
                opacity: 0,
                duration: 0.6,
                ease: "back.out(1.7)"
            });

            gsap.from('.streak-days', {
                scale: 0,
                duration: 0.8,
                delay: 0.3,
                ease: "elastic.out(1, 0.5)"
            });

            gsap.to(toast, {
                y: -100,
                opacity: 0,
                duration: 0.5,
                delay: 3,
                onComplete: () => {
                    toast.remove();
                    if (callback) callback();
                }
            });
        }

        playSound('streak');
    }

    // ═══════════════════════════════════════════════════════════════
    // ANIMACIÓN: LOGRO COMPLETADO (CONFETTI + MODAL)
    // ═══════════════════════════════════════════════════════════════

    function achievementComplete(achievementData, options = {}) {
        const { callback = null } = options;

        // Confetti contextual
        if (confettiLoaded && typeof confetti !== 'undefined') {
            const count = 200;
            const defaults = {
                origin: { y: 0.7 },
                colors: ACHIEVEMENT_COLORS.gold
            };

            function fire(particleRatio, opts) {
                confetti({
                    ...defaults,
                    ...opts,
                    particleCount: Math.floor(count * particleRatio)
                });
            }

            fire(0.25, { spread: 26, startVelocity: 55 });
            fire(0.2, { spread: 60 });
            fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8 });
            fire(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 });
            fire(0.1, { spread: 120, startVelocity: 45 });
        }

        // Modal celebratorio
        const modal = document.createElement('div');
        modal.className = 'achievement-modal';
        modal.innerHTML = `
            <div class="achievement-modal-backdrop"></div>
            <div class="achievement-modal-content">
                <div class="achievement-modal-icon">${achievementData.icon || '🎉'}</div>
                <div class="achievement-modal-title">¡Logro Completado!</div>
                <div class="achievement-modal-name">${achievementData.name || 'Logro'}</div>
                <div class="achievement-modal-desc">${achievementData.description || ''}</div>
                <div class="achievement-modal-rewards">
                    ${achievementData.points ? `<span class="reward-xp">+${achievementData.points} XP</span>` : ''}
                    ${achievementData.coins ? `<span class="reward-coins">+${achievementData.coins} 🪙</span>` : ''}
                </div>
                <button class="achievement-modal-btn" onclick="this.closest('.achievement-modal').remove()">
                    ¡Genial!
                </button>
            </div>
        `;
        document.body.appendChild(modal);

        injectAchievementModalStyles();

        if (gsapLoaded && typeof gsap !== 'undefined') {
            gsap.from('.achievement-modal-backdrop', { opacity: 0, duration: 0.3 });
            gsap.from('.achievement-modal-content', {
                scale: 0.5,
                opacity: 0,
                duration: 0.6,
                ease: "back.out(1.7)"
            });
        }

        playSound('achievement');

        if (callback) {
            setTimeout(callback, 3000);
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // ANIMACIÓN: HOVER 3D EN BADGES
    // ═══════════════════════════════════════════════════════════════

    function initBadgeTilt() {
        const badges = document.querySelectorAll('.badge-item, .shop-item, .gam-stat-box');

        badges.forEach(badge => {
            badge.addEventListener('mousemove', (e) => {
                const rect = badge.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;

                const centerX = rect.width / 2;
                const centerY = rect.height / 2;

                const rotateX = (y - centerY) / 10;
                const rotateY = (centerX - x) / 10;

                badge.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.02, 1.02, 1.02)`;
            });

            badge.addEventListener('mouseleave', () => {
                badge.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) scale3d(1, 1, 1)';
            });
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // ANIMACIONES DE TRANSICIÓN ENTRE VISTAS
    // ═══════════════════════════════════════════════════════════════

    function pageTransition(fromSection, toSection, callback) {
        if (!gsapLoaded || typeof gsap === 'undefined') {
            fromSection.classList.remove('active');
            toSection.classList.add('active');
            if (callback) callback();
            return;
        }

        const tl = gsap.timeline({
            onComplete: () => {
                fromSection.classList.remove('active');
                toSection.classList.add('active');
                if (callback) callback();
            }
        });

        // Salida con fade + slide
        tl.to(fromSection, {
            opacity: 0,
            x: -30,
            duration: 0.3,
            ease: "power2.in"
        });

        // Entrada con fade + slide + stagger
        tl.set(toSection, { opacity: 0, x: 30 })
          .to(toSection, {
              opacity: 1,
              x: 0,
              duration: 0.4,
              ease: "power2.out"
          });

        // Stagger en elementos hijos
        const children = toSection.querySelectorAll('.card, .metric-card, .project-card, .ranking-item');
        if (children.length > 0) {
            tl.from(children, {
                opacity: 0,
                y: 20,
                stagger: 0.05,
                duration: 0.4,
                ease: "power2.out"
            }, "-=0.2");
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // HELPERS
    // ═══════════════════════════════════════════════════════════════

    function createCelebrationOverlay(type = 'default') {
        const overlay = document.createElement('div');
        overlay.className = `celebration-overlay celebration-${type}`;
        overlay.style.cssText = `
            position: fixed;
            inset: 0;
            background: rgba(15, 23, 42, 0.9);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 99999;
            backdrop-filter: blur(8px);
        `;
        return overlay;
    }

    function createXPToast(amount) {
        const toast = document.createElement('div');
        toast.className = 'xp-toast';
        toast.innerHTML = `
            <div class="xp-toast-icon">
                <svg viewBox="0 0 24 24" fill="currentColor" width="24" height="24">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
            </div>
            <div class="xp-toast-content">
                <span class="xp-toast-amount">+${amount}</span>
                <span class="xp-toast-label">XP</span>
            </div>
        `;
        toast.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: linear-gradient(135deg, #6366F1 0%, #4F46E5 100%);
            color: white;
            padding: 16px 24px;
            border-radius: 16px;
            display: flex;
            align-items: center;
            gap: 12px;
            box-shadow: 0 10px 40px rgba(99, 102, 241, 0.4);
            z-index: 99999;
            font-family: var(--font-sans, system-ui);
        `;
        return toast;
    }

    function showCoinToast(amount) {
        const toast = document.createElement('div');
        toast.className = 'coin-toast';
        toast.innerHTML = `
            <span class="coin-toast-icon">🪙</span>
            <span class="coin-toast-amount">+${amount}</span>
            <span class="coin-toast-label">monedas</span>
        `;
        toast.style.cssText = `
            position: fixed;
            top: 80px;
            right: 20px;
            background: linear-gradient(135deg, #F59E0B 0%, #D97706 100%);
            color: white;
            padding: 12px 20px;
            border-radius: 12px;
            display: flex;
            align-items: center;
            gap: 8px;
            box-shadow: 0 8px 30px rgba(245, 158, 11, 0.4);
            z-index: 99999;
            font-family: var(--font-sans, system-ui);
            font-weight: 600;
        `;
        document.body.appendChild(toast);

        if (gsapLoaded && typeof gsap !== 'undefined') {
            gsap.from(toast, { x: 100, opacity: 0, duration: 0.4, ease: "back.out(1.7)" });
            gsap.to(toast, { x: 100, opacity: 0, duration: 0.3, delay: 2, onComplete: () => toast.remove() });
        } else {
            setTimeout(() => toast.remove(), 2500);
        }
    }

    function fireworksBurst() {
        if (!confettiLoaded || typeof confetti === 'undefined') return;

        const duration = 2000;
        const end = Date.now() + duration;

        (function frame() {
            confetti({
                particleCount: 3,
                angle: 60,
                spread: 55,
                origin: { x: 0 },
                colors: ACHIEVEMENT_COLORS.gold
            });
            confetti({
                particleCount: 3,
                angle: 120,
                spread: 55,
                origin: { x: 1 },
                colors: ACHIEVEMENT_COLORS.xp
            });

            if (Date.now() < end) {
                requestAnimationFrame(frame);
            }
        })();
    }

    function playSound(type) {
        // Placeholder para sistema de sonido
        // Se puede implementar con Web Audio API
    }

    // ═══════════════════════════════════════════════════════════════
    // INYECCIÓN DE ESTILOS
    // ═══════════════════════════════════════════════════════════════

    function injectLevelUpStyles() {
        if (document.getElementById('level-up-styles')) return;

        const style = document.createElement('style');
        style.id = 'level-up-styles';
        style.textContent = `
            .level-up-display {
                position: relative;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
            }
            .level-up-ring {
                position: absolute;
                width: 200px;
                height: 200px;
                border: 3px solid rgba(251, 191, 36, 0.3);
                border-radius: 50%;
                border-top-color: #FBBF24;
            }
            .level-up-ring-2 {
                width: 240px;
                height: 240px;
                border-color: rgba(99, 102, 241, 0.2);
                border-top-color: #6366F1;
            }
            .level-up-ring-3 {
                width: 280px;
                height: 280px;
                border-color: rgba(16, 185, 129, 0.15);
                border-top-color: #10B981;
            }
            .level-up-number {
                font-size: 72px;
                font-weight: 800;
                background: linear-gradient(135deg, #FBBF24, #F59E0B);
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
                text-shadow: 0 0 40px rgba(251, 191, 36, 0.5);
                position: relative;
                z-index: 1;
            }
            .level-up-text {
                font-size: 14px;
                letter-spacing: 0.3em;
                color: rgba(255, 255, 255, 0.7);
                margin-top: 8px;
            }
            .level-up-name {
                font-size: 24px;
                font-weight: 600;
                color: white;
                margin-top: 16px;
            }
            .celebration-overlay.fade-out {
                opacity: 0;
                transition: opacity 0.5s ease;
            }
            @keyframes levelUpFallback {
                0% { transform: scale(0); opacity: 0; }
                50% { transform: scale(1.1); }
                100% { transform: scale(1); opacity: 1; }
            }
        `;
        document.head.appendChild(style);
    }

    function injectBadgeUnlockStyles() {
        if (document.getElementById('badge-unlock-styles')) return;

        const style = document.createElement('style');
        style.id = 'badge-unlock-styles';
        style.textContent = `
            .badge-unlock-display {
                position: relative;
                perspective: 1000px;
            }
            .badge-unlock-glow {
                position: absolute;
                width: 300px;
                height: 300px;
                background: radial-gradient(circle, rgba(251, 191, 36, 0.4) 0%, transparent 70%);
                border-radius: 50%;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
            }
            .badge-unlock-card {
                position: relative;
                width: 280px;
                background: linear-gradient(145deg, #1E293B, #0F172A);
                border-radius: 24px;
                padding: 40px 32px;
                text-align: center;
                border: 2px solid rgba(251, 191, 36, 0.3);
                box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
                overflow: hidden;
                transform-style: preserve-3d;
            }
            .badge-unlock-shine {
                position: absolute;
                top: 0;
                left: -100%;
                width: 100%;
                height: 100%;
                background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
            }
            .badge-unlock-icon {
                font-size: 64px;
                margin-bottom: 16px;
            }
            .badge-unlock-label {
                font-size: 11px;
                letter-spacing: 0.2em;
                color: #FBBF24;
                margin-bottom: 8px;
            }
            .badge-unlock-name {
                font-size: 20px;
                font-weight: 700;
                color: white;
                margin-bottom: 8px;
            }
            .badge-unlock-desc {
                font-size: 14px;
                color: rgba(255, 255, 255, 0.6);
            }
        `;
        document.head.appendChild(style);
    }

    function injectStreakStyles() {
        if (document.getElementById('streak-styles')) return;

        const style = document.createElement('style');
        style.id = 'streak-styles';
        style.textContent = `
            .streak-toast {
                position: fixed;
                top: 20px;
                left: 50%;
                transform: translateX(-50%);
                background: linear-gradient(135deg, #F43F5E 0%, #E11D48 100%);
                color: white;
                padding: 16px 32px;
                border-radius: 16px;
                display: flex;
                align-items: center;
                gap: 16px;
                box-shadow: 0 10px 40px rgba(244, 63, 94, 0.4);
                z-index: 99999;
            }
            .streak-flame {
                width: 48px;
                height: 48px;
                position: relative;
            }
            .flame-inner, .flame-outer {
                position: absolute;
                bottom: 0;
                left: 50%;
                transform: translateX(-50%);
                border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%;
            }
            .flame-outer {
                width: 40px;
                height: 50px;
                background: linear-gradient(0deg, #FCD34D 0%, #F59E0B 50%, #DC2626 100%);
                animation: flameOuter 0.5s ease-in-out infinite alternate;
            }
            .flame-inner {
                width: 24px;
                height: 30px;
                background: linear-gradient(0deg, #FEF3C7 0%, #FCD34D 100%);
                animation: flameInner 0.3s ease-in-out infinite alternate;
                z-index: 1;
            }
            @keyframes flameOuter {
                0% { transform: translateX(-50%) scaleY(1) scaleX(1); }
                100% { transform: translateX(-50%) scaleY(1.1) scaleX(0.9); }
            }
            @keyframes flameInner {
                0% { transform: translateX(-50%) scaleY(1); }
                100% { transform: translateX(-50%) scaleY(1.15); }
            }
            .streak-days {
                font-size: 36px;
                font-weight: 800;
            }
            .streak-label {
                font-size: 12px;
                letter-spacing: 0.1em;
                opacity: 0.8;
            }
        `;
        document.head.appendChild(style);
    }

    function injectAchievementModalStyles() {
        if (document.getElementById('achievement-modal-styles')) return;

        const style = document.createElement('style');
        style.id = 'achievement-modal-styles';
        style.textContent = `
            .achievement-modal {
                position: fixed;
                inset: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 99999;
            }
            .achievement-modal-backdrop {
                position: absolute;
                inset: 0;
                background: rgba(15, 23, 42, 0.8);
                backdrop-filter: blur(8px);
            }
            .achievement-modal-content {
                position: relative;
                background: linear-gradient(145deg, #1E293B, #0F172A);
                border-radius: 24px;
                padding: 48px 40px;
                text-align: center;
                max-width: 360px;
                width: 90%;
                border: 2px solid rgba(251, 191, 36, 0.3);
                box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
            }
            .achievement-modal-icon {
                font-size: 64px;
                margin-bottom: 16px;
            }
            .achievement-modal-title {
                font-size: 12px;
                letter-spacing: 0.2em;
                color: #FBBF24;
                margin-bottom: 8px;
                text-transform: uppercase;
            }
            .achievement-modal-name {
                font-size: 24px;
                font-weight: 700;
                color: white;
                margin-bottom: 8px;
            }
            .achievement-modal-desc {
                font-size: 14px;
                color: rgba(255, 255, 255, 0.6);
                margin-bottom: 24px;
                line-height: 1.6;
            }
            .achievement-modal-rewards {
                display: flex;
                justify-content: center;
                gap: 16px;
                margin-bottom: 24px;
            }
            .reward-xp, .reward-coins {
                padding: 8px 16px;
                border-radius: 8px;
                font-weight: 600;
                font-size: 14px;
            }
            .reward-xp {
                background: rgba(99, 102, 241, 0.2);
                color: #818CF8;
            }
            .reward-coins {
                background: rgba(245, 158, 11, 0.2);
                color: #FBBF24;
            }
            .achievement-modal-btn {
                background: linear-gradient(135deg, #FBBF24 0%, #D97706 100%);
                color: #1E293B;
                border: none;
                padding: 14px 40px;
                border-radius: 12px;
                font-size: 16px;
                font-weight: 700;
                cursor: pointer;
                transition: transform 0.2s, box-shadow 0.2s;
            }
            .achievement-modal-btn:hover {
                transform: translateY(-2px);
                box-shadow: 0 8px 24px rgba(251, 191, 36, 0.4);
            }
        `;
        document.head.appendChild(style);
    }

    // ═══════════════════════════════════════════════════════════════
    // INICIALIZACIÓN AUTOMÁTICA
    // ═══════════════════════════════════════════════════════════════

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            init();
            initBadgeTilt();
        });
    } else {
        init();
        initBadgeTilt();
    }

    // API Pública
    return {
        init,
        levelUp,
        unlockBadge,
        gainXP,
        gainCoins,
        streakAnimation,
        achievementComplete,
        pageTransition,
        initBadgeTilt,
        fireworksBurst
    };
})();

// Exportar globalmente
window.AdvancedAnimations = AdvancedAnimations;
