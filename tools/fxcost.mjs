// Coste real de cada sistema de efectos: congela un instante de carrera y compara encendido y apagado en la misma imagen.
// node tools/fxcost.mjs track=gp wx=wet t=80 cam=track pos=4
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((s) => s.split('=')));
let srv, br; await acquireGPU({ exclusive: true });
try {
  srv = await serve(); br = await launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const p = await br.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', (e) => console.log('ERROR', e.message));
  await p.goto(`${srv.url}?track=${a.track || 'gp'}&autostart=RACE&wx=${a.wx || 'dry'}&laps=10&q=${a.q || 'high'}&seed=417`);
  await p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 120000 });
  for (const spec of (a.cam || 'track,chase').split(',')) {
    const [cam, pos] = spec.split('@');
    const r = await p.evaluate(async ({ t, cam, pos }) => {
      const s = __sim, d = __dir, post = __render.post, soft = post.soft; __app.replay.auto = false; __app.setSpeed(1);
      while (s.t < s.raceStart + t || !s.raceStart) __app.stepOnce();
      d.setAuto(false); d.setFocus(s.raceOrder[pos]); d.setType(cam);
      const frames = async (ms) => { const t0 = performance.now(); let l = t0; while (l - t0 < ms) l = await new Promise((ok) => { const f0 = __render.frames, t0 = performance.now(), w = (t) => (__render.frames === f0 && t - t0 < 1000 ? requestAnimationFrame(w) : ok(t)); requestAnimationFrame(w); }); };
      const list = async (n) => { const o = []; let l = await new Promise((ok) => { const f0 = __render.frames, t0 = performance.now(), w = (t) => (__render.frames === f0 && t - t0 < 1000 ? requestAnimationFrame(w) : ok(t)); requestAnimationFrame(w); }); while (o.length < n) { const x = await new Promise((ok) => { const f0 = __render.frames, t0 = performance.now(), w = (t) => (__render.frames === f0 && t - t0 < 1000 ? requestAnimationFrame(w) : ok(t)); requestAnimationFrame(w); }); o.push(x - l); l = x; } return o; };
      const med = (o) => +o.sort((x, y) => x - y)[o.length >> 1].toFixed(2);
      await frames(2500); __app.setSpeed(0); await frames(300);
      // por turnos cortos, para que la carga ajena de la máquina caiga igual en todos
      const dof = post.dof, marks = __fx.marks.mesh, M = { todo() {}, sinNubes() { post.soft = null; }, sinEnfoque() { post.dof = null; }, sinHuellas() { marks.visible = false; }, sinNada() { post.soft = post.dof = null; marks.visible = false; } };
      const T = Object.fromEntries(Object.keys(M).map((k) => [k, []]));
      for (let j = 0; j < 14; j++) for (const k in M) { M[k](); await list(3); T[k].push(...await list(12)); post.soft = soft; post.dof = dof; marks.visible = true; }
      const out = Object.fromEntries(Object.entries(T).map(([k, o]) => [k, med(o)])); out.enfoque = dof.on; out.calima = +(dof.heat || 0).toFixed(2);
      out.vivas = [...Array(soft.N).keys()].filter((i) => { const A = soft.array, o = i * 20; return A[o + 3] + A[o + 7] > soft.time; }).length;
      return out;
    }, { t: +(a.t || 60), cam, pos: +(pos ?? 4) });
    console.log(spec, JSON.stringify(r)); a.t = 0;
  }
} finally { await br?.close(); srv?.close(); releaseGPU(); }
