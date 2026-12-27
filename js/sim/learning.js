// Aprendizaje por prueba y error: trazada, límite y lo que se copia de otros.
import { CAR_HALF } from '../track.js';
import { COMPOUNDS } from '../teams.js';
import { buildLine, lineGeometry, nodeSpan, gauss } from '../brain.js';
import { G, MU, AERO, MASS, CD, ROLL, POWER, BRK, TRAC, LIMN, EXEC_SD, MGR, isFP, vCorner, gearPower } from './const.js';

export class Learning {
  // nodo j de n de una trazada, dentro de la pista (su anchura en ese punto)
  clampN(j, n, v) { const T = this.T, lim = Math.min(LIMN, T.hwAt(j * T.L / n) - CAR_HALF - 0.25); return Math.max(-lim, Math.min(lim, v)); }

  // Modelo interno del piloto: tiempo que cree que tardaría en la zona z con esos nodos (frenada + aceleración,
  // con la elipse de agarre). modelPrep calcula la ventana entera; modelNode solo el tramo que mueve un nodo.
  modelPrep(car, nodes, z) {
    const T = this.T, N = T.N, zone = T.zones[z];
    if (!this.mL) { this.mL = new Float64Array(N); this.mK = new Float64Array(N); this.mLen = new Float64Array(N); this.mV = new Float64Array(N); }
    const w0 = T.idx(zone.a - 90), wl = Math.round(zone.len + 190), L = this.mL;
    for (let q = -14; q < wl + 14; q++) { const i = ((w0 + q) % N + N) % N; L[i] = car.line[i]; }
    buildLine(T, { nodes }, L, w0, wl);
    lineGeometry(T, L, this.mK, this.mLen, w0, wl);
    this.mw = { w0, wl };
  }
  // recalcula el tramo que mueve el nodo j; con save guarda antes lo que había para poder deshacerlo con modelUndo
  modelNode(nodes, j, save) {
    const T = this.T, N = T.N, [a, cnt] = nodeSpan(T, nodes.length, j, j);
    if (save) {
      const B = this.mBak || (this.mBak = { L: new Float64Array(600), K: new Float64Array(600), E: new Float64Array(600) });
      for (let q = -10; q < cnt + 10; q++) { const i = ((a + q) % N + N) % N; B.L[q + 10] = this.mL[i]; B.K[q + 10] = this.mK[i]; B.E[q + 10] = this.mLen[i]; }
      B.a = a; B.cnt = cnt;
    }
    buildLine(T, { nodes }, this.mL, a, cnt); lineGeometry(T, this.mL, this.mK, this.mLen, a, cnt);
  }
  modelUndo() {
    const N = this.T.N, B = this.mBak, { a, cnt } = B;
    for (let q = -10; q < cnt + 10; q++) { const i = ((a + q) % N + N) % N; this.mL[i] = B.L[q + 10]; this.mK[i] = B.K[q + 10]; this.mLen[i] = B.E[q + 10]; }
  }
  modelRun(car, nodes, z) {
    const T = this.T, N = T.N, K = this.mK, LEN = this.mLen, V = this.mV, { w0, wl } = this.mw;
    const aero = AERO * this.aeroK(car), mass = MASS + car.fuel, drag = CD * this.dragK(car) / mass, inDRS = T.inDRS, zoneOf = T.zoneOf;
    // agarre que cree tener en cada muestra de la ventana
    const MUA = this.mMu || (this.mMu = new Float64Array(N));
    const muZ = car.muPlan * this.commitAt(car, z), mu0 = car.muPlan, commit = car.kb.commit;
    // (y sabe que en las rectas de DRS irá con el alerón abierto: menos carga)
    for (let q = 0; q < wl; q++) {
      const i = (w0 + q) % N, zz = zoneOf[i], mu = MUA[i] = zz === z ? muZ : zz < 0 ? mu0 : mu0 * commit[zz];
      V[i] = vCorner(K[i], mu, inDRS[i] ? aero * 0.8 : aero);
    }
    // frenada hacia atrás desde la salida de la ventana (con la elipse de agarre)
    let vn = car.vprof[(w0 + wl) % N];
    for (let q = wl - 1; q >= 0; q--) {
      const i = (w0 + q) % N, v2 = vn * vn, cap = MUA[i] * (G + aero * v2);
      const r = v2 * Math.abs(K[i]) / cap, el = r >= 0.993 ? 0.12 : Math.max(0.12, Math.sqrt(1 - r * r));
      const lim = Math.sqrt(v2 + 2 * (BRK * cap * el + drag * v2) * LEN[i]);
      if (lim < V[i]) V[i] = lim; vn = V[i];
    }
    // aceleración hacia delante
    let v = Math.min(V[w0], car.vprof[w0]), t = 0;
    const pw = car.team.power * 1000 * POWER / mass, roll = ROLL / mass;
    for (let q = 0; q < wl; q++) {
      const i = (w0 + q) % N, v2 = v * v, cap = MUA[i] * (G + aero * v2);
      const r = v2 * Math.abs(K[i]) / cap, el = r >= 0.993 ? 0.12 : Math.max(0.12, Math.sqrt(1 - r * r));
      const a = Math.min(TRAC * cap * el, pw * gearPower(v) / (v > 8 ? v : 8)) - drag * v2 - roll;
      const vf = Math.sqrt(Math.max(1, v2 + 2 * (a > 0 ? a : 0) * LEN[i]));
      const vi = V[i] < vf ? V[i] : vf;
      t += LEN[i] / Math.max(1, (v + vi) / 2); v = vi;
    }
    // trazada suave: los zigzags cuestan goma y estabilidad (penaliza la segunda diferencia de los nodos)
    const [lo, hi] = this.zRange[z], n = nodes.length;
    let pen = 0;
    for (let j = lo - 2; j <= hi + 2; j++) { const a = nodes[((j - 1) % n + n) % n], b = nodes[((j % n) + n) % n], c = nodes[(j + 1) % n]; const d2 = a - 2 * b + c; pen += d2 * d2; }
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
      for (const sg of this.rng() < 0.5 ? [1, -1] : [-1, 1]) {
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
    // compromiso (cuánto agarre usa): sesgo hacia arriba para buscar el límite
    const sc = (0.016 * Math.exp(-exp / 40) + 0.005) * scale * (1.2 - 0.4 * car.drv.learn);
    const cand = { z, lo, hi, vals: null, commit: b.commit[z] + gauss(this.rng) * sc + sc * 0.45, pred: 0, imit: null, t0: this.t };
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
    } else cand.imit = null;
    car.candNext = cand;
    if (cand.vals) this.writeNodes(car, lo, hi, cand.vals);
    this.rebuildProfile(car, zone);
  }

