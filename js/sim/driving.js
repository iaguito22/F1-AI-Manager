// Conducción: del plan del piloto a las cuatro ruedas, límites de pista y errores.
import { HALF_W, CAR_HALF, between } from '../track.js';
import { COMPOUNDS } from '../teams.js';
import { buildLine, lineGeometry } from '../brain.js';
import { DT, G, MU, AERO, MASS, CD, ROLL, POWER, BRK, TRAC, LEN, SEP, MGR, ellipse, vCorner, gearPower, wetGrip } from './const.js';

export class Driving {
  rebuildLine(car) {
    car.work = Float64Array.from(car.kb.nodes); car.cand = null; car.candNext = null; car.alt = null;
    buildLine(this.T, { nodes: car.work }, car.line);
    lineGeometry(this.T, car.line, car.kl, car.len);
    this.rebuildProfile(car);
  }

  // compromiso con el que va a atacar la zona z (el candidato que esté probando, si lo hay)
  commitAt(car, z) {
    if (car.cand && car.cand.z === z) return car.cand.commit;
    if (car.candNext && car.candNext.z === z) return car.candNext.commit;
    return car.kb.commit[z];
  }

  // Lo que el piloto cree que agarra el coche ahora (sabe su neumático, no el agarre real)
  plannedMu(car) {
    return MU * this.gripK(car) * this.paceG(car) * (1 + 0.018 * (car.drv.pace - 0.88)) * this.tyreGrip(car, true) * this.evoFactor() * (1 - 0.00035 * car.fuel) * this.wxCare(car);
  }
  // prudencia con condiciones cambiantes: si le cae agua encima con lisos, o la pista está a medio secar, levanta algo
  wxCare(car) {
    const W = this.wx; if (!W || (W.rain < 0.02 && W.wet < 0.02)) return 1;
    if (COMPOUNDS[car.tyre.c].wet) return 1;
    const unc = Math.max(Math.min(1, W.rain * 2.5) * (1 - Math.min(1, (car.wetEst || 0) * 2.5)), Math.min(1, (W.wet - W.line) * 2.5) * 0.6);
    // con lisos y la pista ya mojada sabe que hay charcos: deja margen (hasta un ~8 %)
    const pud = Math.min(1, Math.max(0, (car.wetEst || 0) - 0.08) * 3.5);
    return (1 - 0.017 * unc * (1.2 - 0.6 * car.drv.agg)) * (1 - 0.08 * pud * (1.15 - 0.4 * car.drv.agg));
  }
  evoFactor() { return 0.986 + 0.014 * (1 - Math.exp(-this.evo / 350)); }

  tyreGrip(car, known) {
    const t = car.tyre, C = COMPOUNDS[t.c];
    let g = C.grip * (1 - 0.07 * t.wear) * wetGrip(t.c, known ? car.wetEst ?? 0 : this.wetAt(car));
    if (t.wear > 0.72) g *= Math.max(0.72, 1 - (t.wear - 0.72) * 1.15);
    if (t.flat) g *= 1 - 0.025 * t.flat;                          // goma cuadrada por un bloqueo
    const temp = Math.min(1, t.temp + (known ? 0.02 : 0));
    g *= 0.9 + 0.1 * temp;
    return g;
  }

  // Perfil de velocidad planificado (límite en curva + frenada hacia atrás). zone: recálculo local.
  rebuildProfile(car, zone = null) {
    const T = this.T, N = T.N, v = car.vprof, kl = car.kl, len = car.len;
    const mu0 = this.plannedMu(car);
    car.muPlan = mu0;
    const aero = AERO * this.aeroK(car), drag = CD * this.dragK(car) / (MASS + car.fuel);
    const muAt = (i) => { const z = T.zoneOf[i]; return z < 0 ? mu0 : mu0 * this.commitAt(car, z); };
    let i0 = 0, cnt = N, passes = 2;
    if (zone) { i0 = T.idx(zone.a - 700); cnt = Math.min(N, Math.round(zone.len + 760)); passes = 1; }
    for (let q = 0; q < cnt; q++) { const i = (i0 + q) % N; v[i] = vCorner(kl[i], muAt(i), aero); }
    for (let pass = 0; pass < passes; pass++) {
      for (let q = cnt - 1; q >= 0; q--) {
        const i = (i0 + q) % N;
        const n = (i + 1) % N; const vn = v[n];
        const cap = muAt(i) * (G + aero * vn * vn);
        const dec = BRK * cap * ellipse(vn * vn * Math.abs(kl[i]) / cap) + drag * vn * vn;
        const lim = Math.sqrt(vn * vn + 2 * dec * len[i]);
        if (lim < v[i]) v[i] = lim;
      }
    }
  }

