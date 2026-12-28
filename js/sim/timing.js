// Cronometraje, orden de carrera y distancias.
import { between } from '../track.js';
import { gauss, addDeg } from '../brain.js';
import { DT, CP_STEP, LEN, T0, live, isFP } from './const.js';

export const owesCompound = (car) => { const u = car.tyre.used; return u.size < 2 && !u.has('I') && !u.has('W'); };

export class Timing {
  // ---------------------------------------------------------------- cronometraje
  timing(car, prevS, prevDist, i) {
    const T = this.T, ss = this.session, race = ss.id === 'RACE';
    // Una sola lectura en la aproximación, sin repetir el sorteo de undercut.
    if (race && !car.inPit && !car.pitReq && !car.finished && !car.retired && ss.phase === 'green' &&
        car.lap < this.raceLaps - 1 && (this.wx.line > 0.01 || car.tyre.c === 'I' || car.tyre.c === 'W') &&
        between(T, T.wrap(T.pit.decide - 80), prevS, car.s) && T.ahead(prevS, car.s) < 50 && !this.mgrHand(car)) {
      const wx = this.wxTyre(car);
      if (wx) { car.wxC = wx; car.pitReq = true; }
    }
    this.checkPitEntry(car, prevS);
    // zonas de aprendizaje
    const z = T.zoneOf[car.idx];
    if (z !== car.zoneIn) {
      if (car.zoneIn >= 0) this.zoneExit(car, car.zoneIn);
      if (z >= 0 && T.ahead(T.zones[z].a, car.s) < 30) this.zoneEnter(car, z);
      else car.zoneIn = -1;
    }
    // la trazada de la próxima curva se decide antes de llegar (para poder cambiar el punto de entrada)
    const zn = T.zoneNext[car.idx];
    if (zn !== car.planned && T.ahead(car.s, T.zones[zn].a) < 250) { car.planned = zn; this.planZone(car, zn); }
    if (car.zoneIn >= 0) {
      for (const { o, rel } of car.nb) {
        if (o.inPit) continue;
        if (rel > -8 && rel < 70) { car.zoneClean = false; break; }
      }
      if (car.mode !== 'free' || car.inPit) car.zoneClean = false;
    }
    // sectores
    for (let k = 1; k < 3; k++) {
      if (between(T, T.sectors[k], prevS, car.s) && T.ahead(prevS, car.s) < 50 && car.sector === k - 1) {
        const st = this.t - car.sectorStart; car.curSectors[k - 1] = st; car.sectorStart = this.t; car.sector = k;
        this.sectorDone(car, k - 1, st);
      }
    }
    // checkpoints (carrera)
    if (race) {
      const c0 = Math.floor(prevDist / CP_STEP), c1 = Math.floor(car.dist / CP_STEP);
      for (let c = c0 + 1; c <= c1; c++) {
        const frac = (c * CP_STEP - prevDist) / Math.max(1e-6, car.dist - prevDist);
        if (c >= 0) car.cpt[c] = this.t - DT + DT * frac;
      }
    }
    // En carrera el muro también compara cada punto con la mejor vuelta personal.
    if ((race ? car.mgr && car.lapKind === 'race' : car.lapKind === 'push') && !car.inPit) {
      const k1 = Math.floor(car.s / CP_STEP);
      if (k1 !== car.cpK && car.s > prevS && T.ahead(prevS, car.s) < 30) {
        car.cpK = k1;
        const fraction = (car.s - k1 * CP_STEP) / (car.s - prevS);
        car.lapCP[k1] = this.t - car.lapStart - DT * Math.min(1, fraction);
        const ref = this.bestCP; car.delta = ref && ref[k1] != null && car.lapClean ? car.lapCP[k1] - ref[k1] : null;
        const own = car.bestCP; car.deltaOwn = own && own[k1] != null && (race || car.lapClean) ? car.lapCP[k1] - own[k1] : null;   // con su mejor vuelta
      }
    }
    // línea de meta
    if (prevS > T.L - 60 && car.s < 60) this.lineCross(car);
  }

