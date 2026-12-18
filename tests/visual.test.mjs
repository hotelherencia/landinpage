// Regresión visual de la portada (diseño de la maqueta 2026-12-07): el logo es vectorial,
// el hero ofrece WhatsApp con su ícono y el sello de reCAPTCHA solo se oculta junto a su aviso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, raiz), 'utf8');
const css = leer('assets/css/styles.css');
const html = leer('index.html');

test('marca: la cabecera y el pie usan la hoja vectorial (la misma del favicon)', () => {
    const cabecera = html.match(/<header class="site-header"[\s\S]*?<\/a>/)[0];
    assert.match(cabecera, /src="assets\/img\/logo-herencia-hoja\.svg"/);
    const svg = leer('assets/img/logo-herencia-hoja.svg');
    assert.match(svg, /viewBox="0 0 \d+ \d+"/);
    assert.doesNotMatch(svg, /<script|<image|href="http/i, 'el SVG del logo es solo trazos');
    assert.match(html.match(/<footer[\s\S]*?<\/footer>/)[0], /logo-herencia-hoja\.svg/);
});

test('hero: WhatsApp con su ícono y atributos con íconos con sentido', () => {
    const acciones = html.match(/<div class="hero__ctas">[\s\S]*?<\/div>/)[0];
    assert.match(acciones, /wa\.me[\s\S]*?#i-whatsapp/);
    assert.match(html, /<symbol id="i-whatsapp"/);
    const chips = html.match(/<ul class="chips"[\s\S]*?<\/ul>/)[0];
    assert.match(chips, /#i-car"\/><\/svg>Estacionamiento/);
    // El símbolo de estacionamiento dibuja un auto (dos ruedas), no un documento.
    const auto = html.match(/<symbol id="i-car"[\s\S]*?<\/symbol>/)[0];
    assert.equal((auto.match(/<circle/g) || []).length, 2);
});

test('reCAPTCHA: el sello flotante se oculta solo junto al aviso con los enlaces de Google', () => {
    assert.match(css, /\.grecaptcha-badge\s*{\s*visibility:\s*hidden/);
    const aviso = html.match(/<p class="recaptcha-aviso">[\s\S]*?<\/p>/);
    assert.ok(aviso, 'falta el aviso de reCAPTCHA junto al formulario');
    assert.match(aviso[0], /protegido por reCAPTCHA/);
    assert.match(aviso[0], /https:\/\/policies\.google\.com\/privacy/);
    assert.match(aviso[0], /https:\/\/policies\.google\.com\/terms/);
    const formContacto = html.match(/<form class="inquiry contact-form"[\s\S]*?<\/form>/);
    assert.ok(formContacto, 'falta el formulario de contacto');
    assert.ok(formContacto[0].includes('class="recaptcha-aviso"'), 'el aviso va dentro del formulario de contacto');
});
