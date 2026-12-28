// Boxes: entrada, parada y salida.
import { between } from '../track.js';
import { TEAMS, COMPOUNDS } from '../teams.js';
import { gauss } from '../brain.js';
import { mountTyre } from '../physics/tyres.js';
import { slickFor } from './goma.js';
import { DT, live, isFP, idealTyre } from './const.js';

export class Pit {
  // ------------------------------------------------------------------ boxes
  pitTarget(car, target) {
    const T = this.T, p = T.pit;
    const box = T.pit.boxes[TEAMS.indexOf(car.team)];
    if (car.pitPhase === 'in') {
      const toLimit = T.ahead(car.s, p.limitA);
      if (toLimit < 400) target = Math.min(target, Math.sqrt(p.speed * p.speed + 2 * 10 * Math.max(0, toLimit - 25)));   // (a 20 m/s² pisaba la línea a ~110 km/h: cambiando de carril no frena tanto)
      if (between(T, car.s, p.limitA, p.limitB)) target = Math.min(target, p.speed);
      const toBox = T.ahead(car.s, box.s);
      if (toBox < 300) target = Math.min(target, Math.sqrt(2 * 7 * Math.max(0, toBox - 0.5)));
      if (toBox < 0.8 || (toBox > T.L - 3)) { car.pitPhase = 'stop'; car.v = 0; car.pitT = 0; this.beginStop(car); return 0; }
    } else if (car.pitPhase === 'stop') {
      target = 0; car.v = 0; car.pitT += DT;
      if (car.pitT >= car.stopTime) {
        // suelta segura: no salir si viene alguien por el carril rápido
        // En unos 4 s llega al carril rápido. Quien se detiene antes no cruza su salida.
        const busy = this.cars.some((o) => {
          if (o.team === car.team || !o.inPit || !live(o) || o.v <= 5) return false;
          const gap = T.rel(car.s, o.s);
          if (gap >= 4 || gap <= -110) return false;
          if (o.pitPhase === 'in') {
            if (T.rel(box.s, p.boxes[TEAMS.indexOf(o.team)].s) <= 0) return false;
          } else if (o.pitPhase === 'out') {
            // Solo al salir sabemos que no frenará para detenerse en su box.
            if (o.v >= p.speed * 0.95 && gap > -o.v) return false;
          } else return false;
          // A los 30 m compartimos carril. Reservamos 4 s y 10 m de margen
          // también para quien entra, aunque aún no haya alcanzado el limitador.
          return gap + 4 * Math.max(p.speed, o.v) > 30 - 10;
        });
        if (!busy) this.endStop(car);
      }
    } else if (car.pitPhase === 'out') {
      target = Math.min(target, between(T, car.s, p.limitA, p.limitB) ? p.speed : target);
      if (between(T, car.s, p.limitA, p.limitB) && car.v < p.speed) target = p.speed;
      if (between(T, car.s, p.exitB, T.wrap(p.exitB + 40))) { car.inPit = false; car.wetEst = Math.max(car.wetEst || 0, this.wx.line * 0.7); car.dev = car.d - car.line[T.idx(car.s)]; car.devTarget = car.dev; car.targetAbs = car.d; }
    } else if (car.pitPhase === 'box') target = 0;
    return target;
  }

