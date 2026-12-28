// Interfaz en el navegador: guardar y seguir, teclas con un menú abierto, modo foto, repetición y formatos de pantalla.
// node tools/interfaz.mjs [track=forest] [size=1366x768] [out=shots/interfaz]
import fs from 'node:fs';
import path from 'node:path';
import { acquireGPU, releaseGPU, launch, serve } from './lib/gpu.mjs';

const a = Object.fromEntries(process.argv.slice(2).map((x) => x.split('=')));
const out = a.out || 'shots/interfaz', [width, height] = (a.size || '1366x768').split('x').map(Number);
const bad = [], ok = [], errs = new Set();
const check = (n, c, x = '') => { (c ? ok : bad).push(n + (x !== '' ? ` (${x})` : '')); };
fs.mkdirSync(out, { recursive: true });

await acquireGPU();
let srv, br, p;
const ev = (f, x) => p.evaluate(f, x);
const click = async (s) => { await p.locator(s).first().click(); await p.waitForTimeout(150); };
const shot = (n) => p.screenshot({ path: path.join(out, `${n}.png`), animations: 'disabled' });
const loaded = () => p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 240000 });
// adelanta la carrera s segundos sin dibujarla
const run = (s) => ev((n) => {
  const R = __app.replay; R.auto = false; if (R.active) R.end(); R.pending = null;
  for (let i = 0; i < n * 60; i++) __app.stepOnce();
}, s);
const mark = () => ev(() => __sim.cars.map((c) => [c.code, c.s, c.d, c.lap, c.tyre.wear, c.ers].join()).join(';') + __sim.t);

async function menus() {
  await p.keyboard.press('Escape');
  await p.waitForSelector('.pauseSheet');
  const t0 = await ev(() => __sim.t), type = await ev(() => __dir.type);
  for (const k of [' ', '+', '5', 'r', 'n', 'v']) { await p.keyboard.press(k); await p.waitForTimeout(350); }
  const run1 = await ev((t) => __sim.t - t, t0);
  check('menú: la carrera no avanza por debajo', run1 === 0, run1);
  check('menú: sigue abierto y sin repetición detrás', await ev(() => !!document.querySelector('.pauseSheet') && !__app.replay.active));
  check('menú: la cámara no cambia', await ev((x) => __dir.type === x, type));
  await ev(() => { if (__app.replay.active) __app.replay.end(); __app.ui.closeModal(); });
  await ev(() => __app.setSpeed(0));
  await p.keyboard.press('l');
  await p.waitForSelector('#mClose');
  await click('#mClose');
  check('aprendizaje: la pausa se conserva', await ev(() => __app.speed === 0));
  await ev(() => __app.setSpeed(1));
}

async function photoAndReplay() {
  const cam = await ev(() => { __dir.setType('chase'); return __dir.type; });
  await p.waitForTimeout(700);
  await p.keyboard.press('f'); await p.waitForTimeout(600);
  check('foto: se abre', await ev(() => __app.photo.on));
  const tp = await ev(() => __sim.t); await p.waitForTimeout(500);
  check('foto: carrera congelada', await ev((t) => __sim.t === t, tp));
  await shot('foto');
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  check('foto: se cierra sin abrir el menú', await ev(() => !__app.photo.on && !document.querySelector('.modal')));
  check('foto: vuelve la cámara', await ev((c) => __dir.type === c, cam));
  await p.keyboard.press('r');
  await p.waitForFunction(() => __app.replay.active, null, { timeout: 5000 });
  await p.waitForTimeout(900); await shot('repeticion');
  await p.keyboard.press('r');
  await p.waitForFunction(() => !__app.replay.active, null, { timeout: 6000 });
  check('repetición: vuelve la cámara', await ev((c) => __dir.type === c, cam));
  check('repetición: sin restos de la grabación', await ev(() => !__app.replay.saved));
}

async function garage() {
  await p.keyboard.press('g'); await p.waitForTimeout(400);
  const tabs = await ev(() => [...document.querySelectorAll('#garage [data-a="gtab"]')].map((b) => b.dataset.v));
  for (const v of tabs) {
    await p.locator(`#garage [data-a="gtab"][data-v="${v}"]`).first().dispatchEvent('pointerdown', { button: 0 });
    await p.waitForTimeout(250); await shot(`garaje-${v}`);
  }
  check('garaje: pestañas', tabs.length > 2, tabs.join());
  await p.keyboard.press('Escape');
}

async function saveAndResume() {
  await ev(() => __app.setSpeed(0)); await p.waitForTimeout(300); await run(5);
  const m0 = await mark();
  check('guardar', await ev(() => __app.saver.save()));
  await run(20); const after = await mark();
  await p.reload(); await p.waitForSelector('#studio.ready'); await shot('portada-seguir');
  await click('[data-resume]'); await loaded(); await p.waitForTimeout(1500);
  check('seguir: mismo estado', (await mark()) === m0);
  check('seguir: en pausa', await ev(() => __app.speed === 0));
  await run(20);
  check('seguir: 20 s después, idéntico', (await mark()) === after);
  await shot('seguir');
}

// nada visible se sale de la pantalla (lo que está más abajo en un panel que se desplaza sí vale)
async function sizes() {
  for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1080], [820, 1180], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700);
    const off = await ev(() => [...document.querySelectorAll('#hud button, #hud .dc, #tower, #calls .call')].filter((e) => {
      const r = e.getBoundingClientRect();
      for (let q = e.parentElement; q; q = q.parentElement) if (q.scrollHeight > q.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(q).overflowY)) return r.right > innerWidth + 2 || r.left < -2;
      const seen = e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      return seen && r.width && !e.closest('#ptabs') && (r.right > innerWidth + 2 || r.left < -2 || r.bottom > innerHeight + 2 || r.top < -2);
    }).map((e) => `${e.id || e.className || e.dataset.a}: ${e.textContent.trim().slice(0, 20)}`).slice(0, 5));
    check(`pantalla ${w}×${h}: todo dentro`, !off.length, off.join(' | '));
    await shot(`pantalla-${w}x${h}`);
  }
}

try {
  srv = await serve(); br = await launch();
  p = await br.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => errs.add(e.stack || e.message));
  p.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /partida/.test(m.text()))) errs.add(m.text()); });
  await p.goto(`${srv.url}?q=low`);
  await p.waitForSelector('#studio.ready');
  await click('[data-mode="quick"]');
  await click(`[data-track="${a.track || 'forest'}"]`);
  await click('[data-team="tan"]');
  await click('[data-for="raceLaps"] [data-v="6"]');
  await click('#iGo');
  await loaded(); await p.waitForTimeout(1200);
  await click('[data-a="start"]:visible');
  await run(40);
  // cada parte por separado: si una se rompe, las demás se prueban igual
  for (const [name, f] of Object.entries({ menus, photoAndReplay, garage, saveAndResume, sizes })) {
    try { await f(); } catch (e) { bad.push(`${name}: ${e.message.split('\n')[0]}`); await shot(`fallo-${name}`).catch(() => {}); await ev(() => __app?.ui.closeModal()).catch(() => {}); }
  }
} catch (e) { errs.add(e.stack || e.message); } finally {
  await br?.close().catch(() => {}); srv?.close(); releaseGPU();
}
console.log(`OK ${ok.length}   FALLOS ${bad.length}   ERRORES ${errs.size}`);
if (bad.length) console.log('FALLOS:\n  ' + bad.join('\n  '));
if (errs.size) console.log('ERRORES:\n  ' + [...errs].slice(0, 8).join('\n  '));
process.exitCode = bad.length || errs.size ? 1 : 0;