  sectorDone(car, k, st) {
    if (car.lapKind !== 'push' && car.lapKind !== 'race') return;
    if (st < car.bestSec[k]) car.bestSec[k] = st;
    const all = this.sessionBestSec || (this.sessionBestSec = [Infinity, Infinity, Infinity]);
    let col = 'yellow';
    if (st <= car.bestSec[k]) col = 'green';
    if (st < all[k] && car.lapClean) { all[k] = st; col = 'purple'; }
    car.secCol = car.secCol || []; car.secCol[k] = col;
    this.emit({ type: 'sector', car, k, time: st, col });
  }

  lineCross(car) {
    const T = this.T, ss = this.session, race = ss.id === 'RACE';
    const lapT = this.t - car.lapStart;
    const k = 2;
    if (car.sector === 2) {
      const st = this.t - car.sectorStart; car.curSectors[2] = st; this.sectorDone(car, 2, st);
    }
    const wasKind = car.lapKind;
    const valid = (wasKind === 'push' || wasKind === 'race') && car.sector === 2 && !car.inPit;
    car.lapBad = wasKind === 'push' ? 'error' : null;   // (lo afina abajo si la vuelta es válida)
    car.lap++;
    car.tyre.age++;
    if (race) car.dist = car.lap * T.L + car.s;
    if (valid) {
      car.lastLap = lapT; car.laps.push(lapT);
      const clean = car.lapClean;
      if (lapT < car.best && (clean || race)) { car.best = lapT; if (!race || car.mgr) car.bestCP = car.lapCP.slice(); }
      if (clean) car.runGood = true;
      if (clean || race) {
        if (!this.fastest || lapT < this.fastest.t) {
          const had = !!this.fastest; this.fastest = { car, t: lapT, lap: car.lap };
          if (!race) this.bestCP = car.lapCP.slice();
          if (had || !race) this.emit({ type: 'fastest', car, time: lapT });
        }
      }
      // también en carrera (si no, el panel de aprendizaje salía vacío), salvo las dos primeras: la salida parada y el pelotón aún agrupado (8–15 s más lentas)
      const traffic = race && (car.trafT || 0) > lapT * 0.3;
      // (mánager en libres y clasificación: también es de tráfico si ha cedido el paso o ha ido pegado a otro: no sirve para comparar)
      const trafM = !race && ((car.yieldT || 0) > 0.6 || (car.trafT || 0) > lapT * 0.25);
      if (wasKind === 'push') car.lapBad = !clean ? 'error' : trafM ? 'tráfico' : null;
      // mánager: cada vuelta de su equipo, con goma, desgaste, gasolina y reglaje (pestaña de rendimiento)
      // (tiempo corregido: sin la gasolina y con la pista como si ya tuviera toda la goma: si no, lo de más tarde siempre parece mejor)
      if (car.mgr) car.mgr.laps.push({ s: ss.id, lap: car.lap, t: lapT, tf: (lapT - car.fuel * 0.03) * Math.sqrt(this.evoFactor()), test: !!car.testRun, c: car.tyre.c, w0: car.lapW0, w1: car.tyre.wear, age: car.tyre.age,
        trim: car.trim || 0, susp: car.susp || 0, pace: car.mgr.pace, ers: car.mgr.ers, ok: clean && !car.lapFlag && !traffic && !trafM && !(race && car.lap <= 1), wet: this.wx.line > 0.15, water: this.wx.line,
        fuel: car.fuel, sec: car.curSectors.slice(), know: car.brain.acc, why: !clean ? 'error' : car.lapFlag ? 'bandera/boxes' : traffic || trafM ? 'tráfico' : race && car.lap <= 1 ? 'salida' : '' });
      if (clean && !car.lapFlag && !traffic && !(race && car.lap <= 2)) {
        car.brain.laps++;
        car.brain.lapHist.push({ w: this.weekend, s: ss.id, t: lapT, wet: car.kb !== car.brain, c: car.tyre.c });
        if (car.brain.lapHist.length > 200) car.brain.lapHist.shift();
      }
      // degradación: tiempo corregido por gasolina frente a edad del neumático
      if (clean && isFP(ss.id) && car.run?.kind === 'long' && this.wx.wet < 0.05) addDeg(car.brain, car.tyre.c, car.tyre.age, lapT - car.fuel * 0.03);
      if (race && clean && !car.lapFlag && car.tyre.age > 1 && this.wx.wet < 0.05) addDeg(car.brain, car.tyre.c, car.tyre.age, lapT - car.fuel * 0.03);
      this.emit({ type: 'lap', car, time: lapT, best: lapT === car.best });
      if (race) this.reliability(car);
    } else if (race && car.lap > 0) {
      // La vuelta cuenta para las averías aunque no tenga tiempo válido (meta por boxes).
      this.emit({ type: 'untimedLap', car });
    }
    car.prevSectors = car.curSectors.slice(); car.prevSecCol = (car.secCol || []).slice();
    car.lapStart = this.t; car.sectorStart = this.t; car.sector = 0; car.lapClean = true; car.lapFlag = false; car.trafT = 0; car.yieldT = 0; car.secCol = [];
    car.lapCP = []; car.cpK = -1; car.delta = null; car.deltaOwn = null; car.lapW0 = car.tyre.wear;
    car.wobble = 1 + gauss(this.rng) * 0.0035 * (1.25 - car.drv.cons) * (1 + 2.2 * this.wx.wet);
    if (race) this.raceLap(car); else this.practiceLap(car);
    this.rebuildProfile(car);
  }