  // ------------------------------------------------------------------ física
  physics(car) {
    const T = this.T, ss = this.session, race = ss.id === 'RACE';
    if (car.retired) {
      car.v = Math.max(0, car.v - 14 * DT); car.s = T.wrap(car.s + car.v * DT); car.dist += car.v * DT;
      car.vs = car.v; car.dPrev = car.d; car.slide = car.slide || 0;
      if (car.inPit) { car.parked = true; return; }
      const side = car.parkSide || (car.parkSide = car.d >= 0 ? 1 : -1);
      const goal = side * Math.min(T.hwAt(car.s) + 9, T.wallIn(car.s, side) - 1.2);
      car.d += Math.max(-3 * DT, Math.min(3 * DT, goal - car.d));
      car.dev = car.d - car.line[T.idx(car.s)];
      if (Math.abs(car.d - goal) < 0.1 && car.v < 1) car.parked = true;
      return;
    }
    if (car.mistake && car.mistake.type === 'spin') return this.spinTiming(car);
    const i = T.idx(car.s);
    const z = T.zoneOf[i];
    const team = car.team;
    let target = car.vprof[T.idx(car.s + Math.max(2, car.v * DT * 3))];

    // --- modos de conducción
    if (race && ss.phase === 'green' && this.t - this.raceStart < car.react) target = 0;
    if (car.lapKind === 'out') target *= car.inPit ? 1 : 0.86;
    if (car.lapKind === 'in' || car.lapKind === 'cool') target *= 0.8;
    if (car.finished) target *= 0.7;
    if (!race && car.lapKind === 'out') {
      // hacer hueco para la vuelta rápida
      for (const { o, rel } of car.nb) {
        if (o.inPit) continue;
        if (rel > 0 && rel < 200 && o.lapKind !== 'in') { target *= 0.9; break; }
      }
    }
    if (car.mode === 'yield') target *= 0.93;
    // VSC: bastante más lento en todas partes (en curva también: antes a 0,62 del perfil las curvas lentas casi no cambiaban)
    if (this.flag === 'VSC') target = Math.min(target, car.vprof[i] * 0.55, 18 + car.vprof[i] * 0.3);
    if (race && car.state === 'track' && !car.inPit && car.lap < 0 && this.t - this.raceStart < 8) target *= 1; // arrancada
    let mult = 1; // multiplicadores de intención (para medir cuánto se pasa del límite)
    if (car.dive && z >= 0) { target *= 1 + car.dive; mult *= 1 + car.dive; }
    if (car.brakeEarly && car.brakeEarly < 1) { target *= car.brakeEarly; mult *= car.brakeEarly; }
    if (car.exitBoost) target *= 1 + car.exitBoost * 0.6;
    if (car.squeeze) { target *= 1 - car.squeeze; mult *= 1 - car.squeeze; }
    if (car.mistake) target *= car.mistake.slow;

    // fuera de la trazada: la curva real es otra
    const dev = car.dev;
    if (Math.abs(dev) <= 0.6) car.olT = 0;
    else if (!car.inPit && (car.olT = (car.olT || 0) - 1) <= 0) {
      car.olT = 4; car.olCap = Infinity;
      const aero = AERO * this.aeroK(car), mu = car.muPlan * 0.97 * this.offWet(car, dev);
      const vv = car.v;
      const dec = BRK * mu * (G + aero * vv * vv * 0.6);
      // (el desvío no se queda fijo: vuelve hacia el carril que ha elegido en unos 35 m; antes suponía que seguía igual de
      // desviado toda la curva y, siguiendo a otro en curva rápida, levantaba de más)
      const dT = car.devTarget ?? dev, Pq = Math.max(10, Math.min(42, 8 + vv * 0.42)) * 1.3;
      for (let q = 0; q < 170; q += 6) {
        const j = T.idx(car.s + q); const kl = car.kl[j], dq = dev + (dT - dev) * Math.min(1, q / Pq);
        const kk = kl / Math.max(0.3, 1 - kl * dq);
        const vl = vCorner(kk, mu * (T.zoneOf[j] >= 0 ? car.kb.commit[T.zoneOf[j]] : 1), aero);
        const va = Math.sqrt(vl * vl + 2 * dec * q);
        if (va < car.olCap) car.olCap = va;
      }
    }
    if (Math.abs(dev) > 0.6 && !car.inPit && car.olCap < target) target = car.olCap;
    // pit lane
    if (car.inPit) target = this.pitTarget(car, target);

    // seguir al de delante sin comérselo
    for (const { o, rel } of car.nb) {
      if (car.inPit !== o.inPit && !(o.inPit && Math.abs(o.d) < HALF_W + 1)) continue;
      if (rel <= 0 || rel > 90) continue;
      const lat = Math.abs(o.d - car.d);
      const latT = Math.abs(o.targetAbs - car.targetAbs);
      if (lat < SEP + 0.1 || (latT < SEP && lat < SEP + 1.5 && rel < 25 && car.passOut !== o)) {
        const gap0 = LEN + 1.0 + car.v * 0.05 + (o === car.target ? car.followGap || 0 : 0);
        const cap = o.v + (rel - gap0) * 1.4;
        if (cap < target) { target = Math.max(0, cap); if (race && z < 0 && car.mode === 'attack' && cap < car.v - 0.5) this.stuckT = (this.stuckT || 0) + DT; }
      } else if (this.flag === 'VSC' && !car.inPit && !o.inPit && !o.retired && !o.mistake && o.v > 4 && rel < 40) {
        // VSC: prohibido adelantar; aunque vaya por otro carril se queda detrás (antes el más rápido le alcanzaba y pasaba)
        const cap = o.v + (rel - LEN - 6) * 1.4;
        if (cap < target) target = Math.max(0, cap);
      }
    }
    if (car.state === 'grid') target = 0;

    // --- agarre real
    const tg = this.tyreGrip(car, false);
    let dirty = 1, tow = 1;
    for (const { o, rel } of car.nb) {
      if (o.inPit) continue;
      if (rel <= 0 || rel > 95) continue;
      const lat = Math.abs(o.d - car.d);
      if (rel < 35 && lat < 3) dirty = Math.min(dirty, 1 - 0.075 * (1 - rel / 35) * (1 - lat / 3));
      // rebufo: más fuerte y desde más lejos que antes (apenas se notaba); pero no detrás del que le acaba de pasar
      // (con rebufo y DRS se lo devolvía en la recta siguiente)
      if (lat < 2.4 && !(o === car.passedBy && this.t - car.passedT < 10)) tow = Math.min(tow, 1 - 0.2 * Math.pow(1 - rel / 95, 1.15));
    }
    // el piloto sabe que con aire sucio agarra menos (los buenos lo compensan mejor)
    let dk = 1;
    if (dirty < 1) { dk = Math.sqrt(1 - (1 - dirty) * (0.7 + 0.3 * car.drv.craft)); target *= dk; mult *= dk; }
    let save = 1; // en carrera, cuidando gomas: algo menos de ritmo y de agarre usado
    const pace = car.mgr && !car.inPit ? car.mgr.pace : null;
    // mánager (en todas las sesiones): atacar aprieta más (más desgaste y errores); cuidar va bastante más despacio
    if (pace && pace !== 'normal') { save = MGR.pace[pace].k; target *= save; mult *= save; }
    else if (race && car.mode === 'free' && this.raceLaps - car.lap > 2) { save = 0.994 + 0.004 * (1 - car.drv.tyre); target *= save; mult *= save; }
    // cuánto aprieta en esta curva (varía de una vuelta a otra: de ahí salen los errores)
    const exec = z >= 0 && z === car.zoneIn ? car.exec || 1 : 1;
    if (exec !== 1) target *= Math.sqrt(exec);
    const offLine = z >= 0 && Math.abs(dev) > 2.2 && !car.inPit ? 1 - Math.min(0.045, (Math.abs(dev) - 2.2) * 0.012) : 1; // gomas sueltas fuera de la trazada
    // superficie: pista, arcén asfaltado, hierba, grava, asfalto pintado
    const ad = Math.abs(car.d), hwS = T.hwAt(car.s);
    let surfMu = 1, surfDrag = 0;
    if (!car.inPit && ad > hwS + 1.6) {
      const st = ad > hwS + 3 ? T.surface(car.s, car.d >= 0 ? 1 : -1) : 2;
      surfMu = (st === 0 ? 0.55 : st === 1 ? 0.5 : st === 2 ? 0.88 : 0.92) * (1 - 0.3 * this.wx.wet);
      surfDrag = (st === 1 ? 9 : st === 0 ? 2.5 : 0) * Math.min(1, car.v / 30);   // la grava frena mucho a alta velocidad; despacio se sale
      if (st === 1 && car.v > 6) { car.gravelT = this.t; car.gravelSide = car.d >= 0 ? 1 : -1; }
    } else if (!car.inPit) {
      // vuelve a la pista con las ruedas llenas de grava: la deja esparcida unos metros (resbala hasta que se limpia)
      if (car.gravelT != null && this.t - car.gravelT < 2 && ad < hwS + 0.5) { this.dropGravel(car); car.gravelT = null; }
      surfMu *= this.gravelGrip(car);
    }
    const talent = 1 + 0.018 * (car.drv.pace - 0.88);
    const muTrue = (1 + (car.exitBoost || 0)) * MU * this.gripK(car) * this.paceG(car) * talent * tg * this.evoFactor() * (1 - 0.00035 * car.fuel) *
      (z >= 0 ? this.zoneTrue[z] : 1) * dirty * offLine * surfMu * car.wobble;   // (los daños no cambian cómo va: solo se ven)
    const aero = AERO * this.aeroK(car) * (car.drs ? 0.8 : 1);
    // rebufo con inercia: al salir de detrás para pasar no se pierde de golpe sino en ~1,5 s (el «tirachinas»);
    // si se perdía de golpe, a mitad de recta dejaba de ganar metros y el adelantamiento acababa en la curva
    car.towK = Math.min(tow, (car.towK ?? 1) + DT * 0.13);
    const drag = CD * this.dragK(car) * (car.drs ? 0.8 : 1) * car.towK;   // (DRS: 0,87 → 0,8, ~+12 km/h: con menos no daba para pasar en recta)
    const v = Math.max(0.1, car.v);
    const down = G + aero * v * v;
    const capT = muTrue * down;                                   // agarre que hay de verdad
    // agarre que el piloto cree que tiene: en las curvas, el que se atreve a usar (compromiso aprendido × cómo ataca esta entrada)
    // fuera de la trazada ve que hay más agua (no es exacto: se queda corto un poco)
    const offW = car.inPit ? 1 : this.offWet(car, dev);
    const capP = offW * (car.inPit ? capT * 0.9 : z >= 0 ? car.muPlan * this.commitAt(car, z) * exec * dk * dk * save * save * surfMu * offLine * down : capT * 0.97);

    // --- dirección: persigue un punto de su trazada (más su desvío) a una distancia que crece con la velocidad
    const Ls = T.lerp(car.line, car.s);
    let kCmd = 0, kFF = 0;
    if (!car.inPit) {
      const Pp = Math.max(10, Math.min(42, 8 + v * 0.42));
      const dLs = (T.lerp(car.line, car.s + 1.5) - T.lerp(car.line, car.s - 1.5)) / 3;
      const psiL = Math.atan(dLs / Math.max(0.3, 1 - T.k[i] * Ls));
      // (curvatura media de ~15 m para el volante: la Catmull-Rom cambia de curvatura a saltos en cada nodo y el volante bailaba
      // cada 15 m en las curvas rápidas; la velocidad de paso sí usa la curvatura local, que en el vértice es la que manda)
      const e = car.d - Ls, pe = car.psi - psiL, klI = (car.kl[i] + car.kl[T.idx(car.s - 5)] + car.kl[T.idx(car.s + 5)]) / 3;
      kFF = klI / Math.max(0.3, 1 - klI * e);
      // su punto (trazada + desvío), pero nunca fuera de la pista: el desvío se elige respecto a la trazada unos metros
      // por delante y, si la trazada cruza la pista, sumado a la de aquí acababa fuera (salidas sin error de verdad)
      const lim = Math.min(T.hwAt(car.s), T.hwAt(car.s + 10)) - CAR_HALF - 0.15;
      const err = Math.max(-lim, Math.min(lim, Ls + car.devTarget)) - car.d;
      car.laneErr = err;
      // corrección hacia su punto: nunca más de un tercio del agarre (cambiar de carril no es tirar el coche)
      const fbMax = 0.35 * capP / (v * v);
      // a poca velocidad no apunta más de unos grados fuera de su trazada (en la salida, no cruzarse de lado a lado)
      // (fuera de la pista no: un coche lento en la escapatoria tardaría una eternidad en volver)
      const hMax = Math.abs(car.d) > T.hwAt(car.s) + 0.5 ? Infinity : (0.05 + 0.007 * v) * Pp;
      const de = Math.max(-hMax, Math.min(hMax, err));
      // velocidad lateral hacia su carril: la de la persecución, pero nunca más de la que puede frenar con esa corrección
      // (antes, al cambiar mucho de carril, se echaba de lado a tope y se pasaba unos metros: salía de la pista sin error)
      const vlat = v * Math.sin(pe), vWant = Math.sign(de) * Math.min(v * Math.abs(de) / Pp, Math.sqrt(2 * 0.45 * fbMax * v * v * Math.abs(de)));
      kCmd = kFF + Math.max(-fbMax, Math.min(fbMax, 2 * (vWant - vlat) / (Pp * v)));
    } else kCmd = kFF = T.k[i];
    // si no le da para el giro que necesita, levanta y frena hasta la velocidad a la que sí (se abre lo justo)
    const kAbs = car.inPit ? Math.abs(kFF) : Math.abs(car.kl[i] / Math.max(0.3, 1 - car.kl[i] * (car.d - Ls)));
    if (kAbs > 1e-4 && !car.inPit) { const vF = Math.sqrt(capP / kAbs) * 1.01; if (vF < target) target = vF; }
    let ayCmd = v * v * kCmd;
    if (Math.abs(ayCmd) > capP) ayCmd = Math.sign(ayCmd) * capP;   // no pide más giro del que cree que hay
    // si llega pasado de velocidad, sacrifica giro para poder frenar (cuanto más pasado, más prioridad al freno)
    const over = (v - target) / Math.max(10, target);
    if (over > 0.004 && !car.inPit) {
      const bMin = Math.min(0.85, 0.15 + over * 9);
      const latMax = capP * Math.sqrt(1 - bMin * bMin);
      if (Math.abs(ayCmd) > latMax) ayCmd = Math.sign(ayCmd) * latMax;
    }
    const rl = Math.min(1, Math.abs(ayCmd) / capP);

    // --- longitudinal: lo que pide a los neumáticos (dentro de su elipse de agarre)
    const mass = MASS + car.fuel;
    const res = (drag * v * v + ROLL) / mass;
    let axT;
    if (v < target - 0.05) {
      const pw = team.power * 1000 * POWER * gearPower(v) * (car.lapKind === 'cool' ? 0.8 : 1) * this.ersK(car) / (mass * Math.max(v, 8));
      const launch = race && car.lap < 0 && this.t - this.raceStart < 4 ? car.launch : 1;
      // al acelerar siente la tracción de verdad (con un pequeño margen)
      axT = Math.min(launch * TRAC * Math.min(capP, capT * 0.985) * ellipse(rl), pw, (target - v) / DT + res);
      // el pedal no es un interruptor: se pisa en rampa (más despacio saliendo de curva y en mojado; los finos, más
      // suave) y marca lo que de verdad se usa de la potencia: a la salida, limitado por la tracción, va a medio gas
      const want = Math.min(1, Math.max(0.08, axT / pw));
      const rate = (1.8 + 2.4 * (1 - rl)) * (1 - 0.4 * Math.min(1, this.wx.wet * 3)) * (0.85 + 0.3 * car.drv.cons);
      const thr = Math.min(want, (car.throttle || 0) + rate * DT);
      if (thr < want) axT = Math.min(axT, thr * pw);
      if (car.kick && rl > 0.3 && thr > 0.35 && v < 65 && !car.inPit) { car.beta += (Math.sign(ayCmd) || 1) * car.kick; car.kick = 0; }
      car.throttle = thr; car.brake = 0;
    } else {
      const want = (v - target) / DT - res;
      axT = -Math.max(0, Math.min(BRK * capP * ellipse(rl), want));
      car.throttle = want < 2 ? 0.2 : 0; car.brake = Math.min(1, -axT / 45);
    }
    // --- neumáticos: si se pide más de lo que hay, se reparte y sobra un exceso E
    const axCap = axT >= 0 ? TRAC * capT : BRK * capT;
    const u = (axT / axCap) ** 2 + (ayCmd / capT) ** 2;
    let E = 0, ay = ayCmd, ax = axT;
    if (u > 1) { const sq = Math.sqrt(u); E = sq - 1; ay /= sq; ax /= sq; }
    const lon = Math.min(1, Math.abs(axT) / axCap);
    // bloqueo: frenando fuerte con exceso, se bloquean las delanteras (humo, el morro deja de girar y frena algo menos);
    // si dura, cuadra la goma (vibra y agarra un poco menos el resto de la tanda)
    const lockRaw = axT < 0 && E > 0.015 && lon > 0.55 && v > 12 ? Math.min(1, E * 5 + (lon - 0.55)) : 0;
    car.lock += ((lockRaw > car.lock ? lockRaw : lockRaw * 0.5) - car.lock) * Math.min(1, DT * 18);
    if (car.lock > 0.05) {
      ay *= 1 - 0.55 * car.lock; ax *= 1 - 0.12 * car.lock;
      car.tyre.flat = Math.min(1, (car.tyre.flat || 0) + car.lock * DT * 0.05 * (0.6 + v / 80));
      if (!car.lockOn && car.lock > 0.3) { car.lockOn = true; this.lstat(car).locks++; this.emit({ type: 'lockup', car, corner: this.cornerAt(car.s), sev: car.lock }); }
    } else if (car.lock < 0.02) { car.lock = 0; car.lockOn = false; }
    // el exceso hace deslizar la trasera (frenando o acelerando fuerte) o el morro (a medio gas: se abre)
    const overs = axT < 0 ? 0.25 + 0.55 * lon : 0.25 + 0.65 * lon;
    // cazar el coche con contravolante (el tacto se aprende aparte en seco y en mojado)
    const F = car.brain.feel, wm = Math.min(1, this.wx.wet * 3), feel = F ? F.d * (1 - wm) + F.w * wm : 0.5;
    const rec = (3.2 + 3.5 * car.drv.cons) * (0.75 + 0.25 * Math.min(1, v / 45)) * (0.94 + 0.12 * feel);
    const bdot = (Math.sign(ayCmd) || 1) * 30 * overs * E * (0.3 + 0.7 * rl) - rec * car.beta + 16 * car.beta * Math.abs(car.beta);
    car.beta += bdot * DT;
    // en el pit lane no hay trompo que lo corte: se endereza (si entraba cruzado, el término cuadrático se disparaba)
    if (car.inPit) car.beta = Math.max(-0.3, Math.min(0.3, car.beta * (1 - Math.min(1, DT * 8))));
    if (Math.abs(car.beta) < 1e-4) car.beta = 0;
    if (car.zoneIn >= 0) car.zoneSlide = (car.zoneSlide || 0) + (E + Math.abs(car.beta)) * DT;
    // cada derrape cazado enseña tacto: sobre todo para estas condiciones, algo para las otras
    if (F && Math.abs(car.beta) > 0.1 && !car.inPit) {
      const g = DT * 0.0025 * (0.5 + car.drv.learn), a = wm > 0.5 ? 'w' : 'd', o = a === 'w' ? 'd' : 'w';
      F[a] = Math.min(1, F[a] + g * (1 - F[a])); F[o] = Math.min(1, F[o] + g * 0.25 * (1 - F[o]));
    }
    if (Math.abs(car.beta) > 0.1) car.slideOn = true;
    else if (car.slideOn && Math.abs(car.beta) < 0.04) { car.slideOn = false; this.lstat(car).catches++; this.learnNote(car, 'caza', car.zoneIn, 0); }
    if (Math.abs(car.beta) > 0.45 && !car.inPit) { car.slideOn = false; this.startSpin(car, ay / Math.max(1, v * v), Math.abs(bdot)); return this.spinTiming(car); }

    // --- avance
    let acc = ax - res - surfDrag - Math.abs(car.beta) * 14;
    if (car.v < 0.05 && acc < 0) acc = 0;
    car.a = acc;
    car.v = Math.max(0, car.v + acc * DT);
    const kAct = v > 1 ? ay / (v * v) : kCmd;
    car.alat = Math.abs(ay);
    const kc = T.k[i], prevS = car.s, prevDist = car.dist, prevD = car.d;
    const sdot = car.v * Math.cos(car.psi) / Math.max(0.3, 1 - kc * car.d);
    const ds = sdot * DT;
    car.s = T.wrap(car.s + ds); car.dist += ds; car.vs = sdot;   // avance real por la pista (para interpolar al dibujar)
    if (car.inPit) this.pitLateral(car);
    else {
      car.psi += (car.v * kAct - kc * sdot) * DT;
      car.d += car.v * Math.sin(car.psi) * DT;
      this.lateralLimits(car, prevD);
    }
    car.dPrev = prevD;

    // --- neumáticos y gasolina
    const load = Math.min(1.2, car.alat / capT);
    const slideWear = Math.min(0.3, E + Math.abs(car.beta));
    const C = COMPOUNDS[car.tyre.c];
    const mg = 1.12 - car.drv.tyre * 0.3;
    const wearScale = race ? 1 / (this.raceLaps * T.L) : 1 / (20 * T.L);
    // gomas de lluvia en seco: se cuecen y se deshacen; lisos en mojado: se enfrían
    const wAt = this.wetAt(car), dryCook = C.wet ? 1 + Math.max(0, 0.25 - wAt) * (car.tyre.c === 'W' ? 22 : 12) : 1;
    car.tyre.wear += ds * C.wear * wearScale * (0.5 + 0.7 * load * load + slideWear * 6 + (car.brake > 0.5 ? 0.25 : 0)) * mg * 1.05 * dryCook * (car.mgr ? MGR.pace[car.mgr.pace].wear * (1 + 0.1 * (car.susp || 0)) : 1);
    // batería: el modo ataque la vacía, recargar la llena (en el garaje se carga entera)
    if (car.mgr) car.ers = Math.max(0, Math.min(1, car.ers + MGR.ers[car.mgr.ers].ers * ds / T.L));
    const heat = (0.004 + 0.018 * load + 0.006 * car.brake) * C.warm * (C.wet ? 1 : 1 - 0.55 * wAt);
    car.tyre.temp += (heat * (1.15 - car.tyre.temp) - 0.0025 * car.tyre.temp * (car.v < 25 ? 3 : 1)) * DT * 5;
    car.tyre.temp = Math.max(0.2, Math.min(1.1, car.tyre.temp));
    if (race) car.fuel = Math.max(0, car.fuel - ds * 100 / (this.raceLaps * T.L) * 1.01);
    else car.fuel = Math.max(1, car.fuel - ds * 1.7 / T.L);

    // --- DRS
    const kl0 = car.kl[i], kk = kl0 / Math.max(0.3, 1 - kl0 * dev);
    const dz = T.inDRS[car.idx = T.idx(car.s)];
    const drsAllowed = this.flag === 'GREEN' && (!race || car.lap >= 2) && !this.wx.noDRS;
    // el DRS se cierra antes de cualquier curva que sin el alerón no se pueda pasar a esta velocidad (mira ~1,3 s por delante)
    let drsSafe = !!(dz || car.drs) && vCorner(kk, muTrue, AERO * this.aeroK(car) * 0.8) > car.v * 1.06;
    for (let q = 15; drsSafe && q < 40 + car.v * 1.3; q += 15) if (vCorner(car.kl[T.idx(car.s + q)], muTrue, AERO * this.aeroK(car) * 0.8) < car.v * 1.06) drsSafe = false;
    if (car.drs && !drsSafe) car.drs = false;
    else if (dz && car.drsOk && drsAllowed && car.brake === 0 && !car.inPit && drsSafe) car.drs = true;
    else if (car.drs && (car.brake > 0 || !dz)) { car.drs = false; if (!dz) car.drsOk = false; }
    for (const zn of T.drs) {
      if (between(T, zn.detect, prevS, car.s) && T.ahead(prevS, car.s) < 50) {
        if (!race) car.drsOk = true;
        else {
          const ah = this.carAheadOnTrack(car);
          car.drsOk = ah && this.trackGap(car, ah) < 1.0;
        }
      }
    }

    // --- telemetría para la cámara/HUD
    const kmh = car.v * 3.6;
    const gears = [0, 95, 130, 165, 200, 240, 275, 310, 358];
    let g = 1; while (g < 8 && kmh > gears[g]) g++; car.gear = car.v < 0.5 ? (car.state === 'grid' ? 1 : 0) : g;
    const lo = gears[g - 1], hi = gears[g];
    car.rpm = 7000 + 5200 * Math.min(1, (kmh - lo) / Math.max(1, hi - lo));
    car.steer = car.inPit ? 0 : Math.atan(3.6 * kAct) * 2.2 - car.beta * 1.6;          // con contravolante si desliza
    car.pitch += ((-acc / 60) * 0.02 - car.pitch) * 0.2;
    car.roll += ((-(kAct > 0 ? 1 : -1) * Math.min(1, car.alat / 40)) * 0.02 - car.roll) * 0.2;
    car.slide = car.beta;
    if (car.mistake) this.updateMistake(car);
    // se abre en la curva sin querer (subviraje): el piloto lo nota y el cerebro también
    if (E > 0.01 && car.zoneIn >= 0 && !car.zoneWide && Math.abs(car.laneErr || 0) > 2.5) { car.zoneWide = true; this.flagMistake(car, 'wide'); }

    this.timing(car, prevS, prevDist, i);
  }

