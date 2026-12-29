// Sesiones: libres, clasificación, parrilla y control de carrera.
import { TEAMS, DRIVERS, COMPOUNDS } from '../teams.js';
import { gauss } from '../brain.js';
import { resetChassis } from '../physics/wheels.js';
import { mountTyre, BLANKET } from '../physics/tyres.js';
import { MASS, SESSIONS, isFP, idealTyre } from './const.js';

export class Sessions {
  // ---------------------------------------------------------------- sesiones
  startSession(id) {
    const T = this.T;
    this.session = { id, ...SESSIONS[id], phase: 'run', t0: 0, done: false };
    if (isFP(id) && this.fpDur) this.session.dur = this.fpDur;   // libres más cortas (opción de la portada)
    this.pairsArr = null; this.finishCount = 0;
    this.gravel = []; this.barrierHits = [];
    this.autoMgr = false;   // «Saltar»: los equipos del mánager los lleva la IA hasta el final de la sesión (ver mgrHand)
    this.t = 0; this.restartT = -99; this.resetControl(); this.initWeather(id); this.fastest = null; this.sessionBestSec = null; this.zoneBest = null; this.bestCP = null;
    const isRace = id === 'RACE';
    const active = this.activeCars(id);
    for (const car of this.cars) {
      car.finishT = car.finishPos = 0; car.timedOut = false; car.passedT = -99;
      car.best = Infinity; car.bestSec = [Infinity, Infinity, Infinity]; car.laps = []; car.lastLap = 0;
      car.cpt = []; car.hist = []; car.finished = false; car.dsq = false; car.stops = 0; car.passedBy = null; car.wary.fill(0); car.failP = null; car.duelNotes = new Map(); car.giveWay = null; car.duelT = 0; car.feint = null; car.feintT = -99; car.cover = 0; car.move = null; car.attacker = null; car.dmg = 0; car.parts = { fw: 0, rw: 0, susp: 0 }; car.mistake = null; car.off = 0;
      car.zoneIn = -1; car.planned = -1; car.mode = 'free'; car.drs = false; car.slide = 0; car.rush = car.rushTime = 0; car.slideOn = false; car.v = 0; car.dev = 0; car.devV = 0; car.psi = 0; car.beta = 0; car.excursion = false;
      car.wetEst = this.wx.wet; car.wxC = null; car.wxPit = false; car.wxBias = null; this.pickKB(car);
      car.sector = 0; car.sectorStart = this.t; car.curSectors = [0, 0, 0]; car.prevSectors = []; car.secCol = []; car.prevSecCol = []; car.delta = null; car.deltaOwn = null; car.bestCP = null; car.lapCP = []; car.cpK = -1;   // (antes arrastraba los sectores de la sesión anterior: S1 negativo)
      car.ers = 1; car.ersMode = 'normal'; car.ersWhy = ''; car.ersPlan = null; car.stuckT = 0; car.fedT = 0; car.lunge = 0; car.stuckO = null; car.pressT = 0; car.stress = 0; car.nerve = 1; car.lastContact = -9; car.lapW0 = 0;
      car.stats = { ot: 0, lost: 0 }; car.runLaps = 0; car.pitReq = false; car.devTarget = 0; car.retired = false; car.otTry = null; car.parked = false; car.lift = false; car.parkSide = 0; this.clearWreck(car);
      car.out = !active.includes(car);
      if (isRace) {
        // la parrilla la marca el orden de clasificación
      } else {
        car.state = 'garage'; car.inPit = true; car.pitPhase = 'box';
        const box = T.pit.boxes[TEAMS.indexOf(car.team)];
        car.s = box.s + (car.drv === DRIVERS.find((d) => d.team === car.team.id) ? 5 : -5); car.d = T.pit.d - 9; car.lap = 0;
        car.tyre = null; mountTyre(car, 'M', 0, 40);
        car.fuel = 30;
        car.plan = car.mgr ? null : this.makePlan(car, id);
        if (car.mgr) { car.mgr.go = car.mgr.wait = null; car.mgr.boxReq = false; }
      }
    }
    for (const car of this.cars) this.rebuildLine(car);
    if (isRace) this.setupGrid();
    for (const car of this.cars) {
      car.a = car.alat = car.brake = car.throttle = car.lock = 0;
      resetChassis(car, MASS + car.fuel);
    }
    this.emit({ type: 'session', id });
  }

