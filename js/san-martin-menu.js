document.addEventListener('DOMContentLoaded', () => {
    initTypeWriterEffect();
    initAnimations();
    initHoverEffects();
    initCurrentYear();
    // Navigation, Mobile Menu, Smooth Scrolling, Page Load Effect handled by global.js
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