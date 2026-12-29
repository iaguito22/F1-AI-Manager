// Fines de semana o carreras sin gráficos y qué pasa en cada curva: node tools/neon/carreras.mjs track=neon wx=dry,mixed,wet seeds=4 laps=12 [fin=1: con libres y clasificación]
// Una carrera por proceso, en paralelo. En circuitos con paso elevado mira además los coches que coinciden arriba y abajo.
import { fork } from 'node:child_process'; import os from 'node:os';
const a = Object.fromEntries((process.argv[2] === 'hijo' ? [] : process.argv.slice(2)).map((x) => x.split('=')));
if (process.argv[2] === 'hijo') {
  const { track, wx, seed, laps, fin } = JSON.parse(process.argv[3]);
  const { buildTrack } = await import('../../js/track.js'), { Sim, DT } = await import('../../js/sim.js');
  const T = buildTrack(track), sim = new Sim(T, { seed, raceLaps: laps }); sim.weatherMode = wx;
  const R = { track, wx, seed, C: {}, n: {}, ret: {}, stops: 0, tyres: {}, cruce: 0, roce: 0, minGap: 1e9, zonas: [] }, inc = (o, k, q = 1) => { o[k] = (o[k] || 0) + q; };
  const at = (e, c) => { const s = e.s ?? c?.s; const z = T.zoneOf[T.idx(s)]; return z < 0 ? 'recta' : 'T' + (z + 1); };
  sim.on((e) => {
    if (sim.session?.id !== 'RACE') return;
    if (e.type === 'overtake' && e.how !== 'pit') { inc(R.n, 'ot'); inc(R.C[at(e, e.car)] ||= {}, 'ot'); }
    else if (e.type === 'mistake') { inc(R.n, e.kind); inc(R.C[at(e, e.car)] ||= {}, e.kind); }
    else if (e.type === 'barrier') { inc(R.n, 'muro'); inc(R.C[at(e, e.car)] ||= {}, 'muro'); }
    else if (e.type === 'contact' && !e.wall) { inc(R.n, 'toque'); inc(R.C[at(e, e.car)] ||= {}, 'toque'); }
    else if (e.type === 'retire') { inc(R.n, 'ret'); inc(R.ret, e.why); }
    else if (e.type === 'flag') inc(R.n, e.flag); else if (e.type === 'pitdone') { inc(R.n, 'paradas'); inc(R.tyres, e.c); }
  });
  for (const id of fin ? ['FP', 'Q1', 'Q2', 'Q3', 'RACE'] : ['RACE']) {
    sim.startSession(id); let n = 0;
    const O = T.meta.over, up = [], dn = [], A = [0, 0, 0], B = [0, 0, 0];
    while (!sim.session.done && n < 7200 / DT) {
      sim.step(); n++;
      if (id === 'RACE' && n % 60 === 0) for (const c of sim.cars) if (!c.out && (!Number.isFinite(c.s) || !Number.isFinite(c.d) || !Number.isFinite(c.v))) throw Error('NaN ' + c.code);
      if (!O || id !== 'RACE' || n % 6) continue;
      up.length = dn.length = 0; for (const c of sim.cars) if (c.state === 'track' && !c.retired) (T.over[T.idx(c.s)] ? up : dn).push(c);
      for (const u of up) for (const d of dn) { T.pos(u.s, u.d, A); T.pos(d.s, d.d, B); const q = Math.hypot(A[0] - B[0], A[2] - B[2]); if (q < 14 && A[1] - B[1] > 5) { R.cruce++; if (q < 3) R.roce++; R.minGap = Math.min(R.minGap, A[1] - B[1]); if (u.near === d || d.near === u) R.mal = (R.mal || 0) + 1; } }
      if (sim.wx.kind !== 'dry' && n % Math.round(60 / DT) < 6) { const g = sim.track, m = [0, 0, 0], k = [0, 0, 0], S = T.sectors; for (let c = 0; c < g.n; c++) { const s = (c + 0.5) * g.step, z = s < S[1] ? 0 : s < S[2] ? 1 : 2; m[z] += g.lineWat[c]; k[z]++; } R.zonas.push([Math.round(sim.t), +sim.wx.rain.toFixed(2), ...m.map((x, i) => +(x / k[i]).toFixed(2))]); }
    }
    if (id === 'Q3' || id === 'FP') R[id] = +sim.classification()[0].best.toFixed(2);
  }
  const f = sim.classification().filter((c) => c.finished); R.fin = f.length; R.best = +Math.min(...sim.cars.map((c) => c.best)).toFixed(2); R.t = sim.t; R.kind = sim.wx.kind;
  R.corr = f.reduce((q, c, i) => q + Math.abs((c.gridPos || 0) - (i + 1)), 0) / Math.max(1, f.length);
  process.send(R); process.exit(0);
}
const jobs = []; for (const track of (a.track || 'neon').split(',')) for (const wx of (a.wx || 'dry').split(',')) for (let k = 0; k < +(a.seeds || 4); k++) jobs.push({ track, wx, seed: 11 + k * 97, laps: +(a.laps || 12), fin: a.fin === '1' });
const all = [], run = async () => { while (jobs.length) { const j = jobs.shift(); await new Promise((ok) => { const p = fork(new URL(import.meta.url), ['hijo', JSON.stringify(j)]); p.on('message', (m) => all.push(m)); p.on('exit', (c) => { if (c) console.log('FALLO', JSON.stringify(j), c); ok(); }); }); } };
await Promise.all(Array.from({ length: +(a.par || Math.max(2, Math.min(8, os.cpus().length - 4))) }, run));
for (const k of [...new Set(all.map((r) => r.track + ' ' + r.wx))].sort()) {
  const L = all.filter((r) => r.track + ' ' + r.wx === k), N = L.length, sum = (f) => L.reduce((q, r) => q + (f(r) || 0), 0), C = {};
  for (const r of L) for (const [z, o] of Object.entries(r.C)) for (const [m, v] of Object.entries(o)) { (C[z] ||= {})[m] = (C[z][m] || 0) + v; }
  const m = (x) => +(sum((r) => r.n[x]) / N).toFixed(1), ret = {}; for (const r of L) for (const [w, v] of Object.entries(r.ret)) ret[w] = (ret[w] || 0) + v;
  console.log(`\n== ${k} · ${N} carreras · vuelta rápida ${Math.min(...L.map((r) => r.best)).toFixed(1)} s${L[0].Q3 ? ` · Q3 ${L.map((r) => r.Q3).join(' ')}` : ''} · acaban ${(sum((r) => r.fin) / N).toFixed(1)} · cambio medio de puesto ${(sum((r) => r.corr) / N).toFixed(1)}`);
  console.log(`por carrera: adelantamientos ${m('ot')} · toques ${m('toque')} · muro ${m('muro')} · trompos ${m('spin')} · fuera ${m('off')} · anchas ${m('wide')} · abandonos ${m('ret')} ${JSON.stringify(ret)} · SC ${m('SC')} · VSC ${m('VSC')} · paradas ${m('paradas')}`);
  console.log(Object.entries(C).sort((p, q) => parseInt(p[0].slice(1)) - parseInt(q[0].slice(1)) || (p[0] === 'recta' ? 1 : -1)).map(([z, o]) => `${z}: ${Object.entries(o).map(([q, v]) => `${q} ${v}`).join(', ')}`).join(' | '));
  if (sum((r) => r.cruce)) console.log(`cruce: ${sum((r) => r.cruce)} instantes con un coche encima de otro (${sum((r) => r.roce)} a menos de 3 m en planta), desnivel mínimo ${Math.min(...L.map((r) => r.minGap)).toFixed(1)} m, tomados por rivales cercanos ${sum((r) => r.mal)}`);
  if (a.agua) for (const r of L) console.log(r.seed, r.kind, 'agua por sectores [t, lluvia, s1, s2, s3]:', r.zonas.map((z) => z.join('/')).join('  '), JSON.stringify(r.tyres));
}
