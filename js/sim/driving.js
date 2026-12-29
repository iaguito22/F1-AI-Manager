// Conducción: del plan del piloto a las cuatro ruedas, límites de pista y errores.
//  plan (vprof, trazada) → intención (velocidad y giro que pide) → pedales y volante → fuerzas de cada rueda → movimiento
// El piloto trabaja con lo que cree que agarra; el coche, con lo que hay. De la diferencia salen el subviraje,
// las cruzadas, los bloqueos y los trompos: ninguno se sortea.
import { HALF_W, CAR_HALF, between } from '../track.js';
import { COMPOUNDS } from '../teams.js';
import { buildLine, lineGeometry } from '../brain.js';
import { reach } from './crash.js';
import { DT, G, MU, AERO, AEROP, MASS, CD, ROLL, POWER, LEN, SEP, MGR, ellipse, vCorner, gearPower, wetGrip, WEAR_LAPS } from './const.js';
import { roadData, rollWheels } from '../physics/wheels.js';
import { stepCar, newEnv, DRIVE, RAILS, SPIN, COAST } from '../physics/chassis.js';
import { updateTyres } from '../physics/tyres.js';
import { A, B } from '../physics/wheels.js';
import { LANES, laneOf, laneGrip, layRubber, cellAt, SAND } from '../physics/trackstate.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// Alerón abierto en carrera: ~15 km/h más de punta que el de delante. Con 0.8 eran ~30 y el pase en la recta larga salía solo
const DRS_RACE = 0.88;
const WHEELBASE = A + B;
const E = newEnv();   // lo que el chasis necesita saber en cada paso
const ENV = { air: 24, road: 34, water: [0, 0], lane: [1, 1], dirt: [0, 0] };
// Atajos exactos para consultas calientes sobre la pista (sin tocar track.js)
const fastWrap = (s, L) => (s >= 0 ? (s < L ? s : s < L + L ? s - L : s % L) : (s >= -L ? s + L : ((s % L) + L) % L));
const fastIdx = (s, L, ds, N) => { const w = fastWrap(s, L); const i = Math.floor(w / ds); return i >= N ? 0 : i; };
const fastAhead = (a, b, L) => { let d = b - a; if (d < 0) d += L; if (d >= L) d -= L; return d; };
const fastLerp = (arr, s, L, ds, N) => {
  const u = fastWrap(s, L) / ds; const f0 = Math.floor(u); const i = f0 >= N ? 0 : f0; const f = u - f0;
  const i2 = i + 1; return arr[i] * (1 - f) + arr[i2 === N ? 0 : i2] * f;
};

// metros por detrás de otro desde los que, en recta, ya cuenta como que va a su lado (cuanto más rápido llega, antes)
const besideReach = (closing) => LEN + 2.5 + 0.8 * Math.max(0, closing);

export class Driving {
  commitAt(car, z) { return z < 0 ? 1 : this.commit0(car, z) * (1 - 0.35 * car.wary[z]); }
  commit0(car, z) {
    if (car.cand && car.cand.z === z) return car.cand.commit;
    if (car.candNext && car.candNext.z === z) return car.candNext.commit;
    return car.kb.commit[z];
  }
  // fracción del agarre que se atreve a usar frenando / abriendo gas en la zona z (aprendidas, como el compromiso)
  // (en carrera guarda margen: es largo, va cargado y un bloqueo cuesta goma; peleando apura más)
  brkAt(car, z) { return this.margin(car, 0.055) * (z < 0 ? 1 : 1 - car.wary[z]) * this.brk0(car, z); }
  gasAt(car, z) { return this.margin(car, 0.03) * this.gas0(car, z); }
  margin(car, k) { return this.session?.id === 'RACE' ? 1 - k * (1.5 - 0.7 * car.drv.agg) : 1; }
  brk0(car, z) { return z < 0 ? 0.68 : car.cand && car.cand.z === z ? car.cand.brk : car.candNext && car.candNext.z === z ? car.candNext.brk : car.kb.brk[z]; }
  gas0(car, z) { return z < 0 ? 0.52 : car.cand && car.cand.z === z ? car.cand.gas : car.candNext && car.candNext.z === z ? car.candNext.gas : car.kb.gas[z]; }

  // Lo que el piloto cree que agarra el coche ahora: lo que ha notado en su goma, no la medida exacta
  plannedMu(car) {
    return MU * (this.session?.id === 'RACE' ? 0.988 : 1) * this.gripK(car) * this.paceG(car) * (1 + 0.018 * (car.drv.pace - 0.88)) * this.tyreGrip(car, true) * this.evoFactor() * this.wxCare(car);
  }
  wxCare(car) {
    const W = this.wx; if (!W || (W.rain < 0.02 && W.wet < 0.02)) return 1;
    if (COMPOUNDS[car.tyre.c].wet) return 1;
    const unc = Math.max(Math.min(1, W.rain * 2.5) * (1 - Math.min(1, (car.wetEst || 0) * 2.5)), Math.min(1, (W.wet - W.line) * 2.5) * 0.6);
    // con lisos y la pista ya mojada sabe que hay charcos: deja margen (hasta un ~8 %)
    const pud = Math.min(1, Math.max(0, (car.wetEst || 0) - 0.08) * 3.5);
    return (1 - 0.017 * unc * (1.2 - 0.6 * car.drv.agg)) * (1 - 0.08 * pud * (1.15 - 0.4 * car.drv.agg));
  }
  evoFactor() { return this.track.lineGrip; }
  // agarre de su goma: known = el que cree (con el retraso de su tacto y el agua que calcula); si no, el que tiene
  tyreGrip(car, known) {
    return known ? car.gripEst * wetGrip(car.tyre.c, car.wetEst ?? 0) : car.gripReal * wetGrip(car.tyre.c, this.wetAt(car));
  }
  // (los daños se notan, pero no arruinan la carrera: un alerón roto cuesta unas décimas por vuelta)
  aeroK(car) { return (1 - 0.05 * car.parts.fw - 0.04 * car.parts.rw) * car.team.aero * (1 + 0.07 * (car.trim || 0)) * (1 + 0.05 * (car.susp || 0)); }
  // carga por kilo de coche: la que hacen las alas es la misma con el depósito lleno, y mueve más peso
  aeroM(car) { return this.aeroK(car) * MASS / (MASS + car.fuel); }
  dragK(car) { return car.team.drag * (1 + (car.trim < 0 ? 0.093 : 0.062) * (car.trim || 0)); }
  gripK(car) { return (1 - 0.03 * car.parts.susp) * car.team.grip * (1 - 0.01 * (car.susp || 0)); }
  paceG(car) { return car.mgr ? MGR.pace[car.mgr.pace].g : 1; }
  rebuildLine(car) {
    car.work = Float64Array.from(car.kb.nodes); car.cand = null; car.candNext = null; car.alt = null;
    buildLine(this.T, { nodes: car.work }, car.line);
    lineGeometry(this.T, car.line, car.kl, car.len);
    this.rebuildProfile(car);
  }

