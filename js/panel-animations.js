/**
 * Panel Animations - Soy Patrimonio
 * Sistema de animaciones WOW para paneles de estudiante y profesor
 */

const PanelAnimations = (function() {
    "use strict";

    let initialized = false;
    let particleContainer = null;

    // Detecta entornos de baja capacidad o usuarios que prefieren menos movimiento
    const prefersReducedMotion = typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const lowPowerDevice = typeof navigator !== 'undefined' &&
        (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4 ||
         /Mobi|Android/i.test(navigator.userAgent));

    function scaleCount(n) {
        if (prefersReducedMotion) return 0;
        if (lowPowerDevice) return Math.max(1, Math.round(n * 0.4));
        return n;
    }

    // ═══════════════════════════════════════════════════════════════
    // ESTILOS CSS INYECTADOS
    // ═══════════════════════════════════════════════════════════════
    const styles = `
        /* ═══ VARIABLES DE ANIMACION ═══ */
        :root {
            --anim-primary: #C9A227;
            --anim-secondary: #1a1a2e;
            --anim-success: #10b981;
            --anim-glow: rgba(201, 162, 39, 0.6);
        }

        /* ═══ CONTENEDOR DE PARTICULAS ═══ */
        .particles-overlay {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
            z-index: 99990;
            overflow: hidden;
        }

        /* ═══ ANIMACIONES DE ENTRADA DE CARDS ═══ */
        /* Fallback: visibles por defecto. Solo se animan si el JS marca .panel-anim-ready
           en <html>. Así nada queda invisible si el script tarda en cargar. */
        .panel-anim-ready .card,
        .panel-anim-ready .stat-card,
        .panel-anim-ready .gam-card,
        .panel-anim-ready .welcome-banner {
            opacity: 0;
            transform: translateY(20px);
            animation: cardEntrance 0.45s ease-out forwards;
        }

        .panel-anim-ready .card:nth-child(1),
        .panel-anim-ready .stat-card:nth-child(1) { animation-delay: 0.05s; }
        .panel-anim-ready .card:nth-child(2),
        .panel-anim-ready .stat-card:nth-child(2) { animation-delay: 0.10s; }
        .panel-anim-ready .card:nth-child(3),
        .panel-anim-ready .stat-card:nth-child(3) { animation-delay: 0.15s; }
        .panel-anim-ready .card:nth-child(4),
        .panel-anim-ready .stat-card:nth-child(4) { animation-delay: 0.20s; }
        .panel-anim-ready .card:nth-child(5),
        .panel-anim-ready .stat-card:nth-child(5) { animation-delay: 0.25s; }
        .panel-anim-ready .card:nth-child(6),
        .panel-anim-ready .stat-card:nth-child(6) { animation-delay: 0.30s; }

        @keyframes cardEntrance {
            0% {
                opacity: 0;
                transform: translateY(20px);
            }
            100% {
                opacity: 1;
                transform: translateY(0);
            }
        }

        /* ═══ HOVER SUAVE EN CARDS (sin 3D para evitar saltos) ═══ */
        .card, .stat-card, .gam-card {
            transition: transform 0.25s ease, box-shadow 0.25s ease;
        }

        @media (hover: hover) {
            .card:hover, .stat-card:hover, .gam-card:hover {
                transform: translateY(-4px);
                box-shadow: 0 12px 28px rgba(0, 0, 0, 0.15);
            }
        }

        /* ═══ EFECTO GLOW PULSANTE ═══ */
        .glow-pulse {
            animation: glowPulse 2s ease-in-out infinite;
        }

        @keyframes glowPulse {
            0%, 100% { box-shadow: 0 0 5px var(--anim-glow), 0 0 10px var(--anim-glow); }
            50% { box-shadow: 0 0 20px var(--anim-glow), 0 0 40px var(--anim-glow), 0 0 60px var(--anim-glow); }
        }

        /* ═══ WELCOME BANNER ═══ */
        .panel-anim-ready .welcome-banner {
            position: relative;
            overflow: hidden;
            animation: welcomeSlide 0.55s ease-out forwards;
        }

        /* Shimmer corre solo una vez al cargar para no consumir CPU constante */
        .panel-anim-ready .welcome-banner::before {
            content: '';
            position: absolute;
            top: -50%;
            left: -50%;
            width: 200%;
            height: 200%;
            background: linear-gradient(
                45deg,
                transparent 40%,
                rgba(255, 255, 255, 0.1) 50%,
                transparent 60%
            );
            animation: shimmer 2.5s ease-out 0.4s 1;
            pointer-events: none;
        }

        @keyframes welcomeSlide {
            0% {
                opacity: 0;
                transform: translateY(-12px);
            }
            100% {
                opacity: 1;
                transform: translateY(0);
            }
        }

        @keyframes shimmer {
            0% { transform: translateX(-100%) rotate(25deg); }
            100% { transform: translateX(100%) rotate(25deg); }
        }

        /* ═══ CONTADOR ANIMADO ═══ */
        .stat-value, .stat-number, .counter-animate {
            display: inline-block;
            transition: transform 0.3s ease;
        }

        .stat-value.counting, .stat-number.counting {
            animation: countPop 0.3s ease;
        }

        @keyframes countPop {
            0% { transform: scale(1); }
            50% { transform: scale(1.3); color: var(--anim-primary); }
            100% { transform: scale(1); }
        }

        /* ═══ CONFETTI ═══ */
        .confetti-piece {
            position: fixed;
            width: 12px;
            height: 12px;
            pointer-events: none;
            z-index: 99999;
            will-change: transform;
        }

        /* ═══ PARTICULAS FLOTANTES ═══ */
        .floating-particle {
            position: absolute;
            border-radius: 50%;
            pointer-events: none;
            opacity: 0;
            animation: floatUp 4s ease-out forwards;
        }

        @keyframes floatUp {
            0% {
                opacity: 0;
                transform: translateY(0) scale(0);
            }
            10% {
                opacity: 1;
                transform: translateY(-20px) scale(1);
            }
            90% {
                opacity: 0.8;
            }
            100% {
                opacity: 0;
                transform: translateY(-200px) scale(0.5);
            }
        }

        /* ═══ LEVEL UP CELEBRATION ═══ */
        .level-up-overlay {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: radial-gradient(circle at center, rgba(201, 162, 39, 0.3) 0%, transparent 70%);
            z-index: 99997;
            pointer-events: none;
            animation: levelUpFlash 1.5s ease-out forwards;
        }

        @keyframes levelUpFlash {
            0% { opacity: 0; }
            20% { opacity: 1; }
            100% { opacity: 0; }
        }

        .level-up-badge {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%) scale(0);
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
            border: 4px solid #C9A227;
            border-radius: 20px;
            padding: 40px 60px;
            text-align: center;
            z-index: 99998;
            box-shadow: 0 0 100px rgba(201, 162, 39, 0.5),
                        0 20px 60px rgba(0, 0, 0, 0.5);
            animation: badgeAppear 0.8s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }

        @keyframes badgeAppear {
            0% { transform: translate(-50%, -50%) scale(0) rotate(-10deg); }
            60% { transform: translate(-50%, -50%) scale(1.1) rotate(3deg); }
            100% { transform: translate(-50%, -50%) scale(1) rotate(0deg); }
        }

        .level-up-badge.hiding {
            animation: badgeDisappear 0.5s ease-in forwards;
        }

        @keyframes badgeDisappear {
            0% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
            100% { transform: translate(-50%, -50%) scale(0.5) translateY(-50px); opacity: 0; }
        }

        .level-up-badge .crown-icon {
            font-size: 4rem;
            animation: crownBounce 0.6s ease 4;
            display: block;
            margin-bottom: 15px;
        }

        @keyframes crownBounce {
            0%, 100% { transform: translateY(0) rotate(-5deg); }
            50% { transform: translateY(-10px) rotate(5deg); }
        }

        .level-up-badge h2 {
            font-family: 'Playfair Display', serif;
            font-size: 2rem;
            color: #C9A227;
            margin: 0 0 10px;
            text-shadow: 0 0 20px rgba(201, 162, 39, 0.5);
        }

        .level-up-badge .level-number {
            font-size: 4rem;
            font-weight: 800;
            color: #fff;
            text-shadow: 0 0 30px rgba(255, 255, 255, 0.5);
        }

        .level-up-badge .level-name {
            font-size: 1.2rem;
            color: rgba(255, 255, 255, 0.8);
            margin-top: 10px;
        }

        /* ═══ ACHIEVEMENT UNLOCK ═══ */
        .achievement-popup {
            position: fixed;
            top: 20px;
            right: -400px;
            width: 350px;
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
            border-left: 4px solid #C9A227;
            border-radius: 12px;
            padding: 20px;
            z-index: 99995;
            box-shadow: 0 10px 40px rgba(0, 0, 0, 0.4),
                        0 0 20px rgba(201, 162, 39, 0.2);
            animation: achievementSlide 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }

        .achievement-popup.hiding {
            animation: achievementSlideOut 0.4s ease-in forwards;
        }

        @keyframes achievementSlide {
            0% { right: -400px; }
            100% { right: 20px; }
        }

        @keyframes achievementSlideOut {
            0% { right: 20px; opacity: 1; }
            100% { right: -400px; opacity: 0; }
        }

        .achievement-popup .achievement-header {
            display: flex;
            align-items: center;
            gap: 15px;
            margin-bottom: 10px;
        }

        .achievement-popup .achievement-icon {
            width: 60px;
            height: 60px;
            background: linear-gradient(135deg, #C9A227 0%, #9a7b0a 100%);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 1.8rem;
            animation: iconPulse 1s ease 3;
        }

        @keyframes iconPulse {
            0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(201, 162, 39, 0.4); }
            50% { transform: scale(1.1); box-shadow: 0 0 0 15px rgba(201, 162, 39, 0); }
        }

        .achievement-popup .achievement-text h4 {
            color: #C9A227;
            font-size: 0.9rem;
            margin: 0;
            text-transform: uppercase;
            letter-spacing: 1px;
        }

        .achievement-popup .achievement-text h3 {
            color: #fff;
            font-size: 1.3rem;
            margin: 5px 0 0;
        }

        .achievement-popup .achievement-description {
            color: rgba(255, 255, 255, 0.7);
            font-size: 0.9rem;
            margin: 0;
        }

        /* ═══ SUCCESS RIPPLE ═══ */
        .success-ripple {
            position: relative;
            overflow: hidden;
        }

        .success-ripple::after {
            content: '';
            position: absolute;
            top: 50%;
            left: 50%;
            width: 0;
            height: 0;
            background: radial-gradient(circle, rgba(16, 185, 129, 0.4) 0%, transparent 70%);
            border-radius: 50%;
            transform: translate(-50%, -50%);
            animation: rippleExpand 0.8s ease-out forwards;
        }

        @keyframes rippleExpand {
            0% { width: 0; height: 0; opacity: 1; }
            100% { width: 500px; height: 500px; opacity: 0; }
        }

        /* ═══ SHAKE ANIMATION ═══ */
        .shake-error {
            animation: shakeError 0.5s ease;
        }

        @keyframes shakeError {
            0%, 100% { transform: translateX(0); }
            20% { transform: translateX(-10px); }
            40% { transform: translateX(10px); }
            60% { transform: translateX(-10px); }
            80% { transform: translateX(10px); }
        }

        /* ═══ SKELETON LOADING ═══ */
        .skeleton-loading {
            background: linear-gradient(
                90deg,
                rgba(255, 255, 255, 0.05) 25%,
                rgba(255, 255, 255, 0.15) 50%,
                rgba(255, 255, 255, 0.05) 75%
            );
            background-size: 200% 100%;
            animation: skeletonWave 1.5s infinite;
        }

        @keyframes skeletonWave {
            0% { background-position: 200% 0; }
            100% { background-position: -200% 0; }
        }

        /* ═══ BADGE EARNED ═══ */
        .badge-earned {
            animation: badgeEarned 0.6s cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        @keyframes badgeEarned {
            0% { transform: scale(0) rotate(-180deg); }
            60% { transform: scale(1.2) rotate(10deg); }
            100% { transform: scale(1) rotate(0deg); }
        }

        /* ═══ PROGRESS BAR FILL ═══ */
        .progress-fill-animate {
            animation: progressFill 1s ease-out forwards;
            transform-origin: left;
        }

        @keyframes progressFill {
            0% { transform: scaleX(0); }
            100% { transform: scaleX(1); }
        }

        /* ═══ NOTIFICATION BELL ═══ */
        .notification-ring {
            animation: bellRing 0.5s ease;
        }

        @keyframes bellRing {
            0%, 100% { transform: rotate(0); }
            20% { transform: rotate(15deg); }
            40% { transform: rotate(-15deg); }
            60% { transform: rotate(10deg); }
            80% { transform: rotate(-10deg); }
        }

        /* ═══ FLOATING ACTION BUTTON ═══ */
        .fab-animate {
            animation: fabBounce 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        @keyframes fabBounce {
            0% { transform: scale(0) rotate(-45deg); }
            60% { transform: scale(1.2) rotate(10deg); }
            100% { transform: scale(1) rotate(0deg); }
        }

        /* ═══ SPARKLES ═══ */
        .sparkle {
            position: absolute;
            pointer-events: none;
            animation: sparkleAnim 0.8s ease-out forwards;
        }

        @keyframes sparkleAnim {
            0% { transform: scale(0) rotate(0deg); opacity: 1; }
            50% { transform: scale(1) rotate(180deg); opacity: 1; }
            100% { transform: scale(0) rotate(360deg); opacity: 0; }
        }

        /* ═══ TOAST MEJORADO ═══ */
        .wow-toast {
            position: fixed;
            bottom: 30px;
            left: 50%;
            transform: translateX(-50%) translateY(100px);
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
            border: 2px solid;
            border-radius: 50px;
            padding: 15px 30px;
            display: flex;
            align-items: center;
            gap: 12px;
            z-index: 99994;
            box-shadow: 0 10px 40px rgba(0, 0, 0, 0.4);
            animation: toastSlideUp 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }

        .wow-toast.success { border-color: #10b981; }
        .wow-toast.error { border-color: #ef4444; }
        .wow-toast.info { border-color: #3b82f6; }
        .wow-toast.warning { border-color: #f59e0b; }

        .wow-toast.hiding {
            animation: toastSlideDown 0.4s ease-in forwards;
        }

        @keyframes toastSlideUp {
            0% { transform: translateX(-50%) translateY(100px); opacity: 0; }
            100% { transform: translateX(-50%) translateY(0); opacity: 1; }
        }

        @keyframes toastSlideDown {
            0% { transform: translateX(-50%) translateY(0); opacity: 1; }
            100% { transform: translateX(-50%) translateY(100px); opacity: 0; }
        }

        .wow-toast .toast-icon {
            font-size: 1.5rem;
        }

        .wow-toast .toast-message {
            color: #fff;
            font-weight: 500;
        }

        /* ═══ STARS BACKGROUND ═══ */
        .stars-bg {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            pointer-events: none;
            z-index: -1;
            overflow: hidden;
        }

        .star {
            position: absolute;
            background: #fff;
            border-radius: 50%;
            animation: twinkle var(--duration) ease-in-out infinite;
            animation-delay: var(--delay);
        }

        @keyframes twinkle {
            0%, 100% { opacity: 0.3; transform: scale(1); }
            50% { opacity: 1; transform: scale(1.2); }
        }

        /* ═══ TYPING EFFECT ═══ */
        .typing-effect {
            overflow: hidden;
            border-right: 2px solid #C9A227;
            white-space: nowrap;
            animation: typing 2s steps(30, end), blinkCursor 0.75s step-end infinite;
        }

        @keyframes typing {
            from { width: 0; }
            to { width: 100%; }
        }

        @keyframes blinkCursor {
            from, to { border-color: transparent; }
            50% { border-color: #C9A227; }
        }

        /* ═══ MORPH BUTTON ═══ */
        .morph-button {
            transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        .morph-button:active {
            transform: scale(0.95);
        }

        .morph-button.loading {
            width: 50px !important;
            border-radius: 50% !important;
            padding: 15px !important;
        }

        .morph-button.success {
            background: #10b981 !important;
            border-color: #10b981 !important;
        }

        /* ═══ COUNTER FLIP ═══ */
        .counter-flip {
            perspective: 500px;
        }

        .counter-flip .digit {
            display: inline-block;
            animation: digitFlip 0.4s ease-out;
        }

        @keyframes digitFlip {
            0% { transform: rotateX(-90deg); opacity: 0; }
            100% { transform: rotateX(0deg); opacity: 1; }
        }

        /* ═══ ACCESIBILIDAD: respetar reduced motion ═══ */
        @media (prefers-reduced-motion: reduce) {
            *, *::before, *::after {
                animation-duration: 0.01ms !important;
                animation-iteration-count: 1 !important;
                transition-duration: 0.01ms !important;
            }
            .panel-anim-ready .card,
            .panel-anim-ready .stat-card,
            .panel-anim-ready .gam-card,
            .panel-anim-ready .welcome-banner {
                opacity: 1 !important;
                transform: none !important;
            }
        }
    `;

    // ═══════════════════════════════════════════════════════════════
    // FUNCIONES DE UTILIDAD
    // ═══════════════════════════════════════════════════════════════

    function injectStyles() {
        if (document.getElementById('panel-animations-styles')) return;
        const styleEl = document.createElement('style');
        styleEl.id = 'panel-animations-styles';
        styleEl.textContent = styles;
        document.head.appendChild(styleEl);
    }

    function createParticleContainer() {
        if (particleContainer) return particleContainer;
        particleContainer = document.createElement('div');
        particleContainer.className = 'particles-overlay';
        document.body.appendChild(particleContainer);
        return particleContainer;
    }

    function randomBetween(min, max) {
        return Math.random() * (max - min) + min;
    }

    // ═══════════════════════════════════════════════════════════════
    // CONFETTI
    // ═══════════════════════════════════════════════════════════════

    function confetti(options = {}) {
        const defaults = {
            count: 100,
            colors: ['#C9A227', '#f4d03f', '#10b981', '#3b82f6', '#ef4444', '#8b5cf6'],
            duration: 3000,
            spread: 60
        };
        const config = { ...defaults, ...options };
        config.count = scaleCount(config.count);
        if (config.count <= 0) return;

        createParticleContainer();

        for (let i = 0; i < config.count; i++) {
            const piece = document.createElement('div');
            piece.className = 'confetti-piece';

            const color = config.colors[Math.floor(Math.random() * config.colors.length)];
            const isCircle = Math.random() > 0.5;

            piece.style.cssText = `
                left: ${randomBetween(20, 80)}%;
                top: -20px;
                background: ${color};
                ${isCircle ? 'border-radius: 50%;' : 'border-radius: 2px;'}
                width: ${randomBetween(8, 14)}px;
                height: ${randomBetween(8, 14)}px;
            `;

            particleContainer.appendChild(piece);

            const endX = randomBetween(-config.spread, config.spread);
            const endY = window.innerHeight + 50;
            const rotation = randomBetween(-720, 720);
            const duration = randomBetween(config.duration * 0.7, config.duration);

            setTimeout(() => {
                piece.animate([
                    { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
                    { transform: `translate(${endX}px, ${endY}px) rotate(${rotation}deg)`, opacity: 0 }
                ], {
                    duration: duration,
                    easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)'
                }).onfinish = () => piece.remove();
            }, i * 15);
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // LEVEL UP CELEBRATION
    // ═══════════════════════════════════════════════════════════════

    const NIVEL_NOMBRES = [
        '', 'Aprendiz', 'Explorador Novato', 'Explorador',
        'Investigador', 'Guardian', 'Sabio', 'Maestro', 'Leyenda'
    ];

    function levelUp(nivel, callback) {
        // Flash overlay
        const overlay = document.createElement('div');
        overlay.className = 'level-up-overlay';
        document.body.appendChild(overlay);

        // Badge
        const badge = document.createElement('div');
        badge.className = 'level-up-badge';
        badge.innerHTML = `
            <span class="crown-icon">👑</span>
            <h2>¡SUBISTE DE NIVEL!</h2>
            <div class="level-number">${nivel}</div>
            <div class="level-name">${NIVEL_NOMBRES[nivel] || 'Nivel ' + nivel}</div>
        `;
        document.body.appendChild(badge);

        // Confetti explosion
        confetti({ count: 150, duration: 4000 });

        // Sound effect (if available)
        playSound('levelup');

        setTimeout(() => {
            overlay.remove();
        }, 1500);

        setTimeout(() => {
            badge.classList.add('hiding');
            setTimeout(() => {
                badge.remove();
                if (callback) callback();
            }, 500);
        }, 3500);
    }

    // ═══════════════════════════════════════════════════════════════
    // ACHIEVEMENT UNLOCK
    // ═══════════════════════════════════════════════════════════════

    function achievement(icon, title, description) {
        const popup = document.createElement('div');
        popup.className = 'achievement-popup';
        popup.innerHTML = `
            <div class="achievement-header">
                <div class="achievement-icon">${icon}</div>
                <div class="achievement-text">
                    <h4>Logro Desbloqueado</h4>
                    <h3>${title}</h3>
                </div>
            </div>
            <p class="achievement-description">${description}</p>
        `;
        document.body.appendChild(popup);

        // Mini confetti burst
        createSparkles(popup, 10);
        playSound('achievement');

        setTimeout(() => {
            popup.classList.add('hiding');
            setTimeout(() => popup.remove(), 400);
        }, 4000);
    }

    // ═══════════════════════════════════════════════════════════════
    // SPARKLES
    // ═══════════════════════════════════════════════════════════════

    function createSparkles(element, count = 5) {
        count = scaleCount(count);
        if (count <= 0) return;
        const rect = element.getBoundingClientRect();

        for (let i = 0; i < count; i++) {
            const sparkle = document.createElement('div');
            sparkle.className = 'sparkle';
            sparkle.innerHTML = '✨';
            sparkle.style.cssText = `
                left: ${rect.left + randomBetween(0, rect.width)}px;
                top: ${rect.top + randomBetween(0, rect.height)}px;
                font-size: ${randomBetween(12, 24)}px;
                z-index: 99999;
            `;
            document.body.appendChild(sparkle);

            setTimeout(() => sparkle.remove(), 800);
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // COUNTER ANIMATION
    // ═══════════════════════════════════════════════════════════════

    function animateCounter(element, start, end, duration = 1000) {
        if (!element) return;

        const startTime = performance.now();
        const diff = end - start;

        function update(currentTime) {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);

            // Easing function
            const easeOut = 1 - Math.pow(1 - progress, 3);
            const current = Math.floor(start + diff * easeOut);

            element.textContent = current.toLocaleString();

            if (progress < 1) {
                requestAnimationFrame(update);
            } else {
                element.classList.add('counting');
                setTimeout(() => element.classList.remove('counting'), 300);
            }
        }

        requestAnimationFrame(update);
    }

    // ═══════════════════════════════════════════════════════════════
    // TOAST NOTIFICATIONS
    // ═══════════════════════════════════════════════════════════════

    function toast(message, type = 'success', duration = 3000) {
        const icons = {
            success: '✅',
            error: '❌',
            info: 'ℹ️',
            warning: '⚠️'
        };

        const toastEl = document.createElement('div');
        toastEl.className = `wow-toast ${type}`;
        toastEl.innerHTML = `
            <span class="toast-icon">${icons[type] || '📢'}</span>
            <span class="toast-message">${message}</span>
        `;
        document.body.appendChild(toastEl);

        setTimeout(() => {
            toastEl.classList.add('hiding');
            setTimeout(() => toastEl.remove(), 400);
        }, duration);
    }

    // ═══════════════════════════════════════════════════════════════
    // SUCCESS RIPPLE
    // ═══════════════════════════════════════════════════════════════

    function successRipple(element) {
        if (!element) return;
        element.classList.add('success-ripple');
        setTimeout(() => element.classList.remove('success-ripple'), 800);
    }

    // ═══════════════════════════════════════════════════════════════
    // SHAKE ERROR
    // ═══════════════════════════════════════════════════════════════

    function shakeError(element) {
        if (!element) return;
        element.classList.add('shake-error');
        setTimeout(() => element.classList.remove('shake-error'), 500);
    }

    // ═══════════════════════════════════════════════════════════════
    // FLOATING PARTICLES
    // ═══════════════════════════════════════════════════════════════

    function floatingParticles(x, y, count = 8, colors = ['#C9A227', '#f4d03f']) {
        count = scaleCount(count);
        if (count <= 0) return;
        createParticleContainer();

        for (let i = 0; i < count; i++) {
            const particle = document.createElement('div');
            particle.className = 'floating-particle';

            const color = colors[Math.floor(Math.random() * colors.length)];
            const size = randomBetween(6, 12);
            const offsetX = randomBetween(-30, 30);

            particle.style.cssText = `
                left: ${x + offsetX}px;
                top: ${y}px;
                width: ${size}px;
                height: ${size}px;
                background: ${color};
                animation-delay: ${i * 0.1}s;
            `;

            particleContainer.appendChild(particle);
            setTimeout(() => particle.remove(), 4000);
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // STARS BACKGROUND
    // ═══════════════════════════════════════════════════════════════

    function createStarsBackground(container, count = 50) {
        count = scaleCount(count);
        if (count <= 0) return;
        const starsDiv = document.createElement('div');
        starsDiv.className = 'stars-bg';

        for (let i = 0; i < count; i++) {
            const star = document.createElement('div');
            star.className = 'star';
            star.style.cssText = `
                left: ${randomBetween(0, 100)}%;
                top: ${randomBetween(0, 100)}%;
                width: ${randomBetween(1, 3)}px;
                height: ${randomBetween(1, 3)}px;
                --duration: ${randomBetween(2, 5)}s;
                --delay: ${randomBetween(0, 3)}s;
            `;
            starsDiv.appendChild(star);
        }

        (container || document.body).appendChild(starsDiv);
    }

    // ═══════════════════════════════════════════════════════════════
    // NOTIFICATION BELL RING
    // ═══════════════════════════════════════════════════════════════

    function ringBell(element) {
        if (!element) return;
        element.classList.add('notification-ring');
        setTimeout(() => element.classList.remove('notification-ring'), 500);
    }

    // ═══════════════════════════════════════════════════════════════
    // MORPH BUTTON
    // ═══════════════════════════════════════════════════════════════

    function morphButton(button, state) {
        if (!button) return;

        button.classList.add('morph-button');

        if (state === 'loading') {
            button.dataset.originalText = button.innerHTML;
            button.classList.add('loading');
            button.innerHTML = '<span class="spinner"></span>';
        } else if (state === 'success') {
            button.classList.remove('loading');
            button.classList.add('success');
            button.innerHTML = '✓';
            confetti({ count: 30 });
            setTimeout(() => {
                button.classList.remove('success');
                button.innerHTML = button.dataset.originalText || 'Enviar';
            }, 2000);
        } else if (state === 'error') {
            button.classList.remove('loading');
            button.innerHTML = '✗';
            shakeError(button);
            setTimeout(() => {
                button.innerHTML = button.dataset.originalText || 'Enviar';
            }, 2000);
        } else {
            button.classList.remove('loading', 'success');
            button.innerHTML = button.dataset.originalText || 'Enviar';
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // SOUND EFFECTS
    // ═══════════════════════════════════════════════════════════════

    const sounds = {};

    function playSound(name) {
        // Placeholder - uncomment if you want to add sounds
        // if (!sounds[name]) {
        //     sounds[name] = new Audio(`/sounds/${name}.mp3`);
        // }
        // sounds[name].currentTime = 0;
        // sounds[name].play().catch(() => {});
    }

    // ═══════════════════════════════════════════════════════════════
    // WELCOME ANIMATION
    // ═══════════════════════════════════════════════════════════════

    function welcomeAnimation() {
        const welcome = document.querySelector('.welcome-banner');
        if (welcome) {
            confetti({ count: 50, duration: 2500, spread: 40 });
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // BADGE ANIMATION
    // ═══════════════════════════════════════════════════════════════

    function animateBadge(element) {
        if (!element) return;
        element.classList.add('badge-earned');
        createSparkles(element, 8);
        setTimeout(() => element.classList.remove('badge-earned'), 600);
    }

    // ═══════════════════════════════════════════════════════════════
    // CELEBRATION (COMBO)
    // ═══════════════════════════════════════════════════════════════

    function celebrate(type = 'small') {
        if (type === 'small') {
            confetti({ count: 30, duration: 2000 });
        } else if (type === 'medium') {
            confetti({ count: 80, duration: 3000 });
            toast('¡Excelente trabajo!', 'success');
        } else if (type === 'big') {
            confetti({ count: 150, duration: 4000 });
            setTimeout(() => confetti({ count: 100, duration: 3500 }), 500);
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // GLOW EFFECT
    // ═══════════════════════════════════════════════════════════════

    function addGlow(element, duration = 3000) {
        if (!element) return;
        element.classList.add('glow-pulse');
        if (duration > 0) {
            setTimeout(() => element.classList.remove('glow-pulse'), duration);
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════════

    function init() {
        if (initialized) return;
        injectStyles();
        createParticleContainer();
        initialized = true;

        // Marca el documento como listo para animaciones. Sin esta clase
        // las cards quedan visibles por defecto (fallback seguro).
        if (!prefersReducedMotion) {
            document.documentElement.classList.add('panel-anim-ready');
        }

        // Auto-animate on load
        if (!prefersReducedMotion) {
            setTimeout(welcomeAnimation, 300);
        }
    }

    // Auto-init on DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // ═══════════════════════════════════════════════════════════════
    // PUBLIC API
    // ═══════════════════════════════════════════════════════════════

    return {
        init,
        confetti,
        levelUp,
        achievement,
        toast,
        successRipple,
        shakeError,
        floatingParticles,
        createSparkles,
        animateCounter,
        createStarsBackground,
        ringBell,
        morphButton,
        celebrate,
        addGlow,
        animateBadge
    };

})();

// Export for modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PanelAnimations;
}
