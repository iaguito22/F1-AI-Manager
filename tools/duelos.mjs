// Banco de pelea. Carreras enteras o duelos de dos coches con ventaja de ritmo conocida, siempre desde el mismo
// entrenamiento para que dos versiones se comparen con los mismos pilotos y coches. No toca la simulación: solo observa.
//   node tools/duelos.mjs prep  dir=shots/duelos [track=gp,..] [seed=3,7]        entrena y guarda (libres 20 min + Q)
//   node tools/duelos.mjs race  dir=shots/duelos out=shots/x.json [root=ruta]    carreras (root: otra copia del juego)
//   node tools/duelos.mjs pair  dir=shots/duelos out=shots/x.json [adv=0,1,2]    A delante, B detrás con más ritmo
//   node tools/duelos.mjs table a=antes.json,... b=ahora.json,...               compara
// fren: frenadas en recta sin curva, error ni bandera que las pida (frenF, con más del 40 %; frenL, de más de 0,1 s; frenH, con
// Agresivo; frenAct, en los 1,5 s tras activarlo). tren: segundos máximos tras el mismo; atasco: coches con más de 2,5 vueltas así.
// limpios: pases sin toque entre los dos. rep20/rep90: se la devuelve antes de 20/90 s.
// Opciones: laps=10, wx=dry, hard=1 (seis coches de mánager que alternan Normal y Agresivo), part=1/4
import fs from 'node:fs'; import path from 'node:path'; import v8 from 'node:v8'; import { pathToFileURL } from 'node:url';
const mode = process.argv[2], a = Object.fromEntries(process.argv.slice(3).map((x) => x.split('=')));
const root = pathToFileURL(path.resolve(a.root || '.') + path.sep).href;
const { buildTrack } = await import(root + 'js/track.js'), { Sim } = await import(root + 'js/sim.js');
const tracks = (a.track || 'gp,mount,forest,urban,night,coast,duna').split(','), seeds = (a.seed || '3,7,11,29').split(',').map(Number);
const dir = a.dir || 'shots/duelos', laps = +(a.laps || 10), [part, parts] = (a.part || '1/1').split('/').map(Number);
const med = (v) => { v = v.slice().sort((x, y) => x - y); const n = v.length; return n ? (v[(n - 1) >> 1] + v[n >> 1]) / 2 : NaN; };
const mean = (v) => v.reduce((x, y) => x + y, 0) / (v.length || 1);
const file = (t, s) => path.join(dir, `${t}-${s}.bin`), cache = {};
const track = (t) => cache[t] ||= buildTrack(t);

function prep(t, seed) {
  const sim = new Sim(track(t), { seed, raceLaps: laps }); sim.weatherMode = 'dry'; sim.fpDur = 1200;
  for (const id of ['FP', 'Q1', 'Q2', 'Q3']) { sim.startSession(id); while (!sim.session.done) sim.step(); }
  fs.writeFileSync(file(t, seed), v8.serialize({ brains: sim.brains(), order: sim.qualiOrder.map((c) => c.code), track: sim.track }));
}
function load(t, seed, raceLaps, rs = seed) {
  const S = v8.deserialize(fs.readFileSync(file(t, seed)));
  const sim = new Sim(track(t), { seed, raceLaps, brains: S.brains, track: S.track });
  sim.qualiOrder = S.order.map((k) => sim.cars.find((c) => c.code === k)); sim.weatherMode = a.wx || 'dry'; sim.rng.s = (rs * 7919 + 13) >>> 0;
  return sim;
}
const lever = (fight) => ({ pace: 'normal', ers: 'normal', fight, laps: [], stopsLog: [], next: {}, draft: null });