  activeCars(id) {
    if (!this.qualiOrder) this.qualiOrder = this.cars.slice();
    if (id === 'Q2') return this.qualiOrder.slice(0, 16);
    if (id === 'Q3') return this.qualiOrder.slice(0, 10);
    return this.cars.slice();
  }

  // ¿las decisiones de este coche las toma el mánager? (no mientras se salta la sesión: entonces lo lleva la IA)
  mgrHand(car) { return !!car.mgr && !this.autoMgr; }

  // Preparar la lanzada desde la frenada de la última curva, sin empezar
  // a cronometrar ni cambiar el tipo de vuelta hasta el paso por meta.
  isQualiLaunch(car) {
    if (car.lapKind !== 'out' && car.lapKind !== 'outFast' && car.lapKind !== 'cool') return false;
    const ss = this.session;
    if (!ss.id.startsWith('Q') || ss.phase !== 'run' || car.inPit || car.pitReq || car.finished) return false;
    if (car.s < this.T.zones[this.T.zones.length - 1].a) return false;
    if (!this.mgrHand(car)) return true;
    const m = car.mgr;
    return !m.boxReq && (!m.nextLap || m.nextLap === 'push') && (!car.run?.laps || car.pushN < car.run.laps);
  }
  // plan de la IA para un coche del mánager a mitad de sesión (al darle a «Saltar»)
  autoPlan(car) {
    const id = this.session.id, p = this.makePlan(car, id);
    // clasificación con tiempo ya marcado: solo queda la salida final
    if (!isFP(id) && isFinite(car.best)) p.idx = 1;
    return p;
  }
  makePlan(car, id) {
    const r = this.rng;
    if (isFP(id)) {
      // tandas: aprender, simulación de clasificación, tanda larga
      const first = 5 + r() * 90;
      return {
        runs: [
          { c: 'M', laps: 6 + Math.floor(r() * 3), fuel: 40, go: first, kind: 'learn' },
          { c: 'S', laps: 2, fuel: 15, go: 0, kind: 'quali' },
          { c: r() < 0.5 ? 'H' : 'M', laps: 7 + Math.floor(r() * 3), fuel: 60, go: 0, kind: 'long' },
          { c: 'S', laps: 4, fuel: 35, go: 0, kind: 'long' },
          { c: 'M', laps: 30, fuel: 40, go: 0, kind: 'learn' },
        ], idx: 0, gap: 20 + r() * 35,
      };
    }
    const dur = SESSIONS[id].dur;
    // clasificación: 2 salidas (hasta 2 vueltas lanzadas en la primera); la segunda, al final, con la pista mejor
    return {
      runs: [
        { c: 'S', laps: 2, fuel: 14, go: 8 + r() * (id === 'Q3' ? 50 : 90), kind: 'quali' },
        { c: 'S', laps: 1, fuel: 9, go: dur - 230 - r() * 40, kind: 'quali' },
      ], idx: 0,
    };
  }

  setupGrid() {
    const T = this.T;
    const order = this.qualiOrder || this.cars.slice();
    order.forEach((car, p) => {
      const g = T.grid[p];
      car.state = 'grid'; car.inPit = false; car.yaw = 0; car.psi = 0; car.beta = 0; car.slide = 0; car.devV = 0; car.steer = 0; car.pitch = 0; car.roll = 0; car.mistake = null; car.s = g.s; car.d = g.d; car.dPrev = g.d; car.vs = null; car.dev = g.d - car.line[T.idx(g.s)]; car.devTarget = car.dev;
      car.targetAbs = g.d; car.gridD = g.d; car.v = 0; car.lap = -1; car.dist = car.s - T.L; car.gridPos = p + 1; car.pos = p + 1; car.lastPos = p + 1;
      car.fuel = 100; car.retired = false; car.out = false; car.lapKind = 'race'; car.mode = 'free';
      car.strategy = this.chooseStrategy(car);
      const wc = idealTyre(this.wx.wet + (this.wx.target > 0.3 ? 0.08 : 0));
      if (wc) car.strategy.stints = [{ c: wc, from: 0, to: this.raceLaps }];
      const dr = car.mgr?.draft;
      if (dr && dr.length && dr[dr.length - 1].to === this.raceLaps) car.strategy.stints = dr.map((x) => ({ ...x }));
      car.tyre = null; mountTyre(car, car.strategy.stints[0].c, wc ? 0 : 0.03, BLANKET[car.strategy.stints[0].c]);
      car.stint = 0; car.lapW0 = car.tyre.wear;
      if (car.mgr) { car.mgr.stopNow = false; car.mgr.stopsLog = []; car.mgr.plan0 = car.strategy.stints.map((x) => ({ ...x })); }
      car.lapStart = 0; car.sector = 0; car.sectorStart = 0;
      this.rebuildProfile(car);
    });
    this.raceOrder = order.slice();
    this.session.phase = 'grid'; this.lights = 0; this.lightsT = 0; this.lightsOut = 3 + 5 + this.rng() * 2.2;
  }

