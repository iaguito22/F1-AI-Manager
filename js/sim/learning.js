// Aprendizaje por prueba y error: trazada, límite y lo que se copia de otros.
import { CAR_HALF } from '../track.js';
import { COMPOUNDS } from '../teams.js';
import { buildLine, lineGeometry, nodeSpan, gauss } from '../brain.js';
import { G, MU, AEROP, MASS, CD, ROLL, POWER, LIMN, EXEC_SD, MGR, isFP, gearPower } from './const.js';
import { roadData } from '../physics/wheels.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const LIM_BRK = [0.45, 0.93], LIM_GAS = [0.34, 0.6];   // límites de los pedales aprendidos (el físico está por medio)

export class Learning {
  // nodo j de n de una trazada, dentro de la pista (su anchura en ese punto)
  clampN(j, n, v) { const T = this.T, lim = Math.min(LIMN, T.hwAt(j * T.L / n) - CAR_HALF - 0.25); return Math.max(-lim, Math.min(lim, v)); }

  // Modelo interno del piloto: tiempo que cree que tardaría en la zona z con esos nodos (frenada + aceleración,
  // con la elipse de agarre). modelPrep calcula la ventana entera; modelNode solo el tramo que mueve un nodo.
  modelPrep(car, nodes, z) {
    const T = this.T, N = T.N, zone = T.zones[z];
    if (!this.mL) { this.mL = new Float64Array(N); this.mK = new Float64Array(N); this.mLen = new Float64Array(N); this.mV = new Float64Array(N); this.mMu = new Float64Array(N); this.mw = { w0: 0, wl: 0 }; }
    const w0 = T.idx(zone.a - 90), wl = Math.round(zone.len + 190), L = this.mL, cl = car.line;
    let i = w0 - 14; if (i < 0) i += N;
    for (let q = -14; q < wl + 14; q++) { L[i] = cl[i]; if (++i === N) i = 0; }
    buildLine(T, { nodes }, L, w0, wl);
    lineGeometry(T, L, this.mK, this.mLen, w0, wl);
    // precalcular MUA y constantes del coche una vez por ventana (invariantes en refine)
    const MUA = this.mMu, zoneOf = T.zoneOf;
    const muZ = car.muPlan * this.commitAt(car, z), mu0 = car.muPlan, commit = car.kb.commit;
    i = w0;
    for (let q = 0; q < wl; q++) {
      const zz = zoneOf[i];
      MUA[i] = zz === z ? muZ : zz < 0 ? mu0 : mu0 * commit[zz];
      if (++i === N) i = 0;
    }
    const mass = MASS + car.fuel;
    this.mRoad = roadData(T);
    this.mAero = AEROP * this.aeroM(car);
    this.mDrag = CD * this.dragK(car) / mass;
    this.mPw = car.team.power * 1000 * POWER / mass;
    this.mRoll = ROLL / mass;
    this.mBrk = this.brkAt(car, z);
    this.mGas = this.gasAt(car, z);
    this.mVEnd = car.vprof[(w0 + wl) % N];
    this.mVStart = car.vprof[w0];
    this.mw.w0 = w0; this.mw.wl = wl;
    // precalcular VBase (límite de curva) para toda la ventana; modelNode solo recalcula el tramo sucio
    if (!this.mVBase) this.mVBase = new Float64Array(N);
    const K = this.mK, VB = this.mVBase, crest = this.mRoad.crest, bank = T.bank, inDRS = T.inDRS;
    const aero = this.mAero, aeroDrs = aero * 0.8;
    i = w0;
    for (let q = 0; q < wl; q++) {
      const mu = MUA[i], k = K[i], den = (k < 0 ? -k : k) - mu * ((inDRS[i] ? aeroDrs : aero) + crest[i]);
      if (den <= 1e-6) VB[i] = 110; else { const u = (mu * G + (k < 0 ? -G : G) * bank[i]) / den; VB[i] = u > 12100 ? 110 : Math.sqrt(u); }
      if (++i === N) i = 0;
    }
    if (T.banked) this.modelBank(w0, wl);
  }
  // peraltadas de verdad: el límite con la pendiente que hay por donde pasa la trazada que se prueba
  modelBank(a, cnt) {
    const T = this.T, N = T.N, K = this.mK, L = this.mL, R = this.mRoad, BB = this.mBank || (this.mBank = new Float64Array(N));
    let i = a;
    for (let q = 0; q < cnt; q++) {
      if (T.banked[i]) {
        const b = BB[i] = T.slope(i, L[i]), mu = this.mMu[i], k = K[i], den = Math.abs(k) - mu * ((T.inDRS[i] ? 0.8 : 1) * this.mAero + R.crest[i] + R.crestAt(i, L[i]) + k * b);
        this.mVBase[i] = den <= 1e-6 ? 110 : Math.min(110, Math.sqrt(Math.max(0, mu * G + Math.sign(k) * G * b) / den));
      }
      if (++i === N) i = 0;
    }
  }
  // recalcula el tramo que mueve el nodo j; con save guarda antes lo que había para poder deshacerlo con modelUndo
  modelNode(nodes, j, save) {
    const T = this.T, N = T.N, [a, cnt] = nodeSpan(T, nodes.length, j, j);
    if (save) {
      const B = this.mBak || (this.mBak = { L: new Float64Array(600), K: new Float64Array(600), E: new Float64Array(600), V: new Float64Array(600) });
      const mL = this.mL, mK = this.mK, mLen = this.mLen, mVB = this.mVBase, BL = B.L, BK = B.K, BE = B.E, BV = B.V;
      let i = a - 10; if (i < 0) i += N;
      const tot = cnt + 20;
      for (let q = 0; q < tot; q++) { BL[q] = mL[i]; BK[q] = mK[i]; BE[q] = mLen[i]; BV[q] = mVB[i]; if (++i === N) i = 0; }
      B.a = a; B.cnt = cnt;
    }
    buildLine(T, { nodes }, this.mL, a, cnt); lineGeometry(T, this.mL, this.mK, this.mLen, a, cnt);
    // actualizar solo VBase en el tramo modificado [a, a+cnt) en vez de toda la ventana en modelRun
    const K = this.mK, VB = this.mVBase, MUA = this.mMu, crest = this.mRoad.crest, bank = T.bank, inDRS = T.inDRS;
    const aero = this.mAero, aeroDrs = aero * 0.8;
    let i = a;
    for (let q = 0; q < cnt; q++) {
      const mu = MUA[i], k = K[i], den = (k < 0 ? -k : k) - mu * ((inDRS[i] ? aeroDrs : aero) + crest[i]);
      if (den <= 1e-6) VB[i] = 110; else { const u = (mu * G + (k < 0 ? -G : G) * bank[i]) / den; VB[i] = u > 12100 ? 110 : Math.sqrt(u); }
      if (++i === N) i = 0;
    }
    if (T.banked) this.modelBank(a, cnt);
  }
  modelUndo() {
    const N = this.T.N, B = this.mBak, mL = this.mL, mK = this.mK, mLen = this.mLen, mVB = this.mVBase, BL = B.L, BK = B.K, BE = B.E, BV = B.V;
    let i = B.a - 10; if (i < 0) i += N;
    const tot = B.cnt + 20;
    for (let q = 0; q < tot; q++) { mL[i] = BL[q]; mK[i] = BK[q]; mLen[i] = BE[q]; mVB[i] = BV[q]; if (++i === N) i = 0; }
    if (this.T.banked) this.modelBank((B.a - 10 + N) % N, tot);
  }
  modelRun(car, nodes, z) {
    const T = this.T, N = T.N, K = this.mK, LENS = this.mLen, V = this.mV, VB = this.mVBase, MUA = this.mMu;
    const w0 = this.mw.w0, wl = this.mw.wl, BKD = T.banked, BB = this.mBank;
    const aero = this.mAero, drag = this.mDrag, pw = this.mPw, roll = this.mRoll, brk = this.mBrk, gas = this.mGas;
    // frenada hacia atrás desde la salida de la ventana (parte de VB precalculado)
    let vn = this.mVEnd;
    let i = w0 + wl - 1; if (i >= N) i -= N;
    for (let q = wl - 1; q >= 0; q--) {
      const v2 = vn * vn; let cap = MUA[i] * (G + aero * v2), side = v2 * Math.abs(K[i]);
      if (BKD && BKD[i]) { cap += MUA[i] * v2 * K[i] * BB[i]; side = Math.abs(v2 * K[i] - G * BB[i]); }
      const r = side / cap, el = r >= 0.993 ? 0.12 : Math.max(0.12, Math.sqrt(1 - r * r));
      const lim = Math.sqrt(v2 + 2 * (brk * cap * el + drag * v2) * LENS[i]);
      const vb = VB[i];
      vn = V[i] = lim < vb ? lim : vb;
      if (--i < 0) i = N - 1;
    }
    // aceleración hacia delante
    let v = V[w0] < this.mVStart ? V[w0] : this.mVStart, t = 0;
    i = w0;
    for (let q = 0; q < wl; q++) {
      const v2 = v * v; let cap = MUA[i] * (G + aero * v2), side = v2 * Math.abs(K[i]);
      if (BKD && BKD[i]) { cap += MUA[i] * v2 * K[i] * BB[i]; side = Math.abs(v2 * K[i] - G * BB[i]); }
      const r = side / cap, el = r >= 0.993 ? 0.12 : Math.max(0.12, Math.sqrt(1 - r * r));
      const a = Math.min(gas * cap * el, pw * gearPower(v) / (v > 8 ? v : 8)) - drag * v2 - roll;
      const vf = Math.sqrt(Math.max(1, v2 + 2 * (a > 0 ? a : 0) * LENS[i]));
      const vi = V[i] < vf ? V[i] : vf;
      const vAvg = (v + vi) * 0.5;
      t += LENS[i] / (vAvg > 1 ? vAvg : 1); v = vi;
      if (++i === N) i = 0;
    }
    // trazada suave: los zigzags cuestan goma y estabilidad (penaliza la segunda diferencia de los nodos)
    const [lo, hi] = this.zRange[z], n = nodes.length;
    let pen = 0;
    for (let j = lo - 2; j <= hi + 2; j++) {
      let jm = j - 1; if (jm < 0) jm += n; else if (jm >= n) jm -= n;
      let j0 = j; if (j0 < 0) j0 += n; else if (j0 >= n) j0 -= n;
      let jp = j + 1; if (jp < 0) jp += n; else if (jp >= n) jp -= n;
      const d2 = nodes[jm] - 2 * nodes[j0] + nodes[jp]; pen += d2 * d2;
    }
    return t + pen * 0.00095;   // (nodos cada 15 m: la segunda diferencia sale menor que con 20)
  }
  modelTime(car, nodes, z) { this.modelPrep(car, nodes, z); return this.modelRun(car, nodes, z); }