// Frenadas y levantadas donde ni la curva ni un error las piden: recta, bandera verde y el plan propio pide más velocidad
function watcher(sim, R) {
  const T = sim.T, st = sim.cars.map(() => ({ t: -9, on: false, peak: 0, n: 0 }));
  R.fren = 0; R.frenFuerte = 0; R.frenHard = 0; R.frenLarga = 0; R.frenAct = 0; R.frenVel = 0; R.recta = 0; R.ej = [];
  return () => {
    if (sim.flag !== 'GREEN' || sim.t < sim.raceStart + 25) return;
    for (const c of sim.cars) {
      const q = st[c.i], i = T.idx(c.s), z = T.zoneOf[i];
      const ok = !c.out && !c.retired && !c.finished && !c.inPit && !c.pitReq && !c.mistake && c.mode !== 'yield' && c.v > 25 && Math.abs(T.k[i]) < 0.0015 &&
        (z < 0 || T.ahead(T.corners[z].sOut, c.s) < 120) && T.ahead(c.s, T.corners[T.nextCorner[i]].sIn) > Math.max(40, (c.v * c.v - 900) / 76) + 60 && c.vprof[T.idx(c.s + 5)] > c.v + 1 && !sim.obst.length && !sim.yellowAt(c.s) && Math.abs(c.d) < T.hwAt(c.s);
      if (!ok) { q.on = false; continue; }
      R.recta += 1 / 60;
      if (c.brake > 0.1) {
        if (!q.on) { q.on = true; q.peak = 0; q.n = 0; R.fren++; if (R.ej.length < 60) R.ej.push(q.e = { t: +sim.t.toFixed(1), c: c.code, s: Math.round(c.s), v: +c.v.toFixed(0), mode: c.mode, plan: c.atk?.type, cede: !!c.giveWay, fight: c.mgr?.fight, nb: c.nb.filter((e) => Math.abs(e.rel) < 30).map((e) => `${e.rel.toFixed(1)}/${(e.o.d - c.d).toFixed(1)}/${(e.o.v - c.v).toFixed(1)}`) }); else q.e = {}; }
        q.n++; if (q.n === 6) { R.frenLarga++; if (c.mgr?.fight === 'hard') { R.frenHard++; if (sim.t - (c.hardT ?? -9) < 1.5) R.frenAct++; } } if (c.brake > q.peak) { q.peak = c.brake; q.e.pico = +q.peak.toFixed(2); if (q.peak > 0.4 && !q.e.f) { q.e.f = 1; R.frenFuerte++; } }
        R.frenVel += Math.max(0, -c.a) / 60; q.e.dur = +(q.n / 60).toFixed(2);
      } else q.on = false;
    }
  };
}