  // ------------------------------------------------------------ control de sesión
  // Tiempo hasta meta a ritmo de lanzada, con el tramo limitado desde el box
  // de cada equipo. En pista se recalcula solo para la distancia pendiente.
  wetOutTime(car, onTrack = false) {
    const T = this.T, p = T.pit;
    const pace = (1 + 0.2 * this.wx.line) / 52;
    if (onTrack) return T.ahead(car.s, 0) * pace;
    const box = p.boxes[TEAMS.indexOf(car.team)];
    return 3 + T.ahead(box.s, p.limitB) / p.speed + (T.L - p.limitB) * pace;
  }

  practiceControl() {
    const ss = this.session;
    const wetQ = !isFP(ss.id) && this.wx.wet > 0.01;
    const over = this.t >= ss.dur;
    if (over && ss.phase === 'run') { ss.phase = 'flag'; this.emit({ type: 'chequered' }); }
    let anyOut = false;
    for (const car of this.cars) {
      if (car.out) continue;
      if (car.retired) {
        // en libres/clasificación la grúa lo devuelve al garaje
        if (this.t - car.retiredT > 25) {
          car.retired = false; car.parked = false; car.lift = false; car.parkSide = 0; this.enterGarage(car);
          if (!isFP(ss.id) && car.plan) car.plan.idx = 99;
        }
        continue;
      }
      if (car.state !== 'garage') {
        anyOut = true;
        // Sin levantar ni buscar hueco si a ritmo normal llegaría tarde.
        if (wetQ && car.lapKind === 'out' && !car.inPit && !this.mgrHand(car) &&
            ss.dur - this.t < this.wetOutTime(car, true) * 1.18 + 5) car.lapKind = 'outFast';
        continue;
      }
      if (this.mgrHand(car)) {
        // «que limpien otros»: espera en el garaje a que barran la arena; si se acaba el tiempo, sale igual
        if (car.mgr.wait && this.sandCall(car, ss.dur - this.t) <= 0) { car.mgr.go = car.mgr.wait; car.mgr.wait = null; }
        const go = car.mgr.go;
        if (go && !over) { this.leaveGarage(car, go); car.mgr.go = null; }
        continue;
      }
      if (!car.plan && car.mgr) car.plan = this.autoPlan(car);
      const p = car.plan; if (!p || over) continue;
      const run = p.runs[p.idx]; if (!run) continue;
      if (run.go === 0) run.go = this.t + (p.gap ?? 30) + this.rng() * 40;
      const left = ss.dur - this.t;
      if (left < 105) continue;
      // clasificación: solo sale si le da tiempo a la vuelta de salida y a empezar la lanzada antes de la bandera
      if (!isFP(ss.id) && left < (wetQ ? this.wetOutTime(car) : (isFinite(car.best) ? car.best : this.T.L / 62) * 1.18 + 10)) continue;
      // en clasificación, si no sale ya no le da tiempo; y sin tiempo marcado, sale antes
      const late = !isFP(ss.id) && p.idx === p.runs.length - 1 && (left < 200 || (!isFinite(car.best) && this.t > run.go - 150));
      const wait = this.wind && !isFP(ss.id) ? this.sandCall(car, left, run) : 0;   // arena y rachas: esperar a que limpien o adelantarse
      if (wait > 0) continue;
      if (this.t >= run.go || late || (wait < 0 && run.go - this.t < 100)) this.leaveGarage(car, run);
    }
    if (ss.phase === 'flag' && !anyOut) this.endSession();
  }