  // ------------------------------------------------------------ aprendizaje
  // Los nodos de la trazada en uso (car.work) = los del cerebro + lo que se esté probando (candidato)
  // o la trazada alternativa de ataque. Todo se escribe por rangos de nodos de una zona.
  writeNodes(car, lo, hi, vals) {
    const n = car.work.length;
    for (let j = lo; j <= hi; j++) car.work[j % n] = vals ? vals[j - lo] : car.kb.nodes[j % n];
    const [i0, cnt] = nodeSpan(this.T, n, lo, hi);
    buildLine(this.T, { nodes: car.work }, car.line, i0, cnt); lineGeometry(this.T, car.line, car.kl, car.len, i0, cnt);
    car.dev = car.d - this.T.lerp(car.line, car.s);
  }

  revertCand(car, c) {
    if (c.vals) this.writeNodes(car, c.lo, c.hi, null);
    this.rebuildProfile(car, this.T.zones[c.z]);
  }

  // Búsqueda local con el modelo interno: mueve cada nodo ±h y se queda con lo que cree más rápido.
  // x: nodos completos (se modifica). cons(j, v): restricción del nodo j. frac: fracción de nodos que revisa.
  refine(car, z, x, lo, hi, h, frac, cons, t0) {
    const n = x.length;
    this.modelPrep(car, x, z);
    let best = t0 ?? this.modelRun(car, x, z), improved = false;
    for (let j = lo; j <= hi; j++) {
      if (this.rng() > frac) continue;
      const idx = j % n, o = x[idx];
      const sg0 = this.rng() < 0.5 ? 1 : -1;
      for (let s = 0; s < 2; s++) {
        const sg = s === 0 ? sg0 : -sg0;
        let v = this.clampN(j, n, o + sg * h);
        if (cons) v = cons(j, v);
        if (Math.abs(v - o) < 1e-3) continue;
        x[idx] = v; this.modelNode(x, idx, true);
        const t = this.modelRun(car, x, z);
        if (t < best - 2e-4) { best = t; improved = true; break; }
        x[idx] = o; this.modelUndo();
      }
    }
    return { t: best, improved };
  }