  // Perfil de velocidad planificado (límite en curva + frenada hacia atrás), con el peralte, las rasantes y los cambios
  // de rasante que ya se sabe. zone: recálculo local.
  rebuildProfile(car, zone = null) {
    const T = this.T, N = T.N, v = car.vprof, kl = car.kl, len = car.len, R = roadData(T), bank = T.bank, crest = R.crest, grade = R.grade;
    const mu0 = this.plannedMu(car), kb = car.kb, zoneOf = T.zoneOf;
    car.muPlan = mu0;
    const aero = AEROP * this.aeroM(car), mass = MASS + car.fuel, drag = CD * this.dragK(car) / mass;
    const cz = car.cand ? car.cand.z : -9, nz = car.candNext ? car.candNext.z : -9;
    const wat = this.wx?.wet > 0.02 ? this.waterPlan(car) : null, g = this.track, sand = g.sand && this.wind ? this.sandPlan(car) : null;
    let i0 = 0, cnt = N, passes = 2;
    if (zone) { i0 = T.idx(zone.a - 700); cnt = Math.min(N, Math.round(zone.len + 760)); passes = 1; }
    const MUA = this.pMu || (this.pMu = new Float64Array(N)), BR = this.pBr || (this.pBr = new Float64Array(N));
    let lz = -2, com = 1, br = 0.68;
    const BKD = T.banked, line = car.line;   // peraltadas de verdad: la pendiente y la rasante que hay por donde pasa su trazada
    for (let q = 0; q < cnt; q++) {
      const i = i0 + q < N ? i0 + q : i0 + q - N, z = zoneOf[i];
      if (z !== lz) { lz = z; com = z < 0 ? 1 : this.commitAt(car, z); br = this.brkAt(car, z); }
      let mu = mu0 * com; if (wat) mu *= wat[Math.min(g.n - 1, (i * T.ds / g.step) | 0)];
      if (sand) mu *= sand[Math.min(g.n - 1, (i * T.ds / g.step) | 0)];
      MUA[i] = mu; BR[i] = br;
      const bkd = BKD && BKD[i], b = bkd ? T.slope(i, line[i]) : bank[i], cr = bkd ? crest[i] + R.crestAt(i, line[i]) : crest[i];
      const k = kl[i], kk = k < 0 ? -k : k, den = kk - mu * (aero + cr + k * b);   // (el peralte apoya el coche)
      if (den <= 1e-6) v[i] = 110;
      else { const u = (mu * G + (k < 0 ? -G : G) * b) / den; v[i] = u > 12100 ? 110 : Math.sqrt(u); }
    }
    for (let pass = 0; pass < passes; pass++) {
      for (let q = cnt - 1; q >= 0; q--) {
        const i = i0 + q < N ? i0 + q : i0 + q - N, n = i + 1 < N ? i + 1 : 0, vn = v[n], v2 = vn * vn;
        let cap = MUA[i] * (G + (aero + crest[i]) * v2), side = v2 * Math.abs(kl[i]);
        if (BKD && BKD[i]) { const b = T.slope(i, line[i]); cap += MUA[i] * v2 * kl[i] * b; side = Math.abs(v2 * kl[i] - G * b); }
        const r = side / cap, el = r >= 0.993 ? 0.12 : Math.max(0.12, Math.sqrt(1 - r * r));
        const lim = Math.sqrt(v2 + 2 * (BR[i] * cap * el + drag * v2 + G * grade[i]) * len[i]);
        if (lim < v[i]) v[i] = lim;
      }
    }
  }

