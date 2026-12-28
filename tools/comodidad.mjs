// Prueba de las comodidades de la interfaz jugando de verdad: deshacer, comparar planes, avanzar, parar a mitad, guardar y seguir, repetir la última y teclado. node tools/comodidad.mjs [out=shots/comodidad]
import fs from 'node:fs';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const out = process.argv.find((x) => x.startsWith('out='))?.slice(4) || 'shots/comodidad'; fs.mkdirSync(out, { recursive: true });
let server, br, bad = 0; const errs = [], ok = (c, t, x = '') => { console.log(c ? 'ok  ' : 'MAL ', t, x); if (!c) bad++; };
await acquireGPU();
try {
  server = await serve(); br = await launch();
  const p = await br.newPage({ viewport: { width: 1366, height: 768 } }); p.setDefaultTimeout(30000); p.on('pageerror', (e) => errs.push(e.stack)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const ev = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), run = (n) => ev((n) => { for (let k = 0; k < n; k++) __app.stepOnce(); }, n), shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
  const up = () => p.waitForFunction(() => window.__app && __sim.session, null, { timeout: 240000 });
  await p.goto(server.url); await p.waitForSelector('[data-mode=quick]'); await ev(() => localStorage.setItem('ngp-coached-v1', '1'));
  await shot('portada'); ok(!(await p.$('[data-again]')) && !(await p.$('[data-resume]')), 'la primera vez no ofrece repetir ni seguir');
  await ev(() => localStorage.setItem('ngp-settings-v1', JSON.stringify({ quality: 'low' }))); await p.reload(); await p.click('[data-mode=quick]'); await p.click('[data-for=raceLaps] [data-v="6"]'); await shot('rapida'); await p.click('[data-start], .btn.go'); await up(); await wait(1200);
  await ev(() => { __app.replay.auto = false; }); ok(await ev(() => __sim.raceLaps === 6 && __app.choice.quality === 'low'), 'carrera rápida con lo elegido');
  await p.click('#dock [data-a="start"]'); await run(60 * 95); await wait(500);
  // deshacer
  const pace = () => ev(() => __app.manager.car.mgr.pace), p0 = await pace(); await p.keyboard.press(p0 === 'push' ? 'q' : 'e'); await wait(400); const p1 = await pace(); await shot('deshacer'); await p.keyboard.press('Control+z'); await wait(400); ok(p1 !== p0 && await pace() === p0, 'tecla de ritmo y Ctrl+Z', `${p0}, ${p1}, ${await pace()}`);
  await p.keyboard.press('t'); await wait(400); ok(await ev(() => __app.manager.car.mgr.ers) === 'charge', 'tecla de motor'); await p.click('#undo [data-a="undo"]'); await wait(300); ok(await ev(() => __app.manager.car.mgr.ers) !== 'charge', 'botón deshacer');
  const sel = await ev(() => __app.manager.sel); await p.keyboard.press('Tab'); ok(await ev(() => __app.manager.sel) !== sel, 'Tab cambia de piloto'); await p.keyboard.press('Tab');
  await p.keyboard.press(' '); ok(await ev(() => __app.speed) === 0, 'espacio pausa'); await p.keyboard.press(' '); ok(await ev(() => __app.speed) > 0, 'espacio sigue');
  // comparar planes
  await p.keyboard.press('g'); await wait(400); if (!(await p.$('[data-a="stuse"]'))) { await p.click('#garage [data-v="strat"]'); await wait(400); } await shot('planes');
  const plan = () => ev(() => JSON.stringify(__app.manager.car.strategy.stints.map((s) => [s.c, s.to]))), a = await plan(), use = p.locator('[data-a="stuse"]').last(); ok(await use.count() > 0, 'hay otros planes que elegir'); await use.dispatchEvent('pointerdown', { button: 0 }); await wait(500); ok(await plan() !== a, '«Usar» cambia el plan', `${a} -> ${await plan()}`); await p.keyboard.press('g');
  // avanzar
  const t0 = await ev(() => __sim.t); await p.keyboard.press('n'); await p.waitForFunction((t) => !__app.adv.on && __sim.t > t + 1, t0, { timeout: 60000 }); ok(true, 'Avanzar para solo', `${((await ev(() => __sim.t)) - t0).toFixed(0)} s de carrera`); await shot('avanzar');
  // guardar y seguir
  const st = () => ev(() => ({ t: __sim.t, o: __sim.raceOrder.map((c) => c.code).join(), l: __sim.raceOrder[0].lap, plan: JSON.stringify(__app.manager.cars[0].strategy.stints.map((s) => [s.c, s.to])) }));
  await p.keyboard.press('Escape'); await wait(300); if (!(await p.$('#pSave'))) { await p.keyboard.press('Escape'); await wait(300); } const s1 = await st(); await p.click('#pSave'); await p.waitForSelector('[data-resume]', { timeout: 60000 }); await shot('seguir'); await p.click('[data-resume]'); await wait(1500); await up(); await wait(1200);
  const s2 = await st(); ok(JSON.stringify(s1) === JSON.stringify(s2), 'la partida vuelve igual y en pausa', `t ${s1.t.toFixed(1)} y ${s2.t.toFixed(1)}`); ok(await ev(() => __app.speed) === 0, 'en pausa'); await shot('recuperada');
  await ev(() => { __app.replay.auto = false; }); await p.keyboard.press(' '); await wait(1200); ok((await st()).t > s2.t, 'y sigue corriendo');
  // terminar y parar a mitad
  await p.click('#bSkip'); await p.click('#skipYes'); await p.locator('#skipStop').dispatchEvent('pointerdown', { button: 0 }); await wait(500); ok(await ev(() => !__app.skipping && !__sim.autoMgr && !__sim.session.done), 'Parar aquí devuelve el muro');
  await p.click('#bSkip'); await p.click('#skipYes'); await p.waitForSelector('.modal #mNext', { timeout: 120000 }); await p.click('#mNext'); await p.waitForSelector('[data-again]', { timeout: 60000 }); await shot('repetir'); ok(!(await p.$('[data-resume]')), 'acabada, ya no se ofrece seguir');
  await p.click('[data-again]'); await wait(1500); await up(); ok(await ev(() => __sim.raceLaps === 6 && __app.choice.mode === 'mgr'), 'repetir la última carrera');
} catch (e) { errs.push(e.stack); } finally { await br?.close(); server?.close(); releaseGPU(); }
if (errs.length) { bad++; console.log([...new Set(errs)].slice(0, 6).join('\n')); }
console.log(bad ? `${bad} fallos` : 'todo bien'); process.exit(bad ? 1 : 0);