  spinTiming(car) {
    const T = this.T, prevS = car.s, prevDist = car.dist, i0 = T.idx(car.s);
    this.spinStep(car); car.idx = T.idx(car.s);
    if (!car.retired) this.timing(car, prevS, prevDist, i0);
  }

  // Tras mover el coche: no pisar a los de al lado, límites de pista, escapatoria y barreras
  lateralLimits(car, prevD) {
    const T = this.T;
    let d = car.d;
    for (const { o, rel } of car.nb) {
      if (o.inPit || o.state === 'grid') continue;
      if (Math.abs(rel) > LEN + 0.6) continue;
      const sgn = Math.sign(prevD - o.d) || (car.i < o.i ? 1 : -1);
      // (si el otro ya estaba encima, p. ej. al llegarle por detrás solapado, salta de lado hasta 2 m en un paso: la IA
      // cuenta con ello para no chocar; el dibujo lo suaviza, ver visD en main.js)
      if (sgn > 0 && d < o.d + SEP) { car.jumpD = (car.jumpD || 0) + o.d + SEP - d; d = o.d + SEP; if (car.psi < 0) car.psi *= 0.3; }
      if (sgn < 0 && d > o.d - SEP) { car.jumpD = (car.jumpD || 0) + o.d - SEP - d; d = o.d - SEP; if (car.psi > 0) car.psi *= 0.3; }
    }

    // barrera (en la recta de meta, el muro del pit)
    const side = d >= 0 ? 1 : -1, B = T.wallIn(car.s, side) - 1.1;
    if (Math.abs(d) > B) { d = side * B; car.d = d; this.hitWall(car, side); d = car.d; }
    car.d = d;
    car.psi = Math.max(-1.2, Math.min(1.2, car.psi));
    car.dev = d - T.lerp(car.line, car.s);
    car.devV = (d - prevD) / DT;
    car.yaw = car.psi;
    const ad = Math.abs(d), hwS = T.hwAt(car.s);
    car.off = ad > hwS + 0.3 ? car.off + DT : Math.max(0, car.off - DT * 2);
    if (ad > hwS + 1.05 && car.lapClean && !car.mistake) {
      car.lapClean = false;
      if (car.lapKind === 'push') this.emit({ type: 'limits', car, corner: this.cornerAt(car.s) });
    } else if (ad > hwS + 1.05) car.lapClean = false;
    // se sale de la pista del todo (las cuatro ruedas en la escapatoria)
    if (!car.excursion && ad > hwS + 2.2 && !car.retired) {
      car.excursion = true; this.flagMistake(car, 'off');
    }
    else if (car.excursion && ad < hwS) car.excursion = false;
  }