  practiceLap(car) {
    const ss = this.session;
    const run = car.run; car.runLaps++;
    const flag = ss.phase !== 'run';
    if (flag && !car.inPit) car.finished = true;   // cruza la meta con la bandera: bandera de cuadros en la tabla
    const outLap = car.lapKind === 'out' || car.lapKind === 'outFast';
    if (outLap && car.inPit) { car.runLaps--; return; }
    if (this.mgrHand(car)) {
      const M = car.mgr, was = car.lapKind;
      // lanzadas: la que sale con error o tráfico no cuenta y se repite (salvo que el mánager diga que vale: aviso 'badlap')
      if (was === 'push') {
        if (car.lapBad && run.kind === 'quali' && run.repeat !== false) this.emit({ type: 'badlap', car, why: car.lapBad });
        else car.pushN = (car.pushN || 0) + 1;
      }
      if (flag || M.boxReq || (run.laps && car.pushN >= run.laps) || was === 'in') { car.lapKind = 'in'; car.pitReq = true; return; }
      // vuelta rápida: lanzada y (si se quiere) vuelta tranquila para enfriar; tanda: todas seguidas. El mánager puede
      // decidir la siguiente vuelta en directo (M.nextLap)
      // (probado y descartado: esperar en el garaje a un hueco o ir despacio una vuelta para abrirlo; con 22 coches a ritmos
      // parecidos el tráfico llega igual durante la tanda: ~45 % de lanzadas con tráfico en todos los casos)
      car.lapKind = M.nextLap || (run.kind === 'quali' && was === 'push' && run.cool !== false ? 'cool' : 'push');
      M.nextLap = null;
      return;
    }
    if (outLap) car.lapKind = 'push';
    else if (car.lapKind === 'push' || car.lapKind === 'cool') {
      if (isFP(ss.id)) {
        if (car.runLaps >= run.laps + 1 || flag) { car.lapKind = 'in'; car.pitReq = true; }
        else if (run.kind === 'quali' && car.lapKind === 'push' && this.rng() < 0.5) car.lapKind = 'cool';
        else car.lapKind = 'push';
      } else {
        // clasificación: otra vuelta lanzada si la ha fallado o si tenía previstas dos, y si le da tiempo antes de la bandera
        const est = isFinite(car.best) ? car.best : 88, left = ss.dur - this.t;
        const pushes = car.runLaps - 1;
        const again = !flag && left > est + 5 && car.tyre.wear < 0.3 && (pushes < run.laps || (!car.runGood && pushes < run.laps + 1));
        if (again) car.lapKind = 'push';
        else { car.lapKind = 'in'; car.pitReq = true; }
      }
    }
    if (flag && car.lapKind !== 'in') { car.lapKind = 'in'; car.pitReq = true; }
    // gomas equivocadas para el agua que hay: a boxes a cambiarlas
    if (!flag && car.lapKind !== 'in' && this.wxTyre(car)) {
      // Desde meta aún faltan la vuelta de entrada, el cambio y otra salida.
      if (!isFP(ss.id) && ss.dur - this.t < this.T.L / 44 + 37 + this.wetOutTime(car)) return;
      car.lapKind = 'in'; car.pitReq = true; car.wxPit = true;
    }
  }