  pitLateral(car) {
    const T = this.T, p = T.pit;
    const i = T.idx(car.s);
    const lineD = car.line[i] + car.dev;
    const fast = p.fastD, boxD = p.d - 3.5;
    let d;
    const ramp = (a, b) => Math.min(1, Math.max(0, T.ahead(a, car.s) / T.ahead(a, b)));
    if (car.pitPhase === 'in') {
      const box = T.pit.boxes[TEAMS.indexOf(car.team)];
      const toBox = T.ahead(car.s, box.s);
      // transición suave desde donde y hacia donde iba al decidir hasta el borde, recta (antes mezclaba con car.dev, que se
      // reescribe cada paso: se tiraba al borde en ~30 m, y seguir la trazada lo hacía temblar)
      if (between(T, car.s, p.decide, p.entryA)) {
        const s0 = car.pitS0 ?? p.decide, f = ramp(s0, p.entryA), e = f * f * (3 - 2 * f), m0 = Math.max(-0.3, Math.min(0.3, car.pitM0 ?? 0));
        const tau = car.pitTau ?? 15, carry = m0 * tau * (1 - Math.exp(-T.ahead(s0, car.s) / tau)); // conserva el ángulo con que llegaba y lo pierde en ~0,6 s
        d = ((car.pitD0 ?? lineD) + carry) * (1 - e) + p.edgeD * e;
      }
      else d = p.laneD(car.s);
      if (toBox < 40) { const f = Math.min(1, (40 - toBox) / 25); d = fast + (boxD - fast) * f * f * (3 - 2 * f); }
    } else if (car.pitPhase === 'stop' || car.pitPhase === 'box') d = boxD;
    else {
      // salida
      const box = T.pit.boxes[TEAMS.indexOf(car.team)];
      // Puede quedar hasta 0,8 m antes de la marca al detenerse.
      const fromBox = Math.max(0, T.rel(box.s, car.s));
      d = fromBox < 30 ? boxD + (fast - boxD) * (fromBox / 30) : fast;
      if (between(T, car.s, p.exitA, p.exitB)) d = p.laneD(car.s);
      if (between(T, car.s, p.exitB, T.wrap(p.exitB + 40))) d = p.edgeD;
    }
    const prev = car.d; car.dPrev = prev;
    car.d = d; car.dev = d - car.line[i];
    car.yaw = car.psi = Math.max(-0.5, Math.min(0.5, Math.atan2((d - prev) / DT, Math.max(6, car.v))));
  }

  beginStop(car) {
    const r = this.rng;
    const base = car.team.crew + gauss(r) * 0.18;
    // fallos del equipo, igual de probables para todos: 1 de cada 10 parada de ~4 s, y alguna rara de desastre
    const u = r(), slow = u < 0.02 ? 4 + r() * 5 : u < 0.12 ? 1.2 + r() * 1.5 : 0;
    // (las piezas rotas se cambian sin perder tiempo: los daños solo se ven)
    car.stopTime = Math.max(1.8, base + slow);
    if (this.session.id !== 'RACE') { this.enterGarage(car); return; }
    this.emit({ type: 'pitstop', car, time: car.stopTime });
  }

  enterGarage(car) {
    car.state = 'garage'; car.pitPhase = 'box'; car.v = 0; car.inPit = true; car.drs = false; car.mistake = null; car.slide = 0; car.psi = 0; car.beta = 0;
    car.d = this.T.pit.d - 9; car.lapKind = 'out'; car.pitReq = false; car.ers = 1; car.testRun = false;
    car.dmg = 0; car.parts = { fw: 0, rw: 0, susp: 0 }; this.clearWreck(car);   // en el garaje se arregla todo
    if (car.mgr) { car.mgr.boxReq = false; this.emit({ type: 'garage', car }); }
    if (car.plan) {
      car.plan.idx++; let nx = car.plan.runs[car.plan.idx]; if (nx && isFP(this.session.id)) nx.go = 0;
      // entró a cambiar gomas por el tiempo: vuelve a salir enseguida (en clasificación, con una salida más)
      if (car.wxPit) {
        car.wxPit = false;
        if (!nx) car.plan.runs.push(nx = { c: 'S', laps: 2, fuel: 14, go: 0, kind: 'quali' });
        nx.go = this.t + 12 + this.rng() * 25;
      }
    }
  }

