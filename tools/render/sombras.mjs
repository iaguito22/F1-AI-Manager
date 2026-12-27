// Estabilidad de las sombras del sol, con números: reloj fijo de 60 imágenes por segundo y sondas quietas en el suelo.
// Como el sol y el decorado no se mueven, cualquier sonda a la vista que cambie de golpe es una sombra que aparece o desaparece.
//   node tools/render/sombras.mjs track=urban,gp views="chase;tcam;heli" [n=240] [q=high] [t=15] [s=metros] [shots=1] [out=shots/sombras]
//   coste=1: además mide el fotograma con gl.finish, con y sin repintar sombras (ocupa toda la GPU)
// salto: cambio de más de 0,3 entre dos imágenes seguidas. «coches»: los que están a la vista a menos de 300 m sin sombra debajo.
import fs from 'node:fs'; import path from 'node:path';
import { acquireGPU, releaseGPU, serve, launch } from '../lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
const [W, H] = (a.size || (a.coste ? '1600x900' : '960x540')).split('x').map(Number), out = a.out || 'shots/sombras', N = +(a.n || 240);
fs.mkdirSync(out, { recursive: true });
await acquireGPU({ exclusive: !!a.coste }); const srv = await serve(), b = await launch(); let code = 0;
for (const track of (a.track || 'gp').split(',')) {
  const p = await b.newPage({ viewport: { width: W, height: H } }), errs = new Set();
  p.on('pageerror', (e) => errs.add(e.message)); p.on('console', (m) => { if ((m.type() === 'error' || /THREE|WebGL/.test(m.text())) && !/favicon|fonts\.g/.test(m.text() + m.location().url)) errs.add(m.text()); });
  try {
    await p.goto(srv.url + '?' + new URLSearchParams({ track, autostart: 'RACE', laps: '10', wx: a.wx || 'dry', q: a.q || 'high' }));
    await p.waitForFunction(() => window.__app && window.__dir && window.__sim?.session, null, { timeout: 180000 });
    await p.addStyleTag({ content: '#hud,.modal,#mgr{display:none!important}' });
    await p.evaluate(async (t) => {
      const THREE = await import('three'), R = __render, S = R.sun, T = __app.T, w = __world;
      let vt = performance.now(), next = null; performance.now = () => vt; window.requestAnimationFrame = (f) => { next = f; return 1; };
      await new Promise((r) => setTimeout(r, 300));
      const go = () => { vt += 1000 / 60; const f = next; next = null; f(vt); };
      for (let i = 0; i < t * 60; i++) __app.stepOnce(); __dir.setAuto(false); __dir.focus = __sim.raceOrder?.[0] || __sim.cars[0]; go();
      const C = 256, M = C * C, P = new Float32Array(M * 3), id = new Float32Array(M), rt = new THREE.WebGLRenderTarget(C, C, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: 1003, magFilter: 1003 }), px = new Float32Array(M * 4);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aId', new THREE.BufferAttribute(id.map((_, i) => i), 1));
      const m = new THREE.ShaderMaterial({ lights: true, depthTest: false, depthWrite: false, blending: 0, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uAtm: THREE.UniformsLib.fog.uAtm, receiveShadow: { value: true } },
        vertexShader: `#include <common>\n#include <shadowmap_pars_vertex>\nattribute float aId; varying vec3 vP; void main() { vec4 q = vec4( position, 1.0 ); vP = ( viewMatrix * q ).xyz;
          for ( int i = 0; i < 3; i ++ ) vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * ( q + vec4( 0.0, directionalLightShadows[ i ].shadowNormalBias, 0.0, 0.0 ) );
          gl_PointSize = 1.0; gl_Position = vec4( ( vec2( mod( aId, ${C}.0 ), floor( aId / ${C}.0 ) ) + 0.5 ) / ${C}.0 * 2.0 - 1.0, 0.5, 1.0 ); }`,
        fragmentShader: `#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\nvarying vec3 vP; void main() { gl_FragColor = vec4( sunShadow( vP ), 0.0, 0.0, 1.0 ); }` });
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.receiveShadow = true; pts.layers.set(30); pts.userData.dynamic = true; __render.scene.add(pts); for (const l of S.lights) l.layers.enable(30);
      const cam = new THREE.PerspectiveCamera(); cam.layers.set(30); const Q = [0, 0, 0], fr = new THREE.Frustum(), pm = new THREE.Matrix4(), v = new THREE.Vector3();
      const ground = (x, z) => (w.meshY || w.groundY)(x, z);
      const probe = () => {   // con las sombras ya pintadas en este fotograma, sin nubes
        const rn = R.renderer, keep = rn.getRenderTarget(), au = rn.shadowMap.autoUpdate, A = THREE.UniformsLib.fog.uAtm.value, cl = A[13], bg = R.scene.background; A[13] = 0; rn.shadowMap.autoUpdate = false;
        g.attributes.position.needsUpdate = true; R.scene.background = null; rn.setRenderTarget(rt); rn.render(R.scene, cam); rn.readRenderTargetPixels(rt, 0, 0, C, C, px); rn.setRenderTarget(keep); rn.shadowMap.autoUpdate = au; A[13] = cl; R.scene.background = bg;
      };
      const grid = (s0) => { for (let k = 0; k < M - 64; k++) { const i = k % C, j = Math.floor(k / C), s = T.wrap(s0 + i * 2.2), d = (j - 126) * 0.9; T.pos(s, d, Q); const on = Math.abs(d) < T.hwAt(s) + 1; P[k * 3] = Q[0]; P[k * 3 + 1] = (on ? Q[1] : Math.max(ground(Q[0], Q[2]), Q[1] - 40)) + 0.04; P[k * 3 + 2] = Q[2]; } };
      const cars = (on) => { S.lights[0].shadow.camera.layers[on ? 'enable' : 'disable'](1); S.lights[1].shadow.camera.layers[on ? 'enable' : 'disable'](3); };
      window.__som = { go, probe, grid, cars, px, P, M, look() { const c = __app.director?.camera || __dir.cam || __dir.camera; pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); fr.setFromProjectionMatrix(pm, c.coordinateSystem, c.reversedDepth); return [c, fr, v]; } };
    }, +(a.t || 15));
    for (const view of (a.views || 'chase').split(';')) {
      const r = await p.evaluate(({ view, N, s0 }) => {
        const Z = __som, T = __app.T, M = Z.M - 64, last = new Float32Array(M), was = new Uint8Array(M), D = [0, 0, 0], per = [], dir = [0, 0]; let n = 0, seen = 0, cut = null, gap = 0, gapT = 0, sw = 0; const cl = new Map();
        if (s0 != null) for (let i = 0; i < 60 * 90 && Math.abs(T.rel(__dir.focus.s, s0)) > 12; i++) __app.stepOnce();
        __dir.type = view; __dir.first = true; Z.cars(false); for (let i = 0; i < 8; i++) Z.go(); let base = __dir.focus.s; Z.grid(base - 170);
        const worst = [], ms = []; Z.cut = 0;
        for (let f = 0; f < N; f++) {
          if (T.rel(base, __dir.focus.s) > 130) { base = __dir.focus.s; Z.grid(base - 170); was.fill(0); }
          const t0 = Performance.prototype.now.call(performance); Z.go(); ms.push(Performance.prototype.now.call(performance) - t0); Z.probe(); const [c, fr, v] = Z.look(), same = cut === c.userData.cut; cut = c.userData.cut; let k1 = 0, kv = 0; const zoom = Math.tan(c.fov * Math.PI / 360) / 0.577;
          for (let k = 0; k < M; k++) {
            v.fromArray(Z.P, k * 3); const vis = fr.containsPoint(v), x = Z.px[k * 4]; if (vis) { kv++; if (same && was[k]) { const e = x - last[k]; if (Math.abs(e) > 0.3) { k1++; dir[e > 0 ? 0 : 1]++; const d = v.distanceTo(c.position) * zoom; D[d < 50 ? 0 : d < 130 ? 1 : 2]++; } } }
            was[k] = vis ? 1 : 0; last[k] = x;
          }
          n += k1; seen += kv; per.push(k1); worst.push([k1, f]);
        }
        // coches: se repinta con ellos y se mira debajo
        Z.cars(true); for (let f = 0; f < 90; f++) {
          Z.go(); const cs = __sim.cars, P = Z.P; for (let i = 0; i < cs.length; i++) __app.T.pos(cs[i].s, cs[i].d, [0, 0, 0]); const [c, fr, v] = Z.look();
          const list = []; for (const q of __render.cars) { if (!q.visible) continue; v.copy(q.position); v.y += 0.03; const i = list.length; P[(M + i) * 3] = v.x; P[(M + i) * 3 + 1] = v.y; P[(M + i) * 3 + 2] = v.z; list.push([q, fr.containsPoint(v) && v.distanceTo(c.position) * Math.tan(c.fov * Math.PI / 360) / 0.577 < 300]); }
          Z.probe(); list.forEach(([q, vis], i) => { if (!vis) return; gapT++; const x = Z.px[(M + i) * 4]; if (x > 0.5) gap++; if (cl.has(q) && Math.abs(cl.get(q) - x) > 0.3) sw++; cl.set(q, x); });
        }
        per.sort((x, y) => x - y); ms.sort((x, y) => x - y); worst.sort((x, y) => y[0] - x[0]);
        return { saltosPorMillon: +(1e6 * n / seen).toFixed(1), total: n, aparecenLuz: dir[0], aparecenSombra: dir[1], 'dist<50/130/más': D.join('/'), p95: per[Math.floor(N * 0.95)], peor: worst.slice(0, 3).map((x) => x.join('@')).join(' '), cochesSinSombra: `${gap}/${gapT}`, cochesCambian: sw, 'js med/p95/máx': [0.5, 0.95, 0.999].map((q) => ms[Math.floor(N * q)].toFixed(1)).join('/') };
      }, { view, N, s0: a.s == null ? null : +a.s });
      console.log(track.padEnd(7), view.padEnd(8), JSON.stringify(r));
      if (a.shots) { const f = path.join(out, `${track}-${view}.png`); await p.evaluate(() => __som.go()); await p.screenshot({ path: f }); console.log(path.resolve(f)); }
      if (a.coste) console.log('   coste', await p.evaluate(() => {
        const R = __render, gl = R.renderer.getContext(), px = new Uint8Array(4), real = R.render, out = []; let args; const now = performance.now; delete performance.now; const med = (l) => l.sort((x, y) => x - y)[l.length >> 1], t = () => Performance.prototype.now.call(performance), fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        R.render = (...q) => { args = q; real(...q); }; __som.go(); R.render = real; const S = R.renderer.shadowMap;
        for (const [name, au] of [['con sombras', true], ['sin repintarlas', false], ['con sombras', true], ['sin repintarlas', false]]) { S.autoUpdate = au; const cpu = [], tot = []; for (let i = 0; i < 40; i++) { const t0 = t(); real(...args); const t1 = t(); fin(); cpu.push(t1 - t0); tot.push(t() - t0); } const i = R.renderer.info.render; out.push(`${name}: js ${med(cpu).toFixed(2)} total ${med(tot).toFixed(2)} ms ${i.calls} llamadas ${(i.triangles / 1e6).toFixed(2)} Mtri`); }
        S.autoUpdate = true; performance.now = now; return out.join(' · ');
      }));
    }
  } catch (e) { code = 1; console.log('FALLO', track, String(e.stack || e).slice(0, 900)); }
  if (errs.size) { code = 1; console.log('ERRORES', [...errs].slice(0, 5).join('\n').slice(0, 2500)); } await p.close();
}
await b.close(); srv.close(); releaseGPU(); process.exit(code);