  raceLap(car) {
    const ss = this.session, T = this.T;
    if (car.lap >= 0) car.hist.push(car.pos);
    if (car.lap === 0) car.lapKind = 'race';
    if (ss.phase === 'flag' && !car.finished && !car.retired) {
      this.finishRace(car, ++this.finishCount);
      return;
    }
    if (car.lap >= this.raceLaps && ss.phase === 'green') {
      ss.phase = 'flag'; this.flagT = this.t; this.finishCount = 1;
      this.emit({ type: 'chequered', car });
      this.finishRace(car, 1);
      return;
    }
    this.pitDecision(car);
  }

  // bandera a cuadros para este coche. Reglamento en seco: quien no usa dos compuestos distintos queda descalificado
  // (se clasifica el último); quien ha montado goma de agua queda libre
  finishRace(car, pos) {
    car.dsq = owesCompound(car);
    car.finished = true; car.finishT = this.t; car.finishPos = pos;
    this.emit({ type: 'finish', car, pos, dsq: car.dsq });
  }

  // ------------------------------------------------------------ orden y gaps
  updateOrder() {
    const cars = this._order || (this._order = []);
    cars.length = 0;
    const all = this.cars, T = this.T, L = T.L, halfL = L * 0.5;
    for (let i = 0; i < all.length; i++) {
      const c = all[i];
      if (!c.out) {
        c._ordKey = c.retired ? -1e9 + c.dist : c.dsq ? -5e8 + c.dist : c.finished && !c.timedOut ? c.lap * 1e7 + (1e6 - c.finishT) : c.lap * 1e7 + 5e6 + T0(c.s, L) * 1e6;
        cars.push(c);
      }
    }
    cars.sort((a, b) => b._ordKey - a._ordKey);
    const nC = cars.length;
    for (let p = 0; p < nC; p++) cars[p].pos = p + 1;
    const ss = this.session;
    if ((ss.phase === 'green' || ss.phase === 'flag') && this.t - this.raceStart > 4) {
      // un adelantamiento cuenta cuando se consolida (2,5 s delante o ya separados): los vaivenes de lado a lado no
      const pr = this.pairsArr || (this.pairsArr = new Array(1024));
      // (con uno en boxes el orden entre ellos se olvida: al salir por detrás de otro se contaba como adelantamiento en pista)
      for (let a = 0; a < nC; a++) {
        const c = cars[a]; if (!c.inPit) continue;
        const ci = c.i;
        for (let b = 0; b < nC; b++) {
          const o = cars[b]; if (o === c) continue;
          const oi = o.i;
          pr[ci < oi ? (ci << 5) + oi : (oi << 5) + ci] = undefined;
        }
      }
      for (let a = 0; a < nC; a++) {
        const A = cars[a]; if (A.inPit || A.retired || A.finished) continue;
        const aS = A.s, aI = A.i;
        for (let b = a + 1; b < nC; b++) {
          const B = cars[b]; if (B.inPit || B.retired || B.finished) continue;
          let rel = B.s - aS; if (rel > halfL) rel -= L; else if (rel < -halfL) rel += L;
          const bI = B.i, loIsA = aI < bI;
          const key = loIsA ? (aI << 5) + bI : (bI << 5) + aI;
          const st = pr[key];
          const absRel = rel < 0 ? -rel : rel;
          const far = absRel > 60;
          if (st && st.cur !== st.conf && (far || this.t - st.since > 2.5)) {
            const lo = loIsA ? A : B, hi = loIsA ? B : A;
            const c = st.cur === 1 ? hi : lo, o = st.cur === 1 ? lo : hi;
            st.conf = st.cur;
            if (!st.lapped) {
              const how = st.how;
              c.stats.ot++; o.stats.lost++; o.passedBy = c; o.passedT = this.t;
              this.emit({ type: 'overtake', car: c, other: o, pos: c.pos, corner: st.corner || this.cornerAt(c.s), how, plan: st.plan, where: st.where });
            }
          }
          if (far || absRel < LEN + 2) continue;      // lejos, o en paralelo: aún no se ha resuelto
          const now = (rel > 0) === loIsA ? 1 : -1;      // 1 = el de índice alto va delante
          if (!st) { pr[key] = { cur: now, conf: now, since: this.t }; continue; }
          if (now !== st.cur) {
            const lo = loIsA ? A : B, hi = loIsA ? B : A;
            const c = now === 1 ? hi : lo, o = now === 1 ? lo : hi;
            st.cur = now; st.since = this.t; st.how = o.mistake || o.puncture ? 'error' : o.mode === 'yield' ? 'cede' : 'pista'; st.corner = this.cornerAt(c.s);
            // dónde: en plena recta, en la frenada (150 m antes de la curva) o en la curva
            { const i = T.idx(c.s), toC = T.ahead(c.s, T.corners[T.nextCorner[i]].sIn); st.where = T.zoneOf[i] >= 0 ? 'curva' : toC < 150 ? 'frenada' : 'recta'; }
            // el plan de ataque se da por bueno en el momento de pasar (la confirmación llega luego, quizá fuera de la curva)
            const ot = c.otTry; st.plan = ot && ot.o === o ? ot.plan : c.atk?.type;
            if (ot && ot.o === o) { this.planResult(c, ot, true); c.otTry = null; }
            st.lapped = Math.round((B.dist - A.dist - rel) / L) !== 0;  // doblados: no cuenta
          }
        }
      }
    }
    for (let p = 0; p < nC; p++) cars[p].lastPos = cars[p].pos;
    this.raceOrder = cars;
  }