  // Contra la barrera fuera de un trompo: roce (rebota y pierde velocidad), golpe (trompo y daños) o accidente
  hitWall(car, side) {
    // (el tecpro amortigua: el mismo golpe hace menos daño que contra el hormigón)
    const T = this.T, soft = T.soft(car.s, side) && T.wall(car.s, side) === T.barrier(car.s, side);
    const vn = (car.v * Math.abs(Math.sin(car.psi)) + 0.4) * (soft ? 0.8 : 1);
    if (vn > 3) { this.emit({ type: 'contact', car, wall: true, sev: vn }); this.barrierHit(car, side, vn); }
    if (vn > 22 || (vn > 15 && this.rng() < 0.35)) { this.damage(car, 'susp', 1); this.damage(car, 'fw', 0.8); car.v = 0; car.mistake = null; this.retire(car, 'accidente'); return; }
    if (vn > 6) { this.damage(car, 'susp', vn > 10 ? 0.35 : 0.15); if (Math.abs(car.psi) > 0.25) this.damage(car, 'fw', vn * 0.04); }
    car.v *= 1 - Math.min(0.35, vn * 0.025);
    car.psi = -side * Math.abs(car.psi) * 0.25;
    if (vn > 10 && this.rng() < 0.6) { car.beta = -side * 0.5; this.startSpin(car, 0, 2); }
  }

