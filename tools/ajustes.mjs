// Prueba de Ajustes: cada opción se guarda, se aplica en vivo, sobrevive a una recarga y se restaura; contador de FPS y teclas. node tools/ajustes.mjs [out=shots/ajustes]
import fs from 'node:fs';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const out = process.argv.find((x) => x.startsWith('out='))?.slice(4) || 'shots/ajustes'; fs.mkdirSync(out, { recursive: true });
let server, br, bad = 0; const errs = [], ok = (c, t, x = '') => { console.log(c ? 'ok  ' : 'MAL ', t, x); if (!c) bad++; };
await acquireGPU();
try {
  server = await serve(); br = await launch();
  const p = await br.newPage({ viewport: { width: 1366, height: 768 } }); p.on('pageerror', (e) => errs.push(e.stack)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('ngp-ui-v1') || '{}')), cam = () => p.evaluate(() => window.f1CameraPrefs);
  const tab = (t) => p.click(`.prefTabs [data-tab="${t}"]`), seg = (k, n) => p.click(`[data-pref="${k}"] button:text-is("${n}")`);
  const slide = (k, v) => p.locator(`input[data-pref="${k}"]`).first().evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  // --- portada
  await p.goto(server.url); await p.waitForSelector('[data-prefs]'); ok(JSON.stringify(await cam()) === '{"shake":1,"wide":0,"hold":1}', 'f1CameraPrefs de serie al cargar');
  await p.click('[data-prefs]'); await p.waitForSelector('.prefTabs');
  for (const t of ['gfx', 'audio', 'hud', 'race', 'cam', 'acc', 'keys']) { await tab(t); await p.waitForTimeout(120); await p.screenshot({ path: `${out}/portada-${t}.png` }); const cut = await p.$$eval('.prefBox button', (L) => L.filter((b) => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth).map((b) => b.textContent)); ok(!cut.length, `pestaña ${t} sin textos cortados`, cut.join('|')); }
  await tab('cam'); await slide('shake', 0); await slide('wide', 12); await slide('hold', 1.5); ok(JSON.stringify(await cam()) === '{"shake":0,"wide":12,"hold":1.5}', 'f1CameraPrefs cambia en vivo');
  for (const t of ['gfx', 'audio', 'hud', 'race', 'cam', 'acc']) { await tab(t); ok(await p.$$eval('.prefBox .seg', (L) => L.every((s) => s.querySelectorAll('.on').length === 1)), `pestaña ${t}: cada opción tiene un valor elegido`); }
  await tab('gfx'); await seg('quality', 'Media'); await seg('fps', 'FPS y tiempos'); await tab('audio'); await slide('volCar', .5);
  await p.reload(); await p.waitForSelector('[data-prefs]'); const s = await saved();
  ok(s.shake === 0 && s.wide === 12 && s.fps === 'full' && s.volCar === .5 && JSON.stringify(await cam()) === '{"shake":0,"wide":12,"hold":1.5}', 'todo sigue tras recargar');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('ngp-settings-v1')).quality) === 'medium', 'calidad guardada');
  await p.evaluate(() => localStorage.setItem('ngp-ui-v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('ngp-ui-v1')), shake: 99, alpha: 'x', nada: 1 }))); await p.reload(); await p.waitForSelector('[data-prefs]'); ok((await cam()).shake === 2, 'un valor guardado fuera de rango se corrige');
  // --- en partida
  await p.evaluate(() => { localStorage.setItem('ngp-coached-v1', '1'); });
  await p.goto(`${server.url}?track=gp&autostart=RACE&mode=mgr&team=tan&laps=6&wx=dry&q=high&seed=417`); await p.waitForFunction(() => window.__fps?.fps > 0, null, { timeout: 240000 });
  await p.evaluate(() => { __app.manager.toggleGarage(false); __sim.gridHold = false; for (let k = 0; k < 2400; k++) __app.stepOnce(); }); await p.waitForTimeout(2500);
  const m = await p.evaluate(() => new Promise((res) => { let n = 0; const f = __render.renderer.info.render.frame, t = performance.now(); const go = () => { n++; if (performance.now() - t > 3000) res({ raf: n / 3, shown: +document.querySelector('#fps b').textContent, txt: document.getElementById('fps').textContent }); else requestAnimationFrame(go); }; requestAnimationFrame(go); }));
  ok(Math.abs(m.raf - m.shown) <= Math.max(4, m.raf * .25), 'el contador coincide con los fotogramas medidos', `medido ${m.raf.toFixed(1)}, contador «${m.txt}»`);
  await p.screenshot({ path: `${out}/carrera-fps.png` });
  await p.keyboard.press('k'); ok(await p.locator('#fps').isHidden(), 'K apaga el contador'); await p.keyboard.press('k'); await p.waitForTimeout(400); ok(await p.locator('#fps').isVisible(), 'K lo enciende');
  await p.keyboard.press('h'); await p.waitForTimeout(400); ok(await p.locator('#fps').isVisible(), 'se ve con la interfaz oculta'); await p.keyboard.press('h');
  await p.evaluate(() => __app.ui.settings()); await p.waitForSelector('.prefTabs'); await tab('gfx'); await p.screenshot({ path: `${out}/partida-gfx.png` });
  const R = (f) => p.evaluate(f), base = await R(() => ({ w: __render.post.w, sh: __render.sun.lights[0].shadow.mapSize.x }));
  await seg('res', '50 %'); await p.waitForTimeout(600); ok(Math.abs(await R(() => __render.post.w) / base.w - .5) < .02, 'resolución al 50 % en vivo');
  await seg('aa', 'No'); await seg('shadows', 'Baja'); for (const k of ['ao', 'mb', 'ssr', 'rays', 'lens', 'vig']) await seg(k, 'No'); await slide('bloom', 0); await slide('bright', 1.3); await p.waitForTimeout(1500);
  const g = await R(() => ({ s: __render.post.hdr.samples, sh: __render.sun.lights.map((l) => l.shadow.mapSize.x), q: ['ao', 'mb', 'ssr', 'vol'].map((k) => __render.Q[k]), b: __render.post.mOut.uniforms.uBloom.value, v: __render.post.mOut.uniforms.uG.value.w }));
  ok(!g.s && g.sh.every((x) => x === 1024) && g.q.every((x) => !x) && !g.b && !g.v, 'efectos quitados en vivo', JSON.stringify(g));
  await p.evaluate(() => __app.ui.closeModal()); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/carrera-minimo.png` });
  await p.evaluate(() => __app.ui.settings()); await tab('gfx'); await seg('cap', '30'); await p.evaluate(() => __app.ui.closeModal()); await p.waitForTimeout(2500); const c30 = await R(() => __fps.fps); ok(c30 < 31.5, 'límite de 30', c30.toFixed(1));
  // teclas: el garaje pasa a la J y la G deja de abrirlo; elegir una tecla usada las intercambia
  await p.evaluate(() => __app.ui.settings()); await tab('keys'); await p.click('[data-bind="g"]'); await p.keyboard.press('j'); await p.evaluate(() => __app.ui.closeModal());
  await p.keyboard.press('g'); ok(!(await R(() => __app.manager.gOpen)), 'la G ya no abre el garaje'); await p.keyboard.press('j'); ok(await R(() => __app.manager.gOpen), 'la J lo abre'); ok(/J/.test(await p.locator('#dock .garage kbd').textContent()), 'el botón enseña la J'); await p.keyboard.press('j');
  await p.evaluate(() => __app.ui.settings()); await tab('keys'); await p.click('[data-bind="n"]'); await p.keyboard.press('b'); const b = (await saved()).binds; ok(b.n === 'b' && b.b === 'n' && b.g === 'j', 'tecla en uso: se intercambian', JSON.stringify(b)); await p.screenshot({ path: `${out}/partida-teclas.png` });
  // restaurar
  await tab('gfx'); await p.click('[data-reset="gfx"]'); await p.click('[data-reset="gfx"]'); await p.waitForTimeout(1500);
  const r = await R(() => ({ w: __render.post.w, s: __render.post.hdr.samples, sh: __render.sun.lights[0].shadow.mapSize.x, q: __render.Q.ao })), s2 = await saved(); ok(r.w === base.w && r.s === 4 && r.sh === base.sh && r.q > 0 && s2.wide === 12, 'restaurar gráficos deja lo demás', JSON.stringify(r));
  await p.click('[data-reset="all"]'); await p.click('[data-reset="all"]'); const s3 = await saved(); ok(s3.wide === 0 && s3.volCar === 1 && !Object.keys(s3.binds).length, 'restaurar todo');
  await tab('acc'); await seg('high', 'Sí'); await seg('cvd', 'Sí'); await p.evaluate(() => __app.ui.closeModal()); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/carrera-accesible.png` });
  await p.setViewportSize({ width: 390, height: 844 }); await p.keyboard.press('k'); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/movil-carrera.png` }); await p.evaluate(() => __app.ui.settings()); await tab('gfx'); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/movil-gfx.png` });
} catch (e) { errs.push(e.stack); } finally { await br?.close(); server?.close(); releaseGPU(); }
if (errs.length) { bad++; console.log([...new Set(errs)].slice(0, 6).join('\n')); }
console.log(bad ? `${bad} fallos` : 'todo bien'); process.exit(bad ? 1 : 0);
