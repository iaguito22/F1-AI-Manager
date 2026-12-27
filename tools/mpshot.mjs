// Multijugador de verdad en local: servidor propio, anfitrión e invitado, sala y HUD de la partida. node tools/mpshot.mjs [out=shots/mp]
import fs from 'node:fs'; import net from 'node:net'; import { spawn } from 'node:child_process';
import { acquireGPU, releaseGPU, launch } from './lib/gpu.mjs';
const out = process.argv.find((x) => x.startsWith('out='))?.slice(4) || 'shots/mp'; fs.mkdirSync(out, { recursive: true });
let sv, br, bad = 0; const errs = [], ok = (c, t, x = '') => { console.log(c ? 'ok  ' : 'MAL ', t, x); if (!c) bad++; };
await acquireGPU();
try {
  const port = await new Promise((r) => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => r(port)); }); });
  sv = spawn(process.execPath, ['server.js', String(port), '--no-open'], { stdio: 'ignore', windowsHide: true }); await new Promise((r) => setTimeout(r, 1200));
  br = await launch(); const url = `http://127.0.0.1:${port}/`, open = async (vp) => { const c = await br.newContext({ viewport: vp }), p = await c.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', (e) => errs.push(e.stack)); await p.addInitScript(() => { localStorage.setItem('ngp-coached-v1', '1'); if (!localStorage.getItem('ngp-settings-v1')) localStorage.setItem('ngp-settings-v1', JSON.stringify({ quality: 'low' })); }); await p.goto(url); await p.click('[data-mode=mp]'); return p; };
  const a = await open({ width: 1366, height: 768 }); await a.fill('#mpName', 'Ana'); await a.screenshot({ path: `${out}/entrada.png` }); await a.click('#mpHost'); await a.waitForSelector('.mpBack, .mpGo');
  const b = await open({ width: 1366, height: 768 }); await b.fill('#mpName', 'Berto'); await b.fill('#mpAddr', `127.0.0.1:${port}`); await b.click('#mpJoin'); await b.waitForSelector('.mpReady'); await a.waitForTimeout(700); await b.click('.mpReady'); await a.waitForTimeout(700);
  await a.screenshot({ path: `${out}/sala-anfitrion.png` }); await b.screenshot({ path: `${out}/sala-invitado.png` }); ok(/Berto/.test(await a.textContent('#paddock')), 'el anfitrión ve al invitado');
  const go = a.locator('.mpGo, .btn.go').last(); await go.click();
  for (const p of [a, b]) await p.waitForFunction(() => window.__app?.mp && __sim.session && __sim.t > 1, null, { timeout: 240000 });
  await a.waitForTimeout(2500); for (const p of [a, b]) await p.evaluate(() => __app.manager.toggleGarage(false));
  await a.waitForTimeout(700); await a.screenshot({ path: `${out}/partida.png` });
  await b.keyboard.press('Escape'); await b.waitForTimeout(500); await b.screenshot({ path: `${out}/menu-invitado.png` }); ok(await b.evaluate(() => __sim.session.id) === 'FP', 'los dos en libres');
} catch (e) { errs.push(e.stack); } finally { await br?.close(); sv?.kill(); releaseGPU(); }
if (errs.length) { bad++; console.log([...new Set(errs)].slice(0, 5).join('\n')); }
console.log(bad ? `${bad} fallos` : 'todo bien'); process.exit(bad ? 1 : 0);
