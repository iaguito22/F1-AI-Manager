// En qué se va la carga de un circuito: perfil de CPU de Chrome agrupado por función propia y por total.
//   node tools/ciudad/carga.mjs track=urban [q=high]
import { acquireGPU, releaseGPU, serve, launch } from '../lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => x.split('='))); await acquireGPU(); const srv = await serve(), b = await launch();
try {
  const p = await b.newPage(), c = await p.context().newCDPSession(p); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 1000 }); await c.send('Profiler.start');
  await p.goto(srv.url + '?' + new URLSearchParams({ track: a.track || 'urban', autostart: 'RACE', laps: '5', wx: 'dry', q: a.q || 'high' })); await p.waitForFunction(() => window.__app && window.__sim?.session, null, { timeout: 90000 });
  const { profile: P } = await c.send('Profiler.stop'), N = new Map(P.nodes.map((n) => [n.id, n])), self = new Map(), tot = new Map(), dt = P.timeDeltas; for (const n of P.nodes) for (const k of n.children || []) N.get(k).up = n;
  const key = (n) => `${n.callFrame.functionName || '(anónima)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
  P.samples.forEach((id, i) => { const n = N.get(id), d = dt[i] / 1000; self.set(key(n), (self.get(key(n)) || 0) + d); const seen = new Set(); for (let m = n; m; m = m.up) { const k = key(m); if (!seen.has(k)) { seen.add(k); tot.set(k, (tot.get(k) || 0) + d); } } });
  const show = (t, M, n) => console.log(`== ${t}\n` + [...M].sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n')); show('propio', self, 28); show('total', tot, 45); console.log(await p.evaluate(() => JSON.stringify(window.__loadProf)));
} finally { await b.close(); srv.close(); releaseGPU(); } process.exit(0);
