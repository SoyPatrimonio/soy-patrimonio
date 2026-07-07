/**
 * Coin Animation System - Soy Patrimonio
 * Sistema de animaciones de monedas ultra espectacular
 * Con física 3D, partículas, efectos de luz y celebraciones épicas
 */

const CoinAnimation = (function() {
    "use strict";

    let container = null;
    let styleInjected = false;
    let audioContext = null;

    // ═══════════════════════════════════════════════════════════════
    // ESTILOS CSS ÉPICOS
    // ═══════════════════════════════════════════════════════════════
    const styles = `
        /* ═══ CONTENEDOR PRINCIPAL ═══ */
        .coin-celebration-overlay {
            position: fixed;
            inset: 0;
            pointer-events: none;
            z-index: 999999;
            overflow: hidden;
            perspective: 1200px;
        }

        /* ═══ MONEDA 3D CON FÍSICA ═══ */
        .coin-3d {
            position: absolute;
            width: 50px;
            height: 50px;
            transform-style: preserve-3d;
            pointer-events: none;
            will-change: transform;
            filter: drop-shadow(0 10px 20px rgba(201, 162, 39, 0.5));
        }

        .coin-3d-face {
            position: absolute;
            width: 100%;
            height: 100%;
            border-radius: 50%;
            backface-visibility: visible;
        }

        .coin-3d-front {
            background:
                radial-gradient(ellipse at 30% 30%, #fff9e6 0%, transparent 50%),
                radial-gradient(ellipse at 70% 70%, #8a6914 0%, transparent 40%),
                linear-gradient(145deg, #f4d03f 0%, #C9A227 45%, #8a6914 100%);
            box-shadow:
                inset 0 0 20px rgba(255, 255, 255, 0.5),
                inset 0 -5px 15px rgba(138, 105, 20, 0.4),
                0 0 30px rgba(201, 162, 39, 0.6);
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: 'Georgia', serif;
            font-size: 24px;
            font-weight: bold;
            color: #1a1a2e;
            text-shadow: 1px 1px 2px rgba(255, 255, 255, 0.5);
        }

        .coin-3d-front::before {
            content: '';
            position: absolute;
            inset: 3px;
            border-radius: 50%;
            border: 2px solid rgba(138, 105, 20, 0.5);
        }

        .coin-3d-back {
            background:
                radial-gradient(ellipse at 70% 30%, #fff9e6 0%, transparent 50%),
                linear-gradient(325deg, #f4d03f 0%, #C9A227 45%, #8a6914 100%);
            transform: rotateY(180deg);
            box-shadow:
                inset 0 0 20px rgba(255, 255, 255, 0.3),
                inset 0 5px 15px rgba(138, 105, 20, 0.4);
        }

        .coin-3d-back::before {
            content: '★';
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 20px;
            color: #1a1a2e;
        }

        .coin-3d-edge {
            position: absolute;
            width: 100%;
            height: 6px;
            background: linear-gradient(90deg, #8a6914 0%, #C9A227 50%, #8a6914 100%);
            top: 50%;
            transform: translateY(-50%) rotateX(90deg) translateZ(0);
        }

        /* ═══ PARTÍCULAS DE BRILLO ═══ */
        .coin-sparkle {
            position: absolute;
            width: 8px;
            height: 8px;
            pointer-events: none;
        }

        .coin-sparkle::before,
        .coin-sparkle::after {
            content: '';
            position: absolute;
            background: linear-gradient(45deg, #fff9e6, #f4d03f);
        }

        .coin-sparkle::before {
            width: 100%;
            height: 2px;
            top: 50%;
            transform: translateY(-50%);
        }

        .coin-sparkle::after {
            width: 2px;
            height: 100%;
            left: 50%;
            transform: translateX(-50%);
        }

        /* ═══ TRAIL DE LUZ ═══ */
        .coin-trail {
            position: absolute;
            width: 4px;
            height: 30px;
            background: linear-gradient(to bottom, rgba(244, 208, 63, 0.8), transparent);
            border-radius: 2px;
            pointer-events: none;
            filter: blur(2px);
        }

        /* ═══ BANNER DE RECOMPENSA ÉPICO ═══ */
        .coin-reward-epic {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%) scale(0);
            z-index: 1000000;
            text-align: center;
            pointer-events: none;
        }

        .coin-reward-epic.show {
            animation: epicBannerIn 0.8s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }

        .coin-reward-epic.hide {
            animation: epicBannerOut 0.5s ease-in forwards;
        }

        @keyframes epicBannerIn {
            0% {
                transform: translate(-50%, -50%) scale(0) rotate(-15deg);
                opacity: 0;
            }
            50% {
                transform: translate(-50%, -50%) scale(1.1) rotate(3deg);
            }
            100% {
                transform: translate(-50%, -50%) scale(1) rotate(0);
                opacity: 1;
            }
        }

        @keyframes epicBannerOut {
            0% {
                transform: translate(-50%, -50%) scale(1);
                opacity: 1;
            }
            100% {
                transform: translate(-50%, -50%) scale(0.8) translateY(-50px);
                opacity: 0;
            }
        }

        .coin-reward-card {
            background:
                radial-gradient(ellipse at top, rgba(244, 208, 63, 0.15) 0%, transparent 50%),
                linear-gradient(135deg, rgba(26, 26, 46, 0.98) 0%, rgba(22, 33, 62, 0.98) 100%);
            border: 3px solid;
            border-image: linear-gradient(135deg, #f4d03f, #C9A227, #8a6914) 1;
            border-radius: 24px;
            padding: 40px 60px;
            box-shadow:
                0 0 80px rgba(201, 162, 39, 0.4),
                0 25px 80px rgba(0, 0, 0, 0.6),
                inset 0 1px 0 rgba(255, 255, 255, 0.1);
            backdrop-filter: blur(20px);
        }

        .coin-reward-glow {
            position: absolute;
            inset: -20px;
            background: radial-gradient(circle, rgba(201, 162, 39, 0.3) 0%, transparent 70%);
            animation: rewardGlow 2s ease-in-out infinite;
            z-index: -1;
            border-radius: 40px;
        }

        @keyframes rewardGlow {
            0%, 100% { transform: scale(1); opacity: 0.5; }
            50% { transform: scale(1.1); opacity: 0.8; }
        }

        .coin-reward-icon {
            width: 100px;
            height: 100px;
            margin: 0 auto 20px;
            position: relative;
        }

        .coin-reward-icon .main-coin {
            width: 100%;
            height: 100%;
            animation: mainCoinSpin 1.5s ease-in-out infinite;
        }

        @keyframes mainCoinSpin {
            0% { transform: rotateY(0deg) scale(1); }
            25% { transform: rotateY(90deg) scale(1.1); }
            50% { transform: rotateY(180deg) scale(1); }
            75% { transform: rotateY(270deg) scale(1.1); }
            100% { transform: rotateY(360deg) scale(1); }
        }

        .coin-reward-title {
            font-family: 'Playfair Display', 'Georgia', serif;
            font-size: 1.4rem;
            color: rgba(255, 255, 255, 0.8);
            margin-bottom: 8px;
            text-transform: uppercase;
            letter-spacing: 3px;
        }

        .coin-reward-amount {
            font-family: 'Inter', 'Segoe UI', sans-serif;
            font-size: 4rem;
            font-weight: 800;
            background: linear-gradient(135deg, #fff 0%, #f4d03f 50%, #C9A227 100%);
            -webkit-background-clip: text;
            background-clip: text;
            -webkit-text-fill-color: transparent;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 15px;
            line-height: 1;
            text-shadow: 0 0 40px rgba(201, 162, 39, 0.5);
        }

        .coin-reward-amount .coin-mini {
            width: 50px;
            height: 50px;
            filter: drop-shadow(0 0 15px rgba(201, 162, 39, 0.8));
        }

        .coin-reward-reason {
            font-size: 1.1rem;
            color: rgba(255, 255, 255, 0.6);
            margin-top: 15px;
            font-style: italic;
        }

        /* ═══ INDICADOR FLOTANTE DE TOTAL ═══ */
        .coin-total-indicator {
            position: fixed;
            top: 20px;
            right: 20px;
            background:
                linear-gradient(135deg, rgba(26, 26, 46, 0.95) 0%, rgba(22, 33, 62, 0.95) 100%);
            border: 2px solid #C9A227;
            border-radius: 50px;
            padding: 12px 24px;
            display: flex;
            align-items: center;
            gap: 12px;
            z-index: 999998;
            transform: translateX(150%);
            transition: transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
            box-shadow:
                0 10px 40px rgba(0, 0, 0, 0.4),
                0 0 30px rgba(201, 162, 39, 0.3);
        }

        .coin-total-indicator.visible {
            transform: translateX(0);
        }

        .coin-total-indicator.pulse {
            animation: indicatorPulse 0.5s ease;
        }

        @keyframes indicatorPulse {
            0%, 100% { transform: translateX(0) scale(1); }
            50% { transform: translateX(0) scale(1.1); }
        }

        .coin-total-indicator .coin-icon {
            width: 36px;
            height: 36px;
            animation: miniCoinFloat 2s ease-in-out infinite;
        }

        @keyframes miniCoinFloat {
            0%, 100% { transform: translateY(0) rotate(0deg); }
            50% { transform: translateY(-3px) rotate(5deg); }
        }

        .coin-total-indicator .coin-count {
            font-size: 1.5rem;
            font-weight: 800;
            color: #f4d03f;
            text-shadow: 0 0 10px rgba(201, 162, 39, 0.5);
        }

        .coin-total-indicator .coin-label {
            font-size: 0.85rem;
            color: rgba(255, 255, 255, 0.6);
            text-transform: uppercase;
            letter-spacing: 1px;
        }

        /* ═══ EFECTO EXPLOSIÓN ═══ */
        .coin-explosion {
            position: fixed;
            pointer-events: none;
            z-index: 999997;
        }

        .explosion-ring {
            position: absolute;
            border: 3px solid #f4d03f;
            border-radius: 50%;
            animation: ringExpand 1s ease-out forwards;
        }

        @keyframes ringExpand {
            0% {
                width: 0;
                height: 0;
                opacity: 1;
                border-width: 4px;
            }
            100% {
                width: 300px;
                height: 300px;
                margin-left: -150px;
                margin-top: -150px;
                opacity: 0;
                border-width: 1px;
            }
        }

        /* ═══ RAIN EFFECT MEJORADO ═══ */
        .coin-rain-particle {
            position: absolute;
            pointer-events: none;
            will-change: transform;
        }

        /* ═══ SCREEN FLASH ═══ */
        .screen-flash {
            position: fixed;
            inset: 0;
            background: radial-gradient(circle at center, rgba(244, 208, 63, 0.4) 0%, transparent 70%);
            pointer-events: none;
            z-index: 999996;
            animation: screenFlash 0.5s ease-out forwards;
        }

        @keyframes screenFlash {
            0% { opacity: 1; }
            100% { opacity: 0; }
        }

        /* ═══ HEADER COINS MEJORADO ═══ */
        .header-coins-display {
            display: flex;
            align-items: center;
            gap: 10px;
            background: linear-gradient(135deg, rgba(201, 162, 39, 0.15) 0%, rgba(201, 162, 39, 0.05) 100%);
            border: 2px solid rgba(201, 162, 39, 0.3);
            border-radius: 50px;
            padding: 8px 18px;
            cursor: pointer;
            transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
            position: relative;
            overflow: hidden;
        }

        .header-coins-display::before {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.1), transparent);
            transform: translateX(-100%);
            transition: transform 0.6s ease;
        }

        .header-coins-display:hover::before {
            transform: translateX(100%);
        }

        .header-coins-display:hover {
            border-color: #C9A227;
            box-shadow: 0 0 25px rgba(201, 162, 39, 0.4);
            transform: scale(1.05);
        }

        .header-coins-display svg {
            width: 24px;
            height: 24px;
            color: #f4d03f;
            filter: drop-shadow(0 0 5px rgba(201, 162, 39, 0.5));
            transition: transform 0.3s ease;
        }

        .header-coins-display:hover svg {
            transform: rotate(15deg) scale(1.1);
        }

        .header-coins-display span {
            font-weight: 700;
            font-size: 1.1rem;
            color: #f4d03f;
            text-shadow: 0 0 10px rgba(201, 162, 39, 0.3);
        }

        .header-coins-display.coin-gained {
            animation: coinGained 0.6s ease;
        }

        @keyframes coinGained {
            0% { transform: scale(1); }
            30% { transform: scale(1.2); box-shadow: 0 0 40px rgba(201, 162, 39, 0.8); }
            100% { transform: scale(1); }
        }

        .header-coins-display .coin-plus {
            position: absolute;
            right: -10px;
            top: -10px;
            background: #10b981;
            color: white;
            font-size: 0.75rem;
            font-weight: 700;
            padding: 2px 8px;
            border-radius: 20px;
            animation: plusBadge 2s ease forwards;
            pointer-events: none;
        }

        @keyframes plusBadge {
            0% { opacity: 0; transform: scale(0) translateY(10px); }
            20% { opacity: 1; transform: scale(1.2) translateY(0); }
            80% { opacity: 1; transform: scale(1) translateY(0); }
            100% { opacity: 0; transform: scale(0.8) translateY(-20px); }
        }
    `;

    // ═══════════════════════════════════════════════════════════════
    // SVG DE MONEDA DETALLADA
    // ═══════════════════════════════════════════════════════════════
    const coinSVG = `
        <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id="coinGoldMain" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style="stop-color:#fff9e6"/>
                    <stop offset="25%" style="stop-color:#f4d03f"/>
                    <stop offset="50%" style="stop-color:#C9A227"/>
                    <stop offset="75%" style="stop-color:#8a6914"/>
                    <stop offset="100%" style="stop-color:#6b5311"/>
                </linearGradient>
                <linearGradient id="coinShineMain" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" style="stop-color:#ffffff;stop-opacity:0.7"/>
                    <stop offset="50%" style="stop-color:#ffffff;stop-opacity:0"/>
                </linearGradient>
                <radialGradient id="coinInner" cx="30%" cy="30%" r="70%">
                    <stop offset="0%" style="stop-color:#fff9e6;stop-opacity:0.5"/>
                    <stop offset="100%" style="stop-color:#8a6914;stop-opacity:0"/>
                </radialGradient>
                <filter id="coinGlow" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="3" result="blur"/>
                    <feMerge>
                        <feMergeNode in="blur"/>
                        <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                </filter>
            </defs>
            <circle cx="50" cy="50" r="46" fill="url(#coinGoldMain)" stroke="#6b5311" stroke-width="2" filter="url(#coinGlow)"/>
            <circle cx="50" cy="50" r="38" fill="none" stroke="#8a6914" stroke-width="2" opacity="0.6"/>
            <circle cx="50" cy="50" r="46" fill="url(#coinInner)"/>
            <text x="50" y="62" text-anchor="middle" font-family="Georgia, serif" font-size="36" font-weight="bold" fill="#1a1a2e">$</text>
            <ellipse cx="35" cy="35" rx="15" ry="10" fill="url(#coinShineMain)" transform="rotate(-30 35 35)"/>
        </svg>
    `;

    // ═══════════════════════════════════════════════════════════════
    // INICIALIZACIÓN
    // ═══════════════════════════════════════════════════════════════

    function injectStyles() {
        if (styleInjected) return;
        const style = document.createElement('style');
        style.id = 'coin-animation-epic-styles';
        style.textContent = styles;
        document.head.appendChild(style);
        styleInjected = true;
    }

    function createContainer() {
        if (container && document.body.contains(container)) return container;
        container = document.createElement('div');
        container.className = 'coin-celebration-overlay';
        document.body.appendChild(container);
        return container;
    }

    function random(min, max) {
        return Math.random() * (max - min) + min;
    }

    // ═══════════════════════════════════════════════════════════════
    // CREAR MONEDA 3D
    // ═══════════════════════════════════════════════════════════════

    function create3DCoin(size = 50) {
        const coin = document.createElement('div');
        coin.className = 'coin-3d';
        coin.style.width = size + 'px';
        coin.style.height = size + 'px';

        const front = document.createElement('div');
        front.className = 'coin-3d-face coin-3d-front';
        front.innerHTML = '$';

        const back = document.createElement('div');
        back.className = 'coin-3d-face coin-3d-back';

        coin.appendChild(front);
        coin.appendChild(back);

        return coin;
    }

    // ═══════════════════════════════════════════════════════════════
    // LLUVIA DE MONEDAS ÉPICA
    // ═══════════════════════════════════════════════════════════════

    function epicCoinRain(count = 30, duration = 4000) {
        injectStyles();
        createContainer();

        // Screen flash
        const flash = document.createElement('div');
        flash.className = 'screen-flash';
        document.body.appendChild(flash);
        setTimeout(() => flash.remove(), 500);

        // Explosion rings at center
        createExplosion(window.innerWidth / 2, window.innerHeight / 2);

        // Create coins with physics
        for (let i = 0; i < count; i++) {
            setTimeout(() => {
                spawnCoin(duration);
            }, i * 50);
        }

        // Add sparkles
        for (let i = 0; i < count * 2; i++) {
            setTimeout(() => {
                createSparkle();
            }, i * 30);
        }
    }

    function spawnCoin(duration) {
        const coin = create3DCoin(random(35, 55));
        const startX = random(10, 90);

        coin.style.left = startX + '%';
        coin.style.top = '-60px';

        container.appendChild(coin);

        // Physics simulation
        const gravity = 0.3;
        const spinSpeed = random(5, 15);
        const wobble = random(2, 5);
        const horizontalDrift = random(-2, 2);

        let y = -60;
        let velocityY = random(2, 5);
        let rotation = 0;
        let rotationX = random(0, 360);
        let x = 0;
        let time = 0;

        function animate() {
            time += 16;
            velocityY += gravity;
            y += velocityY;
            x += horizontalDrift + Math.sin(time / 200) * wobble;
            rotation += spinSpeed;
            rotationX += spinSpeed / 2;

            coin.style.transform = `
                translateY(${y}px)
                translateX(${x}px)
                rotateY(${rotation}deg)
                rotateX(${rotationX}deg)
                scale(${1 - (y / window.innerHeight) * 0.3})
            `;
            coin.style.opacity = Math.max(0, 1 - (y / window.innerHeight));

            // Add trail
            if (time % 100 < 20 && y > 0 && y < window.innerHeight) {
                createTrail(
                    parseFloat(coin.style.left) / 100 * window.innerWidth + x,
                    y + 25
                );
            }

            if (y < window.innerHeight + 100) {
                requestAnimationFrame(animate);
            } else {
                coin.remove();
            }
        }

        requestAnimationFrame(animate);
    }

    function createTrail(x, y) {
        const trail = document.createElement('div');
        trail.className = 'coin-trail';
        trail.style.left = x + 'px';
        trail.style.top = y + 'px';
        container.appendChild(trail);

        trail.animate([
            { opacity: 0.6, transform: 'scaleY(1)' },
            { opacity: 0, transform: 'scaleY(0.3)' }
        ], {
            duration: 300,
            easing: 'ease-out'
        }).onfinish = () => trail.remove();
    }

    function createSparkle() {
        const sparkle = document.createElement('div');
        sparkle.className = 'coin-sparkle';
        sparkle.style.left = random(5, 95) + '%';
        sparkle.style.top = random(5, 95) + '%';
        sparkle.style.transform = `scale(${random(0.5, 1.5)}) rotate(${random(0, 45)}deg)`;
        container.appendChild(sparkle);

        sparkle.animate([
            { opacity: 0, transform: sparkle.style.transform + ' scale(0)' },
            { opacity: 1, transform: sparkle.style.transform + ' scale(1)', offset: 0.3 },
            { opacity: 0, transform: sparkle.style.transform + ' scale(0.5)' }
        ], {
            duration: random(600, 1200),
            easing: 'ease-out'
        }).onfinish = () => sparkle.remove();
    }

    function createExplosion(x, y) {
        const explosion = document.createElement('div');
        explosion.className = 'coin-explosion';
        explosion.style.left = x + 'px';
        explosion.style.top = y + 'px';

        for (let i = 0; i < 3; i++) {
            const ring = document.createElement('div');
            ring.className = 'explosion-ring';
            ring.style.animationDelay = (i * 150) + 'ms';
            explosion.appendChild(ring);
        }

        document.body.appendChild(explosion);
        setTimeout(() => explosion.remove(), 1500);
    }

    // ═══════════════════════════════════════════════════════════════
    // BANNER DE RECOMPENSA
    // ═══════════════════════════════════════════════════════════════

    function showRewardBanner(amount, reason, totalCoins) {
        injectStyles();

        const banner = document.createElement('div');
        banner.className = 'coin-reward-epic';
        banner.innerHTML = `
            <div class="coin-reward-card">
                <div class="coin-reward-glow"></div>
                <div class="coin-reward-icon">
                    <div class="main-coin">${coinSVG}</div>
                </div>
                <div class="coin-reward-title">¡Ganaste!</div>
                <div class="coin-reward-amount">
                    <span>+${amount}</span>
                    <span class="coin-mini">${coinSVG}</span>
                </div>
                <div class="coin-reward-reason">${reason}</div>
            </div>
        `;

        document.body.appendChild(banner);

        // Trigger animation
        requestAnimationFrame(() => {
            banner.classList.add('show');
        });

        // Hide after delay
        setTimeout(() => {
            banner.classList.remove('show');
            banner.classList.add('hide');
            setTimeout(() => banner.remove(), 500);
        }, 3000);
    }

    // ═══════════════════════════════════════════════════════════════
    // INDICADOR DE TOTAL
    // ═══════════════════════════════════════════════════════════════

    function showTotalIndicator(totalCoins) {
        injectStyles();

        let indicator = document.querySelector('.coin-total-indicator');

        if (!indicator) {
            indicator = document.createElement('div');
            indicator.className = 'coin-total-indicator';
            indicator.innerHTML = `
                <span class="coin-icon">${coinSVG}</span>
                <span class="coin-count">${totalCoins}</span>
                <span class="coin-label">monedas</span>
            `;
            document.body.appendChild(indicator);
        }

        // Update count with animation
        const countEl = indicator.querySelector('.coin-count');
        const currentCount = parseInt(countEl.textContent) || 0;
        animateCount(countEl, currentCount, totalCoins);

        indicator.classList.add('visible');
        indicator.classList.add('pulse');
        setTimeout(() => indicator.classList.remove('pulse'), 500);

        // Hide after delay
        setTimeout(() => {
            indicator.classList.remove('visible');
        }, 5000);
    }

    function animateCount(element, from, to) {
        const duration = 1000;
        const start = performance.now();

        function update(now) {
            const elapsed = now - start;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 4);
            const current = Math.round(from + (to - from) * eased);
            element.textContent = current;

            if (progress < 1) {
                requestAnimationFrame(update);
            }
        }

        requestAnimationFrame(update);
    }

    // ═══════════════════════════════════════════════════════════════
    // ACTUALIZAR HEADER COINS
    // ═══════════════════════════════════════════════════════════════

    function updateHeaderCoins(amount, newTotal) {
        const headerCoins = document.getElementById('headerCoins');
        const countEl = document.getElementById('headerMonedasCount');

        if (!headerCoins || !countEl) return;

        // Animate count
        const currentCount = parseInt(countEl.textContent) || 0;
        animateCount(countEl, currentCount, newTotal);

        // Add gained animation
        headerCoins.classList.add('coin-gained');
        setTimeout(() => headerCoins.classList.remove('coin-gained'), 600);

        // Show plus badge
        const plusBadge = document.createElement('span');
        plusBadge.className = 'coin-plus';
        plusBadge.textContent = '+' + amount;
        headerCoins.appendChild(plusBadge);
        setTimeout(() => plusBadge.remove(), 2000);
    }

    // ═══════════════════════════════════════════════════════════════
    // FUNCIÓN PRINCIPAL: SHOW
    // ═══════════════════════════════════════════════════════════════

    function show(amount, reason, totalCoins) {
        injectStyles();
        createContainer();

        // 1. Epic coin rain
        epicCoinRain(Math.min(amount * 5, 50), 4000);

        // 2. Show reward banner
        setTimeout(() => {
            showRewardBanner(amount, reason, totalCoins);
        }, 300);

        // 3. Show total indicator
        if (totalCoins !== undefined) {
            setTimeout(() => {
                showTotalIndicator(totalCoins);
                updateHeaderCoins(amount, totalCoins);
            }, 3500);
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // QUICK BURST (para acciones menores)
    // ═══════════════════════════════════════════════════════════════

    function burst(x, y, count = 10) {
        injectStyles();
        createContainer();

        createExplosion(x, y);

        for (let i = 0; i < count; i++) {
            const coin = create3DCoin(random(25, 40));
            coin.style.left = x + 'px';
            coin.style.top = y + 'px';

            container.appendChild(coin);

            const angle = (Math.PI * 2 * i) / count;
            const distance = random(80, 150);
            const endX = Math.cos(angle) * distance;
            const endY = Math.sin(angle) * distance;

            coin.animate([
                {
                    transform: 'translate(0, 0) scale(0) rotateY(0deg)',
                    opacity: 1
                },
                {
                    transform: `translate(${endX * 0.5}px, ${endY * 0.5}px) scale(1.2) rotateY(180deg)`,
                    opacity: 1,
                    offset: 0.4
                },
                {
                    transform: `translate(${endX}px, ${endY + 50}px) scale(0.5) rotateY(360deg)`,
                    opacity: 0
                }
            ], {
                duration: random(800, 1200),
                easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)'
            }).onfinish = () => coin.remove();
        }

        // Sparkles
        for (let i = 0; i < count * 2; i++) {
            setTimeout(() => {
                const sparkle = document.createElement('div');
                sparkle.className = 'coin-sparkle';
                sparkle.style.left = (x + random(-50, 50)) + 'px';
                sparkle.style.top = (y + random(-50, 50)) + 'px';
                container.appendChild(sparkle);

                sparkle.animate([
                    { opacity: 0, transform: 'scale(0)' },
                    { opacity: 1, transform: 'scale(1)', offset: 0.3 },
                    { opacity: 0, transform: 'scale(0.5)' }
                ], {
                    duration: 600,
                    easing: 'ease-out'
                }).onfinish = () => sparkle.remove();
            }, i * 30);
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // PUBLIC API
    // ═══════════════════════════════════════════════════════════════

    return {
        show,
        burst,
        updateIndicator: showTotalIndicator,
        updateHeader: updateHeaderCoins,
        rain: epicCoinRain
    };

})();

// Export for modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = CoinAnimation;
}