function race(t, seed) {
  const sim = load(t, seed, laps), T = sim.T, R = { t, seed, pases: 0, v1: 0, error: 0, cede: 0, limpios: 0, repases: 0, repases60: 0, toques: 0, fuertes: 0, muro: 0, salidas: 0, trompos: 0, bloqueos: 0, dnf: 0, pinchazos: 0, donde: {}, plan: {}, sc: 0, intentos: 0, cola: 0, muestras: 0 };
  const hard = a.hard ? sim.cars.filter((c) => c.i % 4 === 0) : [];
  for (const c of hard) c.mgr = lever('normal');
  const pairs = new Map(), hits = [], key = (x, y) => Math.min(x.i, y.i) * 32 + Math.max(x.i, y.i);
  R.log = []; R.adel = 0; R.tren = 0; R.atasco = 0; const tail = sim.cars.map(() => ({ o: null, t: 0, best: 0 }));
  sim.on((e) => {
    if (e.type === 'overtake') {
      if (e.how !== 'pista') { if (e.how === 'error') R.error++; else R.cede++; return; }
      R.pases++; if (e.car.lap < 1) R.v1++; if (e.car.mgr) R.adel++;
      R.donde[e.where] = (R.donde[e.where] || 0) + 1; R.plan[e.plan || 'libre'] = (R.plan[e.plan || 'libre'] || 0) + 1;
      const k = key(e.car, e.other), p = pairs.get(k); if (p && p.who !== e.car) { if (e.t - p.t < 20) R.repases++; if (e.t - p.t < 90) R.repases60++; } pairs.set(k, { who: e.car, t: e.t });
      if (!hits.some((h) => h.k === k && e.t - h.t < 9)) R.limpios++;
      R.log.push([+e.t.toFixed(1), e.car.code, e.other.code, e.car.lap, e.where, e.plan, e.corner]);
    } else if (e.type === 'contact') { if (e.wall) R.muro++; else { R.toques++; if (e.sev > 4) R.fuertes++; if (e.other) hits.push({ k: key(e.car, e.other), t: e.t }); } }
    else if (e.type === 'mistake') { if (e.kind === 'off') { R.salidas++; const c = e.car; if (a.antes) console.log(c.code, e.corner, c.lap, '\n' + c._h.join('\n')); const n = c.nb.find((x) => Math.abs(x.rel) < 25); (R.off ||= []).push([e.corner, c.lap, c.mode, c.alt?.type || c.atk?.type || '-', c.alt ? 'alt' : '', c.giveWay ? 'cede' : '', n ? `${n.rel.toFixed(0)}/${(n.o.d - c.d).toFixed(0)}` : 'solo', 'v' + (c.v * 3.6 | 0), 'plan' + (c.vprof[T.idx(c.s)] * 3.6 | 0), 'dev' + c.dev.toFixed(1), 'exec' + (c.exec || 1).toFixed(3), 'bl' + c.brkLate.toFixed(0)].join(' ')); } if (e.kind === 'spin') R.trompos++; }
    else if (e.type === 'lockup') R.bloqueos++; else if (e.type === 'retire') { if (e.why !== 'avería') R.dnf++; } else if (e.type === 'puncture') R.pinchazos++;
    else if (e.type === 'flag' && e.flag !== 'GREEN') R.sc++;
  });
  sim.startSession('RACE'); sim.autoMgr = true;
  const w = watcher(sim, R); let n = 0, t0 = performance.now(), sum = 0;
  while (!sim.session.done && n < 60 * (laps * 270 + 400)) {
    sim.step(); w(); n++;
    if (a.antes && n % 12 === 0) for (const c of sim.cars) { const h = c._h ||= [], i = T.idx(c.s), g = c.nb.filter((e) => Math.abs(e.rel) < 20).map((e) => `${e.rel.toFixed(0)}/${(e.o.d - c.d).toFixed(1)}`).join(' '); h.push(`   s${c.s | 0} v${c.v * 3.6 | 0} plan${c.vprof[i] * 3.6 | 0} tgt${c.I.target * 3.6 | 0} d${c.d.toFixed(1)} lin${c.line[i].toFixed(1)} obj${c.targetAbs.toFixed(1)} g${c.throttle.toFixed(1)} f${c.brake.toFixed(1)} us${c.tyreSlip.toFixed(2)} w${c.wake.toFixed(2)} ${c.mode} ${c.alt?.type || ''} ${c.giveWay ? 'cede' : ''} [${g}]`); if (h.length > 16) h.shift(); }
    if (hard.length && n % 420 === 0) for (const c of hard) { c.mgr.fight = c.mgr.fight === 'hard' ? 'normal' : 'hard'; if (c.mgr.fight === 'hard') c.hardT = sim.t; }
    if (n % 30 === 0 && sim.session.phase === 'green' && sim.flag === 'GREEN' && sim.t > sim.raceStart + 40) for (const c of sim.cars) { if (c.inPit || c.retired) continue; R.muestras++; if (c.mode === 'attack') R.intentos++; const h = c.nb[0], q = tail[c.i], on = h && h.rel > 0 && !h.o.inPit && h.rel < Math.max(10, c.v * 1.15); if (h && h.rel > 0 && h.rel < c.v) R.cola++;
      if (on && q.o === h.o) q.t += 0.5; else { q.o = on ? h.o : null; q.t = 0; } if (q.t > R.tren) R.tren = q.t; if (q.t === Math.round(5 * T.L / 55) / 2) R.atasco++; }
  }
  for (const c of sim.cars) sum += c.dist * (c.i + 1) + c.d + c.tyre.wear;
  const end = sim.cars.filter((c) => !c.retired).map((c) => c.tyre.wear); R.goma = 100 * med(end); R.gastadas = end.filter((x) => x >= 1).length;
  R.huella = sum; R.cpu = +((performance.now() - t0) / 1000).toFixed(1); R.fin = +sim.t.toFixed(1); R.ganador = sim.classification()[0].best;
  R.ritmo = med(sim.cars.flatMap((c) => c.laps.slice(2)));
  return R;
}

