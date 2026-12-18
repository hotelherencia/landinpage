// Sistema de diseño de la landing (2026-11-19): contraste AA de los tokens, fuentes propias,
// navegación accesible, iconos y, si hay navegador disponible, sin desborde horizontal a 320 px.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = new URL('../', import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, raiz), 'utf8');
const css = leer('assets/css/styles.css');
const html = leer('index.html');
const vercel = JSON.parse(leer('vercel.json'));

const tokens = Object.fromEntries([...css.split(':root {')[1].split('}')[0].matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

function rgb(valor) {
    const hex = valor.match(/^#([0-9a-f]{6})$/i);
    if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
    throw new Error(`color no soportado: ${valor}`);
}
function luminancia([r, g, b]) {
    const c = [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contraste(a, b) {
    const [l1, l2] = [luminancia(rgb(a)), luminancia(rgb(b))].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
}

test('tokens: texto y fondos cumplen WCAG AA (4,5:1 texto normal)', () => {
    const pares = [
        ['ink', 'cream'], ['ink', 'sand'], ['ink', 'surface'],
        ['text', 'cream'], ['text', 'sand'], ['text', 'surface'],
        ['muted', 'cream'], ['muted', 'surface'],
        ['green', 'cream'], ['green', 'sage'], ['white', 'green'],
        ['rust', 'cream'], ['rust', 'sand'], ['danger', 'surface'],
    ];
    for (const [texto, fondo] of pares) {
        const r = contraste(tokens[texto], tokens[fondo]);
        assert.ok(r >= 4.5, `${texto} sobre ${fondo}: ${r.toFixed(2)}:1`);
    }
});

test('tipografía y medidas salen de tokens', () => {
    for (const t of ['font-serif', 'font-sans', 'container', 'gutter', 'r-sm', 'r-md', 'r-lg', 'shadow-sm', 'shadow-md', 'shadow-lg']) {
        assert.ok(tokens[t], `falta el token --${t}`);
    }
    assert.match(tokens['font-serif'], /^"Cormorant Garamond"/);
    assert.match(tokens['font-sans'], /^"Manrope"/);
});

test('fuentes propias: sin Google Fonts y la CSP solo permite fuentes del mismo origen', () => {
    for (const doc of [html, css, leer('privacidad.html'), leer('404.html')]) {
        assert.doesNotMatch(doc, /fonts\.(googleapis|gstatic)\.com/);
    }
    for (const [, url] of css.matchAll(/url\("\.\.\/fonts\/([^"]+)"\)/g)) {
        assert.ok(existsSync(new URL(`assets/fonts/${url}`, raiz)), `no existe la fuente ${url}`);
    }
    const csp = vercel.headers.find((h) => h.source === '/(.*)').headers.find((h) => h.key === 'Content-Security-Policy').value;
    assert.match(csp, /font-src 'self';/);
    assert.match(csp, /style-src 'self' 'unsafe-inline';/);
});

test('cabecera: salto al contenido, menú móvil con aria-controls/aria-expanded y botón Reservar', () => {
    assert.match(html, /<a class="skip-link" href="#contenido">Saltar al contenido<\/a>/);
    assert.match(html, /<main id="contenido"/);
    const boton = html.match(/<button class="nav-toggle"[^>]*>/)[0];
    assert.match(boton, /aria-expanded="false"/);
    const controla = boton.match(/aria-controls="([^"]+)"/)[1];
    assert.match(html, new RegExp(`<nav class="site-nav" id="${controla}"`));
    const nav = html.split(`id="${controla}"`)[1].split('</nav>')[0];
    for (const ancla of ['#habitaciones', '#servicios', '#ubicacion', '#contacto']) {
        assert.ok(nav.includes(`href="${ancla}"`), `el menú debe enlazar ${ancla}`);
    }
    // «Reservar» de la cabecera lleva a la barra rápida (Llegada, Salida, Huéspedes).
    assert.match(html, /<a class="btn btn--primary btn--sm" href="#booking-bar" data-focus="bb-llegada">Reservar<\/a>/);
});

test('iconos: decorativos (aria-hidden) y cada <use> apunta a un símbolo existente', () => {
    const simbolos = new Set([...html.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]));
    const usos = [...html.matchAll(/<use href="#([^"]+)"/g)].map((m) => m[1]);
    assert.ok(usos.length > 10);
    for (const u of usos) assert.ok(simbolos.has(u), `símbolo inexistente: ${u}`);
    for (const svg of html.matchAll(/<svg class="icon[^"]*"[^>]*>/g)) {
        assert.match(svg[0], /aria-hidden="true"/);
    }
});

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

test('responsivo: sin desborde horizontal a 320, 375 y 1440 px (si hay Playwright)', async (t) => {
    let chromium;
    try {
        ({ chromium } = await import('playwright'));
    } catch {
        t.skip('playwright no instalado en este entorno');
        return;
    }
    const base = fileURLToPath(raiz);
    const servidor = createServer((req, res) => {
        const ruta = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
        const archivo = join(base, ruta);
        if (!archivo.startsWith(base) || !existsSync(archivo)) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'Content-Type': MIME[extname(archivo)] || 'application/octet-stream' });
        res.end(readFileSync(archivo));
    });
    await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
    const navegador = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
    try {
        for (const ancho of [320, 375, 1440]) {
            const pagina = await navegador.newPage({ viewport: { width: ancho, height: 800 } });
            await pagina.goto(`http://127.0.0.1:${servidor.address().port}/`, { waitUntil: 'load' });
            const { sw, w } = await pagina.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: document.documentElement.clientWidth }));
            assert.ok(sw <= w, `a ${ancho}px el documento mide ${sw}px`);
            if (ancho === 375) {
                await pagina.click('.nav-toggle');
                assert.equal(await pagina.getAttribute('.nav-toggle', 'aria-expanded'), 'true');
                assert.ok(await pagina.isVisible('#site-nav a[href="#habitaciones"]'));
                await pagina.keyboard.press('Escape');
                assert.equal(await pagina.getAttribute('.nav-toggle', 'aria-expanded'), 'false');
            }
            await pagina.close();
        }
    } finally {
        await navegador.close();
        servidor.close();
    }
});
