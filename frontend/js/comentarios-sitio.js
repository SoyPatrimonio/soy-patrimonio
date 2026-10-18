/* comentarios-sitio.js — Muro "Lo que Dicen Nuestros Exploradores".
   Abierto a TODOS los visitantes (sin necesidad de iniciar sesión). Cada
   comentario se muestra con la misma estética de la tarjeta de testimonio.
   El backend aplica filtros anti-spam (groserías, enlaces, duplicados, honeypot). */
(function initTestimonios() {
    const form = document.getElementById("testimonioForm");
    const lista = document.getElementById("listaTestimonios");
    const alerta = document.getElementById("testimonioAlerta");
    const inputNombre = document.getElementById("testimonioNombre");
    const inputTexto = document.getElementById("testimonioTexto");
    const inputWeb = document.getElementById("testimonioWeb"); // honeypot
    const btn = document.getElementById("btnTestimonio");
    if (!form || !lista) return;

    // Guardamos el testimonio de ejemplo (María) para mostrarlo cuando todavía
    // no hay comentarios reales, así la sección nunca se ve vacía.
    const ejemploHTML = lista.innerHTML;

    function esc(t) {
        const d = document.createElement("div");
        d.textContent = t || "";
        return d.innerHTML;
    }

    function tarjeta(c) {
        return `
            <blockquote class="testimonial-card">
                <p class="testimonial-text">${esc(c.mensaje)}</p>
                <cite class="testimonial-author">— ${esc(c.nombre || "Anónimo")}</cite>
            </blockquote>`;
    }

    function mostrarAlerta(msg, tipo) {
        alerta.className = "testimonial-alerta testimonial-alerta--" + (tipo || "ok");
        alerta.textContent = msg;
        clearTimeout(mostrarAlerta._t);
        mostrarAlerta._t = setTimeout(() => {
            alerta.textContent = "";
            alerta.className = "testimonial-alerta";
        }, 4500);
    }

    async function cargar() {
        try {
            const res = await fetch("/api/comentarios-sitio");
            const datos = await res.json();
            if (datos.ok && Array.isArray(datos.comentarios) && datos.comentarios.length) {
                lista.innerHTML = datos.comentarios.map(tarjeta).join("");
            } else {
                lista.innerHTML = ejemploHTML; // aún no hay comentarios: muestra el ejemplo
            }
        } catch {
            lista.innerHTML = ejemploHTML;
        }
    }

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const nombre = (inputNombre?.value || "").trim();
        const mensaje = (inputTexto?.value || "").trim();
        const website = inputWeb?.value || ""; // honeypot: debe ir vacío
        if (!mensaje) {
            mostrarAlerta("Escribe tu comentario 🙂", "error");
            return;
        }

        if (btn) btn.disabled = true;
        try {
            const res = await fetch("/api/comentarios-sitio", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                // _t deja al servidor descartar los envíos instantáneos,
                // que es la firma de un robot.
                body: JSON.stringify(Object.assign(
                    { nombre, mensaje, website },
                    window.AntiBots ? { _t: AntiBots.campos()._t } : {}
                ))
            });
            const datos = await res.json();
            if (datos.ok) {
                if (inputTexto) inputTexto.value = "";
                if (inputNombre) inputNombre.value = "";
                mostrarAlerta("¡Gracias por tu comentario! 🎉", "ok");
                cargar();
            } else {
                mostrarAlerta(datos.error || "No se pudo publicar. Intenta de nuevo.", "error");
            }
        } catch {
            mostrarAlerta("Error de conexión. Intenta de nuevo.", "error");
        } finally {
            if (btn) btn.disabled = false;
        }
    });

    cargar();
})();
