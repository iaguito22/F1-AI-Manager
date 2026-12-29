// Simulación: física en coordenadas de pista (s, d), pelea en pista, boxes, sesiones y cronometraje.
// No depende de three.js: corre igual en el navegador que en node (para calibrar).
// La clase vive aquí; cada bloque de métodos, en su módulo de js/sim/ (se añaden al prototipo al final).
import { DRIVERS, teamById, shuffleWeekend } from './teams.js';
import { newBrain, NODE_STEP, ensureWet } from './brain.js';
import { newWheels, resetChassis } from './physics/wheels.js';
import { mountTyre } from './physics/tyres.js';
import { newTrackState } from './physics/trackstate.js';
import { DT, MU, MASS, CP_STEP, live, mulberry } from './sim/const.js';
import { Driving } from './sim/driving.js';
import { Learning } from './sim/learning.js';
import { Tactics } from './sim/tactics.js';
import { Timing } from './sim/timing.js';
import { Contacts } from './sim/contacts.js';
import { Crash } from './sim/crash.js';
import { Weather } from './sim/weather.js';
import { Sessions } from './sim/sessions.js';
import { Strategy } from './sim/strategy.js';
import { Pit } from './sim/pit.js';
import { Energy } from './sim/energy.js';
import { Control } from './sim/control.js';
import { Viento } from './sim/viento.js';

export { DT, setDT, mulberry, gearPower, wetGrip, idealTyre, MGR, SESSIONS, isFP } from './sim/const.js';

export class Sim {
  constructor(T, opts = {}) {
    this.T = T;
    this.seed = (opts.seed ?? 7) >>> 0;
    this.rng = mulberry(this.seed);
    if (!opts.noShuffle) shuffleWeekend(this.rng); // coches y aprendizaje repartidos al azar este fin de semana (el simulador del mánager no)
    this.raceLaps = opts.raceLaps ?? 20;
    this.weekend = opts.weekend ?? 1;
    this.events = [];
    this.listeners = [];
    this.t = 0;           // tiempo de sesión
    this.nCP = Math.floor(T.L / CP_STEP);
    // agarre real de cada zona (peralte, baches, asfalto): los pilotos no lo saben
    const zr = mulberry(1234);
    this.zoneTrue = T.zones.map(() => 0.975 + zr() * 0.05);
    this.track = opts.track || newTrackState(T);   // goma, restos y agua por tramos: evoluciona todo el fin de semana
    // siguiente zona por delante de cada muestra y rango de nodos de cada zona
    T.zoneNext = T.zoneNext || (() => {
      const zn = new Int16Array(T.N);
      for (let i = 0; i < T.N; i++) { let bd = Infinity; for (const zz of T.zones) { const d = T.ahead(i * T.ds, zz.a); if (d > 0.5 && d < bd) { bd = d; zn[i] = zz.id; } } }
      return zn;
    })();
    const nN = Math.round(T.L / NODE_STEP), stepN = T.L / nN;
    this.zRange = T.zones.map((zz) => { const lo = Math.ceil(zz.a / stepN); return [lo, Math.ceil((zz.a + zz.len) / stepN) - 1]; });
    const brains = opts.brains || {};
    // (opts.only: solo ese piloto; lo usa el simulador del equipo del mánager)
    this.cars = DRIVERS.filter((d) => !opts.only || d.code === opts.only).map((drv, i) => this.makeCar(drv, i, brains[drv.code]));
    this.session = null;
    this.restartT = -99; this.resetControl();
    this.fastest = null;
  }

  on(fn) { this.listeners.push(fn); }
  emit(ev) { ev.t = this.t; ev.session = this.session?.id; this.events.push(ev); if (this.events.length > 400) this.events.shift(); for (const f of this.listeners) f(ev); }

