// Simulación: física en coordenadas de pista (s, d), pelea en pista, boxes, sesiones y cronometraje.
// No depende de three.js: corre igual en el navegador que en node (para calibrar).
// La clase vive aquí; cada bloque de métodos, en su módulo de js/sim/ (se añaden al prototipo al final).
import { DRIVERS, teamById, shuffleWeekend } from './teams.js';
import { newBrain, NODE_STEP, ensureWet } from './brain.js';
import { newWheels, readWheels } from './physics/wheels.js';
import { DT, MU, AERO, MASS, CP_STEP, live, mulberry } from './sim/const.js';
import { Driving } from './sim/driving.js';
import { Learning } from './sim/learning.js';
import { Tactics } from './sim/tactics.js';
import { Timing } from './sim/timing.js';
import { Contacts } from './sim/contacts.js';
import { Weather } from './sim/weather.js';
import { Sessions } from './sim/sessions.js';
import { Strategy } from './sim/strategy.js';
import { Pit } from './sim/pit.js';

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
    this.evo = 0; // goma acumulada en la pista (vueltas)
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
    this.flag = 'GREEN'; this.vscT = 0; this.vscEnd = false;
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
      s: 0, lap: 0, dist: 0, v: 0, d: 0, dev: 0, devV: 0, devTarget: 0, targetAbs: 0,
      a: 0, alat: 0, lock: 0, throttle: 0, brake: 0, gear: 1, rpm: 0, steer: 0, yaw: 0, slide: 0, pitch: 0, roll: 0, psi: 0, beta: 0, exec: 1,
      state: 'garage', inPit: true, pitPhase: 'box', pitT: 0, pitReq: false, stopTime: 0, stops: 0,
      tyre: { c: 'M', wear: 0, temp: 0.4, age: 0, used: new Set() }, fuel: 20, dmg: 0, parts: { fw: 0, rw: 0, susp: 0 },
      drs: false, drsOk: false, mode: 'free', target: null, defMoved: false, dive: 0, squeeze: 0,
      mistake: null, off: 0, retired: false, finished: false, finishT: 0,
      lapStart: 0, sectorStart: 0, curSectors: [0, 0, 0], sector: 0, lastLap: 0, best: Infinity, bestSec: [Infinity, Infinity, Infinity], laps: [],
      lapClean: true, lapKind: 'out', runLaps: 0, plan: null, lapCP: [], cpK: -1, delta: null,
      cpt: [], zoneIn: -1, zoneT0: 0, zoneClean: true, zoneMist: false, cand: null,
      pos: 0, gridPos: 0, lastPos: 0, thinkT: this.rng() * 0.1, wobble: 1, muPlan: MU,
      hist: [], // posiciones en carrera por vuelta
      stats: { ot: 0, lost: 0 },
    };
    ensureWet(car.brain, drv, this.rng); car.kb = car.brain;
    readWheels(T, car, MASS + car.fuel, 0, 0);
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
    if (this.vscT > 0) {
      this.vscT -= DT;
      // como en la F1: aviso de «VSC terminando» y verde unos segundos después (sigue prohibido adelantar hasta la verde)
      if (this.vscT <= 10 && !this.vscEnd) { this.vscEnd = true; this.emit({ type: 'vscEnding' }); }
      if (this.vscT <= 0) { this.flag = 'GREEN'; this.emit({ type: 'flag', flag: 'GREEN' }); }
    }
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
      this.physics(car);
      readWheels(T, car, MASS + car.fuel, AERO * this.aeroK(car) * (car.drs ? 0.8 : 1), -Math.sign(car.roll) * car.alat);
    }
    this.collide();
    if (ss.id === 'RACE') this.updateOrder();
  }

  // lista de coches cercanos (-80 m .. +210 m) de cada coche, con el orden en pista
  buildNeighbors() {
    const T = this.T;
    const act = this.sorted || (this.sorted = []);
    act.length = 0;
    for (const c of this.cars) { if (!c.nb) c.nb = []; c.nb.length = 0; if (live(c)) act.push(c); }
    act.sort((a, b) => a.s - b.s);
    const n = act.length;
    for (let k = 0; k < n; k++) {
      const c = act[k];
      for (let j = 1; j < n; j++) {
        const o = act[(k + j) % n]; const rel = T.ahead(c.s, o.s);
        if (rel > 210) break;
        c.nb.push({ o, rel });
      }
      for (let j = 1; j < n; j++) {
        const o = act[(k - j + n) % n]; const rel = -T.ahead(o.s, c.s);
        if (rel < -80) break;
        if (c.nb.some((e) => e.o === o)) break;
        c.nb.push({ o, rel });
      }
    }
  }

  brains() { const o = {}; for (const c of this.cars) o[c.code] = c.brain; return o; }
}

for (const M of [Driving, Learning, Tactics, Timing, Contacts, Weather, Sessions, Strategy, Pit]) for (const k of Object.getOwnPropertyNames(M.prototype)) {
  if (k === 'constructor') continue;
  if (k in Sim.prototype) throw Error('Método repetido: ' + k);
  Object.defineProperty(Sim.prototype, k, Object.getOwnPropertyDescriptor(M.prototype, k));
}
