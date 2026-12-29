// Banco determinista. Cada invocación usa un solo proceso, sin navegador.
//   node tools/banco.mjs out=shots/banco                      (7 × 2 × 2 fines de semana)
//   node tools/banco.mjs part=1/4 out=shots/banco             (admite de 1 a 4 partes)
//   node tools/banco.mjs track=gp seed=7 wx=dry mode=race    (parrilla sin entrenar)
//   node tools/banco.mjs report=1 out=shots/banco             (resumen de las partes)
import fs from 'node:fs';
import path from 'node:path';
import { buildTrack } from '../js/track.js';
import { Sim, DT } from '../js/sim.js';

const a = Object.fromEntries(process.argv.slice(2).map(x => x.split('=')));
const tracks = ['gp', 'mount', 'forest', 'urban', 'night', 'coast', 'cascade', 'neon', 'duna'];
const list = (v, d) => v == null ? d : [...new Set(v.split(','))];
const [part, parts] = (a.part || '1/1').split('/').map(Number);
const laps = +(a.laps || 10), fp = +(a.fp || 3600), mode = a.mode || 'weekend';
if (!(Number.isInteger(parts) && Number.isInteger(part) && parts <= 4 && part >= 1 && part <= parts)) throw Error('part=k/n, 1 ≤ k ≤ n ≤ 4');
if (!Number.isInteger(laps) || laps < 2 || !Number.isInteger(fp) || fp <= 0 || !['weekend', 'race', 'practice'].includes(mode)) throw Error('Parámetros de sesión incorrectos');
const cases = [];
for (const seed of list(a.seed, ['7', '29']).map(Number)) for (const track of list(a.track, tracks)) for (const wx of list(a.wx, ['dry', 'wet'])) {
  if (!Number.isInteger(seed) || !tracks.includes(track) || !['dry', 'wet', 'mixed'].includes(wx)) throw Error('Circuito, semilla o tiempo no válido');
  cases.push({ track, seed, wx, laps, mode, fp });
}
const out = a.out || 'shots/banco';
const file = c => path.join(out, [c.track, c.seed, c.wx, c.laps, c.mode, c.fp].join('-') + '.json');
const rnd = x => Number.isFinite(x) ? +x.toFixed(3) : null;
const count = (o, k) => o[k] = (o[k] || 0) + 1;
const stats = values => {
  const v = values.filter(Number.isFinite).sort((x, y) => x - y);
  const q = p => { const i = (v.length - 1) * p, j = Math.floor(i); return rnd(v[j] + (i - j) * ((v[j + 1] ?? v[j]) - v[j])); };
  return { n: v.length, min: rnd(v[0]), p10: q(0.1), med: q(0.5), p90: q(0.9), max: rnd(v.at(-1)), mean: rnd(v.reduce((x, y) => x + y, 0) / v.length) };
};
const spread = s => s.n < 2 ? null : rnd(s.p90 - s.p10);
const trainable = c => c && !c.retired && !c.out && !c.finished && !c.inPit;

