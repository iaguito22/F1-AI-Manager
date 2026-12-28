// Capturas de la interfaz en muchos estados y tamaños con una sola carga. node tools/uishot.mjs [out=shots/ui] [start=RACE] [only=carrera,garaje] [sizes=1366x768,1920x1080,390x844,844x390] [wx=dry]
import fs from 'node:fs';
import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const A = Object.fromEntries(process.argv.slice(2).map((s) => s.split(/=(.*)/s).slice(0, 2))), { out = 'shots/ui', start = 'RACE', wx = 'dry', team = 'tan' } = A;
const sizes = (A.sizes || '1366x768,1920x1080,390x844,844x390').split(',').map((s) => s.split('x').map(Number)), only = A.only?.split(',');
fs.mkdirSync(out, { recursive: true }); let server, br; const err = new Set();
const run = `for (let k = 0; k < SECS * 60 && !__sim.session.done; k++) __app.stepOnce()`;
const race = {
  parrilla: `__app.manager.toggleGarage(false)`,
  carrera: `__sim.gridHold = false; ${run.replace('SECS', '130')}; for (const m of __app.managers) m.alerts = m.alerts.slice(0, 0); __app.manager.cmd({ a: 'lev', i: __app.manager.cars[0].i, x: 'pace', v: 'push' })`,
  decision: `${run.replace('SECS', '1')}; { const M = __app.manager; for (let k = 0; k < 9000 && !M.alerts.length; k++) __app.stepOnce(); }`,
  estrategia: `__app.manager.gTab = 'strat'; __app.manager.toggleGarage(true)`,
  rendimiento: `__app.manager.gTab = 'perf'; __app.manager.renderGarage(true)`,
  camara: `__app.manager.toggleGarage(false); document.getElementById('camMenu').classList.remove('hidden')`,
  pausa: `document.getElementById('camMenu').classList.add('hidden'); __app.ui.pauseMenu()`, ajustes: '__app.ui.settings()', teclas: '__app.ui.help()', aprendizaje: '__app.ui.showLearning()',
  terminar: '__app.ui.closeModal(); __app.ui.askSkip()',
  final: `document.getElementById('skipAsk')?.remove(); __app.skip()`,
  estadisticas: `document.querySelector('.rtabs [data-t=stats]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`,
};
const free = { garaje: '1', reglaje: `__app.manager.gTab = 'setup'; __app.manager.renderGarage(true)`, pista: `__app.manager.toggleGarage(false); for (const c of __app.manager.cars) __app.manager.cmd({ a: 'go', i: c.i }); ${run.replace('SECS', '200')}`, resultado: '__app.ui.results(__sim.session.id, __sim.classification())' };
await acquireGPU();
try {
  server = await serve(); br = await launch();
  const p = await br.newPage({ viewport: { width: sizes[0][0], height: sizes[0][1] } }); p.on('pageerror', (e) => err.add(e.stack)); p.on('console', (m) => { if (m.type() === 'error') err.add(m.text()); });
  await p.goto(`${server.url}?track=${A.track || 'gp'}&autostart=${start}&mode=${A.mode || 'mgr'}&team=${team}&laps=8&wx=${wx}&q=${A.q || 'low'}&seed=417`); await p.waitForFunction(() => window.__sim?.session, null, { timeout: 200000 });
  await p.evaluate(() => { __app.replay.auto = false; localStorage.setItem('ngp-coached-v1', '1'); });
  for (const [name, js] of Object.entries(start === 'RACE' ? race : free)) {
    await p.evaluate(`(() => { ${js === '1' ? '' : js} })()`);
    if (name === 'final') await p.waitForSelector('.modal #mNext', { timeout: 200000 });
    if (only && !only.includes(name)) continue;
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height }); await p.waitForTimeout(650);
      await p.screenshot({ path: path.join(out, `${name}-${width}.png`) });
      // lo que se corta o se sale de la pantalla
      const bad = await p.evaluate(() => { const r = []; for (const e of document.querySelectorAll('#dock button, #top button, .modal button, #garage button, #calls button, #undo button')) { const b = e.getBoundingClientRect(); if (!b.width) continue; if (e.scrollWidth > e.clientWidth + 1) r.push('cortado: ' + e.textContent.trim().slice(0, 30)); if (b.left < -1 || b.right > innerWidth + 1) r.push('fuera: ' + e.textContent.trim().slice(0, 30)); } return [...new Set(r)]; });
      if (bad.length) console.log(name, width, bad.slice(0, 8).join(' | '));
    }
  }
} catch (e) { err.add(e.stack); } finally { await br?.close(); server?.close(); releaseGPU(); }
if (err.size) console.log([...err].slice(0, 5).join('\n'));