  endStop(car) {
    const ss = this.session;
    if (ss.id === 'RACE') {
      car.stint++;
      const M = car.mgr;
      if (M) {
        // mánager: la goma que diga su plan, sin más
        // vuelta de la parada: la de entrada (si el box está antes de la meta, aún no ha sumado la vuelta)
        const box = this.T.pit.boxes[TEAMS.indexOf(car.team)], L = box.s > this.T.L * 0.5 ? car.lap + 1 : car.lap;
        if (!car.strategy.stints[car.stint]) car.strategy.stints.push({ c: car.tyre.c, from: L, to: this.raceLaps });
        this.mgrFixPlan(car, L);
        let c = car.strategy.stints[car.stint].c;
        if (this.autoMgr) {
          // simulando, la IA decide por el tiempo como en los demás equipos: gomas de agua si llueve, lisos al secarse
          const left = this.raceLaps - L, wet = idealTyre(Math.max(car.wetEst || 0, this.wx.line));
          const wc = car.wxC === 'slick' ? slickFor(this.T, left, this.raceLaps) : car.wxC || (wet && !COMPOUNDS[c].wet ? wet : null);
          if (wc) { c = wc; car.strategy.stints = car.strategy.stints.slice(0, car.stint).concat([{ c, from: L, to: this.raceLaps }]); }
          car.wxC = null;
        }
        M.stopNow = false;
        M.stopsLog.push({ lap: L, from: car.tyre.c, c, wear: car.tyre.wear, time: car.stopTime, pos: car.pos });
        mountTyre(car, c);
        car.tyre.used.add(c); car.stops++; car.dmg = 0; car.parts = { fw: 0, rw: 0, susp: 0 }; car.dentF = car.dentB = 0; car.pitReq = false;
        car.pitPhase = 'out'; car.lapKind = 'race';
        this.rebuildProfile(car);
        this.emit({ type: 'pitdone', car, time: car.stopTime, c });
        return;
      }
      // parada adelantada más de 3 vueltas a lo previsto (y no por el tiempo): se rehace el plan desde aquí
      const was = car.strategy.stints[car.stint - 1];
      // (en carreras largas, también si se adelanta dos: la última goma ya no llegaría y pararía otra vez)
      if (!car.wxC && was && car.lap + (this.raceLaps > 16 ? 2 : 3) < was.to && this.raceLaps - car.lap > 2) this.replan(car);
      let next = car.strategy.stints[car.stint] || { c: car.tyre.c === 'H' ? 'M' : 'H' };
      if (car.wxC) {
        // cambio por el tiempo: el resto de la carrera con ese neumático (a lisos: el que aguante hasta el final)
        const left = this.raceLaps - car.lap;
        const c = car.wxC === 'slick' ? slickFor(this.T, left, this.raceLaps) : car.wxC;
        car.strategy.stints = car.strategy.stints.slice(0, car.stint).concat([{ c, from: car.lap, to: this.raceLaps }]);
        next = car.strategy.stints[car.stint]; car.wxC = null;
      }
      let c = next.c;
      // parada por otra cosa (daños, desgaste) con la pista mojada: gomas de agua, no el compuesto seco del plan
      // (salían con duros a pista empapada y trompeaban vuelta tras vuelta)
      const wc = idealTyre(Math.max(car.wetEst || 0, this.wx.line));
      if (wc && !COMPOUNDS[c].wet) { c = wc; car.strategy.stints = car.strategy.stints.slice(0, car.stint).concat([{ c, from: car.lap, to: this.raceLaps }]); }
      mountTyre(car, c);
      car.tyre.used.add(c); car.stops++; car.dmg = 0; car.parts = { fw: 0, rw: 0, susp: 0 }; car.dentF = car.dentB = 0; car.pitReq = false;
      car.pitPhase = 'out'; car.lapKind = 'race';
      this.rebuildProfile(car);
      this.emit({ type: 'pitdone', car, time: car.stopTime, c });
    }
  }

  // Entrar al box: se decide al pasar por la línea de decisión antes de la entrada
  checkPitEntry(car, prevS) {
    const T = this.T, p = T.pit;
    if (car.inPit || !car.pitReq) return;
    if (between(T, p.decide, prevS, car.s) && T.ahead(prevS, car.s) < 50) {
      car.inPit = true; car.pitPhase = 'in'; car.drs = false;
      car.pitD0 = car.d; car.pitS0 = car.s; car.pitTau = Math.max(8, car.v * 0.6); car.pitM0 = (car.d - (car.dPrev ?? car.d)) / Math.max(0.5, T.ahead(prevS, car.s));
      this.emit({ type: 'pitin', car });
    }
  }
}
