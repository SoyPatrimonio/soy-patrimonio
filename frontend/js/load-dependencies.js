/**
 * Load Dependencies - Soy Patrimonio
 * Carga dinámica de GSAP, canvas-confetti y lottie-web
 * Con fallback a CDN si no están disponibles localmente
 */

(function() {
    "use strict";

    const DEPENDENCIES = [
        {
            name: 'gsap',
            global: 'gsap',
            cdnUrl: 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js',
            loaded: false
        },
        {
            name: 'confetti',
            global: 'confetti',
            cdnUrl: 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.2/dist/confetti.browser.min.js',
            loaded: false
        },
        {
            name: 'lottie',
            global: 'lottie',
            cdnUrl: 'https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js',
            loaded: false
        }
    ];

    let loadedCount = 0;
    const callbacks = [];

    function checkIfLoaded(dep) {
        return typeof window[dep.global] !== 'undefined';
    }

    function loadScript(url) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = url;
            script.async = true;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    async function loadDependency(dep) {
        if (checkIfLoaded(dep)) {
            dep.loaded = true;
            return true;
        }

        try {
            await loadScript(dep.cdnUrl);
            dep.loaded = checkIfLoaded(dep);
            if (dep.loaded) {
                console.log(`[Dependencies] ${dep.name} cargado desde CDN`);
            }
            return dep.loaded;
        } catch (error) {
            console.warn(`[Dependencies] Error cargando ${dep.name}:`, error);
            return false;
        }
    }

    async function loadAll() {
        const results = await Promise.all(DEPENDENCIES.map(loadDependency));
        loadedCount = results.filter(r => r).length;

        console.log(`[Dependencies] ${loadedCount}/${DEPENDENCIES.length} dependencias cargadas`);

        // Ejecutar callbacks pendientes
        callbacks.forEach(cb => {
            try {
                cb({
                    gsap: DEPENDENCIES[0].loaded,
                    confetti: DEPENDENCIES[1].loaded,
                    lottie: DEPENDENCIES[2].loaded
                });
            } catch (e) {
                console.error('[Dependencies] Error en callback:', e);
            }
        });

        // Disparar evento global
        window.dispatchEvent(new CustomEvent('dependenciesLoaded', {
            detail: {
                gsap: DEPENDENCIES[0].loaded,
                confetti: DEPENDENCIES[1].loaded,
                lottie: DEPENDENCIES[2].loaded,
                count: loadedCount
            }
        }));
    }

    function onReady(callback) {
        if (loadedCount > 0) {
            callback({
                gsap: DEPENDENCIES[0].loaded,
                confetti: DEPENDENCIES[1].loaded,
                lottie: DEPENDENCIES[2].loaded
            });
        } else {
            callbacks.push(callback);
        }
    }

    function isLoaded(name) {
        const dep = DEPENDENCIES.find(d => d.name === name);
        return dep ? dep.loaded : false;
    }

    // Iniciar carga cuando DOM esté listo
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', loadAll);
    } else {
        loadAll();
    }

    // API pública
    window.DependencyLoader = {
        onReady,
        isLoaded,
        reload: loadAll
    };
})();
