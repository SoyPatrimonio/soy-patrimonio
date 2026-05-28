document.addEventListener('DOMContentLoaded', () => {
    initTypeWriterEffect();
    // Las siguientes están definidas en otros scripts (advanced-animations.js,
    // etc.) que no se cargan en todos los colegios; las llamamos solo si existen.
    if (typeof initAnimations === 'function') initAnimations();
    if (typeof initHoverEffects === 'function') initHoverEffects();
    if (typeof initCurrentYear === 'function') initCurrentYear();
});

function initTypeWriterEffect() {
    const heroTitle = document.getElementById('hero-title');
    if (!heroTitle) return;

    const originalText = heroTitle.textContent.trim();
    heroTitle.textContent = '';
    heroTitle.style.borderRight = '3px solid #ffd166';

    let charIndex = 0;

    function typeWriter() {
        if (charIndex < originalText.length) {
            heroTitle.textContent += originalText.charAt(charIndex);
            charIndex++;
            setTimeout(typeWriter, 50);
        } else {
            heroTitle.style.borderRight = 'none';
        }
    }

    // Iniciar después de un breve retraso
    setTimeout(typeWriter, 300);
}