// Dos copias del mismo piloto; B con más agarre y potencia. «vuelta» es la ventaja medida rodando solos
function pair(t, seed, k, solo) {
  const run = (duo) => {
    const sim = load(t, seed, 14, seed + 100 * 1), A = sim.cars[0], B = sim.cars[1], src = sim.cars.find((c) => c.code === 'SAI');
    for (const c of [A, B]) { c.drv = src.drv; c.brain = structuredClone(src.brain); c.kb = c.brain; c.team = { ...src.team, id: c.team.id }; }
    B.team.grip *= 1 + 0.6 * k; B.team.power *= 1 + 0.9 * k;
    for (const c of [A, B]) c.mgr = { ...lever(a.fight && c === B ? a.fight : 'normal'), draft: [{ c: 'H', from: 0, to: 14 }] };
    sim.canLearn = () => false; sim.reliability = () => {}; sim.pitDecision = () => {}; sim.mgrPit = () => {};
    sim.startSession('RACE'); sim.canLearn = () => false;
    for (const c of sim.cars) if (c !== A && c !== B) c.out = true;
    if (!duo) { const res = []; for (const c of [A, B]) { const m = c === A ? B : A; void m; } A.out = !duo && solo === 'B'; B.out = solo === 'A'; const c = solo === 'A' ? A : B; while (c.lap < 6) sim.step(); res.push(mean(c.laps.slice(2, 6))); return res[0]; }
    B.out = true; while (A.lap < 2 || A.s < 150) sim.step();
    const v = A.v; B.out = false; Object.assign(B, { s: A.s - v * 1.4, lap: A.lap, state: 'track', inPit: false, v, d: A.line[sim.T.idx(A.s - v * 1.4)], psi: 0, dev: 0, devTarget: 0, lapKind: 'race', zoneIn: -1, cpt: A.cpt.slice(), lapStart: A.lapStart, fuel: A.fuel });
    B.dist = B.lap * sim.T.L + B.s; B.targetAbs = B.d; sim.pairsArr = null; sim.buildNeighbors?.();
    B.tyre.wear = A.tyre.wear; for (let j = 0; j < 4; j++) Object.assign(B.w[j], structuredClone({ ...A.w[j] }));
    B.gripReal = A.gripReal; B.gripEst = A.gripEst; sim.rebuildProfile(B);
    const R = { pasa: 0, tA: 0, toques: 0, repasa: 0, fren: 0 }, t0 = sim.t, l0 = A.lap;
    let ahead = false; sim.on((e) => { if (e.type === 'contact') R.toques++; if (e.type === 'overtake') { if (e.car === B && !ahead) { ahead = true; if (!R.pasa) { R.pasa = 1; R.tA = (sim.t - t0) / A.lastLap; R.how = e.how; R.where = e.where; } } else if (e.car === A) { ahead = false; R.repasa++; } } });
    const w = watcher(sim, R); while (A.lap < l0 + 8 && !A.retired && !B.retired && sim.t < t0 + 1500) { sim.step(); w(); if (a.traza && Math.round(sim.t * 60) % 15 === 0) { const i = sim.T.idx(B.s), r = sim.T.rel(B.s, A.s); console.log(sim.t.toFixed(2), 'v' + B.lap, 's' + (B.s | 0), 'z' + sim.T.zoneOf[i], 't', sim.gapTo(B, A).toFixed(2), 'hueco', r.toFixed(1), 'plan', (B.vprof[i] * 3.6) | 0, 'ol', Math.min(999, B.olCap * 3.6) | 0, B.mistake?.type || '', 'dv', (B.v - A.v).toFixed(1), 'v', (B.v * 3.6) | 0, 'd', B.d.toFixed(1), A.d.toFixed(1), 'obj', B.targetAbs.toFixed(1), B.mode, B.atk?.type || '-', B.atkPhase, 'g', B.throttle.toFixed(2), 'f', B.brake.toFixed(2), B.drs ? 'DRS' : '', B.passOut ? 'sale' : '', B.giveWay ? 'cede' : '', 'tow', B.towK.toFixed(2), 'A:' + A.mode, A.giveWay ? 'Acede' : '', B.ersMode, B.alt?.type || ''); } }
    delete R.ej; return R;
  };
  if (solo) return run(false);
  return run(true);
}

