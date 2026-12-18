// #414 Flujo único de solicitud de reserva: barra rápida de 3 campos en el hero de la portada
// que navega directo a plataforma.hotelherencia.cl/reservar sin pedir datos personales.
// «Reservar este tipo» suma las fechas de la barra al tipo, y en este computador la reserva va
// a la plataforma local.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const codigo = readFileSync(new URL('../assets/js/main.js', import.meta.url), 'utf8');

function fecha(dias) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + dias);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function cargarBarra({ llegada = '', salida = '', personas = '2', hostname } = {}) {
    const navegaciones = [];
    const fetchCalls = [];
    const listeners = {};
    const documento = {};
    const status = { textContent: '', hidden: true, classList: { toggle() {} } };
    const campos = {
        '#bb-llegada': { value: llegada, min: '', addEventListener() {} },
        '#bb-salida': { value: salida, min: '', addEventListener() {} },
        '#bb-huespedes': { value: personas, addEventListener() {} }
    };
    const barra = {
        querySelector: (sel) => (sel === '[data-barra-estado]' ? status : null),
        addEventListener: (tipo, fn) => { listeners[tipo] = fn; }
    };

    const contexto = {
        document: {
            readyState: 'complete',
            querySelector: (sel) => (sel === '[data-barra-reserva]' ? barra : campos[sel] || null),
            querySelectorAll: () => [],
            addEventListener: (tipo, fn) => { documento[tipo] = fn; },
            head: { append() {} },
            createElement: () => ({ dataset: {} })
        },
        Element: class {},
        crypto: globalThis.crypto,
        URL,
        URLSearchParams,
        fetch: async (...args) => { fetchCalls.push(args); return { status: 201, json: async () => ({}) }; },
        IntersectionObserver: class { observe() {} },
        setTimeout: () => 0,
        clearTimeout: () => {},
        setInterval: () => 0,
        clearInterval: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        location: { hostname, assign: (url) => navegaciones.push(url) },
        console
    };
    contexto.window = contexto;
    vm.createContext(contexto);
    vm.runInContext(codigo, contexto);
    return { ctx: contexto, listeners, documento, navegaciones, fetchCalls, status, campos };
}

