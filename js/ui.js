// js/ui.js — Utilidades de interfaz de usuario (window.UI)
window.UI = (function () {
    "use strict";

    // ── Toast notifications ──────────────────────────────────
    function toast(mensaje, tipo = "info", duracion = 3500) {
        let container = document.getElementById("toastContainer");
        if (!container) {
            container = document.createElement("div");
            container.id = "toastContainer";
            container.className = "toast-container";
            document.body.appendChild(container);
        }
        const t = document.createElement("div");
        t.className = "toast toast-" + tipo;
        t.textContent = mensaje;
        container.appendChild(t);
        // Trigger animation
        requestAnimationFrame(() => {
            requestAnimationFrame(() => t.classList.add("toast-visible"));
        });
        setTimeout(() => {
            t.classList.remove("toast-visible");
            setTimeout(() => { if (t.parentNode) t.remove(); }, 350);
        }, duracion);
    }

    // ── Confirm modal (Promise) ──────────────────────────────
    function confirmar(mensaje) {
        return new Promise(resolve => {
            const overlay = document.createElement("div");
            overlay.className = "modal-confirm-overlay";
            overlay.innerHTML = `
                <div class="modal-confirm-box">
                    <p class="modal-confirm-msg">${_escapeHtml(mensaje)}</p>
                    <div class="modal-confirm-btns">
                        <button class="btn-confirm-cancel">Cancelar</button>
                        <button class="btn-confirm-ok">Confirmar</button>
                    </div>
                </div>`;
            document.body.appendChild(overlay);
            requestAnimationFrame(() => overlay.classList.add("visible"));

            overlay.querySelector(".btn-confirm-ok").onclick = () => {
                overlay.classList.remove("visible");
                setTimeout(() => overlay.remove(), 200);
                resolve(true);
            };
            overlay.querySelector(".btn-confirm-cancel").onclick = () => {
                overlay.classList.remove("visible");
                setTimeout(() => overlay.remove(), 200);
                resolve(false);
            };
        });
    }

    // ── Text input modal (Promise<string|null>) ──────────────
    function pedirTexto(titulo, placeholder) {
        return new Promise(resolve => {
            const overlay = document.createElement("div");
            overlay.className = "modal-confirm-overlay";
            overlay.innerHTML = `
                <div class="modal-confirm-box" style="min-width:320px;">
                    <p class="modal-confirm-msg">${_escapeHtml(titulo)}</p>
                    <textarea class="modal-textarea" placeholder="${_escapeHtml(placeholder || "")}" rows="3"
                              style="width:100%;margin:10px 0;padding:8px;background:var(--fondo,#1e1e2e);
                                     border:1px solid var(--borde,#3a3a4a);border-radius:8px;
                                     color:var(--texto,#e0e0e0);font-family:inherit;resize:vertical;"></textarea>
                    <div class="modal-confirm-btns">
                        <button class="btn-confirm-cancel">Cancelar</button>
                        <button class="btn-confirm-ok">Enviar</button>
                    </div>
                </div>`;
            document.body.appendChild(overlay);
            requestAnimationFrame(() => overlay.classList.add("visible"));

            const ta = overlay.querySelector(".modal-textarea");
            ta.focus();

            overlay.querySelector(".btn-confirm-ok").onclick = () => {
                const val = ta.value.trim();
                overlay.classList.remove("visible");
                setTimeout(() => overlay.remove(), 200);
                resolve(val || null);
            };
            overlay.querySelector(".btn-confirm-cancel").onclick = () => {
                overlay.classList.remove("visible");
                setTimeout(() => overlay.remove(), 200);
                resolve(null);
            };
        });
    }

    // ── Global spinner ───────────────────────────────────────
    function mostrarSpinner(show) {
        let sp = document.getElementById("globalSpinner");
        if (!sp && show) {
            sp = document.createElement("div");
            sp.id = "globalSpinner";
            sp.className = "global-spinner";
            sp.innerHTML = '<div class="spinner-ring"></div>';
            document.body.appendChild(sp);
        }
        if (sp) sp.style.display = show ? "flex" : "none";
    }

    // ── Scroll to top ────────────────────────────────────────
    function initScrollTop() {
        const btn = document.getElementById("scrollTop");
        if (!btn) return;
        window.addEventListener("scroll", () => {
            btn.style.display = window.scrollY > 400 ? "flex" : "none";
        }, { passive: true });
        btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    }

    // ── Hamburger menu ───────────────────────────────────────
    let menuHamburguesaInitialized = false;

    function initMenuHamburguesa() {
        // Evitar inicialización duplicada
        if (menuHamburguesaInitialized) return;

        const toggle = document.querySelector(".mobile-menu-toggle");
        const nav    = document.querySelector(".nav-container");
        if (!toggle || !nav) return;

        menuHamburguesaInitialized = true;

        toggle.addEventListener("click", () => {
            const isOpen = nav.classList.toggle("active");
            toggle.classList.toggle("active", isOpen);
            toggle.setAttribute("aria-expanded", String(isOpen));
            document.body.style.overflow = isOpen ? "hidden" : "";
        });

        // Handle submenu toggles on mobile (items with .has-submenu or submenu children)
        const subMenuParents = nav.querySelectorAll(".nav-item[aria-haspopup='true'], .submenu-item.has-submenu");
        subMenuParents.forEach(parent => {
            const link = parent.querySelector(":scope > a, :scope > .nav-link, :scope > .submenu-link");
            if (!link) return;

            link.addEventListener("click", (e) => {
                // Only prevent default on mobile when submenu exists
                if (window.innerWidth <= 768) {
                    const submenu = parent.querySelector(".submenu, .submenu-third-level");
                    if (submenu) {
                        e.preventDefault();
                        e.stopPropagation();

                        // Close other open submenus at same level
                        const siblings = parent.parentElement.querySelectorAll(":scope > .nav-item, :scope > .submenu-item");
                        siblings.forEach(sib => {
                            if (sib !== parent) {
                                sib.classList.remove("submenu-open");
                                const sibLink = sib.querySelector(":scope > a");
                                if (sibLink) sibLink.setAttribute("aria-expanded", "false");
                            }
                        });

                        // Toggle current submenu
                        const isOpen = parent.classList.toggle("submenu-open");
                        link.setAttribute("aria-expanded", String(isOpen));
                    }
                }
            });
        });

        // Close nav on link click (only for links without submenus)
        nav.querySelectorAll("a").forEach(link => {
            link.addEventListener("click", (e) => {
                const parent = link.closest(".nav-item, .submenu-item");
                const hasSubmenu = parent && (parent.getAttribute("aria-haspopup") === "true" || parent.classList.contains("has-submenu"));

                // Don't close nav if this is a submenu parent toggle on mobile
                if (hasSubmenu && window.innerWidth <= 768) return;

                nav.classList.remove("active");
                toggle.classList.remove("active");
                toggle.setAttribute("aria-expanded", "false");
                document.body.style.overflow = "";
            });
        });

        // Close on outside click
        document.addEventListener("click", e => {
            if (nav.classList.contains("active") && !nav.contains(e.target) && !toggle.contains(e.target)) {
                nav.classList.remove("active");
                toggle.classList.remove("active");
                toggle.setAttribute("aria-expanded", "false");
                document.body.style.overflow = "";
                // Also close all submenus
                nav.querySelectorAll(".submenu-open").forEach(el => el.classList.remove("submenu-open"));
            }
        });

        // Close menu on ESC key
        document.addEventListener("keydown", e => {
            if (e.key === "Escape" && nav.classList.contains("active")) {
                nav.classList.remove("active");
                toggle.classList.remove("active");
                toggle.setAttribute("aria-expanded", "false");
                document.body.style.overflow = "";
                nav.querySelectorAll(".submenu-open").forEach(el => el.classList.remove("submenu-open"));
            }
        });
    }

    function _escapeHtml(text) {
        if (!text) return "";
        const d = document.createElement("div");
        d.textContent = text;
        return d.innerHTML;
    }

    return { toast, confirmar, pedirTexto, mostrarSpinner, initScrollTop, initMenuHamburguesa };
})();