  // ---------------------------------------------------------------- un paso de un coche
  physics(car) {
    const T = this.T, L = T.L, dsT = T.ds, N = T.N, ss = this.session, race = ss.id === 'RACE';
    if (car.retired) return this.rollOut(car);
    if (car.mistake && car.mistake.type === 'spin') return this.spinTiming(car);
    const i = fastIdx(car.s, L, dsT, N), z = T.zoneOf[i], pit = car.inPit;
    const road = this._road || (this._road = roadData(T));
    const v = Math.max(0.1, car.v), v2 = v * v, dev = car.dev, wx = this.wx;
    const I = car.I || (car.I = { target: 0, mult: 1, k: 0, kFF: 0, kFb: 0 });
    const launching = !race && this.isQualiLaunch(car);
    const coolPower = car.lapKind === 'cool' && !launching ? 0.8 : 1;
    this.speedTarget(car, i, z, launching);
    let { target, mult } = I;

    // --- aire: rebufo (menos resistencia) y aire sucio (menos carga, sobre todo delante)
    let wake = 0, tow = 1;
    for (const { o, rel } of car.nb) {
      if (o.inPit || rel <= 0 || rel > 95) continue;
      const lat = Math.abs(o.d - car.d);
      if (rel < 60 && lat < 3) wake = Math.max(wake, 0.12 * (1 - rel / 60) * (1 - lat / 3));
      // (no detrás del que le acaba de pasar: con rebufo y DRS se lo devolvía en la recta siguiente)
      if (lat < 2.4 && !(o === car.passedBy && this.t - car.passedT < 10)) tow = Math.min(tow, 1 - 0.25 * Math.pow(1 - rel / 95, 1.15));
    }
    car.wake = wake;
    // rebufo con inercia: al salir de detrás para pasar no se pierde de golpe sino en ~1,5 s (el «tirachinas»)
    car.towK = Math.min(tow, (car.towK ?? 1) + DT * 0.13);
    const aero = AERO * this.aeroK(car), mass = MASS + car.fuel;
    // el piloto sabe que con aire sucio agarra menos y que se va antes el morro (pierde 1,4 veces lo que el coche entero)
    let dk = 1;
    if (wake > 0) { const am = aero * MASS / mass, f = am * v2 / (G + am * v2); dk = Math.sqrt(1 - f * wake * (1.05 + 0.25 * car.drv.craft)); target *= dk; mult *= dk; }
    let save = 1; // en carrera, cuidando gomas: algo menos de ritmo y de agarre usado
    const pace = car.mgr && !pit ? car.mgr.pace : null;
    if (pace && pace !== 'normal') { save = MGR.pace[pace].k; target *= save; mult *= save; }
    else if (race && car.mode === 'free' && this.raceLaps - car.lap > 2) { save = 0.994 + 0.004 * (1 - car.drv.tyre); target *= save; mult *= save; }
    // cuánto aprieta en esta curva (varía de una vuelta a otra)
    const exec = z >= 0 && z === car.zoneIn ? car.exec || 1 : 1;
    if (exec !== 1) target *= Math.sqrt(exec);

    // El aire sucio modifica la velocidad de paso por curva, no la del rival.
    target = Math.min(target, I.trafficLimit);

    // --- agarre: el del coche entero (mu) y el que cree el piloto (muP)
    const C = COMPOUNDS[car.tyre.c], g = this.track;
    const mu = (1 + (car.exitBoost || 0)) * MU * this.gripK(car) * this.paceG(car) * (1 + 0.018 * (car.drv.pace - 0.88)) * C.grip * (z >= 0 ? this.zoneTrue[z] : 1) * car.wobble;
    const off = pit ? 1 : this.offLineK(car);
    let muP = car.muPlan;
    if (wx.wet > 0.02 && !pit) muP *= this.waterPlan(car)[cellAt(T, g, car.s)];
    // viento: la racha cambia la carga de este paso (E) y el piloto, que la nota, levanta un poco
    const gusty = g.sand !== null && !pit;
    if (gusty) { E.aero = aero; E.drag = 1; muP *= this.sandPlan(car)[cellAt(T, g, car.s)] * this.gustOn(car, E, v); }
    let down = G + (AEROP * this.aeroM(car) * (car.drs ? 0.8 : 1) + (pit ? 0 : road.crest[i])) * v2;
    // peralte de verdad: lo que ya le hace girar la pendiente (gb) no se lo pide a la goma, y la curva lo aprieta contra el suelo
    let gb = 0, cosB = 1;
    if (T.banked && T.banked[i] && !pit) {
      const b = T.slope(i, car.d); gb = G * b; cosB = 1 / Math.sqrt(1 + b * b);
      down += (road.crestAt(i, car.d) + Math.max(0, car.kl[i] * b)) * v2;
    }
    const capP = pit ? MU * 0.8 * down : muP * (z >= 0 ? this.commitAt(car, z) : 1) * exec * dk * dk * save * save * off * down;

    // --- volante: persigue un punto de su trazada (más su desvío)
    const kCmd = pit ? (I.kFb = 0, I.kFF = T.k[i]) : this.steerTo(car, i, v, capP);
    const kAbs = Math.abs(I.kLine);
    // si no le da para el giro que necesita, levanta y frena hasta la velocidad a la que sí
    if (kAbs > 1e-4 && !pit) { const vF = Math.sqrt((capP + (gb ? Math.max(0, gb * Math.sign(I.kLine)) : 0)) / kAbs) * 1.01; if (vF < target) target = vF; }
    // se le va el morro (o la trasera): lo nota y levanta hasta que vuelve a agarrar
    const exitRisk = race && z >= 0 && z === car.zoneIn && !pit && !car.finished && !car.mistake && this.flag === 'GREEN' ? car.rush || 0 : 0;
    const lateLift = exitRisk > 0.5 && car.rushTime > 0 && car.rushTime < 0.21 * exitRisk;
    if (car.tyreSlip > 0.12 && !pit && v > 12 && !lateLift && !car.puncture) target = Math.min(target, v * (1 - Math.min(0.05, 0.04 * car.tyreSlip)));
    let ayCmd = v2 * kCmd;
    // no pide más giro del que cree que hay. Si se está abriendo, gasta el margen que se guardaba para esa curva
    const latCap = I.wide > 0 && z >= 0 ? capP * (1 + I.wide * (1 / Math.min(1, this.commitAt(car, z)) - 1)) : capP;
    ayCmd -= gb;   // (de aquí al reparto, solo lo que tiene que hacer la goma)
    if (Math.abs(ayCmd) > latCap) ayCmd = Math.sign(ayCmd) * latCap;
    // si llega pasado de velocidad, sacrifica giro para poder frenar (cuanto más pasado, más prioridad al freno)
    const over = (v - target) / Math.max(10, target);
    if (over > 0.004 && !pit) {
      const bMin = Math.min(0.85, 0.15 + over * 9) * (1 - 1.2 * car.brakeLift) * (1 - 0.5 * I.wide), latMax = capP * Math.sqrt(1 - bMin * bMin);
      if (Math.abs(ayCmd) > latMax) ayCmd = Math.sign(ayCmd) * latMax;
    }
    const rl = Math.min(1, Math.abs(ayCmd) / capP);
    ayCmd = (ayCmd + gb) * cosB;

    // Al abrir gas aún con apoyo lateral puede sobreestimar la tracción.
    // Hasta que siente el patinaje, modula el pedal con el agarre que esperaba.
    let rush = 0;
    if (exitRisk && car.rushTime < 0.36 &&
        T.ahead(T.corners[z].apex, car.s) < T.ahead(T.corners[z].apex, T.zones[z].b)) {
      if (car.rushTime > 0 || (v < target && rl > 0.3 && v > 16)) car.rushTime += DT;
      if (car.rushTime > 0) rush = exitRisk * clamp((0.36 - car.rushTime) / 0.12, 0, 1);
    }
    car.reactionLag = rush;
    // --- pedales
    const drag = CD * this.dragK(car) * (car.drs ? (race ? DRS_RACE : 0.8) : 1) * car.towK, res = (drag * v2 + ROLL) / mass;
    const slope = pit ? 0 : G * (gb ? road.grade[i] + road.gradeAt(i, car.d) : road.grade[i]);
    let axT;
    if (v < target - 0.05) {
      const pw = car.team.power * 1000 * POWER * gearPower(v) * coolPower * this.ersK(car) / (mass * Math.max(v, 8));
      const launch = race && car.lap < 0 && this.t - this.raceStart < 4 ? car.launch : 1;
      const gas = pit ? 0.42 : this.gasAt(car, z) * (z >= 0 && z === car.zoneIn ? car.gasExec || 1 : 1);
      axT = Math.min(launch * gas * capP * ellipse(rl * (1 - rush)) * (1 + rush) * (1 - car.throttleLift * (1 - rush)), pw, (target - v) / DT + res + slope);
      if (I.followAccel < Infinity) axT = Math.min(axT, Math.max(0, I.followAccel + res + slope));
      // el pedal no es un interruptor: se pisa en rampa (más despacio saliendo de curva y en mojado; los finos, más suave)
      const want = Math.min(1, Math.max(0.08, axT / pw));
      const rate = 4 * rush + (1.8 + 2.4 * (1 - rl)) * (1 - 0.4 * Math.min(1, wx.wet * 3)) * (0.85 + 0.3 * car.drv.cons);
      const thr = Math.min(want, (car.throttle || 0) + rate * DT);
      if (thr < want) axT = Math.min(axT, thr * pw);
      car.throttle = thr; car.brake = 0;
    } else {
      const want = (v - target) / DT - res - slope;
      // en recta, por un pelo de velocidad de más se levanta el pie; el freno es para la curva o para
      // no comerse al de delante (tras la meta también: clavaban el freno en plena recta con los demás detrás)
      const coast = !pit && race && v > 25 && (v - target < 1.5 || car.finished && v < I.trafficLimit) && kAbs < 0.002 && car.vprof[i] > v + 1;
      const br = coast ? 0 : pit ? 0.7 : Math.max(this.brkAt(car, z), over > 0.05 ? 0.78 : 0) * (z >= 0 && z === car.zoneIn ? car.brkExec : 1);
      axT = -Math.max(0, Math.min(br * capP * ellipse(rl), want)) * (1 - car.brakeLift);
      car.throttle = want < 2 ? 0.2 : 0; car.brake = Math.min(1, -axT / 38);
    }

    // --- cuatro ruedas
    if (!pit) this.tyreEnv(car);
    const F = car.brain.feel, wm = Math.min(1, wx.wet * 3), feel = F ? F.d * (1 - wm) + F.w * wm : 0.5;
    E.mass = mass; E.mu = mu; E.wake = wake; E.roll = ROLL; E.ax = axT; E.ay = ayCmd; E.feel = feel;
    // (un 3 % más de lo que llega al suelo: al cambiar cae de vueltas y no siempre está en la potencia máxima)
    E.power = 1.03 * car.team.power * 1000 * POWER * gearPower(v) * coolPower * this.ersK(car);
    if (gusty) E.drag *= drag; else { E.aero = aero; E.drag = drag; }
    stepCar(T, car, i, E, pit ? RAILS : DRIVE, DT);
    if (gusty) { E.gf = E.gr = 1; E.side = 0; }
    this.tyreStep(car, race);

    // --- avance
    if (car.v < 0.05 && axT <= res) car.v = 0;
    car.a = car.ax;
    const ay = car.ay;
    car.alat = Math.abs(ay);
    if (this.slideWatch(car, F, wm)) return this.spinTiming(car);
    const kc = T.k[i], prevS = car.s, prevDist = car.dist, prevD = car.d;
    const sdot = car.v * Math.cos(car.psi) / Math.max(0.3, 1 - kc * car.d), ds = sdot * DT;
    car.s = T.wrap(car.s + ds); car.dist += ds; car.vs = sdot;   // avance real por la pista (para interpolar al dibujar)
    if (pit) {
      // en boxes va por raíles: las ruedas apuntan a la curva que de verdad hace
      const psi0 = car.psi; this.pitLateral(car);
      if (ds > 0.02) car.deltaSteer += (clamp(WHEELBASE * (kc / Math.max(0.3, 1 - kc * car.d) + (car.psi - psi0) / ds), -0.3, 0.3) - car.deltaSteer) * DT / 0.15;
    }
    else {
      // (en un peralte el giro de la pista y lo que se desplaza de lado se ven inclinados)
      car.psi += cosB === 1 ? car.turn - kc * sdot * DT : car.turn - kc * cosB * sdot * DT;
      car.d += cosB === 1 ? car.v * Math.sin(car.psi) * DT : car.v * Math.sin(car.psi) * cosB * DT;
      this.lateralLimits(car, prevD);
    }
    car.dPrev = prevD;

    // --- gasolina y batería
    this.ersStep(car, ds);
    if (race) car.fuel = Math.max(0, car.fuel - ds * 100 / (this.raceLaps * T.L) * 1.01);
    else car.fuel = Math.max(1, car.fuel - ds * 1.7 / T.L);

    this.drsStep(car, i, dev, mu * car.gripReal / C.grip, prevS, race);
    // --- telemetría para la cámara/HUD
    car.gear = car.v < 0.5 ? (car.state === 'grid' ? 1 : 0) : car.gearN;
    car.steer = car.deltaSteer * 2.2;
    car.slide = car.beta;
    if (car.mistake) this.updateMistake(car);
    // se abre en la curva sin querer (subviraje): el piloto lo nota y el cerebro también
    if (car.tyreSlip > 0.03 && car.zoneIn >= 0 && !car.zoneWide && Math.abs(car.laneErr || 0) > 2.3) { car.zoneWide = true; this.flagMistake(car, 'wide'); }
    this.timing(car, prevS, prevDist, i);
  }