  // ~250 m antes de la zona: decide qué probar en ella (aún no ha empezado a frenar)
  planZone(car, z) {
    const T = this.T, ss = this.session, b = car.kb;
    if (car.candNext) { this.revertCand(car, car.candNext); car.candNext = null; }
    const phase = isFP(ss.id) ? 'FP' : ss.id === 'RACE' ? 'R' : 'Q';
    const pushing = car.lapKind === 'push' || car.lapKind === 'race';
    if (car.inPit || this.flag !== 'GREEN' || car.retired) return;
    // ensayo mental de las trazadas de ataque (en libres sobre todo, y en carrera cuando va en tráfico)
    const pAlt = phase === 'FP' ? 0.45 : phase === 'R' ? (car.mode === 'attack' ? 0.8 : 0.25) : 0.15;
    if (this.rng() < pAlt) {
      const types = ['inside', 'outside', 'cutback'];
      const e = types.map((ty) => this.altEntry(car, z, ty));
      const k = e.reduce((m, x, q) => (x.n < e[m].n ? q : m), 0);
      this.practiseAlt(car, z, types[k], 1);
    }
    if (!pushing || car.mode !== 'free' || (car.alt && car.alt.z === z) || car.testRun) return;   // (modo consistente: nada de pruebas en pista)
    const pExp = phase === 'FP' ? 0.9 : phase === 'Q' ? 0.35 : 0.25;
    if (this.rng() >= pExp) return;
    const zone = T.zones[z], [lo, hi] = this.zRange[z], n = car.work.length;
    const exp = b.zoneN[z];
    const scale = phase === 'FP' ? 1 : phase === 'Q' ? 0.45 : 0.3;
    // qué prueba: una sola cosa cada vez, para saber a qué se debe lo que gane o pierda. Los que frenan tarde insisten en
    // la frenada; los finos, en la trazada y el gas
    const D = car.drv, sc = (0.02 * Math.exp(-exp / 28) + 0.0055) * scale * (0.7 + 0.45 * D.learn);
    const cand = { z, lo, hi, vals: null, commit: b.commit[z], brk: b.brk[z], gas: b.gas[z], pred: 0, imit: null, t0: this.t, kind: 'trazada', delta: 0 };
    // (muro: en qué le han pedido fijarse; sin encargo, los pesos de siempre)
    const F = car.mgr?.focus, k4 = (k) => (F === k ? 5 : 1);
    const wl = 0.5 * k4('trazada'), wb = (0.1 + 0.2 * D.agg) * k4('frenada'), wc = 0.2 * k4('paso'), wg = (0.05 + 0.14 * D.cons) * k4('gas');
    let x0 = this.rng() * (wl + wb + wc + wg);
    // lo que acaba de salir bien en esta curva, otra vez y un poco más
    const again = b.last?.[z];
    if (again && this.rng() < 0.55) {
      x0 = again === 'frenada' ? 0 : again === 'paso' ? wb : again === 'gas' ? wb + wc : wb + wc + wg;
      cand.again = true;
    }
    const up = (sd, bias) => gauss(this.rng) * sd + sd * bias;    // con sesgo hacia arriba: buscan el límite
    if ((x0 -= wb) < 0) { cand.kind = 'frenada'; cand.brk = clamp(cand.brk + up(sc * 2.8, again ? 1 : 0.6), ...LIM_BRK); cand.delta = cand.brk - b.brk[z]; }
    else if ((x0 -= wc) < 0) { cand.kind = 'paso'; cand.commit = Math.min(1.12, cand.commit + clamp(up(sc * 1.1, again ? 1 : 0.6), -0.03, 0.035)); cand.delta = cand.commit - b.commit[z]; }
    else if ((x0 -= wg) < 0) { cand.kind = 'gas'; cand.gas = clamp(cand.gas + up(sc * 1.6, again ? 1 : 0.6), ...LIM_GAS); cand.delta = cand.gas - b.gas[z]; }
    if (cand.kind !== 'trazada') {
      // también puede fijarse en cómo lo hace el más rápido ahí
      const zb = this.zBest(car)?.[z];
      if (zb && zb.code !== car.code && b.zoneBase[z] > 0 && zb.t < b.zoneBase[z] - 0.015 && this.rng() < 0.3) {
        const k = cand.kind === 'frenada' ? 'brk' : cand.kind === 'gas' ? 'gas' : 'commit';
        if (Math.abs(zb[k] - b[k][z]) > 0.004) { cand[k] = b[k][z] + clamp((zb[k] - b[k][z]) * (0.4 + 0.4 * this.rng()), -0.03, k === 'brk' ? 0.05 : 0.025); cand.delta = cand[k] - b[k][z]; cand.imit = zb.code; }
      }
      return this.tryIt(car, cand, zone);
    }
    // trazada: parte de la suya, mira la del más rápido en esa curva y la pule con su modelo interno
    const x = Float64Array.from(b.nodes);
    const base = this.modelTime(car, x, z);
    let bestT = base, bestX = null;
    const zb = this.zBest(car)?.[z];
    if (zb && zb.code !== car.code && b.zoneBase[z] > 0 && zb.t < b.zoneBase[z] - 0.015 && this.rng() < (phase === 'FP' ? 0.5 : 0.3)) {
      const y = Float64Array.from(x), f = 0.35 + this.rng() * 0.5;
      for (let j = lo; j <= hi; j++) y[j % n] += (zb.nodes[j % n] - y[j % n]) * f;
      const t = this.modelTime(car, y, z);
      if (t < bestT) { bestT = t; bestX = y; cand.imit = zb.code; }
    }
    // idea nueva: un bache suave en algún punto de la curva
    for (let k = 0; k < (phase === 'FP' ? 3 : 1); k++) {
      const y = Float64Array.from(bestX || x);
      const center = lo + Math.floor(this.rng() * (hi - lo + 1)), width = 1.2 + this.rng() * 2.5;
      const amp = gauss(this.rng) * (1.4 * Math.exp(-exp / 50) + 0.3) * scale;
      for (let j = lo; j <= hi; j++) y[j % n] = this.clampN(j, n, y[j % n] + amp * Math.exp(-((j - center) ** 2) / (2 * width * width)));
      const t = this.modelTime(car, y, z);
      if (t < bestT) { bestT = t; bestX = y; cand.imit = null; }
    }
    // pulido: búsqueda local nodo a nodo (el paso se afina con la experiencia en esa curva)
    if (!b.zh) b.zh = new Array(T.zones.length).fill(1.4);
    const y = Float64Array.from(bestX || x);
    const sweeps = phase === 'FP' ? 2 : 1;
    let t = bestT;
    for (let k = 0; k < sweeps; k++) {
      const r = this.refine(car, z, y, lo, hi, b.zh[z] * scale ** 0.5, 0.35 + 0.5 * car.drv.learn, null, t); t = r.t;
      if (!r.improved) b.zh[z] = Math.max(0.08, b.zh[z] * 0.65);
    }
    if (t < bestT) { bestT = t; bestX = y; }
    if (bestX && base - bestT > 0.002) {
      cand.vals = []; for (let j = lo; j <= hi; j++) cand.vals.push(bestX[j % n]);
      cand.pred = base - bestT;
      cand.delta = Math.max(...cand.vals.map((q, j) => Math.abs(q - b.nodes[(lo + j) % n])));
    } else return;
    this.tryIt(car, cand, zone);
  }

