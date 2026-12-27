// Mesa de revisión de TV. Usa el juego, su propio bucle y el turno de GPU de shot.mjs.
// node tools/show.mjs track=gp t=23 cam=track,heli,tcam
// node tools/show.mjs track=coast laps=10 race=1 every=4
// node tools/show.mjs track=gp t=30 cam=chase,track,heli,tcam perf=1
// cam=tcam@4@60 → T-Cam del 5.º a partir del segundo 60. Varias cámaras comparten página (no se recarga el circuito);
// warm=1.5 son los segundos de juego que corren antes de la primera imagen (que haya humo y agua en el aire).
import fs from 'node:fs';
import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';

const args = Object.fromEntries(process.argv.slice(2).map(s => {
  const i = s.indexOf('=');
  return i === -1 ? [s, '1'] : [s.slice(0, i), s.slice(i + 1)];
}));
const { track = 'gp', start = 'RACE', wx = 'dry', q = 'high', laps = '10', out = 'shots/show' } = args;
const perf = args.perf === '1', race = args.race === '1', seed = +(args.seed || 417);
const [width, height] = (args.size || (perf ? '1600x900' : '960x540')).split('x').map(Number);
const cams = (args.cam || 'auto').split(',');
const cols = +(args.cols || (race ? 5 : 3)), rows = +(args.rows || (race ? 6 : 4)), tw = +(args.tile || (race ? 304 : 480));
const every = +(args.every || (race ? 4 : 1 / 6)), count = +(args.count || (race ? 5000 : rows * cols));
const cfg = { cols, rows, tw, every, count, race, perf, seed, t: +(args.t || 0), hz: +(args.hz || (race ? 10 : 60)), focus: args.focus, warm: +(args.warm ?? (race || /^re(play|el)/.test(cams[0]) ? 0 : 1.5)), tv: args.tv === '1', sc: +(args.sc || 0), scdur: +(args.scdur || 40), ...args.probe && { probe: args.probe } };
const name = track + '-' + wx + '-' + seed;
fs.mkdirSync(out, { recursive: true });
let server, browser;
await acquireGPU({ exclusive: perf });
try {
  server = await serve();
  const flags = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'];
  if (perf) flags.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
  browser = await launch({ args: flags });
  const errors = new Set(); let p = null;
  for (const [n, spec] of cams.entries()) {
    const [cam, pos, at] = spec.split('@'), fresh = !p || perf || race;
    if (fresh) {
    await p?.close(); p = await browser.newPage({ viewport: { width, height } });
    p.on('response', (r) => { if (r.status() === 404 && /\.js$/.test(r.url())) { console.error('fatal404: falta ' + r.url()); process.exit(1); } }); p.on('pageerror', e => errors.add(String(e.stack || e)));
    p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errors.add(m.text()); });
    await p.addInitScript(({ seed, perf }) => {
      let state = seed + 1;
      Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
      if (perf) return;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = f => {
        if (f.name === 'loop') { window.renderFrame = f; return 0; }
        return raf(f);
      };
    }, { seed, perf });
    const qs = new URLSearchParams({ track, autostart: start, laps, wx, q, seed });
    await p.goto(server.url + '?' + qs);
    // un error al cargar corta en seco: si no, se tenía una plaza de GPU ocupada cuatro minutos para nada
    const ready = p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 240000 }), bad = setInterval(() => { if (errors.size) { console.error('fallo al cargar: ' + [...errors][0]); process.exit(1); } }, 500);
    try { await ready; } finally { clearInterval(bad); }
    }
    const gl = await p.evaluate(({ cfg, cam, pos, at, fresh }) => {
      const a = __app, s = __sim, d = __dir;
      a.replay.auto = false; a.replay.pending = null; if (!cfg.tv) { a.ui?.setTV?.(false); a.setSpeed(1); }
      // El avance inicial permite repetir exactamente una maniobra con cámaras distintas.
      if (fresh) for (let k = 0; k < Math.round(cfg.t * 60) && !s.session.done; k++) a.stepOnce();
      if (at) while (s.t < (s.raceStart || 0) + +at && !s.session.done) a.stepOnce();
      if (cam === 'replay' || cam === 'reel') {   // replay@overtake · reel: avanza grabando hasta que haya con qué
        const R = a.replay; R.wipe = (l, f) => f(); a.setSpeed(1); const t1 = s.t + (cam === 'reel' ? 420 : 500), used = window.__usedM ||= new Set();
        const ok = () => cam === 'reel' ? s.t > t1 : R.moments.find(m => m.kind === (pos || 'overtake') && m.clip && !used.has(m));
        while (!ok() && s.t < t1 + 1 && !s.session.done) { a.stepOnce(); if (s.t * 40 % 2 < 1) R.record(); }
        window.__moments = R.moments.map(m => [m.kind, m.text, +m.key.toFixed(1), +m.v.toFixed(1)]);
        if (cam === 'reel') R.reel(); else { const m = ok(); if (!m) throw Error('sin ' + pos); used.add(m); R.start(m); }
        cfg.warm = 0;
      } else if (cam === 'auto') d.setAuto(true); else {
        d.setAuto(false);
        d.setFocus(cfg.focus != null ? s.cars[+cfg.focus] : s.raceOrder?.[+pos || 0] || s.cars[+pos || 0]);
        d.setType(cam);
      }
      const g = __renderer.getContext(), ext = g.getExtension('WEBGL_debug_renderer_info');
      return ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '?';
    }, { cfg, cam, pos, at, fresh });
    if (fresh) console.log(name, gl);
    if (args.eval) await p.evaluate(args.eval);
    const stem = path.join(out, name + '-' + spec.replace(/@/g, '_') + (cams.indexOf(spec) !== n ? '_' + n : ''));
    if (perf) {
      await p.waitForTimeout(2000);
      const data = await p.evaluate(async ms => {
        const ts = [], modes = {}, costs = [];
        const t0 = performance.now(); let last = t0;
        while (last - t0 < ms) {
          const t = await new Promise((ok) => { const f0 = __render.frames, t0 = performance.now(), w = (t) => (__render.frames === f0 && t - t0 < 1000 ? requestAnimationFrame(w) : ok(t)); requestAnimationFrame(w); });
          if (t > last) ts.push(t - last); last = t;
          modes[__dir.type] = (modes[__dir.type] || 0) + 1;
          const i = __renderer.info; costs.push([i.render.calls, i.render.triangles]);
        }
        ts.sort((a, b) => a - b);
        return { fps: +(1000 * ts.length / (last - t0)).toFixed(1), p95ms: +ts[Math.floor(ts.length * .95)].toFixed(2), modes,
          calls: Math.round(costs.reduce((x, y) => x + y[0], 0) / costs.length), tris: Math.round(costs.reduce((x, y) => x + y[1], 0) / costs.length) };
      }, +(args.ms || 5000));
      console.log(JSON.stringify(data));
      fs.writeFileSync(stem + '-perf.json', JSON.stringify({ ...cfg, width, height, gl, ...data }, null, 2));
      await p.screenshot({ path: stem + '-perf.png' });
    } else {
      await p.evaluate(cfg => {
        if (!window.renderFrame) throw Error('Bucle principal no capturado'); __render.cola = Infinity;   // (a mano: ningún fotograma se salta)
        const s = __sim, d = __dir, v = __vis, a = __app, V = __THREE.Vector3;
        const { cols, rows, tw, every, count, hz, race } = cfg;
        const th = Math.round(tw / d.cam.aspect), sheet = document.createElement('canvas'), screen = document.getElementById('view');
        sheet.width = cols * tw; sheet.height = rows * (th + 21);
        const ctx = sheet.getContext('2d', { alpha: false });
        const shots = [], events = [], cuts = [];
        s.on(e => { if (['overtake', 'retire', 'mistake', 'pitstop', 'contact', 'win', 'finish'].includes(e.type)) events.push([s.t, e.type, e.car?.code, e.other?.code, e.pos, e.kind]); });
        let t = window.__ft || performance.now(), frame = 0, lastCut = '', elapsed = 0;
        // Sólo se dibujan los fotogramas de la hoja y el anterior (para el desenfoque). La cámara sí se mueve a cada paso.
        const R = __render, render = window.__draw ||= R.render;
        let draw = true;
        R.render = (...x) => { if (draw) return render(...x); };
        const tick = visible => {
          draw = visible;
          window.renderFrame(window.__ft = t += 1000 / hz);
          const cut = [d.type, d.focus.i, d.trackCam?.s, d.station?.s].join('/');
          if (cut !== lastCut) { cuts.push([s.t, d.type, d.focus.code, d.reason, d.trackCam?.s]); lastCut = cut; }
          if (cfg.sc && s.raceStart && s.t > s.raceStart + cfg.sc) { cfg.sc = 0; s.callSC(cfg.scdur); }      // sc=30: coche de seguridad a los 30 s de carrera
          elapsed++;
        };
        for (let k = 0; k < cfg.warm * hz; k++) tick(false);
        elapsed = 0;
        const pt = new V(), dir = new V();
        const measure = () => {
          const c = d.focus, cam = d.cam, root = v[c.i].root, p = root.position;
          cam.updateMatrixWorld();
          pt.copy(p); pt.y += .63;
          const dist = pt.distanceTo(cam.position), on = ['tcam', 'rear', 'cockpit', 'nose'].includes(d.type);
          const blocked = !on && __world.losBlocked(cam.position, pt);
          const dirX = dir.set(0, 0, 1).applyQuaternion(root.quaternion).applyQuaternion(cam.quaternion.clone().invert()).x;
          pt.project(cam);
          let score = 10;
          const why = [];
          const minus = (n, w) => { score -= n; why.push(w); };
          const span = (2.1 + 3.4 * Math.abs(dirX)) / Math.max(1, dist * 2 * cam.aspect * Math.tan(cam.fov * Math.PI / 360));
          if (!Number.isFinite(pt.x + pt.y + pt.z + span)) minus(10, 'NaN');
          if (!on) {
            if (Math.abs(pt.x) > .84 || Math.abs(pt.y) > .82 || pt.z > 1) minus(7, 'fuera');
            else if (Math.abs(pt.x) > .55 || Math.abs(pt.y) > .55) minus(2, 'borde');
            if (blocked) minus(6, 'tapado');
            if (span < .055) minus(4, 'diminuto'); else if (span < .105) minus(2, 'lejos');
            if (span > .82) minus(3, 'recorte');
          } else if (d.type === 'rear' && !d.chaser(c, 55)) minus(5, 'trasera vacía');
          if (c.state === 'garage' || c.out) minus(6, 'garaje');
          const f = d.fight, rival = f && (f.a === c ? f.b : f.a);
          if (rival && Math.abs(s.T.rel(c.s, rival.s)) < 22) {
            const b = v[rival.i].root.position.clone(); b.y += .6; b.project(cam);
            if (Math.abs(b.x) > 1 || Math.abs(b.y) > 1 || b.z > 1) minus(2, 'falta rival');
          }
          return { t: +(d.clockT ?? s.t).toFixed(2), cam: d.type, code: c.code, reason: d.reason, rival: rival?.code, score: Math.max(0, score), why: why.join(','),
            fov: +cam.fov.toFixed(2), x: +pt.x.toFixed(2), y: +pt.y.toFixed(2), w: +span.toFixed(3), s: Math.round(c.s), v: Math.round(c.v * 3.6), axis: +dirX.toFixed(2) };
        };
        window.nextSheet = () => {
          ctx.fillStyle = '#0a1019'; ctx.fillRect(0, 0, sheet.width, sheet.height);
          let done = false;
          for (let j = 0; j < cols * rows && frame < count; j++, frame++) {
            const target = Math.round(frame * hz * every) + 1;
            while (elapsed + 1 < target && !s.session.done) tick(elapsed + 2 === target);
            tick(true);
            const x = j % cols * tw, y = Math.floor(j / cols) * (th + 21), sh = measure();
            shots.push(sh);
            ctx.drawImage(screen, x, y, tw, th);
            ctx.fillStyle = sh.score <= 5 ? '#ff8d72' : sh.score < 9 ? '#f5cb6c' : '#cbe5e7';
            ctx.font = 'bold 12px monospace';
            ctx.fillText(sh.t.toFixed(2) + 's  ' + sh.cam + ' ' + sh.code + '  ' + (sh.reason || '') + '  ' + sh.score + '/10 ' + sh.why, x + 5, y + th + 15, tw - 9);
            if (s.session.done || (window.__moments && !a.replay.active)) { done = true; break; }
          }
          return { done: done || frame >= count, data: sheet.toDataURL('image/jpeg', .92), t: s.t, n: shots.length };
        };
        window.report = () => ({ moments: window.__moments, shots, cuts, events, laps: s.raceOrder?.[0]?.lap, done: s.session.done });
      }, cfg);
      for (let page = 1; ; page++) {
        const r = await p.evaluate(() => nextSheet());
        const file = stem + '-' + String(page).padStart(2, '0') + '.jpg';
        fs.writeFileSync(file, Buffer.from(r.data.split(',')[1], 'base64'));
        console.log(file, r.n, r.t.toFixed(1) + 's');
        if (r.done || errors.size) break;
      }
      const report = await p.evaluate(() => report());
      fs.writeFileSync(stem + '.json', JSON.stringify({ ...cfg, ...report }, null, 2));
    }
    if (errors.size) throw Error([...errors].slice(0, 5).join('\n'));
  }
} finally {
  await browser?.close(); server?.close(); releaseGPU();
}