function run(config) {
  const { track, wx, seed, mode, fp, laps } = config;
  const T = buildTrack(track), sim = new Sim(T, { seed, raceLaps: laps });
  sim.weatherMode = wx; sim.fpDur = fp;
  const result = { ...config, node: process.version, sessions: {}, issues: [] };
  const issue = (what, c) => {
    if (result.issues.length < 50) result.issues.push({ what, session: sim.session.id, t: rnd(sim.t), car: c?.code, s: rnd(c?.s), lap: c?.lap });
  };
  const first = [], qual = [], bestFP = [], drivers = sim.cars.map(c => ({ code: c.code, start: 0, stints: [], lastPass: -100, stop: 0, maxStop: 0, train: 0, prev: -1, maxTrain: 0, peakWear: 0 }));
  const race = { how: {}, where: {}, plan: {}, byLap: {}, flags: {}, dnf: {}, strategies: {}, stops: {}, contacts: 0, walls: 0, reversals: 0, longestTrain: 0, biggestTrain: 0, peakG: 0, vmax: 0, drs: 0, neutral: 0, passNeutral: 0 };
  const pairs = new Map(), journal = [];
  let session;
  sim.on(e => {
    const c = e.car, d = c && drivers[c.i];
    count(session.events, e.type === 'mistake' ? e.kind : e.type);
    if (e.type === 'lap' && e.session === 'FP' && c.lapClean) first[c.i] ??= e.time;
    if (e.session !== 'RACE') return;
    if (e.type === 'overtake') {
      count(race.how, e.how);
      if (e.how === 'pista') {
        count(race.where, e.where || 'sinZona'); count(race.plan, e.plan || 'libre'); count(race.byLap, Math.max(1, c.lap + 1));
        if (sim.flag !== 'GREEN') race.passNeutral++;
        const key = Math.min(c.i, e.other.i) * 32 + Math.max(c.i, e.other.i);
        const prev = pairs.get(key);
        if (prev && prev.who !== c.i && e.t - prev.t < 20) race.reversals++;
        pairs.set(key, { who: c.i, t: e.t }); d.lastPass = e.t;
      }
    }
    if (e.type === 'contact') e.wall ? race.walls++ : race.contacts++;
    if (e.type === 'flag') count(race.flags, e.flag);
    if (e.type === 'retire') count(race.dnf, e.why);
    if (e.type === 'pitdone') {
      const L = Math.round(c.dist / T.L);
      if (L - d.stints.at(-1).lap < 2 && !c.puncture) issue('tanda de menos de dos vueltas', c);
      d.stints.push({ lap: L, c: e.c, water: rnd(sim.wx.line) });
    }
    if (['overtake', 'retire', 'contact', 'mistake', 'lockup', 'pitdone', 'flag', 'puncture'].includes(e.type))
      journal.push([rnd(e.t), e.type, c?.code, e.other?.code, e.kind || e.how || e.why || e.c || e.flag, e.corner, rnd(e.sev), e.plan, e.where]);
  });

  // Muestreo de observación a 2 Hz. No toca el estado ni consume azar.
  function sample() {
    const isRace = sim.session.id === 'RACE';
    const green = isRace && sim.flag === 'GREEN' && sim.t > sim.raceStart + 10;
    if (isRace && sim.flag !== 'GREEN') race.neutral += 0.5;
    let train = 0, last;
    for (const c of isRace ? sim.raceOrder : sim.cars) {
      if (!Number.isFinite(c.s + c.d + c.v + c.tyre.wear + c.beta)) throw Error('Estado inválido en ' + c.code + ' t=' + sim.t);
      if (!isRace) continue;
      const d = drivers[c.i];
      d.stop = trainable(c) && c.v < 0.5 && sim.t > sim.raceStart + 3 ? d.stop + 0.5 : 0;
      d.maxStop = Math.max(d.stop, d.maxStop);
      if (d.stop === 8) issue('parado en pista ≥8 s', c);
      if (trainable(c)) {
        d.peakWear = Math.max(d.peakWear, c.tyre.wear);
        race.peakG = Math.max(race.peakG, c.alat / 9.81); race.vmax = Math.max(race.vmax, c.v * 3.6);
        if (c.drs) race.drs += 0.5;
      }
      const near = green && trainable(c) && trainable(last) && last.dist - c.dist < Math.max(10, c.v * 1.15) && last.dist >= c.dist;
      train = near ? train + 1 : 1;
      race.biggestTrain = Math.max(train, race.biggestTrain);
      d.train = near ? d.prev === last.i ? d.train + 0.5 : 0.5 : 0;
      d.prev = last?.i;
      d.maxTrain = Math.max(d.maxTrain, d.train);
      race.longestTrain = Math.max(d.train, race.longestTrain);
      last = c;
    }
  }
  for (const id of mode === 'race' ? ['RACE'] : mode === 'practice' ? ['FP'] : ['FP', 'Q1', 'Q2', 'Q3', 'RACE']) {
    session = result.sessions[id] = { events: {} };
    const t0 = performance.now(), cpu = process.cpuUsage();
    sim.startSession(id);
    if (id === 'RACE') for (const c of sim.cars) {
      const d = drivers[c.i]; d.start = c.gridPos; d.stints.push({ lap: 0, c: c.tyre.c, water: rnd(sim.wx.line) });
    }
    const limit = id === 'RACE' ? laps * 270 + 400 : sim.session.dur + 600;
    let steps = 0;
    while (!sim.session.done && steps * DT < limit) { sim.step(); if (++steps % 30 === 0) sample(); }
    const cost = process.cpuUsage(cpu);
    session.wall = rnd((performance.now() - t0) / 1000); session.cpu = rnd((cost.user + cost.system) / 1e6);
    session.sim = rnd(sim.t); session.steps = steps;
    if (!sim.session.done) issue('sesión sin terminar');
    const cls = sim.classification();
    session.best = stats(cls.map(c => c.best));
    session.spread = spread(session.best);
    if (id === 'FP') for (const c of cls) bestFP[c.i] = c.best;
    if (id.startsWith('Q')) for (const c of cls) qual[c.i] = Math.min(qual[c.i] ?? Infinity, c.best);
    if (id === 'RACE') {
      for (const c of cls) {
        const d = drivers[c.i];
        d.end = c.pos; d.finish = rnd(c.finishT); d.retired = c.retired ? c.retiredWhy : null;
        d.best = rnd(c.best); d.peakWear = rnd(d.peakWear); d.gain = c.gridPos - c.pos;
        count(race.strategies, d.stints.map(st => st.c).join('-')); count(race.stops, c.stops);
        if (!c.retired && (!c.finished || !c.finishT)) issue('sin cruzar meta', c);
        if (!c.retired && wx === 'dry' && c.tyre.used.size < 2) issue('un solo compuesto de seco', c);
        if (d.peakWear >= 1) issue('goma agotada', c);
        if (d.maxTrain > 2.5 * T.L / 55) issue('tras el mismo rival más de 2,5 vueltas de referencia', c);
      }
      race.peakG = rnd(race.peakG); race.vmax = rnd(race.vmax);
      race.dnfCount = cls.filter(c => c.retired).length;
      race.winnerFrom = cls[0].gridPos; race.lastTo = cls.find(c => c.gridPos === cls.length)?.pos;
      race.finisherGains = stats(drivers.filter(d => !d.retired).map(d => d.gain));
      result.race = race; result.journal = journal;
    }
  }
  result.first = stats(first);
  result.gainFP = stats(first.map((t, i) => t - bestFP[i]));
  result.gainQ = stats(first.map((t, i) => t - qual[i]));
  result.drivers = drivers.map((d, i) => ({ ...d, first: rnd(first[i]), fp: rnd(bestFP[i]), qual: rnd(qual[i]) }));
  return result;
}