  // Error que el piloto nota (se abre, se sale): aprende a apretar menos en esa curva
  flagMistake(car, type) {
    const zi = this.T.zoneOf[this.T.idx(car.s)];
    if (zi >= 0) { const d = (type === 'wide' ? 0.35 : 1) * (0.003 + 0.004 * car.drv.learn); car.kb.commit[zi] -= d; this.otherKB(car).commit[zi] -= d * 0.2; }
    if (type !== 'wide') { car.lapClean = false; car.zoneMist = true; }
    car.brain.mistakes++; this.lstat(car).mist++;
    if (!car.mistake) car.mistake = { type, t: 0, dur: type === 'off' ? 2.5 : 1.2, slow: type === 'off' ? 0.85 : 1 };
    this.emit({ type: 'mistake', car, kind: type, crash: false, corner: this.cornerAt(car.s) });
  }

  // Trompo: la trasera se ha ido del todo. k0: curvatura que llevaba; w0: velocidad de giro inicial
  startSpin(car, k0, w0) {
    if (car.mistake?.type === 'spin' || car.retired) return;
    const hi = car.v > 50, dir = Math.sign(car.beta) || 1;
    car.mistake = {
      type: 'spin', t: 0, slow: 1, out: -Math.sign(k0 || car.beta || 1), dir,
      psi: car.psi, k0: k0 || 0, v0: car.v, rot: car.beta, w: Math.min(3, Math.abs(w0 || 0)),
      wMax: (hi ? 2.1 : 2.6) * (0.8 + this.rng() * 0.4), phase: 'slide', stopT: 0,
    };
    car.lapClean = false; car.zoneMist = true; car.brain.mistakes++; this.lstat(car).mist++;
    const zi = this.T.zoneOf[this.T.idx(car.s)];
    if (zi >= 0) { const d = 0.003 + 0.004 * car.drv.learn; car.kb.commit[zi] -= d; this.otherKB(car).commit[zi] -= d * 0.2; }
    this.emit({ type: 'mistake', car, kind: 'spin', crash: false, corner: this.cornerAt(car.s) });
  }

