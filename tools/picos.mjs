// Picos de fotograma: tiempo de cada fotograma (no solo la media) y qué pasaba en los peores.
//   node tools/picos.mjs track=urban,coast [wx=dry|wet] [cam=chase,tcam,heli,track] [t=20] [ms=12000] [warm=3000] [q=high] [auto=1] [top=8] [json=archivo] [url=k:v,…] [eval=código] [shot=carpeta] [gpu=0] [calma=45] [rep=2] [vsync=1]
// Por fotograma: intervalo, JS, GPU (consulta de tiempo), subidas de memoria, programas nuevos, montón de JS, sombra lejana y llamadas.
// Antes y después por parejas: dir=shots/base,. (una copia de otra versión dentro del árbol: git archive). «cpu» es la carga de la máquina.
// Ocupa toda la GPU. excl=0 usa una sola plaza (solo para depurar).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execSync } from 'node:child_process';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const [W, H] = (a.size || '1600x900').split('x').map(Number), all = [], top = +(a.top ?? 6);
await acquireGPU({ exclusive: a.excl !== '0' });
const srv = await serve();
const smi = () => { try { return execSync('nvidia-smi --query-gpu=memory.used,temperature.gpu,clocks.gr,power.draw,clocks_throttle_reasons.active --format=csv,noheader', { encoding: 'utf8' }).trim(); } catch { return '?'; } };
const q = (s, k) => s.length ? s[Math.min(s.length - 1, Math.floor(s.length * k))] : 0, r1 = (x) => Math.round(x * 10) / 10;
const ocio = () => os.cpus().reduce(([i, t], c) => [i + c.times.idle, t + Object.values(c.times).reduce((x, y) => x + y, 0)], [0, 0]);   // carga de toda la máquina: con otros hilos trabajando, la medida no vale en absoluto
try {
  for (const track of (a.track || 'urban').split(',')) for (const wx of (a.wx || 'dry').split(',')) for (let rep = 0; rep < +(a.rep || 1); rep++) for (const dir of (a.dir || '.').split(',')) {
    const b = await launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...(a.igpu === '1' ? [] : ['--force_high_performance_gpu']), '--mute-audio', '--enable-precise-memory-info', ...(a.vsync === '1' ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit'])] });
    try {
      const p = await b.newPage({ viewport: { width: W, height: H } }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.location().url)) errs.push(m.text()); });
      await p.addInitScript(() => {
        const C = window.__cnt = { up: 0, upMs: 0, tex: 0, link: 0, linkMs: 0, mip: 0, stall: 0, big: [] }, P = WebGL2RenderingContext.prototype;
        const size = (d) => typeof d === 'number' ? d : d?.byteLength || 0;
        const wrap = (n, f) => { const o = P[n]; P[n] = function (...x) { const t = performance.now(), r = o.apply(this, x); f(performance.now() - t, x); return r; }; };
        for (const n of ['bufferData', 'bufferSubData']) wrap(n, (ms, x) => { const s = n === 'bufferData' ? size(x[1]) : x[4] ? x[4] * (x[2].BYTES_PER_ELEMENT || 1) : size(x[2]); C.up += s; C.upMs += ms; if (s > 3e5) C.big.push(n + ':' + Math.round(s / 1024) + 'K'); });
        for (const n of ['texImage2D', 'texSubImage2D', 'texSubImage3D', 'texImage3D', 'compressedTexSubImage2D', 'texStorage2D']) wrap(n, (ms, x) => { C.tex++; C.upMs += ms; if (ms > 1) C.big.push(n + ' ' + r(ms)); });
        const r = (x) => Math.round(x * 10) / 10;
        for (const n of ['linkProgram', 'compileShader']) wrap(n, (ms) => { if (n === 'linkProgram') C.link++; C.linkMs += ms; });
        for (const n of ['getProgramParameter', 'getShaderInfoLog', 'getProgramInfoLog', 'getUniformLocation', 'getActiveUniform']) wrap(n, (ms) => { C.linkMs += ms; });
        for (const n of ['readPixels', 'getQueryParameter', 'clientWaitSync', 'getError', 'finish', 'getBufferSubData', 'checkFramebufferStatus']) wrap(n, (ms) => { C.stall += ms; if (ms > 1) C.big.push(n + ' ' + r(ms)); });
        wrap('generateMipmap', () => { C.mip++; });
      });
      const qs = new URLSearchParams({ track, autostart: a.start || 'RACE', laps: '10', wx, q: a.q || 'high' }); for (const kv of (a.url || '').split(',').filter(Boolean)) { const [k, v] = kv.split(':'); qs.set(k, v ?? '1'); }
      const t0 = Date.now(); await p.goto(srv.url + (dir === '.' ? '' : dir + '/') + '?' + qs); await p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 240000 });
      const carga = (Date.now() - t0) / 1000; const prof = await p.evaluate(() => ({ ...window.__loadProf, w: window.__warmProf }));
      console.log(`\n### ${dir} ${track} ${wx} ${a.q || 'high'} · carga ${carga.toFixed(1)} s · VRAM/temp/MHz ${smi()}`); if (a.prof) console.log(JSON.stringify(prof));
      await p.evaluate(({ t }) => {
        for (let i = 0; i < t * 60; i++) __app.stepOnce(); __dir.setAuto(false); __dir.focus = __sim.raceOrder?.[0] || __sim.cars[0];
        const gl = __renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), L = window.__log = [], pend = []; window.__rec = false; let cur = null, prev = performance.now(), c0 = { ...__cnt }, ended = 0;
        const R = __render, orig = R.render; let heap = 0;
        const S2 = __render.sun.lights[2].shadow;
        R.render = function (...x) { const s = S2.needsUpdate, z = R._sun2 = false; const u = R.sun.update; R.sun.update = function (...y) { const n = u.apply(this, y); R._sun2 = S2.needsUpdate; return n; }; const t = performance.now(); try { return orig.apply(this, x); } finally { R.sun.update = u; if (cur) { cur.rjs = performance.now() - t; cur.sh = R._sun2 ? 1 : 0; } } };
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (f) => raf((now) => {
          if (f.name !== 'loop') return f(now);
          const t = performance.now(), it = now - prev, last = cur; if (R.busy?.()) return f(now); prev = now; if (last) { last.dt = it; if (__rec) L.push(last); }
          for (const k in c0) if (typeof __cnt[k] === 'number') c0[k] = __cnt[k]; __cnt.big = [];
          let qy = null; if (ext && !window.__nogpu) { qy = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, qy); }
          cur = { t: now, gpu: 0 }; const me = cur; f(now); if (qy) { gl.endQuery(ext.TIME_ELAPSED_EXT); pend.push([qy, me]); }
          me.js = performance.now() - t; for (const k in c0) if (typeof __cnt[k] === 'number') me[k] = __cnt[k] - c0[k]; me.big = __cnt.big.slice(0, 6); const i = __renderer.info; me.calls = i.render.calls; me.tris = i.render.triangles; me.prog = i.programs.length; me.nt = i.memory.textures; me.ng = i.memory.geometries;
          const h = performance.memory.usedJSHeapSize; me.heap = h - heap; heap = h; me.cam = __dir.actualType || __dir.type; me.cut = R.wasCut ? 1 : 0;
          while (pend.length && gl.getQueryParameter(pend[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [y, m] = pend.shift(); m.gpu = gl.getQueryParameter(y, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(y); }
        });
      }, { t: +(a.t || 20) });
      if (a.gpu === '0') await p.evaluate(() => { window.__nogpu = true; });
      if (a.eval) console.log('eval:', JSON.stringify(await p.evaluate(a.eval)));
      for (const c of (a.auto === '1' ? 'auto' : a.cam || 'chase,tcam,heli,track').split(',')) {
        await p.evaluate((x) => { if (x === 'auto') __dir.setAuto(true); else { __dir.setAuto(false); __dir.type = x; __dir.first = true; } }, c);
        await p.waitForTimeout(+(a.warm ?? 2500));
        // se mide hasta tres veces y vale la que pilló la máquina más libre (con calma=N se para en cuanto la carga baja de N %)
        let L = null, cpu = 101; for (let k = 0; k < (a.calma ? 3 : 1) && cpu > +(a.calma || 100); k++) {
          if (a.calma) for (let w = 0; w < 6; w++) { const x = ocio(); await p.waitForTimeout(700); const y = ocio(); if (100 * (1 - (y[0] - x[0]) / (y[1] - x[1])) < +a.calma) break; }
          await p.evaluate(() => { __log.length = 0; __rec = true; }); const c0 = ocio(); await p.waitForTimeout(+(a.ms || 12000)); const c1 = ocio(), c = Math.round(100 * (1 - (c1[0] - c0[0]) / (c1[1] - c0[1]))), l = await p.evaluate(() => { __rec = false; return __log.slice(); }); if (c < cpu) { cpu = c; L = l; } }
        const s = (k) => L.map((x) => x[k] || 0).sort((x, y) => x - y), d = s('dt'), tot = d.reduce((x, y) => x + y, 0), g = s('gpu').filter((x) => x > 0), j = s('js');
        const n = (ms) => d.filter((x) => x > ms).length, R = { dir, cpu, track, wx, cam: c, carga: r1(carga), fps: r1(1000 * d.length / tot), p50: r1(q(d, .5)), p95: r1(q(d, .95)), p99: r1(q(d, .99)), max: r1(d.at(-1)), lentos: `${n(16.7)}/${n(33)}/${n(50)} de ${d.length}`, js: `${r1(q(j, .5))}/${r1(q(j, .95))}/${r1(j.at(-1))}`, gpu: `${r1(q(g, .5))}/${r1(q(g, .95))}/${r1(g.at(-1) || 0)}`, calls: q(s('calls'), .5), Mtris: r1(q(s('tris'), .5) / 1e6), subeKB: Math.round(L.reduce((x, y) => x + y.up, 0) / L.length / 1024), prog: L.reduce((x, y) => x + y.link, 0), smi: smi() };
        all.push({ ...R, L: a.json ? L : undefined }); console.log(JSON.stringify(R));
        const sh = L.filter((x) => x.sh), avg = (l, k) => r1(l.reduce((x, y) => x + (y[k] || 0), 0) / (l.length || 1)); if (sh.length) console.log(`   con sombra lejana (${sh.length}): dt ${avg(sh, 'dt')} js ${avg(sh, 'js')} gpu ${avg(sh, 'gpu')} · sin: dt ${avg(L.filter((x) => !x.sh), 'dt')} js ${avg(L.filter((x) => !x.sh), 'js')} gpu ${avg(L.filter((x) => !x.sh), 'gpu')}`);
        for (const x of L.map((x, i) => [x, i]).sort((x, y) => y[0].dt - x[0].dt).slice(0, top)) { const [m, i] = x, nx = L[i + 1] || {}; console.log(`   #${i} dt ${r1(m.dt)} js ${r1(m.js)} (render ${r1(m.rjs)}) gpu ${r1(m.gpu)} sube ${Math.round(m.up / 1024)}K/${r1(m.upMs)}ms tex ${m.tex} prog ${m.link}/${r1(m.linkMs)}ms espera ${r1(m.stall)} heap ${r1(m.heap / 1e6)}→${r1((nx.heap || 0) / 1e6)}MB sh ${m.sh} cut ${m.cut} calls ${m.calls} tris ${r1(m.tris / 1e6)} geo ${m.ng} ${m.big.join(' ')}`); }
        if (a.shot) { fs.mkdirSync(a.shot, { recursive: true }); await p.screenshot({ path: path.join(a.shot, `${track}-${wx}-${c}.png`) }); }
      }
      if (errs.length) console.log('ERRORES:\n' + [...new Set(errs)].slice(0, 10).join('\n'));
    } finally { await b.close(); }
  }
} finally { srv.close(); releaseGPU(); }
if (a.json) { fs.mkdirSync(path.dirname(a.json), { recursive: true }); fs.writeFileSync(a.json, JSON.stringify(all)); }
process.exit(0);