  // velocidad a la que quiere ir ahora: su plan y todo lo que lo recorta (tráfico, banderas, boxes, fuera de trazada)
  speedTarget(car, i, z, launching = this.isQualiLaunch(car)) {
    const T = this.T, ss = this.session, race = ss.id === 'RACE', I = car.I;
    // punto de frenada: a veces se pasa o se queda corto unos metros
    const late = (z >= 0 && z === car.zoneIn ? car.brkLate || 0 : 0) + (car.lunge || 0);
    let target = car.vprof[T.idx(car.s - late + Math.max(2, car.v * DT * 3))];
    if (race && ss.phase === 'green' && this.t - this.raceStart < car.react) target = 0;
    if (car.lapKind === 'out' && !launching && !car.inPit) target *= 0.86;
    if (car.lapKind === 'in' || (car.lapKind === 'cool' && !launching)) target *= 0.8;
    if (car.finished) target *= 0.7;
    if (car.puncture && !car.inPit) target = Math.min(target * 0.7, 33);   // rueda pinchada: a rastras hasta el box
    if (!race && car.lapKind === 'out' && !launching) {
      // hacer hueco para la vuelta rápida
      for (const { o, rel } of car.nb) {
        if (o.inPit) continue;
        if (rel > 0 && rel < 200 && o.lapKind !== 'in') { target *= 0.9; break; }
      }
    }
    if (car.mode === 'yield' && car.yieldLift) target *= 0.93;
    if (this.flag !== 'GREEN') target = Math.min(target, this.neutralSpeed(car, i));
    else if (race && this.yellowAt(car.s)) target *= 0.955;   // amarilla: levanta un poco
    let mult = 1;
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
      // (el margen crece con el desvío: a un metro de su línea no hay que frenar antes)
      const mg = Math.min(1, (Math.abs(dev) - 0.6) / 1.6);
      const aero = AEROP * this.aeroM(car), mu = car.muPlan * (1 - 0.02 * mg) * this.offLineK(car), vv = car.v, zb = z >= 0 ? z : T.zoneNext[i];
      // frena como en su trazada (la carga crece con la velocidad), con un 8 % de margen: contaba con 26 m/s² donde da 45,
      // y salirse a adelantar costaba levantar 50 m antes que el de delante
      const bk = (1 - 0.08 * mg) * this.brkAt(car, zb), fa = bk * mu * aero + CD * this.dragK(car) / (MASS + car.fuel), f0 = bk * mu * G / fa;
      // (el desvío no se queda fijo: vuelve hacia el carril que ha elegido en unos 35 m)
      const dT = car.devTarget ?? dev, Pq = Math.max(10, Math.min(42, 8 + vv * 0.42)) * 1.3;
      for (let q = 0; q < 170; q += 6) {
        const j = T.idx(car.s + q), kl = car.kl[j], dq = dev + (dT - dev) * Math.min(1, q / Pq), zj = T.zoneOf[j];
        const vl = vCorner(kl / Math.max(0.3, 1 - kl * dq), mu * (zj >= 0 ? car.kb.commit[zj] * (1 - 0.35 * car.wary[zj]) : 1), aero, T.banked && T.banked[j] ? T.slope(j, car.line[j] + dq) * Math.sign(kl) : 0);
        const va = Math.sqrt((vl * vl + f0) * Math.exp(2 * fa * q) - f0);
        if (va < car.olCap) car.olCap = va;
      }
    }
    if (Math.abs(dev) > 0.6 && !car.inPit && car.olCap < target) target = car.olCap;
    if (!car.inPit && car.edgeV < target) target = car.edgeV;
    if (car.inPit) target = this.pitTarget(car, target);