  // pone en marcha la prueba y la publica: car.trial = { kind, corner, delta, pred, imit, state } (ver docs/v2/fisica.md)
  tryIt(car, cand, zone) {
    car.candNext = cand;
    if (cand.vals) this.writeNodes(car, cand.lo, cand.hi, cand.vals);
    this.rebuildProfile(car, zone);
    car.trial = { kind: cand.kind, z: cand.z, corner: this.T.corners[cand.z].name, delta: cand.delta, pred: cand.pred, imit: cand.imit, state: 'va', gain: 0, t: this.t };
  }
  endTrial(car, state, gain) {
    const r = car.trial; if (!r || r.state !== 'va') return;
    r.state = state; r.gain = gain; r.t1 = this.t;
    const S = car.trials ||= { n: 0, ok: 0, mal: 0, por: {} }, P = S.por[r.kind] ||= { n: 0, ok: 0, mal: 0, gain: 0 };
    S.n++; P.n++; if (state === 'mejor') { S.ok++; P.ok++; P.gain += gain; } else if (state === 'error') { S.mal++; P.mal++; }
    this.emit({ type: 'trial', car, trial: r });
  }

  zoneEnter(car, z) {
    car.zoneIn = z; car.zoneT0 = this.t; car.zoneClean = !car.inPit && car.mistake == null; car.zoneMist = false; car.zoneSlide = 0; car.zoneWide = false; car.zoneLock = false;
    // cuánto aprieta en esta entrada: nunca igual (los constantes varían menos); bajo presión, algo más
    const ss = this.session, press = ss.id === 'RACE' ? (car.mode === 'attack' || car.mode === 'defend' ? 0.006 : 0) : car.lapKind === 'push' && !isFP(ss.id) ? 0.003 : 0;
    // en libres busca el límite (más variación), en una vuelta de clasificación arriesga, y con agua le cuesta más medir
    const explore = car.testRun ? 1 : isFP(ss.id) ? 1.7 : car.lapKind === 'push' ? 1.45 : 1;
    const wetSd = 1 + (COMPOUNDS[car.tyre.c].wet ? 0.9 : 0.4) * Math.min(1, this.wetAt(car) * 2);
    // (modo prueba del mánager: conduce de forma repetible, casi igual en cada curva)
    const sdM = (car.mgr ? MGR.pace[car.mgr.pace].sd : 1) * (car.testRun ? 0.35 : 1);
    const sd = (1.3 - car.drv.cons) * Math.min(2.1, explore * wetSd) * sdM * car.nerve, hot = press * (1.2 - car.drv.cons) * car.nerve;
    car.exec = 1 + gauss(this.rng) * EXEC_SD * 0.8 * sd + hot;
    const calm = ss.id === 'RACE' && car.mode === 'free' ? 0.62 : 1;                     // solo, en carrera, no se la juega frenando
    car.brkLate = clamp(gauss(this.rng) * 4.2 * calm * sd + hot * 260, -9, 11);           // metros que se pasa (o se queda corto) al frenar
    car.brkExec = 1 + Math.max(0, car.brkLate) * 0.024;      // el que llega pasado pisa más fuerte: de ahí salen los bloqueos
    const pedal = gauss(this.rng);
    car.gasExec = 1 + pedal * 0.075 * sd + hot;
    // Si abre gas con demasiada brusquedad, también tarda en reconocer el error.
    // Con presión, goma gastada o agua es más fácil pedir potencia demasiado pronto.
    const risk = (1 - car.drv.cons) * 0.8 + press * 35 + 0.22 * car.tyre.wear + 0.18 * (wetSd - 1) + 0.3 * (sdM - 1);
    car.rush = !car.finished && ss.id === 'RACE' && car.lap >= 0 && !car.inPit && this.flag === 'GREEN'
      ? clamp((pedal + risk - 2.65) * 1.6, 0, 1) : 0;
    car.rushTime = 0;
    car.zoneV0 = car.v;
    const c = car.candNext;
    if (c && c.z === z) {
      car.candNext = null;
      if (car.mode === 'free' && !car.inPit && this.flag === 'GREEN') { car.cand = c; car.cand.t0 = this.t; }
      else { this.revertCand(car, c); car.trial = null; }
    }
  }

