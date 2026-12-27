// Capturas y rendimiento del juego de verdad, con turno de GPU compartido.
//   node tools/shot.mjs track=gp start=RACE t=20 cam=chase,heli out=shots/antes
//   vista fija: pos=x,y,z look=x,y,z [fov=50]   · punto del circuito: s=1200 d=30 h=8 look_s=1260 look_d=0
//   otras: wx=dry|mixed|wet  q=high|low  size=1600x900  focus=0  hud=0  laps=10  url=clave:valor,…  eval="código"
//   perf=1 mide FPS sin límite en cada cámara (ocupa toda la GPU: solo para medir)
import fs from 'node:fs'; import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const [W, H] = (a.size || '1600x900').split('x').map(Number), out = a.out || 'shots', perf = a.perf === '1';
const track = a.track || 'gp', cams = (a.cam || 'chase').split(',');
fs.mkdirSync(out, { recursive: true });
await acquireGPU({ exclusive: perf });
const srv = await serve();
const b = await launch(perf ? { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'] } : {});
let code = 0;
try {
  const p = await b.newPage({ viewport: { width: W, height: H } }); const errs = [], logs = [];
  p.on('console', (m) => { if (m.type() === 'info') logs.push(m.text()); }); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errs.push(m.text()); });
  const qs = new URLSearchParams({ track, autostart: a.start || 'RACE', laps: a.laps || '10', wx: a.wx || 'dry', q: a.q || 'high' });
  for (const kv of (a.url || '').split(',').filter(Boolean)) { const [k, v] = kv.split(':'); qs.set(k, v ?? '1'); }
  const t0 = Date.now(); await p.goto(srv.url + '?' + qs);
  await p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 240000 });
  console.log(`carga ${((Date.now() - t0) / 1000).toFixed(1)} s · ${await p.evaluate(() => { const g = __renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })}`);
  await p.evaluate(({ t, focus }) => { const n = Math.round(t * 60); for (let i = 0; i < n && !__sim.session.done; i++) __app.stepOnce(); __dir.setAuto(false); if (focus != null) __dir.focus = __sim.cars[focus]; else if (__sim.raceOrder?.length) __dir.focus = __sim.raceOrder[0]; }, { t: +(a.t || 15), focus: a.focus == null ? null : +a.focus });
  if (a.eval) console.log('eval:', JSON.stringify(await p.evaluate(a.eval)));
  if (a.hud === '0') await p.addStyleTag({ content: '#hud,.modal,#mgr{display:none!important}' });
  const v3 = (x) => x && x.split(',').map(Number), fixed = a.pos || a.s != null;
  for (const c of fixed ? ['fija'] : cams) {
    if (fixed) await p.evaluate(({ pos, look, s, d, h, ls, ld, lh, fov }) => {
      const T = __app.T, P = [0, 0, 0]; if (!pos) { T.pos(s, d, P); pos = [P[0], P[1] + h, P[2]]; T.pos(ls, ld, P); look = [P[0], P[1] + lh, P[2]]; }
      __dir.update = function () { const m = this.cam || this.camera; m.position.set(...pos); m.fov = fov; m.updateProjectionMatrix(); m.lookAt(...look); };
    }, { pos: v3(a.pos), look: v3(a.look), s: +a.s, d: +(a.d || 0), h: +(a.h || 6), ls: +(a.look_s ?? +a.s + 60), ld: +(a.look_d || 0), lh: +(a.look_h || 0), fov: +(a.fov || 50) });
    else await p.evaluate((x) => { __dir.type = x; __dir.first = true; }, c);
    await p.waitForTimeout(perf ? 2500 : 1500);
    const f = path.join(out, `${track}-${a.start || 'RACE'}-${c}.png`);
    const st = await p.evaluate(async (ms) => { const ts = []; let t0 = performance.now(), l = t0; while (l - t0 < ms) { const n = await new Promise((ok) => { const f0 = __render.frames, w = (t) => (__render.frames === f0 && t - l < 1000 ? requestAnimationFrame(w) : ok(t)); requestAnimationFrame(w); }); ts.push(n - l); l = n; } ts.sort((x, y) => x - y); const i = __renderer.info; return { fps: +(1000 * ts.length / (l - t0)).toFixed(1), p95ms: +ts[Math.floor(ts.length * 0.95)].toFixed(1), calls: i.render.calls, tris: i.render.triangles, tex: i.memory.textures, geo: i.memory.geometries }; }, perf ? 5000 : 600);
    await p.screenshot({ path: f }); console.log(path.resolve(f), JSON.stringify(st));
  }
  if (a.log) console.log(logs.join('\n'));
  if (errs.length) { code = 1; console.log('ERRORES:\n' + [...new Set(errs)].slice(0, 15).join('\n')); }
} catch (e) { code = 2; console.error(e); } finally { await b.close(); srv.close(); releaseGPU(); }
process.exit(code);