  updateMistake(car) {
    const m = car.mistake; m.t += DT;
    if (m.t > m.dur) car.mistake = null;
  }

  // Trompo: movimiento libre (sin seguir la trazada). La velocidad conserva su dirección en el mundo
  // mientras la pista gira bajo el coche; frena según la superficie; si llega a la barrera, impacto.
  spinStep(car) {
    const T = this.T, m = car.mistake; m.t += DT;
    car.dPrev = car.d;
    const side = Math.sign(car.d) || m.out;
    const offT = Math.abs(car.d) > T.hwAt(car.s) + 0.3;
    const surf = offT ? T.surface(car.s, side) : -1;           // -1 pista, 0 hierba, 1 grava, 2 asfalto pintado
    if (surf === 1 && car.v > 4) { car.gravelT = this.t; car.gravelSide = side; }
    const v = car.v;
    if (m.phase === 'slide') {
      const dec = surf === 1 ? 19 : surf === 0 ? 6 : surf === 2 ? 10 : 11 + Math.min(6, v * 0.08); // de lado frena mucho; la grava, más; la hierba patina
      car.v = Math.max(0, v - dec * DT);
      const kc = T.k[T.idx(car.s)], fac = Math.max(0.3, 1 - kc * car.d);
      const grip = Math.max(0, 1 - m.t / 1.0) * 0.65;         // al principio aún gira algo con la curva
      const ds = v * Math.cos(m.psi) * DT / fac;
      m.psi += (m.k0 * grip * v * DT) - kc * ds;
      m.psi = Math.max(-1.45, Math.min(1.45, m.psi));
      car.s = T.wrap(car.s + ds); car.dist += ds; car.vs = ds / DT;
      car.d += v * Math.sin(m.psi) * DT;
      // giro sobre sí mismo: arranca progresivo y se apaga al perder velocidad (en grava, antes)
      const wT = m.wMax * Math.min(1, m.t / 0.6) * (0.25 + 0.75 * Math.min(1, v / Math.max(10, m.v0))) * (surf === 1 ? 0.6 : 1);
      m.w += (wT - m.w) * Math.min(1, DT * 4);
      if (v < 6) m.w *= 1 - DT * 2.5;
      m.rot += m.dir * m.w * DT;
      // barrera
      const B = T.wallIn(car.s, side) - 1.1;
      if (Math.abs(car.d) > B) {
        car.d = side * B;
        const vn = v * (Math.abs(Math.sin(m.psi)) + 0.1);    // velocidad de impacto contra la barrera
        if (vn > 3) { this.emit({ type: 'contact', car, wall: true, sev: vn }); this.barrierHit(car, side, vn); }
        // de lado o de culo contra el muro: trasero y suspensión; de frente, el alerón delantero
        const tail = Math.cos(m.rot) < 0;
        if (vn > 24 || (vn > 17 && this.rng() < 0.3)) { this.damage(car, 'susp', 1); this.damage(car, tail ? 'rw' : 'fw', 1); car.v = 0; m.phase = 'stop'; this.retire(car, 'accidente'); car.mistake = null; return; }
        if (vn > 7) { this.damage(car, 'susp', 0.25); this.damage(car, tail ? 'rw' : 'fw', vn * 0.05); }
        car.v *= 0.35; m.psi *= -0.3; m.w *= 0.5;
      }
      if (car.v < 1.2) { car.v = 0; m.phase = 'stop'; m.stopT = m.t; }
    } else {
      car.vs = 0;
      // parado: en la grava puede quedarse atascado; si no, gira el coche y vuelve
      // (solo si se para metido en la grava, y no tantos: con un 30 % de los trompos que acababan en grava se quedaban
      // muchos más que en la F1 de verdad)
      if (m.stuck == null) m.stuck = surf === 1 && Math.abs(car.d) > T.hwAt(car.s) + 5 && this.rng() < 0.12;
      if (m.stuck && m.t - m.stopT > 2) { this.retire(car, 'atascado en la grava'); car.mistake = null; return; }
      const k = Math.min(1, DT * 1.6);
      const goal = Math.round(m.rot / (2 * Math.PI)) * 2 * Math.PI;
      m.rot += (goal - m.rot) * k; m.psi += (0 - m.psi) * k;
      if (m.t - m.stopT > 2.2) { car.mistake = null; car.slide = 0; car.yaw = 0; car.psi = 0; car.beta = 0; car.devTarget = 0; car.dev = car.d - T.lerp(car.line, car.s); car.devV = 0; car.vs = null; return; }
    }
    car.slide = m.rot; car.yaw = m.psi;
    car.throttle = 0; car.brake = 1; car.a = (car.v - v) / DT; car.drs = false;
    car.gear = car.v < 0.5 ? 0 : Math.max(1, car.gear); car.rpm = Math.max(4500, car.rpm - 6000 * DT);
    car.off = offT ? car.off + DT : 0; car.lapClean = false;
    car.tyre.wear += car.v * DT / T.L * 0.02;
  }