  leaveGarage(car, run) {
    car.sector = 0; car.sectorStart = this.t; car.curSectors = [0, 0, 0];
    const T = this.T;
    const wc = idealTyre(car.wetEst = this.wx.wet);
    if (this.mgrHand(car)) { /* goma que elige el mánager */ } else if (wc) run = { ...run, c: wc }; else if (COMPOUNDS[run.c].wet) run = { ...run, c: 'S' };
    const fresh = this.mgrHand(car) ? run.fresh || car.tyre.c !== run.c : run.kind === 'quali' || car.tyre.c !== run.c || car.tyre.wear > 0.5;
    if (fresh) mountTyre(car, run.c); else for (const w of car.w) { w.core = Math.max(w.core, 60); w.temp = Math.max(w.temp, 60); }
    car.tyre.used.add(run.c);
    car.fuel = run.fuel; car.run = run; car.runLaps = 0; car.runGood = false;
    car.state = 'track'; car.inPit = true; car.pitPhase = 'out'; car.d = T.pit.d - 3.5; car.v = 0; car.psi = 0; car.beta = 0;
    const box = T.pit.boxes[TEAMS.indexOf(car.team)]; car.s = box.s;
    resetChassis(car, MASS + car.fuel);
    car.lapKind = 'out'; car.lapClean = false; car.pitReq = false; car.lapW0 = car.tyre.wear; car.pushN = 0; car.testRun = !!(this.mgrHand(car) && run.test);
    this.rebuildProfile(car);
    this.emit({ type: 'leave', car });
  }

  endSession() {
    const ss = this.session; ss.done = true; ss.phase = 'done';
    const cls = this.classification();
    if (ss.id.startsWith('Q')) {
      if (ss.id === 'Q1') this.qualiOrder = cls.slice();
      else {
        const top = cls.slice(0, ss.id === 'Q2' ? 16 : 10);
        this.qualiOrder = top.concat(this.qualiOrder.slice(top.length));
      }
      const cut = SESSIONS[ss.id].cut;
      if (cut) for (const car of cls.slice(cut)) this.emit({ type: 'knockout', car });
    }
    for (const car of this.cars) {
      if (isFinite(car.best)) car.brain.bestHist.push({ w: this.weekend, s: ss.id, t: car.best });
      if (car.brain.bestHist.length > 60) car.brain.bestHist.shift();
    }
    this.emit({ type: 'sessionEnd', id: ss.id, cls });
  }

  raceControl() {
    const ss = this.session;
    if (ss.phase === 'grid') {
      if (this.t > 3) { ss.phase = 'lights'; this.lightsT = this.t; }
      return;
    }
    if (ss.phase === 'lights') {
      const el = this.t - this.lightsT;
      const n = Math.min(5, Math.floor(el));
      if (n !== this.lights && el < 5.5) { this.lights = n; this.emit({ type: 'light', n }); }
      if (el >= this.lightsOut - 3) {
        ss.phase = 'green'; this.lights = 0; this.raceStart = this.t;
        for (const car of this.cars) {
          if (car.out) continue;
          car.state = 'track'; car.react = Math.max(0.12, 0.2 + gauss(this.rng) * 0.05 + (0.9 - car.drv.cons) * 0.15);
          car.launch = Math.min(1.05, 0.93 + this.rng() * 0.08 + car.drv.cons * 0.04);
          // a uno o dos se les va la mano con el embrague y pierden varios puestos; otros la clavan
          const luck = this.rng();
          if (luck < 0.05 + 0.25 * (1 - car.drv.cons)) { car.launch = 0.5 + 0.25 * this.rng(); car.react += 0.1 + 0.25 * this.rng(); this.emit({ type: 'launch', car, bad: true }); }
          else if (luck > 1.06 - 0.16 * car.drv.craft) { car.launch = 1.06; car.react = Math.max(0.11, car.react - 0.06); this.emit({ type: 'launch', car, bad: false }); }
          car.lapStart = this.t; car.sectorStart = this.t;
        }
        this.emit({ type: 'start' });
      }
      return;
    }
    if (ss.phase === 'green' || ss.phase === 'flag') {
      const running = this.cars.filter((c) => !c.out && !c.retired && !c.finished);
      if (ss.phase === 'flag' && (!running.length || this.t - this.flagT > 150)) {
        // Al agotar el plazo se conserva la distancia recorrida, sin sumar otra vuelta.
        running.sort((a, b) => b.lap - a.lap || b.dist - a.dist);
        for (const c of running) {
          c.timedOut = true;
          this.finishRace(c, ++this.finishCount);
        }
        if (running.length) {
          this.updateOrder();
          for (const c of running) c.finishPos = c.pos;
        }
        this.endSession();
      }
    }
  }
}
