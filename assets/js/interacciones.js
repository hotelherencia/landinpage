/* ==========================================================================
   Hotel Herencia — interacciones de la portada (menú, carruseles, fotos)
   La reserva, la consulta y las tarifas están en main.js.
   ========================================================================== */
(function () {
    'use strict';

    const WHATSAPP = '56956491501';
    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
    const menosMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* Cabecera: sombra al hacer scroll, menú móvil y enlace activo */
    function iniciarCabecera() {
        const header = $('.site-header');
        const nav = $('#site-nav');
        const toggle = $('.nav-toggle');
        if (!header) return;

        const alDesplazar = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
        alDesplazar();
        window.addEventListener('scroll', alDesplazar, { passive: true });

        if (toggle && nav) {
            const abrir = (abierto) => {
                toggle.setAttribute('aria-expanded', String(abierto));
                toggle.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
                nav.classList.toggle('is-open', abierto);
            };
            toggle.addEventListener('click', () => abrir(toggle.getAttribute('aria-expanded') !== 'true'));
            nav.addEventListener('click', (e) => {
                if (e.target.closest('a')) abrir(false);
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && nav.classList.contains('is-open')) {
                    abrir(false);
                    toggle.focus();
                }
            });
            document.addEventListener('click', (e) => {
                if (nav.classList.contains('is-open') && !header.contains(e.target)) abrir(false);
            });
            window.matchMedia('(min-width: 1081px)').addEventListener('change', (e) => {
                if (e.matches) abrir(false);
            });
        }

        const enlaces = $$('.site-nav a[href^="#"]');
        const secciones = enlaces
            .map((a) => document.getElementById(a.getAttribute('href').slice(1)))
            .filter(Boolean);
        if (!('IntersectionObserver' in window) || !secciones.length) return;

        const marcar = (id) => {
            enlaces.forEach((a) => {
                const activo = a.getAttribute('href') === `#${id}`;
                a.classList.toggle('is-active', activo);
                if (activo) a.setAttribute('aria-current', 'true');
                else a.removeAttribute('aria-current');
            });
        };
        const observador = new IntersectionObserver(
            (entradas) => entradas.forEach((e) => { if (e.isIntersecting) marcar(e.target.id); }),
            { rootMargin: '-45% 0px -50% 0px' }
        );
        secciones.forEach((s) => observador.observe(s));
    }

    /* Enlaces de WhatsApp con un mensaje inicial (sin datos personales) */
    function iniciarWhatsApp() {
        const texto = encodeURIComponent('Hola, me gustaría hacer una consulta sobre Hotel Herencia.');
        $$('[data-wa]').forEach((el) => { el.href = `https://wa.me/${WHATSAPP}?text=${texto}`; });
    }

    /* Carruseles de habitaciones */
    function iniciarCarruseles() {
        $$('[data-carousel]').forEach((carrusel) => {
            const pista = $('.carousel__track', carrusel);
            const fotos = $$('.carousel__slide', carrusel);
            const etiqueta = $('.carousel__label', carrusel);
            const puntos = $('.carousel__dots', carrusel);
            const anterior = $('[data-prev]', carrusel);
            const siguiente = $('[data-next]', carrusel);
            if (!pista || fotos.length === 0) return;

            // Con una sola foto no hay nada que recorrer: se ocultan flechas y puntos.
            if (fotos.length < 2) {
                carrusel.classList.add('is-single');
                carrusel.removeAttribute('tabindex');
                if (etiqueta) etiqueta.textContent = fotos[0].dataset.label || '';
                return;
            }

            let indice = 0;
            const botones = fotos.map((foto, i) => {
                const punto = document.createElement('button');
                punto.type = 'button';
                punto.className = 'carousel__dot';
                punto.setAttribute('aria-label', `Ver foto ${i + 1} de ${fotos.length}: ${foto.dataset.label || ''}`.trim());
                punto.addEventListener('click', () => ir(i));
                if (puntos) puntos.appendChild(punto);
                return punto;
            });

            function ir(i) {
                indice = (i + fotos.length) % fotos.length;
                pista.style.transform = `translateX(${-indice * 100}%)`;
                fotos.forEach((f, n) => f.setAttribute('aria-hidden', String(n !== indice)));
                botones.forEach((b, n) => b.setAttribute('aria-current', String(n === indice)));
                if (etiqueta) etiqueta.textContent = fotos[indice].dataset.label || '';
            }

            anterior && anterior.addEventListener('click', () => ir(indice - 1));
            siguiente && siguiente.addEventListener('click', () => ir(indice + 1));
            carrusel.addEventListener('keydown', (e) => {
                if (e.key === 'ArrowLeft') { e.preventDefault(); ir(indice - 1); }
                if (e.key === 'ArrowRight') { e.preventDefault(); ir(indice + 1); }
            });

            // Deslizar con el dedo o el mouse
            const visor = $('.carousel__viewport', carrusel);
            let inicioX = 0;
            let deltaX = 0;
            let arrastrando = false;
            visor.addEventListener('pointerdown', (e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                arrastrando = true;
                inicioX = e.clientX;
                deltaX = 0;
                carrusel.classList.add('is-dragging');
                visor.setPointerCapture(e.pointerId);
            });
            visor.addEventListener('pointermove', (e) => {
                if (!arrastrando) return;
                deltaX = e.clientX - inicioX;
                const pct = (deltaX / visor.offsetWidth) * 100;
                pista.style.transform = `translateX(calc(${-indice * 100}% + ${pct}%))`;
            });
            const soltar = () => {
                if (!arrastrando) return;
                arrastrando = false;
                carrusel.classList.remove('is-dragging');
                const umbral = visor.offsetWidth * 0.15;
                if (deltaX > umbral) ir(indice - 1);
                else if (deltaX < -umbral) ir(indice + 1);
                else ir(indice);
            };
            visor.addEventListener('pointerup', soltar);
            visor.addEventListener('pointercancel', soltar);

            ir(0);
        });
    }

    /* Enlaces que además enfocan un campo (ej. «Reservar» → llegada de la barra) */
    function iniciarEnfoque() {
        $$('[data-focus]').forEach((enlace) => {
            enlace.addEventListener('click', () => {
                const campo = document.getElementById(enlace.dataset.focus);
                if (campo) setTimeout(() => campo.focus({ preventScroll: true }), menosMovimiento() ? 0 : 600);
            });
        });
    }

    /* Respaldo con el nombre del archivo si una foto no carga */
    function iniciarRespaldoFotos() {
        $$('.media img').forEach((img) => {
            const marcar = () => img.closest('.media')?.classList.add('is-missing');
            const desmarcar = () => img.closest('.media')?.classList.remove('is-missing');
            if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) marcar();
            img.addEventListener('error', marcar);
            img.addEventListener('load', desmarcar);
        });
    }

    function iniciarAnio() {
        $$('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });
    }

    iniciarRespaldoFotos();
    iniciarCabecera();
    iniciarWhatsApp();
    iniciarCarruseles();
    iniciarEnfoque();
    iniciarAnio();
}());