    // En recta, acercarse al rebufo se regula con el gas. El freno sigue disponible
    // si de verdad se agota el espacio o llega la frenada de la curva.
    I.followAccel = I.trafficLimit = Infinity;
    const straight = !car.inPit && this.flag === 'GREEN' && car.v > 25 &&
      (z < 0 || T.ahead(T.corners[z].sOut, car.s) < 120) && Math.abs(T.k[i]) < 0.0015;
    // Tras el limitador, enlaza a ritmo de relevo del SC y anticipa la fila de pista.
    const pitMerge = this.flag !== 'GREEN' && car.inPit && car.pitPhase === 'out' &&
      between(T, car.s, T.pit.limitB, T.pit.exitB);
    if (pitMerge) target = Math.min(target, 30);
    // En la primera vuelta la fila se comprime en las chicanes. Reservar otra décima
    // de reacción al seguir a alguien, sin frenar al que ya tiene carril para pasar.
    const peloton = T.meta.kerbLine && this.session.id === 'RACE' && car.lap < 1 && !car.inPit;
    // seguir al de delante sin comérselo
    for (const { o, rel } of car.nb) {
      // neutralizado: prohibido adelantar; llega a la cola con suavidad vaya por el carril que vaya
      if (this.flag !== 'GREEN' && rel > 0 && (!car.inPit || pitMerge) && !o.inPit && !o.retired && !o.mistake && o.v > 4) {
        // Deja tiempo para reaccionar a la frenada de la fila, sobre todo con agua.
        const room = rel - LEN - 5 - car.v * (0.18 + 0.35 * this.wx.wet);
        const cap = o.v + (room > 0 ? Math.min(room * 0.7, Math.sqrt(10 * room)) : room * 0.8);
        if (cap < target) target = Math.max(pitMerge ? 4 : 0, cap);
      }
      if (car.inPit !== o.inPit && !(o.inPit && Math.abs(o.d) < HALF_W + 1)) continue;
      if (rel <= 0 && o === car.giveWay && rel > -3 && !car.inPit) { const cap = o.v + Math.max((rel - LEN - 1.2) * 0.6, Math.abs(o.d - car.d) > SEP - 0.1 ? -3 : -Infinity); if (cap < target) target = Math.max(0, cap); }
      if (rel <= 0 || rel > 90) continue;
      const lat = Math.abs(o.d - car.d), latT = Math.abs(o.targetAbs - car.targetAbs);
      // En la escapatoria un retirado puede seguir encajonado sin llegar a aparcar.
      // Avanza al paso para poder girar. Los contactos mantienen la separación.
      if (o.retired && o.v < 1 && !car.inPit && rel < LEN + 2 && lat < SEP + 1.5 && Math.abs(car.d) > T.hw[i]) {
        target = Math.min(target, 3);
        continue;
      }
      // (en recta, a 2,05 m de lado ya cabe: el que se ha abierto no frena por el que lleva al costado)
      let sameLane = lat < (straight ? SEP - 0.1 : SEP + 0.1); const beside = straight && rel < 3.5 && lat > SEP - 0.25;
      let merging = latT < SEP && lat < SEP + 1.5 && rel < 25 && car.passOut !== o;
      if ((straight || !sameLane) && !car.inPit && this.flag === 'GREEN' && (sameLane || merging)) {
        // Un destino común a 50 m no implica que se estén cerrando ahora (tampoco en curva: con hueco de lado se pasa, no se frena).
        const side = Math.sign(o.d - car.d), his = -side * o.v * Math.sin(o.psi), lateral = side * car.v * Math.sin(car.psi) + his, closing = car.v - o.v;
        // Ya abierto y llegando a su altura, no frena para meterse detrás: steerTo le guarda el sitio con el
        // volante. Solo si es el otro quien se le echa encima
        if (!sameLane) merging = rel > besideReach(closing) ? lat - 0.35 * lateral < SEP + 0.1 : lat - 0.35 * his < SEP - 0.3;
        // Saliendo de detrás: si al llegar a su altura ya habrá hueco de lado, sigue
        else if (lateral < -0.5 && closing > 0 && lat - lateral * 0.8 * Math.min(0.8, (rel - LEN - 0.5) / closing) > SEP + 0.1) sameLane = merging = false;
      }
      if ((sameLane || merging) && !beside) {
        const gap = LEN + 1.0 + car.v * (peloton ? 0.15 : 0.05);
        const extra = o === car.target ? car.followGap || 0 : 0;
        if (straight || extra > 0) {
          // Preparar la salida de una curva es opcional: abre hueco levantando,
          // sin convertir de golpe el margen táctico en distancia de emergencia.
          const desired = o.v + (rel - gap) * 0.8;
          const follow = (desired - car.v) / 0.45;
          // El margen opcional por sí solo no pide más de 1,5 m/s² de deceleración.
          const ease = Math.max(-1.5, (desired - car.v - extra * 0.8) / 0.45);
          I.followAccel = Math.min(I.followAccel, follow, ease);
        }
        // En curva, igual con menos margen: mantener 11 m a 340 km/h obligaba a frenar 50 m antes y se contagiaba a toda la fila.
        // En recta el freno es el último recurso: solo si con el hueco que queda no basta con levantar (12 m/s² de
        // diferencia). Con la regla de curva pisaba a fondo una décima por llegar 4 m/s más rápido al rebufo.
        const room = rel - LEN - (straight ? 1.5 : 1.2 + (peloton ? car.v * 0.1 : 0));
        const cap = Math.max(0, o.v + (straight && room > 0 ? Math.sqrt(24 * room) : straight ? room * 1.4 : room > 0 ? Math.max((rel - gap) * 1.4, Math.min(2.2 * room, Math.sqrt(14 * room))) : room * 1.4));
        if (straight) I.trafficLimit = Math.min(I.trafficLimit, cap);
        else if (cap < target) target = cap;
      } else if (o === car.giveWay) {
        // le deja la curva: se descuelga lo justo para meterse detrás
        // (si aún van separados de lado, le basta con perder 3 m/s respecto al otro: clavar el freno arrastraba a toda la fila)
        const apart = lat > SEP - 0.1, cap = o.v + Math.max((rel - LEN - 1.2 - car.v * 0.03) * 0.9, apart ? -3 : -Infinity);
        // (en recta, antes de su frenada, le basta con levantar: ceder no es clavar el freno con el otro a 5 m de lado)
        if ((straight || apart) && car.vprof[i] > car.v + 1) I.followAccel = Math.min(I.followAccel, (cap - car.v) / 0.45);
        else if (cap < target) target = Math.max(0, cap);
      }
    }
    if (this.obst.length && !car.inPit) for (const o of this.obst) { const rel = T.rel(car.s, o.s); if (rel > 0 && rel < 130) target = Math.min(target, car.vprof[i] * 0.85); }
    if (car.state === 'grid') target = 0;
    I.target = target; I.mult = mult;
  }

  // curvatura que pide con el volante para volver a su carril. Deja en I la de su trazada aquí (kLine)
  steerTo(car, i, v, capP) {
    const T = this.T, L = T.L, dsT = T.ds, N = T.N, hw = T.hw, I = car.I, cs = car.s;
    const Ls = fastLerp(car.line, cs, L, dsT, N);
    const Pp = Math.max(10, Math.min(42, 8 + v * 0.42));
    const dLs = (fastLerp(car.line, cs + 1.5, L, dsT, N) - fastLerp(car.line, cs - 1.5, L, dsT, N)) / 3;
    const psiL = Math.atan(dLs / Math.max(0.3, 1 - T.k[i] * Ls));
    // Curvatura media del tramo que abarca con la vista (~0,35 s), adelantada lo que tarda el coche en girar. Abarca al
    // menos un nodo entero de la trazada (15 m): sus pliegues son de centímetros y calcarlos era serrar el volante.
    const s1 = cs + v * 0.09, e = car.d - Ls, pe = car.psi - psiL;
    const w2 = Math.max(7.5, Math.min(16, v * 0.175)) / dsT, u0 = fastWrap(s1, L) / dsT - w2, q0 = Math.floor(u0), nq = Math.round(2 * w2), f0 = u0 - q0;
    let klI = 0, q = ((q0 % N) + N) % N;
    for (let j = 0; j <= nq; j++) { klI += car.kl[q] * (j === 0 ? 1 - f0 : j === nq ? f0 : 1); if (++q === N) q = 0; }
    klI /= nq;
    let kFF = klI / Math.max(0.3, 1 - klI * e);
    if (T.meta.kerbLine && !car.inPit && v > 8 && Math.abs(e) > 0.6) kFF = this.edgeGuard(car, kFF, e, pe, v, capP);
    else car.edgeV = Infinity;
    I.kFF = kFF;
    // su punto (trazada + desvío), pero nunca fuera de la pista
    const hwS = hw[i];
    const s10 = cs + 10;
    const limL = Math.min(T.lineLim(cs, 1, 0.15), T.lineLim(s10, 1, 0.15));
    const limR = Math.min(T.lineLim(cs, -1, 0.15), T.lineLim(s10, -1, 0.15));
    let goal = Math.max(-limR, Math.min(limL, Ls + car.devTarget)), vHi = 1e9, vLo = -1e9;
    // los que lleva al lado: no se les echa encima (ve cuánto hueco queda y a qué velocidad se cierra)
    // (descuenta lo que se acercarán en los 0,18 s que tardan las manos y el coche en responder)
    const straight = this.session.id === 'RACE' && !car.inPit && v > 25 && Math.abs(T.k[i]) < 0.0015;
    for (const { o, rel } of car.nb) {
      if (rel > (straight && Math.abs(o.d - car.d) > SEP - 0.25 ? besideReach(v - o.v) : LEN + 2.5) || rel < -LEN - 1.5 || o.inPit || o.state === 'grid') continue;
      const left = o.d > car.d, vo = o.v * Math.sin(o.psi), g = Math.abs(o.d - car.d) - SEP - 0.12 - Math.max(0, (left ? 1 : -1) * (v * Math.sin(car.psi) - vo)) * 0.18, vc = g > 0 ? Math.sqrt(2 * 5 * g) : g * 3;
      if (left) { goal = Math.min(goal, o.d - SEP - 0.2); vHi = Math.min(vHi, vo + vc); } else { goal = Math.max(goal, o.d + SEP + 0.2); vLo = Math.max(vLo, vo - vc); }
    }
    // coche averiado al borde de la pista: se pasa por el otro lado
    if (this.obst.length && !car.inPit) for (const o of this.obst) {
      const rel = T.rel(car.s, o.s); if (rel < -LEN || rel > Math.max(45, v * 1.7)) continue;
      if (o.d > 0) { goal = Math.min(goal, o.d - SEP - 0.6); vHi = Math.min(vHi, Math.sqrt(10 * Math.max(0, o.d - car.d - SEP - 0.3))); } else { goal = Math.max(goal, o.d + SEP + 0.6); vLo = Math.max(vLo, -Math.sqrt(10 * Math.max(0, car.d - o.d - SEP - 0.3))); }
    }
    const err = Math.max(-limR, Math.min(limL, goal)) - car.d;
    car.laneErr = err;
    // corrección hacia su punto: nunca más de un tercio del agarre (cambiar de carril no es tirar el coche)
    // (salvo si va abierto y todavía hacia fuera en plena curva: ahí se cierra con decisión, que se acaba la pista)
    const wide = car.inPit || Math.abs(err) < 2 || err * kFF <= 0 || err * car.psi >= 0 ? 0 : Math.min(1, (Math.abs(err) - 2) / 3);
    I.wide = wide;
    const fbMax = (0.35 + 0.35 * wide) * capP / (v * v);
    // a poca velocidad no apunta más de unos grados fuera de su trazada (salvo para volver de la escapatoria)
    const hMax = Math.abs(car.d) > hwS + 0.5 ? Infinity : (0.05 + 0.007 * v) * Pp;
    const de = Math.max(-hMax, Math.min(hMax, err));
    // velocidad lateral hacia su carril: nunca más de la que puede frenar con esa corrección
    const vlat = v * Math.sin(pe), vAlong = v * Math.sin(psiL);
    let vWant = Math.sign(de) * Math.min(v * Math.abs(de) / Pp, Math.sqrt(2 * 0.45 * fbMax * v * v * Math.abs(de))), fb = fbMax;
    if (vHi < 1e8 || vLo > -1e8) { const w = Math.max(vLo, Math.min(vHi, vWant + vAlong)) - vAlong; if (w !== vWant) { fb *= 1.7; vWant = w; } }
    I.kLine = car.kl[i] / Math.max(0.3, 1 - car.kl[i] * e);
    // la corrección entra con las manos, no de golpe: ~0,1 s. Con un coche al lado reacciona ya
    I.kFb += (Math.max(-fb, Math.min(fb, 2 * (vWant - vlat) / (Pp * v))) - I.kFb) * (vHi < 1e8 || vLo > -1e8 ? 1 : Math.min(1, DT / 0.1));
    const giro = kFF + I.kFb;
    // La trazada cruza la calle en las chicanes. Limitar solo la corrección deja que
    // el giro de la propia trazada cierre el hueco. Limitar el giro total respecto al
    // eje de pista durante la respuesta del coche, salvo si toca esquivar el muro.
    if (T.meta.kerbLine && v > 8 && v < 55 && T.zoneOf[i] >= 0 && !Number.isFinite(car.edgeV) && (vHi < 1e8 || vLo > -1e8)) {
      const vl = v * Math.sin(car.psi), ref = T.k[i] / Math.max(0.3, 1 - T.k[i] * car.d);
      const hi = ref + (vHi - vl) / (v * v * 0.21), lo = ref + (vLo - vl) / (v * v * 0.21);
      // Si dos vecinos cierran a la vez, repartir el poco espacio disponible.
      return lo <= hi ? clamp(giro, lo, hi) : (hi + lo) / 2;
    }
    return giro;
  }

  // Fuera de su trazada no puede copiar el mismo giro: la línea cruza la calle de lado a lado, y calcarla 5 m más adentro
  // (o más afuera) acababa en el muro. Mira ~1,5 s por delante dónde saldría de la pista y corrige el giro lo justo.
  edgeGuard(car, k, e, pe, v, capP) {
    const T = this.T, L = T.L, tp = Math.tan(clamp(pe, -0.3, 0.3)); let left = 0, right = 0;
    for (let x = 6; x <= Math.max(18, v * 1.5); x += 4) {
      const s = car.s + x, y = fastLerp(car.line, s, L, T.ds, T.N) + e + tp * x, q = 2 / (x * x);
      left = Math.max(left, (y - T.lineLim(s, 1, 0.8)) * q); right = Math.max(right, (-y - T.lineLim(s, -1, 0.8)) * q);
    }
    car.edgeV = Infinity;
    if (!left && !right) return k;
    // abrir el giro siempre se puede; cerrarlo, solo hasta donde da el agarre
    const k2 = k + right - left, a = Math.abs(k), b = Math.abs(k2);
    // si desde aquí la curva pide más de lo que da la goma, hay que levantar: su velocidad es la de quien va por la buena
    if (b > a) car.edgeV = Math.sqrt(0.75 * capP / b);
    return b <= a ? k2 : Math.sign(k2) * Math.min(b, Math.max(a, 0.9 * capP / (v * v)));
  }

  // agarre que ve fuera de su trazada respecto a sobre ella (más agua, restos sueltos, asfalto verde); se queda algo corto
  offLineK(car) {
    if (Math.abs(car.dev) < 1.4) return 1;
    if ((car.offN = (car.offN || 0) - 1) > 0) return car.offK;
    car.offN = 6;
    const T = this.T, g = this.track, s = car.s + car.v * 0.15, L = car.line[T.idx(s)], c = car.tyre.c;
    const r = laneGrip(T, g, s, car.d, c) / laneGrip(T, g, s, L, c);
    return car.offK = clamp(1 + (r - 1) * (0.72 + 0.25 * car.drv.craft), 0.6, 1.06);
  }

  // contacto con el suelo: celda de pista bajo cada lado del coche. Al cambiar de celda, la engoma y la barre
  tyreEnv(car) {
    const T = this.T, g = this.track, c = cellAt(T, g, car.s);
    if (c !== car.cell) {
      car.cell = c;
      const a = laneOf(car.d + 0.8), b = laneOf(car.d - 0.8);
      car.la = a; car.lb = b;
      if (Math.abs(car.d) < T.hwAt(car.s) + 0.5 && car.v > 15) layRubber(g, c, a, b, 0.7 + 3 * Math.min(1, car.tyreSlip || 0), (this.wx.rain > 0.03 ? 0.004 : 0.011) * (this.zonas ? this.zonas.dry[c] : 1));
    } else if ((car.idx & 3) === 0) { car.la = laneOf(car.d + 0.8); car.lb = laneOf(car.d - 0.8); }
  }

  tyreStep(car, race) {
    car.tyT = (car.tyT ?? car.i * 0.004) + DT;
    if (car.tyT < 0.1) return;
    const g = this.track, T = this.T, wx = this.wx, off = Math.abs(car.d) > T.hwAt(car.s) + 1.6, k = cellAt(T, g, car.s) * LANES;
    ENV.air = wx.air; ENV.road = wx.road;
    for (let j = 0; j < 2; j++) {
      const q = k + (j ? car.lb : car.la) , w = car.inPit ? 0 : off ? wx.wet : g.wat[q] || 0;
      ENV.water[j] = w;
      ENV.lane[j] = car.inPit || off ? 0.985 : 0.975 + 0.027 * g.rub[q] - (w > 0.05 ? Math.min(0.06, w * 0.14) * g.rub[q] : 0);
      ENV.dirt[j] = car.inPit || off ? 0 : Math.max(g.marb[q], this.gravel.length ? this.gravelDirt(car) : 0);
      if (g.sand && !car.inPit && !off) { const x = g.sand[q]; ENV.lane[j] *= 1 - SAND.lane * x; if (x * SAND.dirt > ENV.dirt[j]) ENV.dirt[j] = x * SAND.dirt; }
    }
    const M = car.mgr, perLap = WEAR / (T.L / 55), wearK = perLap / WEAR_LAPS(this.raceLaps, race);
    const manage = (1.12 - car.drv.tyre * 0.3) * (M ? MGR.pace[M.pace].wear * (1 + 0.1 * (car.susp || 0)) : 1);
    updateTyres(car, ENV, car.tyT, wearK, manage, perLap / 12);
    // lo nota con retraso (los finos, antes): de ahí que se le vaya el coche cuando la goma cae de golpe o sale fría
    car.gripEst += (car.gripReal - car.gripEst) * Math.min(1, car.tyT / (1.2 + 5 * (1 - car.drv.tyre) + (car.gripReal < car.gripEst ? 1.2 : 0)));
    car.tyT = 0;
    if (car.muPlan && !car.inPit && (car.planT = (car.planT || 0) - 1) <= 0) {
      car.planT = 8;
      if (car.sandNew || Math.abs(this.plannedMu(car) - car.muPlan) > car.muPlan * 0.011) { car.sandNew = false; this.rebuildProfile(car); }
    }
  }

  // derrapes: los que caza enseñan tacto; el que se va del todo es un trompo. true = trompo
  slideWatch(car, F, wm) {
    const b = Math.abs(car.beta);
    if (car.inPit) return false;
    if (car.zoneIn >= 0) car.zoneSlide = (car.zoneSlide || 0) + (car.tyreSlip * 0.25 + Math.max(0, b - 0.09)) * DT;
    if (car.lock > 0.3 && !car.lockOn && !car.puncture) { car.lockOn = true; car.lockT0 = this.t; }
    else if (car.lockOn && car.lock < 0.05) { car.lockOn = false; car.lockSaid = false; }
    if (car.lockOn && !car.lockSaid && this.t - car.lockT0 > 0.14 && car.lock > 0.34) {
      car.lockSaid = true; car.zoneLock = true; this.lstat(car).locks++; this.emit({ type: 'lockup', car, corner: this.cornerAt(car.s), sev: car.lock });
    }
    if (b > 0.13 && car.v > 14) {
      car.slideOn = true;
      if (F) {
        const g = DT * 0.0025 * (0.5 + car.drv.learn), a = wm > 0.5 ? 'w' : 'd', o = a === 'w' ? 'd' : 'w';
        F[a] = Math.min(1, F[a] + g * (1 - F[a])); F[o] = Math.min(1, F[o] + g * 0.25 * (1 - F[o]));
      }
    } else if (car.slideOn && b < 0.06) {
      car.slideOn = false; this.lstat(car).catches++; this.learnNote(car, 'caza', car.zoneIn, 0);
      if (this.session.id === 'RACE' && !car.finished && car.v > 14) this.emit({ type: 'slideSave', car });
    }
    if (b > 0.55 && car.v > 6 && (b > 0.85 || car.beta * (car.yawRate - car.ay / Math.max(8, car.v)) > 0)) { car.slideOn = false; this.startSpin(car); return true; }
    if (b > 0.55) car.beta *= 1 - DT * 2;
    return false;
  }

  drsStep(car, i, dev, muNow, prevS, race) {
    const T = this.T, L = T.L, dsT = T.ds, N = T.N, kl0 = car.kl[i], kk = kl0 / Math.max(0.3, 1 - kl0 * dev);
    const dz = T.inDRS[car.idx = fastIdx(car.s, L, dsT, N)];
    const allowed = this.flag === 'GREEN' && (!race || (car.lap >= 2 && car.lap >= this.drsLap)) && !this.wx.noDRS && !(race && this.yellowAt(car.s));
    // el DRS se cierra antes de cualquier curva que sin el alerón no se pueda pasar a esta velocidad (mira ~1,3 s por delante)
    let safe = false;
    if (dz || car.drs) {
      const aero = AERO * this.aeroM(car) * 0.8, vLim = car.v * 1.06;
      const tilt = (j, k) => (T.banked && T.banked[j] ? T.slope(j, car.line[j] + dev) * Math.sign(k) : 0);
      safe = vCorner(kk, muNow, aero, tilt(car.idx, kk)) > vLim;
      const qMax = 40 + car.v * 1.3;
      for (let q = 15; safe && q < qMax; q += 15) { const j = fastIdx(car.s + q, L, dsT, N), k = car.kl[j]; if (vCorner(k, muNow, aero, tilt(j, k)) < vLim) safe = false; }
    }
    if (car.drs && (!allowed || car.inPit || !safe)) car.drs = false;
    else if (dz && car.drsOk && allowed && car.brake === 0 && !car.inPit && safe) car.drs = true;
    else if (car.drs && (car.brake > 0 || !dz)) { car.drs = false; if (!dz) car.drsOk = false; }
    if (fastAhead(prevS, car.s, L) < 50) {
      const drsList = T.drs;
      for (let q = 0; q < drsList.length; q++) {
        if (between(T, drsList[q].detect, prevS, car.s)) {
          if (!race) car.drsOk = true;
          else { const ah = this.carAheadOnTrack(car); car.drsOk = ah && this.trackGap(car, ah) < 1.0; }
        }
      }
    }
  }

  // abandonado: se aparta rodando y se queda en la escapatoria
  rollOut(car) {
    const T = this.T;
    if (car.lift && !car.inPit) return this.hoist(car);
    if (car.wreck) { if (!car.parked) this.wreckStep(car); return; }
    const side = car.parkSide || (car.parkSide = car.d >= 0 ? 1 : -1);
    const goal = side * Math.min(T.hwAt(car.s) + 9, T.wallIn(car.s, side) - 1.2), left = goal - car.d;
    // sin motor se deja rodar; si aún no ha llegado a la escapatoria, apura la inercia
    car.v = Math.max(0, car.v - (!car.inPit && car.v < 13 && Math.abs(left) > 1 ? 1.6 : 7) * DT);
    car.s = T.wrap(car.s + car.v * DT); car.dist += car.v * DT;
    car.vs = car.v; car.dPrev = car.d; car.slide = car.slide || 0; car.lock = 0; car.throttle = 0; car.brake = car.v > 0 ? 0.6 : 0;
    E.mass = MASS + car.fuel; E.aero = AERO; E.wake = 0; E.ay = 0; stepCar(T, car, T.idx(car.s), E, COAST, DT);
    car.deltaSteer *= 1 - Math.min(1, DT * 2); car.steer = car.deltaSteer * 2.2;   // suelta el volante
    if (car.inPit) { car.parked = true; return; }
    // se aparta girando, nunca de lado: lo que se desvía depende de lo que avanza
    const lim = Math.min(3, car.v * 0.2), want = car.v > 0.1 ? Math.max(-lim, Math.min(lim, left * 0.9)) / car.v : 0;
    car.psi += (want - car.psi) * Math.min(1, DT * 3); car.d += car.v * car.psi * DT; car.yaw = car.psi;
    car.dev = car.d - car.line[T.idx(car.s)];
    if (car.v < 0.05) { car.v = 0; car.parked = true; }
  }

  spinTiming(car) {
    const T = this.T, prevS = car.s, prevDist = car.dist, i0 = T.idx(car.s);
    this.spinStep(car); car.idx = T.idx(car.s);
    if (!car.retired) this.timing(car, prevS, prevDist, i0);
  }

  lateralLimits(car, prevD) {
    const T = this.T;
    let d = car.d;
    for (const { o, rel } of car.nb) {
      if (o.inPit || o.state === 'grid') continue;
      if (Math.abs(rel) > LEN + 0.6) continue;
      const sgn = Math.sign(prevD - o.d) || (car.i < o.i ? 1 : -1);
      // En un alcance por detrás, deja que collide resuelva el impacto longitudinal.
      // Separarlos de lado aquí hacía que se esquivaran hasta sin tiempo de girar.
      if (this.session.id === 'RACE' && this.flag === 'GREEN' && !car.finished && !o.finished && Math.abs(rel) > LEN * 0.8 &&
          Math.abs(d - o.d) < 1.7 && Math.sign(rel) * (car.v - o.v) > 4) continue;
      if ((sgn > 0 ? o.d + SEP - d : d - o.d + SEP) > 0) this.touch(car, o, rel, sgn);
      if (sgn > 0 && d < o.d + SEP) { car.jumpD = (car.jumpD || 0) + o.d + SEP - d; d = o.d + SEP; if (car.psi < 0) car.psi *= 0.3; }
      if (sgn < 0 && d > o.d - SEP) { car.jumpD = (car.jumpD || 0) + o.d - SEP - d; d = o.d - SEP; if (car.psi > 0) car.psi *= 0.3; }
    }

    // barrera (en la recta de meta, el muro del pit)
    const side = d >= 0 ? 1 : -1, B = T.wallIn(car.s, side) - Math.max(1.1, reach(car.psi + car.beta));   // (toca la esquina, no el centro)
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

  // ¿se acabó? En carrera, según lo fuerte que haya dado; en libres y clasificación solo con un golpe enorme (perdería el
  // resto del fin de semana de aprendizaje)
  wrecked(vn, max, from) {
    if (this.session.id !== 'RACE') return vn > max || (vn > max - 7 && this.rng() < 0.3);
    return vn > max - 4 || (vn > from && this.rng() < (vn - from) / 11);
  }
  hitWall(car, side) {
    // (el tecpro amortigua: el mismo golpe hace menos daño que contra el hormigón)
    const T = this.T, soft = T.soft(car.s, side) && T.wall(car.s, side) === T.barrier(car.s, side);
    const vn = (car.v * Math.abs(Math.sin(car.psi)) + 0.4) * (soft ? 0.8 : 1);
    if (vn > 3) { this.emit({ type: 'contact', car, wall: true, sev: vn }); this.barrierHit(car, side, vn); }
    if (this.wrecked(vn, 22, 9)) { this.retire(car, 'accidente'); return; }   // (lo que se rompe lo decide el golpe: sim/crash.js)
    if (vn > 6) { this.damage(car, 'susp', vn > 10 ? 0.35 : 0.15); if (Math.abs(car.psi) > 0.25) this.damage(car, 'fw', vn * 0.04); }
    if (vn > 7) { this.wallBounce(car, side); if (Math.abs(car.beta) > 0.3 || Math.abs(car.yawRate) > 1.6) this.startSpin(car); return; }
    car.v *= 1 - Math.min(0.35, vn * 0.025);
    car.psi = -side * Math.abs(car.psi) * 0.25;
  }

  flagMistake(car, type) {
    const zi = this.T.zoneOf[this.T.idx(car.s)];
    if (zi >= 0) this.humble(car, zi, type === 'wide' ? 0.35 : 1);
    if (type !== 'wide') { car.lapClean = false; car.zoneMist = true; }
    car.brain.mistakes++; this.lstat(car).mist++;
    if (!car.mistake) car.mistake = { type, t: 0, dur: type === 'off' ? 2.5 : 1.2, slow: type === 'off' ? 0.85 : 1 };
    this.emit({ type: 'mistake', car, kind: type, crash: false, corner: this.cornerAt(car.s) });
  }

  // Trompo: la trasera se ha ido del todo. El giro sigue con la velocidad que ya llevaba
  startSpin(car, w0 = 0) {
    if (car.mistake?.type === 'spin' || car.retired) return;
    car.slideOn = false;
    car.mistake = { type: 'spin', t: 0, slow: 1, out: -Math.sign(car.beta || 1), phase: 'slide', stopT: 0 };
    if (w0) car.yawRate = w0;
    car.lapClean = false; car.zoneMist = true; car.brain.mistakes++; this.lstat(car).mist++;
    const zi = this.T.zoneOf[this.T.idx(car.s)];
    if (zi >= 0) this.humble(car, zi, 1);
    this.emit({ type: 'mistake', car, kind: 'spin', crash: false, corner: this.cornerAt(car.s) });
  }

  updateMistake(car) {
    const m = car.mistake; m.t += DT;
    if (m.t > m.dur) car.mistake = null;
  }

  // Trompo: el coche desliza con las ruedas bloqueadas. Cada rueda frena en contra de su propia velocidad sobre el
  // suelo: de ahí salen la frenada, el giro que se apaga y hacia dónde acaba mirando. Si llega a la barrera, impacto.
  spinStep(car) {
    const T = this.T, m = car.mistake, i = T.idx(car.s); m.t += DT;
    car.dPrev = car.d;
    const side = Math.sign(car.d) || m.out, offT = Math.abs(car.d) > T.hwAt(car.s) + 0.3;
    const surf = offT ? T.surface(car.s, side) : -1;
    if (surf === 1 && car.v > 4) { car.gravelT = this.t; car.gravelSide = side; }
    const v = car.v, mass = MASS + car.fuel, C = COMPOUNDS[car.tyre.c];
    E.mass = mass; E.aero = AERO * this.aeroK(car); E.wake = 0; E.drag = CD; E.roll = ROLL; E.ax = E.ay = 0;
    if (m.phase === 'slide') {
      E.mu = MU * C.grip * wetGrip(car.tyre.c, Math.min(0.6, this.wetAt(car)));
      stepCar(T, car, i, E, SPIN, DT);
      const kc = T.k[i], ds = v * Math.cos(car.psi) * DT / Math.max(0.3, 1 - kc * car.d);
      car.psi = clamp(car.psi + (v > 2 ? car.turn : 0) - kc * ds, -1.45, 1.45);
      car.s = T.wrap(car.s + ds); car.dist += ds; car.vs = ds / DT;
      car.d += v * Math.sin(car.psi) * DT;
      const B = T.wallIn(car.s, side) - reach(car.psi + car.beta);
      if (Math.abs(car.d) > B) {
        car.d = side * B;
        const vn = v * (Math.abs(Math.sin(car.psi)) + 0.1);    // velocidad de impacto contra la barrera
        if (vn > 3) { this.emit({ type: 'contact', car, wall: true, sev: vn }); this.barrierHit(car, side, vn); }
        // de lado o de culo contra el muro: trasero y suspensión; de frente, el alerón delantero
        const tail = Math.cos(car.beta) < 0;
        if (this.wrecked(vn, 24, 10)) { this.retire(car, 'accidente'); car.mistake = null; return; }
        if (vn > 7) { this.damage(car, 'susp', 0.25); this.damage(car, tail ? 'rw' : 'fw', vn * 0.05); }
        this.wallBounce(car, side);
      }
      // ha dado la vuelta entera y queda mirando hacia donde va: suelta el freno y sigue
      const rot = Math.atan2(Math.sin(car.beta), Math.cos(car.beta));
      if (m.t > 0.5 && car.v > 14 && !offT && Math.abs(rot) < 0.3 && Math.abs(car.yawRate) < 1.1) {
        car.mistake = null; car.beta = rot; car.slide = rot; car.yaw = car.psi; car.devTarget = car.dev = car.d - T.lerp(car.line, car.s); car.targetAbs = car.d;
        rollWheels(car);
        this.learnNote(car, 'caza', car.zoneIn, 0); return;
      }
      if (car.v < 1.2) { car.v = 0; m.phase = 'stop'; m.stopT = m.t; m.rot = car.beta; }
    } else {
      car.vs = 0;
      // parado: en la grava puede quedarse atascado; si no, gira el coche y vuelve
      if (m.stuck == null) m.stuck = surf === 1 && Math.abs(car.d) > T.hwAt(car.s) + 5 && this.rng() < 0.12;
      if (m.stuck && m.t - m.stopT > 2) { this.retire(car, 'atascado en la grava'); car.mistake = null; return; }
      stepCar(T, car, i, E, COAST, DT);
      const k = Math.min(1, DT * 1.6), goal = Math.round(m.rot / (2 * Math.PI)) * 2 * Math.PI;
      m.rot += (goal - m.rot) * k; car.psi += (0 - car.psi) * k; car.beta = m.rot; car.yawRate = 0;
      for (const w of car.w) { w.lock = w.slip = w.slipL = w.slipA = w.omega = w.ang = 0; }
      car.deltaSteer *= 1 - k;
      if (m.t - m.stopT > 2.2) {
        car.mistake = null; car.slide = 0; car.yaw = 0; car.psi = 0; car.beta = 0; car.devTarget = 0; car.dev = car.d - T.lerp(car.line, car.s); car.devV = 0; car.vs = null; car.deltaSteer = 0; return;
      }
    }
    car.slide = car.beta; car.yaw = car.psi; car.steer = car.deltaSteer * 2.2; car.lock = m.phase === 'slide' ? Math.min(1, car.v / 8) : 0;
    car.throttle = 0; car.brake = 1; car.a = (car.v - v) / DT; car.drs = false;
    car.gear = car.v < 0.5 ? 0 : Math.max(1, car.gear);
    car.off = offT ? car.off + DT : 0; car.lapClean = false;
    this.tyreStep(car, this.session.id === 'RACE');
  }

  dropGravel(car) {
    const g = { s: car.s, d: car.gravelSide * (this.T.hwAt(car.s) - 2), len: 25 + car.v * 0.8, w: 3.5, amt: 1, t: this.t };
    this.gravel.push(g); if (this.gravel.length > 30) this.gravel.shift();
    this.emit({ type: 'gravel', car, ...g });
  }
  // restos de grava sobre la pista: ensucian la goma del que los pisa y se van limpiando
  gravelDirt(car) {
    let dirt = 0;
    for (let k = this.gravel.length - 1; k >= 0; k--) {
      const g = this.gravel[k], amt = g.amt - (this.t - g.t) / 300;
      if (amt <= 0) { this.gravel.splice(k, 1); continue; }
      const rel = this.T.rel(g.s, car.s);
      if (rel > -2 && rel < g.len && Math.abs(car.d - g.d) < g.w) { dirt = Math.max(dirt, 1.6 * amt); g.amt -= 0.0015; }
    }
    return Math.min(1, dirt);
  }

  // un error enseña: aprieta algo menos en esa curva (y un poco en la otra condición)
  humble(car, z, k) {
    // y a corto plazo le coge respeto a esa curva: frena antes unas vueltas y se le va pasando (zoneExit)
    car.wary[z] = Math.min(0.14, car.wary[z] + (k >= 1 ? 0.06 : 0.012));
    const d = k * (0.003 + 0.004 * car.drv.learn), o = this.otherKB(car);
    // según cómo se le fue: por frenar tarde, por abrir gas antes de tiempo o por pasar demasiado deprisa
    const what = car.lock > 0.2 || car.brake > 0.5 ? 'brk' : car.wheelspin > 0.2 && car.throttle > 0.3 ? 'gas' : 'commit', m = what === 'commit' ? 1 : 1.6;
    car.kb[what][z] -= d * m; o[what][z] -= d * m * 0.2;
  }
}

const WEAR = 2.75;   // desgaste medio por vuelta = MGR.WEAR_K (tools/wearlap.mjs)