  makeCar(drv, i, brain) {
    const T = this.T;
    const team = teamById[drv.team];
    const car = {
      i, drv, team, code: drv.code, w: newWheels(),
      brain: brain && brain.v === 3 && brain.nodes.length === Math.round(T.L / NODE_STEP) ? brain : newBrain(T, drv, this.rng),
      line: new Float64Array(T.N), kl: new Float64Array(T.N), len: new Float64Array(T.N), vprof: new Float64Array(T.N),
      s: 0.1, la: 5, lb: 5, lap: 0, dist: 0.1, v: 0.1, d: 0.1, dev: 0.1, devV: 0.1, devTarget: 0.1, targetAbs: 0.1,
      a: 0.1, alat: 0.1, lock: 0.1, throttle: 0.1, brake: 0.1, gear: 1, rpm: 0.1, steer: 0.1, yaw: 0.1, slide: 0.1, pitch: 0.1, roll: 0.1, psi: 0.1, beta: 0.1, exec: 1.01,
      state: 'garage', inPit: true, pitPhase: 'box', pitT: 0.1, pitReq: false, stopTime: 0.1, stops: 0,
      tyre: { c: 'M', wear: 0, temp: 0.4, age: 0, flat: 0, used: new Set() }, fuel: 20, dmg: 0, parts: { fw: 0, rw: 0, susp: 0 },
      drs: false, drsOk: false, mode: 'free', target: null, defMoved: false, dive: 0.1, squeeze: 0.1,
      mistake: null, off: 0.1, retired: false, finished: false, finishT: 0, dsq: false,
      lapStart: 0.1, sectorStart: 0.1, curSectors: [0, 0, 0], sector: 0, lastLap: 0.1, best: Infinity, bestSec: [Infinity, Infinity, Infinity], laps: [],
      lapClean: true, lapKind: 'out', runLaps: 0, plan: null, lapCP: [], cpK: -1, delta: null,
      cpt: [], zoneIn: -1, zoneT0: 0.1, zoneClean: true, zoneMist: false, cand: null,
      pos: 0, gridPos: 0, lastPos: 0, thinkT: this.rng() * 0.1, wobble: 1.01, muPlan: MU,
      hist: [], // posiciones en carrera por vuelta
      stats: { ot: 0, lost: 0 },
      // (todo declarado desde el principio y en el mismo orden: así el motor de JS trata igual a los 22 coches; añadir
      // campos sobre la marcha dejaba 22 formas distintas de objeto y el paso costaba un 40 % más)
      fitted: null, puncture: false, gripReal: 1.01, gripEst: 1.01,
      yawRate: 0.1, deltaSteer: 0.1, axFeel: 0.1, axLoad: 0.1, ayLoad: 0.1, ay: 0.1, ax: 0.1, brakeLift: 0.1, throttleLift: 0.1, rideHeight: 0.065, brakeBias: 0.55, diff: 0.5,
      grade: 0.1, bank: 0.1, turn: 0.1, gearN: 1, plank: 0.1, steerTorque: 0.1, powerUse: 0.1, x: null, understeer: 0.1, oversteer: 0.1, wheelspin: 0.1, tyreSlip: 0.1, slideOn: false, lockOn: false, lockSaid: false, lockT0: 0.1,
      passedBy: null, passedT: -99.5, planned: -1, excursion: false, wetEst: 0.1, wxC: null, wxPit: false, wxBias: null, wxRead: null, watK: null, watT: -9.5, watC: '', sandK: null, sandT: -9.5, sandNew: false,
      prevSectors: [], secCol: [], prevSecCol: [], deltaOwn: null, bestCP: null, ers: 1.01, ersMode: 'normal', ersWhy: '', ersPlan: null, stuckT: 0.1, fedT: 0.1, lunge: 0.1, stuckO: null, pressT: 0.1, stress: 0.1, nerve: 1.01, lapW0: 0.1, otTry: null, parked: false, lift: false, parkSide: 0, out: false, lapFlag: false,
      nb: [], run: null, runGood: false, pushN: 0, testRun: false, I: { target: 0.1, followAccel: Infinity, trafficLimit: Infinity, mult: 1.1, k: 0.1, kFF: 0.1, kLine: 0.1, kFb: 0.1, wide: 0.1 }, olT: 0, olCap: 200.5, wake: 0.1, towK: 1.01, tyT: i * 0.0041,
      vs: null, dPrev: 0.1, idx: 0, lapBad: null, trafT: 0.1, yieldT: 0.1, zoneSlide: 0.1, zoneWide: false, zoneLock: false, brkLate: 0.1, gasExec: 1.01, zoneV0: 0.1, zoneVref: null,
      wary: new Float64Array(T.zones.length), offN: 0, offK: 1.01, laneErr: 0.1, cell: -1, planT: 0, gripAdv: 1.01, atk: null, atkPhase: '', exitBoost: 0.1, brakeEarly: 1.01, followGap: 0.1, passOut: null, passOutNext: null, giveWay: null, giveT: -9.5, failP: null, duelNotes: new Map(), feint: null, feintT: -99.5, cover: 0, move: null, moveT: 0.1, duelT: 0.1,
      trial: null, trials: null, alt: null, candNext: null, strategy: null, stint: 0, react: 0.2, launch: 1.01, attacker: null, gridD: null, lastContact: -9.5,
      pitD0: 0.1, pitS0: 0.1, pitTau: 15.5, pitM0: 0.1, ySide: 0, ySideT: -9.5, jumpD: 0.1, gravelT: null, gravelSide: 0, retiredWhy: '', retiredT: 0.1, finishPos: 0, qualiWear: null,
      mgr: null, trim: 0, susp: 0, kb: null, work: null,
      wreck: null, lost: 0, fly: 0.1, qx: 0.1, qy: 0.1, qz: 0.1, qw: 0.1, grind: 0.1, dentF: 0.1, dentB: 0.1, dentL: 0.1, dentR: 0.1,   // accidente: ver sim/crash.js
      biasTrim: 0, nbPool: null, _ordKey: 0.1, timedOut: false, brkExec: 1.01, rush: 0.1, rushTime: 0.1, reactionLag: 0.1,
    };
    // (0.1 y 1.01 solo dicen «con decimales»: el valor de partida es 0 y 1)
    for (const o of [car, car.I]) for (const k of Object.keys(o)) if (o[k] === 0.1) o[k] = 0; else if (o[k] === 1.01) o[k] = 1;
    ensureWet(car.brain, drv, this.rng); car.kb = car.brain;
    resetChassis(car, MASS + car.fuel); mountTyre(car, 'M', 0, 40);
    this.rebuildLine(car);
    return car;
  }

