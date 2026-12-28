// Coste de GPU por pasada (sombras, espejo del agua, escena, cada paso del posprocesado) y funciones de JS más caras.
// quieto=1 congela la carrera: para comparar piezas con la misma imagen.
// det=1 parte la escena por material (las consultas inflan algo el total: sirve para comparar entre sí).
//   node tools/pasos.mjs track=urban [wx=dry] [cam=chase,tcam] [t=20] [ms=4000] [js=1] [sin="nombre:expresión que apaga@@…"]
import { execSync } from 'node:child_process';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; })), [W, H] = (a.size || '1600x900').split('x').map(Number);
await acquireGPU({ exclusive: true }); const srv = await serve();
const b = await launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...(a.igpu === '1' ? [] : ['--force_high_performance_gpu']), '--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
try {
  const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', (e) => console.log('ERROR', e.message));
  await p.goto(srv.url + '?' + new URLSearchParams({ track: a.track || 'urban', autostart: 'RACE', laps: '10', wx: a.wx || 'dry', q: a.q || 'high' })); await p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 120000 });
  await p.evaluate(({ t, det }) => {
    for (let i = 0; i < t * 60; i++) __app.stepOnce(); __dir.setAuto(false); __dir.focus = __sim.raceOrder?.[0] || __sim.cars[0];
    const r = __renderer, gl = r.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), P = __render.post, S = __render.sun.lights, A = window.__acc = {}, pend = []; let open = null, on = false, cur = '', inSh = false, tn = null;
    const end = () => { if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); pend.push([open, cur]); open = null; } }, begin = (n) => { if (n === cur && open) return; end(); if (!on) return; cur = n; open = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, open); };
    const name = (t) => { if (!t) return null; if (t === P.hdr) return 'escena'; const i = S.findIndex((l) => l.shadow.map === t); return i >= 0 ? 'sombra' + i : t === tn ? null : `rt ${t.width}x${t.height}`; };
    const srt = r.setRenderTarget; r.setRenderTarget = function (t, ...x) { if (!window.__pass) { const n = name(t); if (n) begin(n); } return srt.call(this, t, ...x); };
    const ps = P.pass; P.pass = function (m, t) { const k = Object.keys(P).find((k) => P[k] === m) || 'otro'; window.__pass = 1; begin('post ' + k); try { return ps.call(this, m, t); } finally { window.__pass = 0; } };
    if (det) { const rb = r.renderBufferDirect; r.renderBufferDirect = function (cam, sc, g, m, o, gr) { if (cur.startsWith('escena')) { const path = []; for (let q = o; q && path.length < 3; q = q.parent) if (q.name) path.push(q.name); begin(`escena ${m.name || m.type}${m.map?.name ? '/' + m.map.name : ''} [${path.join('<') || (o.isInstancedMesh ? 'inst' : 'malla')}${o.layers.mask & 2 ? ' coche' : ''}] ${m.customProgramCacheKey().length < 40 ? m.customProgramCacheKey() : ''}`); } return rb.apply(this, arguments); }; }
    const R = __render.render; __render.render = function (...x) { while (pend.length && gl.getQueryParameter(pend[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [q, n] = pend.shift(); if (A.__n) A[n] = (A[n] || 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); } on = true; A.__n = (A.__n || 0) + (window.__on ? 1 : 0); try { return R.apply(this, x); } finally { end(); on = false; cur = ''; } };
  }, { t: +(a.t || 20), det: a.det === '1' });
  const cdp = a.js === '0' ? null : await p.context().newCDPSession(p); if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); }
  const modes = [['todo', ''], ...(a.sin || '').split('@@').filter(Boolean).map((x) => { const i = x.indexOf(':'); return [x.slice(0, i), x.slice(i + 1)]; })];
  for (const c of (a.cam || 'chase,tcam').split(',')) for (const [mode, code] of modes) {
    await p.evaluate(({ c, code, q }) => { __dir.type = c; __dir.first = true; window.__undo = code ? eval(code) : null; __app.speed = q && window.__q ? 0 : 1; window.__q = q; setTimeout(() => { if (q) __app.speed = 0; }, 500); }, { c, code, q: a.quieto === '1' && true }); await p.waitForTimeout(1500);
    if (cdp && !code) await cdp.send('Profiler.start'); await p.evaluate(() => { for (const k in __acc) delete __acc[k]; window.__on = 1; __acc.__n = 0; }); await p.waitForTimeout(+(a.ms || 4000) * 0.6); let uso = ''; try { uso = execSync('nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader', { encoding: 'utf8' }).trim(); } catch { /* sin nvidia-smi */ } await p.waitForTimeout(+(a.ms || 4000) * 0.4);
    const A = await p.evaluate(() => { window.__on = 0; const o = { ...__acc, calls: __renderer.info.render.calls, tris: __renderer.info.render.triangles }; if (typeof __undo === 'function') __undo(); return o; }), n = A.__n; delete A.__n; const { calls, tris } = A; delete A.calls; delete A.tris;
    const e = Object.entries(A).map(([k, v]) => [k, v / n]).sort((x, y) => y[1] - x[1]); console.log(`== ${a.track || 'urban'} ${c} ${mode}: GPU ${e.reduce((x, y) => x + y[1], 0).toFixed(2)} ms · ${(n / (+(a.ms || 4000)) * 1000).toFixed(0)} FPS · uso ${uso} · ${calls} llamadas ${(tris / 1e6).toFixed(1)} M\n   ` + e.slice(0, code ? 6 : 22).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' · '));
    if (cdp && !code) { const { profile } = await cdp.send('Profiler.stop'), self = new Map(), dt = profile.timeDeltas, by = new Map(profile.nodes.map((x) => [x.id, x])); profile.samples.forEach((id, i) => { const f = by.get(id).callFrame, k = `${f.functionName || '(anón)'} ${f.url.split('/').slice(-2).join('/')}:${f.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + dt[i]); });
      console.log('   JS ms/fotograma: ' + [...self].sort((x, y) => y[1] - x[1]).slice(0, +(a.top || 24)).map(([k, v]) => `${k} ${(v / 1000 / n).toFixed(2)}`).join(' · ')); }
  }
} finally { await b.close(); srv.close(); releaseGPU(); }
process.exit(0);
