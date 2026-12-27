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
      const frames = async (ms) => { const t0 = performance.now(); let n = 0, l = t0; while (l - t0 < ms) { l = await new Promise(requestAnimationFrame); n++; } return +((l - t0) / n).toFixed(2); };
      await frames(2500); __app.setSpeed(0); await frames(300);
      const out = { n: soft.time };
      out.todo = await frames(1200); post.soft = null; out.sinNubes = await frames(1200);
      const hid = [__fx.marks.mesh]; hid.forEach((m) => (m.visible = false)); out.sinHuellas = await frames(900); hid.forEach((m) => (m.visible = true));
      post.soft = soft; out.otraVez = await frames(900); out.vivas = [...Array(soft.N).keys()].filter((i) => { const A = soft.array, o = i * 20; return A[o + 3] + A[o + 7] > soft.time; }).length;
      return out;
    }, { t: +(a.t || 60), cam, pos: +(pos ?? 4) });
    console.log(spec, JSON.stringify(r)); a.t = 0;
  }
} finally { await br?.close(); srv?.close(); releaseGPU(); }