  // ---------------------------------------------------------------- bucle principal
  step() {
    const ss = this.session; if (!ss || ss.done) return;
    if (this.gridHold && ss.id === 'RACE' && ss.phase === 'grid') return;   // mánager: la parrilla espera a que dé la salida
    this.t += DT;
    const T = this.T;
    this.updateWeather();
    if (ss.id === 'RACE') this.raceControl(); else this.practiceControl();
    this.flags();
    const cars = this.cars;
    // vuelta que no sirve de referencia (neutralizada o con paso por boxes): fuera de la gráfica de aprendizaje y de la degradación
    { const neutral = this.flag !== 'GREEN'; for (const c of cars) if (neutral || c.inPit) c.lapFlag = true; }
    this.buildNeighbors();
    // tiempo de la vuelta pegado al de delante (a menos de ~0,8 s): en carrera, si es mucho, la vuelta es de tráfico, no de ritmo
    // (solo si va en su misma línea: aire sucio o le frena; uno al lado apartándose para dejarle pasar no es tráfico)
    for (const c of cars) { const n0 = c.nb[0]; if (n0 && !c.inPit && n0.rel < Math.max(15, c.v * 0.8) && Math.abs(n0.o.d - c.d) < 2.6) c.trafT = (c.trafT || 0) + DT; if (c.mode === 'yield' && !c.inPit) c.yieldT = (c.yieldT || 0) + DT; }
    // vecinos (distancia relativa en pista) una vez por paso
    for (const car of cars) {
      if (car.out || car.state === 'garage') continue;
      car.thinkT -= DT;
      if (car.thinkT <= 0) { car.thinkT = 0.1; this.think(car); }
    }
    for (const car of cars) {
      if (car.out || car.state === 'garage' || car.state === 'grid') continue;
      if (car.fitted !== car.tyre) mountTyre(car, car.tyre.c, car.tyre.wear);   // (el muro cambia la goma en la parrilla)
      this.physics(car);
    }
    this.collide();
    if (ss.id === 'RACE') this.updateOrder();
  }

  // lista de coches cercanos (-80 m .. +210 m) de cada coche, con el orden en pista
  buildNeighbors() {
    const L = this.T.L, cars = this.cars;
    const act = this.sorted || (this.sorted = []);
    act.length = 0;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c.nbPool) c.nbPool = Array.from({ length: cars.length }, () => ({ o: null, rel: 0 }));
      c.nb.length = 0;
      if (live(c)) act.push(c);
    }
    act.sort((a, b) => a.s - b.s);
    const n = act.length;
    for (let k = 0; k < n; k++) {
      const c = act[k], nb = c.nb, pool = c.nbPool, cs = c.s;
      let m = 0;
      for (let j = 1; j < n; j++) {
        const idx = k + j; const o = act[idx >= n ? idx - n : idx];
        let rel = o.s - cs; if (rel < 0) rel += L;
        if (rel > 210) break;
        const e = pool[m]; e.o = o; e.rel = rel; nb[m++] = e;
      }
      const maxBack = n - m;
      for (let j = 1; j < maxBack; j++) {
        const idx = k - j; const o = act[idx < 0 ? idx + n : idx];
        let d = cs - o.s; if (d < 0) d += L;
        const rel = -d;
        if (rel < -80) break;
        const e = pool[m]; e.o = o; e.rel = rel; nb[m++] = e;
      }
      nb.length = m;
    }
  }

  brains() { const o = {}; for (const c of this.cars) o[c.code] = c.brain; return o; }
}

for (const M of [Driving, Learning, Tactics, Timing, Contacts, Crash, Weather, Sessions, Strategy, Pit, Energy, Control, Viento]) for (const k of Object.getOwnPropertyNames(M.prototype)) {
  if (k === 'constructor') continue;
  if (k in Sim.prototype) throw Error('Método repetido: ' + k);
  Object.defineProperty(Sim.prototype, k, Object.getOwnPropertyDescriptor(M.prototype, k));
}
