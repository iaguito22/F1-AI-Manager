// Vuelta de reconocimiento a un circuito: una sola carga y muchas vistas (cámara de TV y a bordo) con hoja de contactos.
//   node tools/tour.mjs track=urban step=400 out=shots/dev/tour [modes=tv,ob,alto | modes=cams: cada cámara de TV mirando a donde pasa el coche] [from=0 to=6000] [size=1280x720] [q=high] [t=8] [sheet=3]
//   vistas sueltas: "v=nombre:x,y,z>x,y,z>fov;…"  (o en coordenadas de pista: nombre:s/d/h>s/d/h>fov)
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const [W, H] = (a.size || '1280x720').split('x').map(Number), out = a.out || 'shots/dev/tour', track = a.track || 'urban';
fs.mkdirSync(out, { recursive: true }); await acquireGPU(); const srv = await serve(), b = await launch(); let code = 0;
try {
  const p = await b.newPage({ viewport: { width: W, height: H } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.stack || e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/favicon|GPU stall|swiftshader|AudioWorklet/i.test(m.text() + m.location().url)) errs.push(m.text().slice(0, 1500)); });
  const t0 = Date.now(); await p.goto(srv.url + '?' + new URLSearchParams({ track, autostart: 'RACE', laps: '10', wx: a.wx || 'dry', q: a.q || 'high' }));
  try { await p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: +(a.wait || 90000) }); } catch (e) { console.log('ERRORES:\n' + [...new Set(errs)].slice(0, 6).join('\n')); throw e; }
  console.log(`carga ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await p.evaluate((t) => { for (let i = 0; i < t * 60; i++) __app.stepOnce(); __dir.setAuto(false); __dir.focus = __sim.raceOrder?.[0] || __sim.cars[0]; }, +(a.t || 8));
  await p.addStyleTag({ content: '#hud,.modal,#mgr{display:none!important}' });
  if (a.eval) console.log('eval:', JSON.stringify(await p.evaluate(a.eval)));
  const list = await p.evaluate(({ v, step, from, to, modes }) => {
    const T = __app.T, P = (s, d, h) => { const q = T.pos(T.wrap(s), d); return [q[0], q[1] + h, q[2]]; }, L = [];
    const pt = (x) => (x.includes('/') ? P(...x.split('/').map(Number)) : x.split(',').map(Number));
    if (v) { for (const e of v.split(';').filter(Boolean)) { const [n, r] = e.split(':'), [c, l, f] = r.split('>'); L.push([n, pt(c), pt(l), +(f || 50)]); } return L; }
    const cams = __dir.trackCams || [];
    if (modes[0] === 'cams') { for (const c of cams) if (c.covSet && c.s >= from && c.s < to) { const g = P(c.cov[Math.floor(c.cov.length * 0.55)] * 10 + 5, 0, 0.8), d = Math.hypot(c.pos.x - g[0], c.pos.z - g[2]); L.push([`c${String(Math.round(c.s)).padStart(4, '0')}-${c.tag}`, [c.pos.x, c.pos.y, c.pos.z], g, Math.max(14, Math.min(48, 1500 / d))]); } return L; }
    for (let s = from; s < Math.min(to, T.L); s += step) for (const m of modes) {
      const n = `s${String(s).padStart(4, '0')}-${m}`;
      if (m === 'ob') L.push([n, P(s, 0, 1.15), P(s + 40, 0, 1.0), 62]);
      else if (m === 'alto') L.push([n, P(s, -60, 55), P(s + 90, 40, 0), 55]);
      else { let k = null, q = 1e9; const g = P(s, 0, 0.6); for (const c of cams) { const o = c.pos || c, d = Math.hypot(o.x - g[0], o.z - g[2]); if (d < q) { q = d; k = o; } } if (k) L.push([n, [k.x, k.y, k.z], P(s + (q < 40 ? 70 : 0), 0, 1), 38]); }
    } return L;
  }, { v: a.v || '', step: +(a.step || 400), from: +(a.from || 0), to: +(a.to || 1e6), modes: (a.modes || 'tv,ob').split(',') });
  await p.evaluate(() => { const D = __dir; D.update = function () { const m = this.cam || this.camera, V = window.__view; if (!V) return; m.position.set(...V[1]); m.fov = V[3]; m.near = 0.15; m.updateProjectionMatrix(); m.lookAt(...V[2]); }; });
  const files = [];
  for (const V of list) {
    await p.evaluate((x) => { window.__view = x; }, V); await p.waitForTimeout(+(a.ms || 350)); const f = path.join(out, V[0] + '.jpg');
    const st = await p.evaluate(async () => { const n = 8; let l = performance.now(); const t = l; for (let i = 0; i < n; i++) l = await new Promise((ok) => { const f0 = __render.frames, t0 = performance.now(), w = (t) => (__render.frames === f0 && t - t0 < 1000 ? requestAnimationFrame(w) : ok(t)); requestAnimationFrame(w); }); const r = __renderer.info.render; return [Math.round(n * 1000 / (l - t)), r.calls, +(r.triangles / 1e6).toFixed(2)]; });
    if (a.evalv) console.log('  ', JSON.stringify(await p.evaluate(a.evalv))); await p.screenshot({ path: f, type: 'jpeg', quality: 90 }); files.push(f); console.log(V[0], V[1].map((x) => +x.toFixed(1)).join(','), 'fps', st[0], 'draws', st[1], 'Mtris', st[2]);
  }
  if (a.sheet !== '0' && files.length > 1) { const c = +(a.sheet || 3), w = Math.round(1950 / c); const r = spawnSync('python', ['-c', `import sys\nfrom PIL import Image\nc=${c};w=${w};h=int(w*${H}/${W});F=sys.argv[2:]\nfor q in range(0,len(F),c*4):\n  f=F[q:q+c*4];S=Image.new('RGB',(w*c,h*((len(f)+c-1)//c)))\n  for i,x in enumerate(f): S.paste(Image.open(x).resize((w,h),Image.LANCZOS),((i%c)*w,(i//c)*h))\n  n=sys.argv[1]+'/hoja%d.jpg'%(q//(c*4));S.save(n,quality=88);print(n)`, out, ...files], { encoding: 'utf8' }); console.log(r.stdout, r.stderr); }
  if (errs.length) { code = 1; console.log('ERRORES:\n' + [...new Set(errs)].slice(0, 8).join('\n')); }
} catch (e) { code = 2; console.error(String(e).slice(0, 500)); } finally { await b.close(); srv.close(); releaseGPU(); }
process.exit(code);
