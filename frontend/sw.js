/* Service Worker · Soy Patrimonio
 * Estrategias:
 *  - HTML/navegación: stale-while-revalidate con fallback a caché y a /offline.html
 *  - API (GET): network-first con respuesta JSON offline genérica
 *  - CSS/JS: stale-while-revalidate (rápido + siempre se actualiza en background)
 *  - Imágenes/fuentes: cache-first con revalidación
 *  - CDN (FontAwesome): cache-first largo
 *  - Métodos no-GET (POST/PUT/DELETE): se delegan al navegador (no respondWith)
 */

var SW_VERSION = 'v44-2026-07-07-quita-icono-templo-sol';
var CACHE_STATIC  = 'sp-static-' + SW_VERSION;
var CACHE_PAGES   = 'sp-pages-'  + SW_VERSION;
var CACHE_RUNTIME = 'sp-runtime-' + SW_VERSION;
var CACHE_CDN     = 'sp-cdn-' + SW_VERSION;

var PRECACHE_STATIC = [
    '/',
    '/index.html',
    '/login.html',
    '/Registro.html',
    '/css/global.css',
    '/css/inicio.css',
    '/css/login.css',
    '/css/panel-modern.css',
    '/css/mobile-responsive.css',
    '/js/auth.js',
    '/js/ui.js',
    '/js/global.js',
    '/js/inicio.js',
    '/js/Login.js',
    '/js/comentarios-sitio.js',
    '/js/galeria-home.js',
    '/imagenes/logo_icon.ico',
    '/imagenes/soguis2.png',
    '/imagenes/soguis2.webp',
    '/imagenes/Mapa_Sogamoso.webp',
    '/manifest.json',
    '/offline.html'
];

self.addEventListener('install', function (e) {
    e.waitUntil(
        caches.open(CACHE_STATIC).then(function (cache) {
            // addAll falla si UN solo archivo falla. Hacemos add() individual para tolerar.
            return Promise.all(
                PRECACHE_STATIC.map(function (url) {
                    return cache.add(url).catch(function () { /* ignorar fallo individual */ });
                })
            );
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', function (e) {
    var validKeys = [CACHE_STATIC, CACHE_PAGES, CACHE_RUNTIME, CACHE_CDN];
    e.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(
                keys.filter(function (k) { return validKeys.indexOf(k) === -1; })
                    .map(function (k) { return caches.delete(k); })
            );
        }).then(function () { return self.clients.claim(); })
    );
});

self.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

function staleWhileRevalidate(request, cacheName) {
    return caches.open(cacheName).then(function (cache) {
        return cache.match(request).then(function (cached) {
            var fetchPromise = fetch(request).then(function (response) {
                if (response && response.status === 200 && response.type !== 'opaque') {
                    cache.put(request, response.clone());
                }
                return response;
            }).catch(function () { return cached; });
            return cached || fetchPromise;
        });
    });
}

function cacheFirst(request, cacheName) {
    return caches.open(cacheName).then(function (cache) {
        return cache.match(request).then(function (cached) {
            if (cached) return cached;
            return fetch(request).then(function (response) {
                if (response && response.status === 200) {
                    cache.put(request, response.clone());
                }
                return response;
            });
        });
    });
}

function networkFirstAPI(request) {
    return fetch(request).catch(function () {
        return new Response(
            JSON.stringify({ ok: false, mensaje: 'Sin conexión a internet' }),
            { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
        );
    });
}

self.addEventListener('fetch', function (e) {
    var request = e.request;
    var url = new URL(request.url);

    // Solo GET. POST/PUT/DELETE pasan al navegador directamente.
    if (request.method !== 'GET') return;

    // No cachear extensiones de navegador ni esquemas raros
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

    var sameOrigin = url.origin === self.location.origin;

    // 1) Navegación HTML: network-first (siempre traer la última versión cuando hay
    // red; si no hay red, recién entonces servir desde cache, y como último
    // fallback la página offline). Esto evita que cambios al HTML demoren un
    // refresh extra en aparecer.
    if (request.mode === 'navigate' ||
        (request.headers.get('accept') || '').indexOf('text/html') !== -1) {
        e.respondWith(
            fetch(request).then(function (response) {
                if (response && response.ok) {
                    var clone = response.clone();
                    caches.open(CACHE_PAGES).then(function (cache) {
                        cache.put(request, clone);
                    });
                }
                return response;
            }).catch(function () {
                return caches.match(request).then(function (cached) {
                    if (cached) return cached;
                    return caches.match('/offline.html').then(function (off) {
                        return off || caches.match('/index.html');
                    });
                });
            })
        );
        return;
    }

    // 2) API: network-first
    if (sameOrigin && url.pathname.indexOf('/api/') === 0) {
        e.respondWith(networkFirstAPI(request));
        return;
    }

    // 3) CSS / JS: stale-while-revalidate
    if (sameOrigin && (url.pathname.indexOf('/css/') === 0 || url.pathname.indexOf('/js/') === 0)) {
        e.respondWith(staleWhileRevalidate(request, CACHE_RUNTIME));
        return;
    }

    // 4) Imágenes / fuentes / video: cache-first
    if (sameOrigin && /\.(?:png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|mp4|webm|mp3|ogg)$/i.test(url.pathname)) {
        e.respondWith(cacheFirst(request, CACHE_RUNTIME));
        return;
    }

    // 5) CDN externo (FontAwesome u otros): cache-first largo
    if (!sameOrigin) {
        e.respondWith(cacheFirst(request, CACHE_CDN));
        return;
    }

    // 6) Default: stale-while-revalidate
    e.respondWith(staleWhileRevalidate(request, CACHE_RUNTIME));
});
