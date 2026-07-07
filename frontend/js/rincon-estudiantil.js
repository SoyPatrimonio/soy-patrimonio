// js/rincon-estudiantil.js — Rincón Estudiantil con filtros por colegio

(function() {
    'use strict';

    var rinconOffset = 0;
    var rinconLimit = 12;
    var rinconTotal = 0;
    var rinconColegioActual = 'todos';
    var rinconCargando = false;

    document.addEventListener('DOMContentLoaded', function() {
        // Efecto typewriter en el título
        var heroTitle = document.querySelector('.hero-title');
        if (heroTitle) {
            var originalText = heroTitle.textContent;
            heroTitle.textContent = '';

            var charIndex = 0;
            function typeWriter() {
                if (charIndex < originalText.length) {
                    heroTitle.textContent += originalText.charAt(charIndex);
                    charIndex++;
                    setTimeout(typeWriter, 50);
                }
            }
            setTimeout(typeWriter, 500);
        }

        // Animación de cards
        var cards = document.querySelectorAll('.colegio-card');
        cards.forEach(function(card, index) {
            card.style.animationDelay = (index * 0.3) + 's';
        });

        // Inicializar tabs
        var tabs = document.querySelectorAll('.rincon-tab');
        tabs.forEach(function(tab) {
            tab.addEventListener('click', function() {
                tabs.forEach(function(t) {
                    t.classList.remove('activo');
                });
                tab.classList.add('activo');
                rinconColegioActual = tab.getAttribute('data-colegio');
                rinconOffset = 0;
                cargarTrabajosRincon(true);
            });
        });

        // Botón cargar más
        var btnCargarMas = document.getElementById('btn-cargar-mas');
        if (btnCargarMas) {
            btnCargarMas.addEventListener('click', function() {
                cargarTrabajosRincon(false);
            });
        }

        // Cargar trabajos iniciales
        cargarTrabajosRincon(true);

        // Inicializar header de sesión si Auth está disponible
        if (typeof Auth !== 'undefined') {
            Auth.mostrarSesionHeader();
        }
    });

    function cargarTrabajosRincon(reset) {
        if (rinconCargando) return;
        rinconCargando = true;

        var grid = document.getElementById('grid-trabajos');
        var btnMas = document.getElementById('btn-cargar-mas');

        if (reset) {
            rinconOffset = 0;
            grid.innerHTML =
                '<div class="skeleton skeleton-card"></div>' +
                '<div class="skeleton skeleton-card"></div>' +
                '<div class="skeleton skeleton-card"></div>' +
                '<div class="skeleton skeleton-card"></div>';
        }

        var url = '/api/galeria?limit=' + rinconLimit + '&offset=' + rinconOffset;
        if (rinconColegioActual && rinconColegioActual !== 'todos') {
            url += '&colegio_id=' + rinconColegioActual;
        }

        fetch(url)
            .then(function(res) { return res.json(); })
            .then(function(data) {
                rinconCargando = false;

                if (!data.ok) {
                    if (reset) {
                        grid.innerHTML =
                            '<div style="grid-column:1/-1;text-align:center;padding:3rem;color:#666">' +
                            '<i class="fas fa-exclamation-triangle" style="font-size:2rem;margin-bottom:1rem;display:block;color:#e74c3c"></i>' +
                            'Error al cargar los trabajos</div>';
                    }
                    if (btnMas) btnMas.style.display = 'none';
                    return;
                }

                rinconTotal = data.total || 0;
                var trabajos = data.data || [];

                if (reset) grid.innerHTML = '';

                if (trabajos.length === 0 && rinconOffset === 0) {
                    grid.innerHTML =
                        '<div style="grid-column:1/-1;text-align:center;padding:3rem;color:#666">' +
                        '<i class="fas fa-inbox" style="font-size:2rem;margin-bottom:1rem;display:block;color:#999"></i>' +
                        'Aún no hay trabajos publicados en este colegio</div>';
                    if (btnMas) btnMas.style.display = 'none';
                    return;
                }

                trabajos.forEach(function(t) {
                    grid.innerHTML += renderCardTrabajo(t);
                });

                rinconOffset += trabajos.length;

                if (btnMas) {
                    if (rinconOffset < rinconTotal) {
                        btnMas.style.display = 'inline-flex';
                        btnMas.disabled = false;
                    } else {
                        btnMas.style.display = 'none';
                    }
                }
            })
            .catch(function(err) {
                rinconCargando = false;
                console.error('Error cargando trabajos:', err);
                if (reset) {
                    grid.innerHTML =
                        '<div style="grid-column:1/-1;text-align:center;padding:3rem;color:#666">' +
                        '<i class="fas fa-wifi" style="font-size:2rem;margin-bottom:1rem;display:block;color:#e74c3c"></i>' +
                        'Error de conexión</div>';
                }
                if (btnMas) btnMas.style.display = 'none';
            });
    }

    function renderCardTrabajo(t) {
        var fecha = new Date(t.creado_en).toLocaleDateString('es-CO', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
        var descripcion = (t.descripcion || '').substring(0, 120);
        if ((t.descripcion || '').length > 120) descripcion += '...';

        var esReferencia = t.referencia === true;
        var claseCard = 'card-trabajo' + (esReferencia ? ' card-trabajo--referencia' : '');
        var badgeRef = esReferencia
            ? '<span class="badge-referencia"><i class="fas fa-star"></i> Proyecto de Referencia</span>'
            : '';
        var estrellas = '';
        if (t.estrellas && t.estrellas > 0) {
            estrellas = '<span class="card-estrellas">';
            for (var i = 0; i < t.estrellas; i++) {
                estrellas += '<i class="fas fa-star"></i>';
            }
            estrellas += '</span>';
        }

        var urlDetalle = esReferencia
            ? 'proyecto-juan-lorenzo.html'
            : 'ver-trabajo.html?id=' + t.id;

        return '<article class="' + claseCard + '">' +
            badgeRef +
            '<h3 class="card-titulo">' + escapeHtml(t.titulo) + '</h3>' +
            '<div class="card-meta">' +
            '<span><i class="fas fa-user"></i> ' + escapeHtml(t.estudiante || 'Anónimo') + '</span>' +
            '<span>•</span>' +
            '<span><i class="fas fa-school"></i> ' + escapeHtml(t.colegio || 'Sin colegio') + '</span>' +
            estrellas +
            '</div>' +
            '<p class="card-descripcion">' + escapeHtml(descripcion) + '</p>' +
            '<div class="card-acciones">' +
            '<a href="' + urlDetalle + '" class="btn-oro btn-sm">' +
            '<i class="fas fa-eye"></i> ' + (esReferencia ? 'Ver ejemplo' : 'Ver trabajo completo') + '</a>' +
            '</div></article>';
    }

    function escapeHtml(text) {
        if (!text) return '';
        var div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
})();
