(function initGaleriaHome() {
    let galeriaOffset = 0;
    const galeriaLimit = 12;
    let galeriaTotal = 0;
    let galeriaColegioActual = 'todos';
    let galeriaCargando = false;

    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function renderTrabajoCard(t) {
        const fecha = new Date(t.creado_en).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
        let thumb;
        if (t.archivo_url && /\.(jpg|jpeg|png|gif|webp)$/i.test(t.archivo_url)) {
            thumb = `<img src="${urlSegura(t.archivo_url)}" alt="" loading="lazy" decoding="async">`;
        } else {
            thumb = '<i class="fas fa-file-alt" aria-hidden="true"></i>';
        }
        return `<a href="contenido/ver-trabajo.html?id=${t.id}" class="galeria-trabajo-card">
            <div class="galeria-trabajo-thumb">${thumb}</div>
            <div class="galeria-trabajo-body">
                <h4>${escapeHtml(t.titulo)}</h4>
                <p class="galeria-trabajo-meta"><i class="fas fa-user" aria-hidden="true"></i> ${escapeHtml(t.estudiante || 'Anónimo')} · ${fecha}</p>
                <span class="galeria-trabajo-badge">${escapeHtml(t.categoria || t.colegio || 'General')}</span>
            </div>
        </a>`;
    }

    function cargarGaleria(reset) {
        if (galeriaCargando) return;
        galeriaCargando = true;

        const grid = document.getElementById('galeriaGrid');
        const btnMas = document.getElementById('btnCargarMas');

        if (reset) {
            galeriaOffset = 0;
            grid.innerHTML = '<div class="skeleton skeleton-card"></div>'.repeat(4);
        }

        let url = `/api/galeria?limit=${galeriaLimit}&offset=${galeriaOffset}`;
        if (galeriaColegioActual && galeriaColegioActual !== 'todos') {
            url += `&colegio_id=${galeriaColegioActual}`;
        }

        fetch(url)
            .then(res => res.json())
            .then(data => {
                galeriaCargando = false;

                if (!data.ok) {
                    if (reset) grid.innerHTML = '<div class="galeria-vacia"><i class="fas fa-inbox"></i><p>Error al cargar los trabajos</p></div>';
                    btnMas.style.display = 'none';
                    return;
                }

                galeriaTotal = data.total || 0;
                const trabajos = data.data || [];

                if (reset) grid.innerHTML = '';

                if (trabajos.length === 0 && galeriaOffset === 0) {
                    grid.innerHTML = '<div class="galeria-vacia"><i class="fas fa-inbox"></i><p>Aún no hay trabajos publicados en esta categoría</p></div>';
                    btnMas.style.display = 'none';
                    return;
                }

                grid.insertAdjacentHTML('beforeend', trabajos.map(renderTrabajoCard).join(''));
                galeriaOffset += trabajos.length;

                if (galeriaOffset < galeriaTotal) {
                    btnMas.style.display = 'block';
                    btnMas.disabled = false;
                } else {
                    btnMas.style.display = 'none';
                }
            })
            .catch(err => {
                galeriaCargando = false;
                console.error('Error galería:', err);
                if (reset) grid.innerHTML = '<div class="galeria-vacia"><i class="fas fa-exclamation-triangle"></i><p>Error de conexión</p></div>';
                btnMas.style.display = 'none';
            });
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (typeof Auth !== 'undefined') Auth.mostrarSesionHeader();
        if (typeof UI !== 'undefined') {
            UI.initMenuHamburguesa();
            UI.initScrollTop();
        }

        cargarGaleria(true);

        document.querySelectorAll('.galeria-filtros-home .filtro-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.galeria-filtros-home .filtro-btn').forEach(b => b.classList.remove('activo'));
                btn.classList.add('activo');
                galeriaColegioActual = btn.getAttribute('data-colegio');
                galeriaOffset = 0;
                cargarGaleria(true);
            });
        });

        const btnCargarMas = document.getElementById('btnCargarMas');
        if (btnCargarMas) {
            btnCargarMas.addEventListener('click', () => cargarGaleria(false));
        }
    });

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js')
                .then(reg => console.log('PWA registrada:', reg.scope))
                .catch(err => console.warn('SW error:', err));
        });
    }
})();