  zoneEnter(car, z) {
    car.zoneIn = z; car.zoneT0 = this.t; car.zoneClean = !car.inPit && car.mistake == null; car.zoneMist = false; car.zoneSlide = 0; car.zoneWide = false;
    // cuánto aprieta en esta entrada: nunca igual (los constantes varían menos); bajo presión, algo más
    const ss = this.session, press = ss.id === 'RACE' ? (car.mode === 'attack' || car.mode === 'defend' ? 0.006 : 0) : car.lapKind === 'push' && !isFP(ss.id) ? 0.003 : 0;
    // en libres busca el límite (más variación), en una vuelta de clasificación arriesga, y con agua le cuesta más medir
    const explore = car.testRun ? 1 : isFP(ss.id) ? 1.7 : car.lapKind === 'push' ? 1.45 : 1;
    const wetSd = 1 + (COMPOUNDS[car.tyre.c].wet ? 0.9 : 0.4) * Math.min(1, this.wetAt(car) * 2);
    // (modo prueba del mánager: conduce de forma repetible, casi igual en cada curva)
    const sdM = (car.mgr ? MGR.pace[car.mgr.pace].sd : 1) * (car.testRun ? 0.35 : 1);
    car.exec = 1 + gauss(this.rng) * EXEC_SD * (1.3 - car.drv.cons) * Math.min(2.1, explore * wetSd) * sdM + press * (1.2 - car.drv.cons);
    car.zoneV0 = car.v;
    // a veces, al abrir gas a la salida, se le va la trasera (y la caza): más los agresivos y con agua
    const wet = COMPOUNDS[car.tyre.c].wet ? Math.min(1, this.wetAt(car) * 3) : 0;   // (con lisos en mojado ya tiene bastante)
    car.kick = !car.inPit && this.rng() < (car.testRun ? 0.004 : 0.016) * (0.6 + car.drv.agg) * (1 + 1.5 * wet) * (ss.id === 'RACE' ? 1 : 1.3) ? 0.08 + this.rng() * (0.17 + 0.15 * wet) : 0;
    const c = car.candNext;
    if (c && c.z === z) {
      car.candNext = null;
      if (car.mode === 'free' && !car.inPit && this.flag === 'GREEN') { car.cand = c; car.cand.t0 = this.t; }
      else this.revertCand(car, c);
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
    const b = car.kb, B = car.brain;
    const t = this.t - car.zoneT0;
    // normalizar por agarre y velocidad de entrada
    const norm = t * Math.sqrt(car.muPlan * car.wobble / MU) * (1 + (car.zoneV0 - (car.zoneVref?.[z] ?? car.zoneV0)) * 0.002);
    const cand0 = car.cand; car.cand = null;
    if (!this.canLearn(car)) {
      if (cand0?.vals) this.writeNodes(car, cand0.lo, cand0.hi, null);
      if (cand0) this.rebuildProfile(car, this.T.zones[z]);
      if (car.otTry && car.otTry.zone === z) { this.planResult(car, car.otTry, false); car.otTry = null; }
      car.zoneIn = -1; return;
    }
    const cand = cand0;
    const clean = car.zoneClean && !car.zoneMist;
    if (car.alt && car.alt.z === z) this.clearAlt(car);
    if (cand) {
      B.exp++; this.lstat(car).exp++;
      let accept = false;
      if (clean && b.zoneN[z] > 0 && norm < b.zoneBase[z] - 0.008) accept = true;
      // trazada que su modelo da por mejor: basta con que la pista no la desmienta
      if (cand.pred && clean && b.zoneN[z] > 0 && norm < b.zoneBase[z] + 0.015 && car.zoneSlide < 0.04) accept = true;
      if (clean && b.zoneN[z] === 0) accept = true;
      if (car.zoneMist) { b.commit[z] = Math.min(b.commit[z], cand.commit) - 0.012 * (0.6 + car.drv.learn * 0.6); this.learnNote(car, 'prudente', z, 0); }
      else if (car.zoneSlide > 0.04 && cand.commit > b.commit[z]) accept = false;
      if (accept) {
        // un poco de lo aprendido vale también para la otra condición
        const o = this.otherKB(car), n = b.nodes.length;
        o.commit[z] += (cand.commit - b.commit[z]) * 0.15;
        if (cand.vals) for (let j = cand.lo; j <= cand.hi; j++) o.nodes[j % n] += (cand.vals[j - cand.lo] - b.nodes[j % n]) * 0.12;
        B.acc++; b.commit[z] = cand.commit; cand.accepted = true;
        const st = this.lstat(car); st.acc++; st.xfer++;
        this.learnNote(car, cand.vals ? (cand.imit ? 'copia' : 'trazada') : 'limite', z, b.zoneN[z] > 0 ? Math.max(0, b.zoneBase[z] - norm) : 0);
        if (cand.vals) for (let j = cand.lo; j <= cand.hi; j++) b.nodes[j % n] = cand.vals[j - cand.lo];
        if (cand.imit) B.imit = (B.imit || 0) + 1;
        b.zoneBase[z] = b.zoneN[z] > 0 ? b.zoneBase[z] * 0.5 + norm * 0.5 : norm; b.zoneN[z]++;
      } else if (cand.vals) this.writeNodes(car, cand.lo, cand.hi, null);
      if (clean && !accept && b.zoneN[z] > 0) b.zoneBase[z] = b.zoneBase[z] * 0.9 + norm * 0.1;
      this.rebuildProfile(car, this.T.zones[z]);
    } else if (clean && (car.lapKind === 'push' || car.lapKind === 'race')) {
      if (b.zoneN[z] === 0) { b.zoneBase[z] = norm; b.zoneN[z] = 1; }
      else b.zoneBase[z] = b.zoneBase[z] * 0.8 + norm * 0.2;
    }
    car.zoneVref = car.zoneVref || []; car.zoneVref[z] = car.zoneV0;
    // mejor paso por curva visto en la sesión (lo que los demás pueden estudiar)
    if (clean && (!cand || cand.accepted || !cand.vals)) {
      const zbs = this.zBest(car, true), zb = zbs[z];
      if (!zb || norm < zb.t) zbs[z] = { t: norm, code: car.code, nodes: b.nodes.slice(), commit: b.commit[z] };
    }
    // ¿salió el adelantamiento?
    if (car.otTry && car.otTry.zone === z) {
      // el plan "a la salida" se resuelve en la recta siguiente: se da por perdido una zona después
      if (car.otTry.plan === 'exit' && !car.otTry.late) car.otTry.late = true;
      else { this.planResult(car, car.otTry, false); car.otTry = null; }
    } else if (car.otTry && car.otTry.late) { this.planResult(car, car.otTry, false); car.otTry = null; }
    car.zoneIn = -1;
  }
}
