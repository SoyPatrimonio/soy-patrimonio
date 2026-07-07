(function initComentariosSitio() {
    const formWrap = document.getElementById("comentarioFormWrap");
    const form = document.getElementById("comentarioForm");
    const aviso = document.getElementById("comentarioAviso");
    const lista = document.getElementById("listaComentarios");
    const alerta = document.getElementById("comentarioAlerta");
    if (!formWrap || !lista) return;

    const esEstudiante = typeof Auth !== "undefined" && Auth.isLoggedIn && Auth.isLoggedIn("estudiante");
    form.hidden = !esEstudiante;
    aviso.hidden = esEstudiante;

    function esc(t) {
        const d = document.createElement("div");
        d.textContent = t || "";
        return d.innerHTML;
    }

    function mostrarAviso(msg, tipo) {
        const color = tipo === "error" ? "#a33" : "#1a1a2e";
        alerta.innerHTML = `<p style="color:${color};text-align:right;font-size:.9rem;margin:0;">${esc(msg)}</p>`;
        setTimeout(() => { alerta.innerHTML = ""; }, 3500);
    }

    async function cargar() {
        try {
            const res = await fetch("/api/comentarios-sitio");
            const datos = await res.json();
            if (!datos.ok || !Array.isArray(datos.comentarios) || datos.comentarios.length === 0) {
                lista.innerHTML = `<p style="text-align:center;color:#6b5a2a;font-style:italic;">Todavía no hay comentarios. ¡Sé el primero!</p>`;
                return;
            }
            lista.innerHTML = datos.comentarios.map(c => {
                const fecha = c.creado_en
                    ? new Date(c.creado_en).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" })
                    : "";
                return `
                    <article class="comentario-card">
                        <header class="comentario-card__header">
                            <strong class="comentario-card__autor">${esc(c.nombre || "Anónimo")}</strong>
                            <span class="comentario-card__fecha">${fecha}</span>
                        </header>
                        <p class="comentario-card__texto">${esc(c.mensaje)}</p>
                    </article>
                `;
            }).join("");
        } catch (e) {
            lista.innerHTML = `<p style="text-align:center;color:#6b5a2a;">No se pudieron cargar los comentarios.</p>`;
        }
    }

    if (form) {
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const texto = document.getElementById("comentarioTexto").value.trim();
            if (!texto) return;
            const sesion = Auth.getSession ? Auth.getSession("estudiante") : null;
            const uid = sesion?.usuario?.id;
            if (!uid) {
                mostrarAviso("Inicia sesión como estudiante", "error");
                return;
            }
            try {
                const res = await fetch("/api/comentarios-sitio", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ usuario_id: uid, mensaje: texto })
                });
                const datos = await res.json();
                if (datos.ok) {
                    document.getElementById("comentarioTexto").value = "";
                    mostrarAviso("Comentario publicado");
                    cargar();
                } else {
                    mostrarAviso(datos.error || "Error al publicar", "error");
                }
            } catch (err) {
                mostrarAviso("Error de conexión", "error");
            }
        });
    }

    cargar();
})();