function row(r) {
  const s = r.sessions, e = s.RACE?.events || {}, b = r.race || {};
  return { pista: r.track, sem: r.seed, clima: r.wx, fp_s: s.FP?.wall, cpuFP: s.FP?.cpu, primera: r.first.med, ganaQ: r.gainQ.med,
    pole: s.Q3?.best.min, rangoQ1: s.Q1?.spread, pasa: b.how?.pista || 0, error: b.how?.error || 0, réplica: b.reversals,
    spin: e.spin || 0, lock: e.lockup || 0, fuera: e.off || 0, toques: b.contacts, dnf: b.dnfCount,
    planes: Object.keys(b.strategies || {}).length, tren_s: b.longestTrain, avisos: r.issues.length };
}
fs.mkdirSync(out, { recursive: true });
const rows = [];
for (const [j, c] of cases.entries()) {
  if ((j % parts) + 1 !== part) continue;
  const dest = file(c);
  if (a.report === '1' || (a.resume === '1' && fs.existsSync(dest))) {
    if (!fs.existsSync(dest)) { console.error('Falta', dest); process.exitCode = 1; continue; }
    rows.push(row(JSON.parse(fs.readFileSync(dest, 'utf8')))); continue;
  }
  const r = run(c);
  fs.writeFileSync(dest, JSON.stringify(r, null, 2) + '\n');
  rows.push(row(r)); console.log(dest, JSON.stringify(rows.at(-1)));
}
if (rows.length) {
  console.table(rows);
  for (const wx of new Set(rows.map(r => r.clima))) {
    const set = rows.filter(r => r.clima === wx);
    console.log(wx, 'medianas', JSON.stringify(Object.fromEntries(Object.keys(rows[0]).slice(3).map(k => [k, stats(set.map(r => r[k])).med]))));
  }
}
