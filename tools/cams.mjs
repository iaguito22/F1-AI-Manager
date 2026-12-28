// Banco de cámaras: mueve el juego real fotograma a fotograma SIN dibujar (con WebGL por software: no ocupa la GPU) y mide lo que ve el operador.
//   node tools/cams.mjs track=gp,urban laps=5 secs=240            realización automática: duración de planos, encuadre, tapados, adelantamientos
//   node tools/cams.mjs track=gp mode=board hz=144 t=30           vibración a bordo (T-cam, cockpit, morro, trasera), en píxeles a 1080p; piano=1: siempre sobre el piano
//   prefs=shake:0,wide:10,hold:1.5   window.f1CameraPrefs         out=fichero.json   start=RACE|Q1|FP   speed=1   cam=track (fija un plano)
import fs from 'node:fs'; import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const mode = a.mode || 'tv', hz = +(a.hz || (mode === 'board' ? 144 : 30)), report = {};
const prefs = a.prefs ? Object.fromEntries(a.prefs.split(',').map((x) => { const [k, v] = x.split(':'); return [k, +v]; })) : null;
const gpu = a.gpu === '1'; if (gpu) await acquireGPU();      // por defecto, WebGL por software: no pide turno ni toca la tarjeta
let srv, b, code = 0;
try {
  srv = await serve(); b = await launch(gpu ? {} : { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  for (const track of (a.track || 'gp').split(',')) {
    const p = await b.newPage({ viewport: { width: 960, height: 540 } }), errs = new Set();
    p.on('pageerror', (e) => errs.add(String(e.stack || e)));
    await p.addInitScript(({ seed, prefs }) => {
      let st = seed + 1; Math.random = () => ((st = (Math.imul(st, 1664525) + 1013904223) >>> 0) / 4294967296);
      if (prefs) window.f1CameraPrefs = prefs;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (f) => { if (f.name === 'loop') { window.renderFrame = f; return 0; } return raf(f); };
    }, { seed: +(a.seed || 417), prefs });
    await p.goto(srv.url + '?' + new URLSearchParams({ track, autostart: a.start || 'RACE', laps: a.laps || '6', wx: a.wx || 'dry', q: 'low', seed: a.seed || '417' }));
    const wait = p.waitForFunction(() => window.__app && window.__sim?.session && window.renderFrame, null, { timeout: 240000 }), bad = setInterval(() => { if (errs.size) { console.error([...errs][0]); process.exit(1); } }, 500);
    try { await wait; } finally { clearInterval(bad); }
    await p.evaluate(({ hz, t, speed }) => {
      const s = __sim, d = __dir, A = __app, V3 = __THREE.Vector3; __render.render = () => {}; __render.busy = () => false; A.replay.auto = false; A.ui?.setTV?.(false); if (A.ui) A.ui.update = () => {}; A.audio.update = () => {}; __fx.update = () => {};
      for (let k = 0; k < t * 60 && !s.session.done; k++) A.stepOnce(); A.setSpeed(speed);
      let now = performance.now(); window.__ev = []; s.on((e) => { if (e.type === 'overtake') __ev.push([s.t, e.car.i, e.other?.i ?? -1]); });
      const pt = new V3(), f = new V3(), q = new __THREE.Quaternion(), qi = new __THREE.Quaternion();
      window.tick = () => {
        window.renderFrame(now += 1000 / hz);
        const c = d.focus, V = __vis[c.i].root, cam = d.cam; cam.updateMatrixWorld();
        const e = cam.matrixWorld.elements; pt.copy(V.position); pt.y += .61;
        const dist = pt.distanceTo(cam.position), hid = !d.onboard && __world.losBlocked(cam.position, pt);
        const side = f.set(0, 0, 1).applyQuaternion(V.quaternion).applyQuaternion(q.copy(cam.quaternion).invert()).x;
        const wide = 2 * dist * Math.tan(cam.fov * Math.PI / 360) * cam.aspect; pt.project(cam);
        const rv = d.fight && (d.fight.a === c ? d.fight.b : d.fight.a); let rx = null; if (rv && Math.abs(s.T.rel(c.s, rv.s)) < 25) { f.copy(__vis[rv.i].root.position); f.y += .6; f.project(cam); rx = Math.max(Math.abs(f.x), Math.abs(f.y), f.z > 1 ? 9 : 0); }
        const rel = f.copy(cam.position).sub(V.position).applyQuaternion(qi.copy(V.quaternion).invert());
        return { t: s.t, cut: d.rig.serial, type: d.type, act: d.actualType, kind: d.rig.kind, safe: d.rig.safeMode, i: c.i, rv: rv?.i, why: d.reason, fov: cam.fov, dist, hid, x: pt.x, y: pt.y, z: pt.z, span: (2.1 + 3.4 * Math.abs(side)) / wide, wide, rx, go: s.raceStart != null && s.t > s.raceStart,
          yaw: Math.atan2(-e[8], -e[10]), pit: Math.asin(-e[9]), rol: Math.asin(Math.max(-1, Math.min(1, e[1]))), px: rel.x, py: rel.y, pz: rel.z, ty: Math.atan2(s.T.lerp(s.T.tx, __vis[c.i].trackS), s.T.lerp(s.T.tz, __vis[c.i].trackS)), k: s.T.k[s.T.idx(c.s)], v: c.v, kerb: d.rig.signals.kerb || 0 };
      };
      window.run = (n) => { const L = []; for (let k = 0; k < n && !s.session.done; k++) L.push(tick()); return L; };
    }, { hz, t: +(a.t ?? (mode === 'board' ? 30 : 0)), speed: +(a.speed || 1) });
    const many = async (secs) => { const L = []; for (let k = 0; k < secs; k += 10) { const r = await p.evaluate((n) => run(n), Math.round(Math.min(10, secs - k) * hz)); L.push(...r); if (errs.size) throw Error([...errs][0]); if (r.length < hz) break; } return L; };
    if (mode === 'board') {
      for (const cam of (a.cam || 'tcam,cockpit,nose,rear').split(',')) {
        await p.evaluate((c) => { __dir.setAuto(false); __dir.setFocus(__sim.raceOrder[2]); __dir.setType(c); }, cam);
        if (a.piano) await p.evaluate(() => { for (const c of __sim.cars) for (const w of c.w) Object.defineProperty(w, 'surf', { get: () => 4, set() {}, configurable: true }); });
        const L = (await many(+(a.secs || 30))).slice(hz);
        // vibración = lo que se mueve por encima de ~2,5 Hz (se resta la media móvil de 0,2 s a cada lado)
        const hp = (g, scale, w = Math.round(hz * .2)) => { const x = L.map(g); let o = []; for (let i = 1; i < x.length; i++) while (Math.abs(x[i] - x[i - 1]) > 3) x[i] -= Math.sign(x[i] - x[i - 1]) * 2 * Math.PI; for (let i = w; i < x.length - w; i++) { let m = 0; for (let j = -w; j <= w; j++) m += x[i + j]; o.push(Math.abs(x[i] - m / (2 * w + 1)) * scale); } const r = Math.sqrt(o.reduce((s, v) => s + v * v, 0) / o.length); o.sort((x, y) => x - y); return [+r.toFixed(2), +o[Math.floor(o.length * .99)].toFixed(2)]; };
        const px = 540 / Math.tan(L[0].fov * Math.PI / 360);
        for (const s of L) s.dy = Math.atan2(Math.sin(s.yaw - s.ty), Math.cos(s.yaw - s.ty));
        const R = { 'temblor>8Hz': [hp((s) => s.pit, px, Math.round(hz * .05)), hp((s) => s.yaw, px, Math.round(hz * .05))], cabeceoPx: hp((s) => s.pit, px), guiñadaPx: hp((s) => s.dy, px), curvaPx: hp((s) => s.ty, px), 'curva>8Hz': hp((s) => s.ty, px, Math.round(hz * .05)), balanceoPx: hp((s) => s.rol, 960), alturaMm: hp((s) => s.py, 1000), ladoMm: hp((s) => s.px, 1000), curva: +(L.filter((s) => Math.abs(s.k) > .004).length / L.length).toFixed(2), piano: +(L.filter((s) => s.kerb > .2).length / L.length).toFixed(2) };
        console.log(track, cam, '[rms, p99]', JSON.stringify(R)); (report[track] ||= {})[cam] = R;
      }
    } else {
      if (a.cam) await p.evaluate((c) => { __dir.setAuto(false); __dir.setFocus(__sim.raceOrder?.[2] || __sim.cars[2]); __dir.setType(c); }, a.cam); else await p.evaluate(() => __dir.setAuto(true));
      const L = await many(+(a.secs || 130)), ev = await p.evaluate(() => __ev);
      const shots = []; for (const s of L) { const u = shots.at(-1); if (!u || u.cut !== s.cut) shots.push({ cut: s.cut, t: s.t, type: s.type, kind: s.safe ? s.kind + '/seg' : s.kind, why: s.why, i: s.i, n: 1, hid: +s.hid }); else { u.n++; u.hid += s.hid; } }
      const mid = shots.slice(1, -1), D = mid.map((s) => s.n / hz).sort((x, y) => x - y), out = L.filter((s) => s.kind !== 'sc' && !['cockpit', 'tcam', 'nose', 'rear'].includes(s.act)), pct = (f, A = out) => +(100 * A.filter(f).length / Math.max(1, A.length)).toFixed(2);
      const med = (A) => { const x = [...A].sort((p, q) => p - q); return +(x[x.length >> 1] ?? 0).toFixed(3); }, by = {};
      for (const k of new Set(out.map((s) => s.kind))) { const A = out.filter((s) => s.kind === k), S = mid.filter((s) => s.kind.startsWith(k)).map((s) => s.n / hz); by[k] = { pct: pct(() => true, A) && Math.round(100 * A.length / L.length), ancho: med(A.map((s) => s.wide)), coche: med(A.map((s) => s.span)), tapado: pct((s) => s.hid, A), fov: med(A.map((s) => s.fov)), dura: med(S) }; }
      // adelantamientos: ¿estaba el plano puesto 1,5 s antes y siguió 1,5 s después?
      const ov = ev.map(([t, i, o]) => { const k = L.findIndex((s) => s.t >= t); if (k < 0) return null; const s = L[k]; if (s.i !== i && s.i !== o) return null; const q = shots.find((u) => u.cut === s.cut), e = q.t + q.n / hz; const z = shots[shots.indexOf(q) + 1]; return { antes: t - q.t, despues: e - t, txt: [t.toFixed(1), q.type, q.why, (t - q.t).toFixed(1), (e - t).toFixed(1), '→', z?.type, z?.why, z?.i === i || z?.i === o ? 'mismo' : 'otro'].join(' ') }; }).filter(Boolean);
      const R = { segundos: Math.round(L.length / hz), planos: shots.length, mediana: med(D), 'min': D.slice(0, 5).map((x) => +x.toFixed(2)), '<1s': D.filter((x) => x < 1).length, '<2s': D.filter((x) => x < 2).length, '<2.5s': D.filter((x) => x < 2.5).length,
        'tapado%': pct((s) => s.hid), 'fuera%': pct((s) => Math.abs(s.x) > .95 || Math.abs(s.y) > .95 || s.z > 1), 'borde%': pct((s) => Math.abs(s.x) > .6 || Math.abs(s.y) > .6), 'rivalFuera%': pct((s) => s.rx > 1, out.filter((s) => s.rx != null)), 'cerrado%(>.4)': pct((s) => s.span > .4), 'lejos%(<.04)': pct((s) => s.span < .04 && s.kind !== 'wide'),
        adelantamientos: ov.length, 'conAntes≥1.5': ov.filter((o) => o.antes >= 1.5).length, 'conDespues≥1.5': ov.filter((o) => o.despues >= 1.5).length, ov: ov.map((o) => o.txt), by, cortos: mid.filter((s) => s.n / hz < 2.5).slice(0, 25).map((s) => [+s.t.toFixed(1), s.type, s.kind, s.why, +(s.n / hz).toFixed(2)].join(' ')) };
      console.log(track, JSON.stringify(R, null, 1).replace(/\n\s+/g, ' ')); report[track] = R;
    }
    await p.close();
  }
  if (a.out) { fs.mkdirSync(path.dirname(a.out), { recursive: true }); fs.writeFileSync(a.out, JSON.stringify({ args: a, report }, null, 1)); }
} catch (e) { code = 1; console.error(e); } finally { await b?.close(); srv?.close(); releaseGPU(); }
process.exit(code);