  carAheadOnTrack(car) {
    let best = null, bd = 1e9;
    for (const o of this.cars) {
      if (o === car || !live(o) || o.inPit) continue;
      const rel = this.T.ahead(car.s, o.s); if (rel > 0 && rel < bd) { bd = rel; best = o; }
    }
    return best;
  }

  // segundos que A lleva de retraso respecto a B en el punto de pista donde está A
  gapTo(A, B, d = A.dist) {
    if (this.session.id !== 'RACE') return (A.best - B.best) || 0;
    const c = Math.floor(d / CP_STEP);
    const t0 = B.cpt[c], t1 = B.cpt[c + 1];
    if (t0 == null) return 0;
    const f = (d - c * CP_STEP) / CP_STEP;
    const tb = t1 != null ? t0 + (t1 - t0) * f : t0 + f * CP_STEP / Math.max(20, B.v);
    return Math.max(0, this.t - tb);
  }
  // lo mismo con el coche de delante en pista, aunque sea un doblado (para el DRS: antes, contra un doblado, el hueco
  // daba 0 y abría el alerón con él a cientos de metros)
  trackGap(A, B) { return this.gapTo(A, B, B.dist - this.T.ahead(A.s, B.s)); }

  classification() {
    if (!this.session) return this.cars.slice();
    const id = this.session.id;
    if (id === 'RACE') return (this.raceOrder || this.cars).slice();
    const act = this.cars.filter((c) => !c.out);
    const rest = this.cars.filter((c) => c.out);
    const bk = (c) => (isFinite(c.best) ? c.best : 1e6 + c.i);
    act.sort((a, b) => bk(a) - bk(b));
    if (id === 'Q2' || id === 'Q3') return act; // los eliminados se añaden al final en endSession
    return act.concat(rest);
  }

  cornerAt(s) {
    const T = this.T;
    for (const c of T.corners) if (T.ahead(T.wrap(c.sIn - 200), s) < T.ahead(T.wrap(c.sIn - 200), c.sOut) + 40) return c.name;
    return '';
  }
}