  // mejores pasos por curva de la sesión, aparte en seco y en mojado
  zBest(car, make) {
    const k = car.kb === car.brain ? 'zoneBest' : 'zoneBestW';
    if (make && !this[k]) this[k] = [];
    return this[k];
  }
  // ¿se puede aprender ahora? en seco con la pista seca; en mojado con gomas de agua y la pista mojada y estable
  canLearn(car) {
    const W = this.wx;
    if (car.kb === car.brain) return W.wet <= 0.06;
    return COMPOUNDS[car.tyre.c].wet && W.line > 0.25 && Math.abs(W.target - W.rain) < 0.2 && Math.abs(this.wetAt(car) - (car.wetEst || 0)) < 0.12;
  }

  // estadísticas de aprendizaje por condición (seco d / mojado w) y registro de lo último que han aprendido
  lstat(car) {
    const B = car.brain, k = car.kb === car.brain ? 'd' : 'w';
    B.cs ||= { d: { exp: 0, acc: 0, mist: 0, locks: 0, catches: 0, xfer: 0 }, w: { exp: 0, acc: 0, mist: 0, locks: 0, catches: 0, xfer: 0 } };
    return B.cs[k];
  }
  learnNote(car, kind, z, gain) {
    const L = this.learnLog ||= [];
    L.push({ t: this.t, sess: this.session?.id, car, kind, corner: z != null && z >= 0 ? this.T.corners[z]?.name : '', gain, wet: car.kb !== car.brain });
    if (L.length > 300) L.shift();
  }