test('#414 HTML: la barra rápida tiene exactamente 3 campos (Llegada, Salida, Huéspedes) y sin datos personales', () => {
    const match = html.match(/<form class="booking-bar"[\s\S]*?<\/form>/);
    assert.ok(match, 'falta el formulario .booking-bar');
    const barra = match[0];
    const inputs = [...barra.matchAll(/<input[^>]*name="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(inputs, ['llegada', 'salida', 'personas']);
    assert.match(barra, /<label for="bb-llegada">Llegada<\/label>/);
    assert.match(barra, /<label for="bb-salida">Salida<\/label>/);
    assert.match(barra, /<label for="bb-huespedes">Huéspedes<\/label>/);
    assert.match(barra, /data-barra-reserva/);
    assert.match(barra, /data-barra-estado/);
    assert.doesNotMatch(barra, /check-?in|check-?out/i);
    assert.doesNotMatch(barra, /name="(name|email|phone|rut|documento)"/i);
    assert.match(barra, /action="\/reservar"/);
});

test('#414 HTML: #contacto queda exclusivamente para consultas generales y grupos', () => {
    const seccion = html.split('id="contacto"')[1].split('</section>')[0];
    assert.match(seccion, /Consultas generales/i);
    assert.match(seccion, /grupos/i);
    assert.doesNotMatch(seccion, /data-ver-disponibilidad/);
});

test('#414 barra rápida: navega directo a plataforma.hotelherencia.cl/reservar sin llamar a /publico/leads', () => {
    const llegada = fecha(4);
    const salida = fecha(6);
    const { listeners, navegaciones, fetchCalls, status } = cargarBarra({ llegada, salida, personas: '3' });
    let prevented = false;
    listeners.submit({ preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(fetchCalls.length, 0, 'no debe enviar lead ni pedir datos personales antes de /reservar');
    assert.equal(status.hidden, true);
    assert.equal(navegaciones.length, 1);
    assert.equal(
        navegaciones[0],
        `https://plataforma.hotelherencia.cl/reservar?llegada=${llegada}&salida=${salida}&personas=3`
    );
});

test('#414 barra rápida: rechaza rangos inválidos sin navegar y sin reflejar entrada cruda', () => {
    const { listeners, navegaciones, status } = cargarBarra({
        llegada: '<script>alert(1)</script>',
        salida: fecha(2),
        personas: '2'
    });
    listeners.submit({ preventDefault: () => {} });
    assert.equal(navegaciones.length, 0);
    assert.equal(status.hidden, false);
    assert.equal(status.textContent, 'Indica fechas válidas.');
    assert.doesNotMatch(status.textContent, /script/i);
});

test('#414 enlaceBarraReserva: valida salida posterior, fecha no pasada y personas 1..30', () => {
    const { ctx } = cargarBarra();
    const ok = ctx.enlaceBarraReserva({ llegada: fecha(2), salida: fecha(5), personas: '2' });
    assert.equal(ok.error, '');
    assert.equal(ok.url, `https://plataforma.hotelherencia.cl/reservar?llegada=${fecha(2)}&salida=${fecha(5)}&personas=2`);

    const invertido = ctx.enlaceBarraReserva({ llegada: fecha(5), salida: fecha(2), personas: '2' });
    assert.equal(invertido.url, '');
    assert.match(invertido.error, /posterior/);

    const exceso = ctx.enlaceBarraReserva({ llegada: fecha(2), salida: fecha(5), personas: '31' });
    assert.equal(exceso.url, '');
    assert.match(exceso.error, /1 y 30/);
});

/** Enlace «Reservar este tipo» mínimo, como lo ve el oyente de clics de main.js. */
function tarjeta(href) {
    return {
        href,
        getAttribute(nombre) { return nombre === 'href' ? this.href : null; },
        setAttribute(nombre, valor) { if (nombre === 'href') this.href = valor; },
        closest(selector) { return selector === 'a[href]' ? this : null; }
    };
}

test('«Reservar este tipo» sin fechas en la barra va solo con el tipo', () => {
    const { ctx, documento } = cargarBarra();
    const enlace = tarjeta('https://plataforma.hotelherencia.cl/reservar?tipo=matrimonial_mas_1');
    ctx.Element = Object;
    documento.click({ target: enlace });
    assert.equal(enlace.href, 'https://plataforma.hotelherencia.cl/reservar?tipo=matrimonial_mas_1');
});

test('«Reservar este tipo» con fechas válidas en la barra lleva llegada, salida, personas y tipo', () => {
    const llegada = fecha(3);
    const salida = fecha(5);
    const { ctx, documento } = cargarBarra({ llegada, salida, personas: '3' });
    ctx.Element = Object;
    const enlace = tarjeta('https://plataforma.hotelherencia.cl/reservar?tipo=triple');
    documento.click({ target: enlace });
    assert.equal(enlace.href, `https://plataforma.hotelherencia.cl/reservar?llegada=${llegada}&salida=${salida}&personas=3&tipo=triple`);
});

test('en este computador (127.0.0.1 o localhost) la reserva va a la plataforma local', () => {
    const llegada = fecha(4);
    const salida = fecha(6);
    for (const hostname of ['127.0.0.1', 'localhost']) {
        const { ctx, listeners, navegaciones, documento } = cargarBarra({ llegada, salida, personas: '2', hostname });
        listeners.submit({ preventDefault() {} });
        assert.equal(navegaciones[0], `http://127.0.0.1:3002/reservar?llegada=${llegada}&salida=${salida}&personas=2`);
        ctx.Element = Object;
        const enlace = tarjeta('https://plataforma.hotelherencia.cl/reservar?tipo=single');
        documento.click({ target: enlace });
        assert.match(enlace.href, /^http:\/\/127\.0\.0\.1:3002\/reservar\?/);
        assert.match(enlace.href, /tipo=single/);
        // Un enlace ajeno a la plataforma no se toca.
        const ajeno = tarjeta('https://wa.me/56956491501');
        documento.click({ target: ajeno });
        assert.equal(ajeno.href, 'https://wa.me/56956491501');
    }
});