if (mode === 'table') {
  const read = (l) => l.split(',').flatMap((f) => JSON.parse(fs.readFileSync(f)));
  const A = read(a.a), B = a.b ? read(a.b) : [], rows = {};
  if (A[0].adv != null) {
    for (const [n, X] of [['antes', A], ['ahora', B]]) for (const k of [...new Set(X.map((r) => r.adv))]) { const S = X.filter((r) => r.adv === k); rows[`${n} +${k}`] = { ventaja_s: +med(S.map((r) => r.ds)).toFixed(2), pasan: `${S.filter((r) => r.pasa).length}/${S.length}`, en3v: S.filter((r) => r.pasa && r.tA <= 3).length, vueltas: +med(S.filter((r) => r.pasa).map((r) => r.tA)).toFixed(1), repasa: S.reduce((x, r) => x + r.repasa, 0), toques: S.reduce((x, r) => x + r.toques, 0), fren: S.reduce((x, r) => x + r.fren, 0) }; for (const t of tracks) rows[`${n} +${k}`][t] = S.filter((r) => r.t === t && r.pasa).length + '/' + S.filter((r) => r.t === t).length; }
  } else for (const t of [...tracks, 'TODO']) for (const [n, X] of [['antes', A], ['ahora', B]]) {
    const S = X.filter((r) => t === 'TODO' || r.t === t); if (!S.length) continue; const m = (k) => +mean(S.map((r) => r[k])).toFixed(1);
    rows[t + ' ' + n] = { pases: m('pases'), v1: m('v1'), 'v2+': +(m('pases') - m('v1')).toFixed(1), limpios: m('limpios'), rep20: m('repases'), rep90: m('repases60'), error: m('error'), toques: m('toques'), fuertes: m('fuertes'), muro: m('muro'), salidas: m('salidas'), tromp: m('trompos'), bloq: m('bloqueos'), dnf: m('dnf'), sc: m('sc'), fren: m('fren'), frenF: m('frenFuerte'), frenL: m('frenLarga'), frenH: m('frenHard'), frenAct: m('frenAct'), tren: m('tren'), atasco: m('atasco'), 'goma%': m('goma'), gastadas: m('gastadas'), 'cola%': Math.round(100 * mean(S.map((r) => r.cola / r.muestras))), ritmo: +mean(S.map((r) => r.ritmo)).toFixed(2) };
    if (t === 'TODO') { const o = {}; for (const r of S) for (const g of ['donde', 'plan']) for (const [k, v] of Object.entries(r[g])) o[k] = (o[k] || 0) + v; console.log(n, JSON.stringify(o)); }
  }
  console.table(rows); process.exit();
}
const jobs = []; for (const s of seeds) for (const t of tracks) if (mode === 'pair') for (const k of (a.adv || '0,0.01,0.02,0.03').split(',').map(Number)) jobs.push([t, s, k]); else jobs.push([t, s]);
fs.mkdirSync(dir, { recursive: true }); const res = [], base = {};
jobs.forEach(([t, s, k], j) => {
  const g = mode === 'pair' ? tracks.indexOf(t) + seeds.indexOf(s) : j; if (g % parts !== part - 1) return;
  if (mode === 'prep') { if (!fs.existsSync(file(t, s))) prep(t, s); return; }
  if (mode === 'race') return res.push(race(t, s));
  const bt = base[t + s] ||= pair(t, s, 0, 'A'); res.push({ t, seed: s, adv: k, ds: bt - pair(t, s, k, 'B'), ...pair(t, s, k) });
});
if (a.out) fs.writeFileSync(a.out, JSON.stringify(res));