  zoneExit(car, z) {
    if (!car.zoneMist && !car.zoneWide && !car.zoneLock) car.wary[z] *= 0.8; else if (car.zoneLock) car.wary[z] = Math.min(0.14, car.wary[z] + 0.015);
    const b = car.kb, B = car.brain;
    const t = this.t - car.zoneT0;
    // normalizar por agarre y velocidad de entrada
    const norm = t * Math.sqrt(car.muPlan * car.wobble / MU) * (1 + (car.zoneV0 - (car.zoneVref?.[z] ?? car.zoneV0)) * 0.002);
    const cand0 = car.cand; car.cand = null;
    if (!this.canLearn(car)) {
      if (cand0?.vals) this.writeNodes(car, cand0.lo, cand0.hi, null);
      if (cand0) { this.rebuildProfile(car, this.T.zones[z]); car.trial = null; }
      if (car.otTry && car.otTry.zone === z) { this.planResult(car, car.otTry, false); car.otTry = null; }
      car.zoneIn = -1; return;
    }
    const cand = cand0;
    const clean = car.zoneClean && !car.zoneMist;
    // un bloqueo le dice que ha frenado más de lo que hay, aunque haya salvado la curva
    if (car.zoneLock) { b.brk[z] = clamp(b.brk[z] - 0.012 * (0.5 + 0.7 * car.drv.learn), ...LIM_BRK); if (cand0) cand0.brk = Math.min(cand0.brk, b.brk[z]); }
    if (car.alt && car.alt.z === z) this.clearAlt(car);
    if (cand) {
      B.exp++; this.lstat(car).exp++;
      const gain = b.zoneN[z] > 0 ? b.zoneBase[z] - norm : 0, rough = car.zoneSlide > 0.05 || car.zoneLock;
      let accept = false;
      if (clean && b.zoneN[z] > 0 && gain > 0.008) accept = true;
      // trazada que su modelo da por mejor: basta con que la pista no la desmienta
      if (cand.pred && clean && b.zoneN[z] > 0 && gain > -0.015 && car.zoneSlide < 0.04) accept = true;
      if (clean && b.zoneN[z] === 0) accept = true;
      if (rough && !cand.vals && cand.delta > 0) accept = false;          // más rápido pero cruzado: no se fía
      if (car.zoneMist || (rough && !accept && cand.delta > 0)) {
        // se ha pasado: sabe por dónde está el límite y se queda algo por debajo
        const k = (car.zoneMist ? 1 : 0.35) * (0.6 + car.drv.learn * 0.6);
        if (cand.kind === 'frenada') b.brk[z] = clamp(Math.min(b.brk[z], cand.brk) - 0.016 * k, ...LIM_BRK);
        else if (cand.kind === 'gas') b.gas[z] = clamp(Math.min(b.gas[z], cand.gas) - 0.01 * k, ...LIM_GAS);
        else b.commit[z] = Math.min(b.commit[z], cand.commit) - 0.01 * k;
        if (car.zoneMist) this.learnNote(car, 'prudente', z, 0);
      }
      if (accept) {
        // un poco de lo aprendido vale también para la otra condición
        const o = this.otherKB(car), n = b.nodes.length;
        for (const k of ['commit', 'brk', 'gas']) { o[k][z] += (cand[k] - b[k][z]) * 0.15; b[k][z] = cand[k]; }
        if (cand.vals) for (let j = cand.lo; j <= cand.hi; j++) o.nodes[j % n] += (cand.vals[j - cand.lo] - b.nodes[j % n]) * 0.12;
        B.acc++; cand.accepted = true;
        const st = this.lstat(car); st.acc++; st.xfer++;
        this.learnNote(car, cand.imit ? 'copia' : cand.vals ? 'trazada' : cand.kind === 'paso' ? 'limite' : cand.kind, z, Math.max(0, gain));
        if (cand.vals) for (let j = cand.lo; j <= cand.hi; j++) b.nodes[j % n] = cand.vals[j - cand.lo];
        if (cand.imit) B.imit = (B.imit || 0) + 1;
        b.zoneBase[z] = b.zoneN[z] > 0 ? b.zoneBase[z] * 0.5 + norm * 0.5 : norm; b.zoneN[z]++;
      } else if (cand.vals) this.writeNodes(car, cand.lo, cand.hi, null);
      if (clean && !accept && b.zoneN[z] > 0) b.zoneBase[z] = b.zoneBase[z] * 0.9 + norm * 0.1;
      (b.last ||= [])[z] = accept && cand.kind !== 'trazada' && gain > 0.004 ? cand.kind : null;
      this.endTrial(car, car.zoneMist ? 'error' : accept ? 'mejor' : clean ? 'peor' : 'tráfico', gain);
      this.rebuildProfile(car, this.T.zones[z]);
    } else if (clean && (car.lapKind === 'push' || car.lapKind === 'race')) {
      if (b.zoneN[z] === 0) { b.zoneBase[z] = norm; b.zoneN[z] = 1; }
      else b.zoneBase[z] = b.zoneBase[z] * 0.8 + norm * 0.2;
    }
    car.zoneVref = car.zoneVref || []; car.zoneVref[z] = car.zoneV0;
    // mejor paso por curva visto en la sesión (lo que los demás pueden estudiar)
    if (clean && (!cand || cand.accepted || !cand.vals)) {
      const zbs = this.zBest(car, true), zb = zbs[z];
      if (!zb || norm < zb.t) zbs[z] = { t: norm, code: car.code, nodes: b.nodes.slice(), commit: b.commit[z], brk: b.brk[z], gas: b.gas[z] };
    }
    // ¿salió el adelantamiento?
    if (car.otTry && car.otTry.zone === z) {
      // el plan "a la salida" (y el cruce) se resuelve en la recta siguiente: se da por perdido una zona después
      if ((car.otTry.plan === 'exit' || car.otTry.plan === 'cutback') && !car.otTry.late) car.otTry.late = true;
      else { this.planResult(car, car.otTry, false); car.otTry = null; }
    } else if (car.otTry && car.otTry.late) { this.planResult(car, car.otTry, false); car.otTry = null; }
    car.zoneIn = -1;
  }
}