  // grava en la pista: parche que se va limpiando con el tiempo y con cada coche que pasa por encima
  dropGravel(car) {
    const g = { s: car.s, d: car.gravelSide * (this.T.hwAt(car.s) - 2), len: 25 + car.v * 0.8, w: 3.5, amt: 1, t: this.t };
    this.gravel.push(g); if (this.gravel.length > 30) this.gravel.shift();
    this.emit({ type: 'gravel', car, ...g });
  }
  gravelGrip(car) {
    let mu = 1;
    for (let k = this.gravel.length - 1; k >= 0; k--) {
      const g = this.gravel[k];
      const amt = g.amt - (this.t - g.t) / 300;
      if (amt <= 0) { this.gravel.splice(k, 1); continue; }
      const rel = this.T.rel(g.s, car.s);
      if (rel > -2 && rel < g.len && Math.abs(car.d - g.d) < g.w) { mu = Math.min(mu, 1 - 0.14 * amt); g.amt -= DT * 0.03; }
    }
    return mu;
  }

  // reglaje (mánager). Alerón: -1 poca carga (más punta) … +1 mucha carga (más paso por curva).
  // Suspensión: -1 blanda (más agarre mecánico en lentas, cuida la goma) … +1 dura (plataforma estable: más carga en rápidas, gasta más)
  aeroK(car) { return car.team.aero * (1 + 0.07 * (car.trim || 0)) * (1 + 0.05 * (car.susp || 0)); }
  dragK(car) { return car.team.drag * (1 + 0.14 * (car.trim || 0)); }
  gripK(car) { return car.team.grip * (1 - 0.01 * (car.susp || 0)); }
  paceG(car) { return car.mgr ? MGR.pace[car.mgr.pace].g : 1; }
  // modo motor del mánager (sin batería, el ataque no da nada)
  ersK(car) { const M = car.mgr; if (!M || car.inPit) return 1; const e = MGR.ers[M.ers]; return e.pw > 1 && car.ers <= 0 ? 1 : e.pw; }
}
