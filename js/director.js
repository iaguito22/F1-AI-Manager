// Cámaras: on-board (cockpit, T-cam, morro, trasera), persecución, helicóptero, cámaras de pista tipo TV
// y cámara libre. El director automático elige piloto y plano según lo que está pasando.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CameraRig } from './show/rig.js';
import { SESSIONS, isFP } from './sim.js';

const SESSIONS_CUT = { Q1: SESSIONS.Q1.cut, Q2: SESSIONS.Q2.cut, Q3: 0 };

export const CAM_TYPES = ['chase', 'cockpit', 'tcam', 'nose', 'rear', 'heli', 'track', 'wide', 'free', 'aerial', 'kerb'];
export const CAM_LABEL = { chase: 'Exterior', cockpit: 'Cockpit', tcam: 'T-Cam', nose: 'Morro', rear: 'Trasera', heli: 'Dron', track: 'Pista', wide: 'Vista', free: 'Libre', aerial: 'Helicóptero', kerb: 'Piano' };

// peso de una posición: arriba vale mucho más (victoria, podio, puntos)
const posW = (p) => (p === 1 ? 1 : p <= 3 ? 0.85 : p <= 6 ? 0.7 : p <= 10 ? 0.55 : p <= 15 ? 0.33 : 0.22);

export class Director {
  constructor(camera, dom, T, sim, world, visuals) {
    this.cam = camera; this.T = T; this.sim = sim; this.world = world; this.vis = visuals;
    this.auto = true; this.type = 'heli'; this.focus = sim.cars[0];
    this.shotT = 0; this.shotLen = 6; this.holdFocus = 0;
    this.first = true;
    this.fov = 60; this.trackCam = null; this.reason = '';
    this.controls = new OrbitControls(camera, dom);
    this.controls.enabled = false; this.controls.enableDamping = true; this.controls.maxDistance = 400; this.controls.minDistance = 4;
    this.buildTrackCams();
    this.rig = new CameraRig(this);
    this.events = []; this.seen = [];
    sim.on((e) => this.onEvent(e));
    this.listeners = [];
  }

  get onboard() { return ['cockpit', 'tcam', 'nose', 'rear'].includes(this.actualType || this.type); }
  onChange(fn) { this.listeners.push(fn); }
  changed() { for (const f of this.listeners) f(this); }

  buildTrackCams() {
    const T = this.T, cams = [];
    const P = [0, 0, 0];
    let k = 0;
    // nocturno: carteles altos sobre el muro: cámaras más altas y algo más atrás, y más a menudo
    const night = T.id === 'night', hK = night ? 5 : 0, oK = night ? 3 : 0;
    const add = (s, side, h, off, tag) => {
      const B = this.world.barrier(s, side);
      h += hK; off += oK;
      T.pos(s, side * (B + off), P);
      const gy = Math.max(P[1], this.world.groundY(P[0], P[2]));
      cams.push({ s: T.wrap(s), pos: new THREE.Vector3(P[0], gy + h, P[2]), side, tag });
    };
    // en cada curva: una a la salida (por fuera) y otra antes de la frenada
    for (const c of T.corners) {
      const out = -(Math.sign(c.dir) || 1);
      add(c.apex, out, 9.5 + (k % 3) * 2, 4, 'curva');
      add(c.sIn - 160, (k % 2 ? 1 : -1), 9 + (k % 2) * 3, 4, 'frenada');
      k++;
    }
    const stepS = night ? 150 : 230;
    for (let s = 0; s < T.L; s += stepS) add(s + 60, (Math.floor(s / stepS) % 2 ? 1 : -1), 9 + (Math.floor(s / 100) % 3) * 2, 4, 'recta');
    // túnel: cámaras colgadas del techo, alternando lados (las de fuera no ven dentro: world.solidAt)
    if (T.meta.tunnel) {
      const [a, b] = T.meta.tunnel; let n = 0;
      for (let s = a + 35; s < b - 10; s += 80) { const side = n++ % 2 ? 1 : -1; T.pos(s, side * (this.world.barrier(s, side) - 0.9), P); cams.push({ s: T.wrap(s), pos: new THREE.Vector3(P[0], P[1] + 6.2, P[2]), side, tag: 'tunel' }); }
    }
    // meta: una antes de la línea (se ve llegar el coche) y otra justo después, en el lado de la tribuna
    add(-70, 1, 12, 4, 'meta'); add(30, 1, 10, 4, 'meta');
    // pit lane
    for (const b of [T.pit.boxes[2], T.pit.boxes[7]]) { T.pos(b.s + 40, T.pit.wallD - 2, P); cams.push({ s: T.wrap(b.s + 40), pos: new THREE.Vector3(P[0], P[1] + 4, P[2]), side: -1, tag: 'boxes' }); }
    // cobertura: tramos de BIN m en los que cada cámara ve el coche (a menos de 210 m, sin nada en medio) y, como
    // mucho, dos cámaras por tramo: si una tercera ve lo mismo, sobra (antes en una recta cambiaba 3 veces).
    // Se quedan primero las de meta y curva; se descartan las que apenas ven un trozo.
    const BIN = this.BIN = 10, NB = this.NB = Math.ceil(T.L / BIN), tgt = new THREE.Vector3();
    for (const c of cams) {
      if (c.tag === 'boxes') continue;
      let run = [], best = [];
      for (let a = 250; a >= -50; a -= BIN) {           // a: cuánto le falta al coche para llegar a la cámara
        const sc = T.wrap(c.s - a); T.pos(sc, 0, P); tgt.set(P[0], P[1] + 0.8, P[2]);
        const ok = c.pos.distanceTo(tgt) < 210 && !this.world.losBlocked(c.pos, tgt);
        if (ok) run.push(Math.floor(sc / BIN) % NB); else run = [];
        if (run.length > best.length) best = run.slice();
      }
      c.cov = best;
    }
    const PRI = { meta: 0, curva: 1, tunel: 1, frenada: 2, recta: 3 }, count = new Uint8Array(NB), kept = [];
    for (const c of cams.filter((c) => c.tag !== 'boxes').sort((a, b) => PRI[a.tag] - PRI[b.tag] || b.cov.length - a.cov.length)) {
      if (c.cov.length < 7) continue;
      if (c.cov.every((b) => count[b] >= 2)) continue;
      for (const b of c.cov) count[b]++;
      c.covSet = new Set(c.cov); kept.push(c);
    }
    this.trackCams = kept.concat(cams.filter((c) => c.tag === 'boxes')).sort((a, b) => a.s - b.s);
  }
  // ¿ve esta cámara el tramo en el que está (o estará) el coche?
  covers(c, s) { return c.tag === 'boxes' || c.covSet.has(Math.floor(this.T.wrap(s) / this.BIN) % this.NB); }
  // metros que le quedan al coche dentro de lo que ve la cámara
  covLeft(c, s) { let m = 0; while (m < 320 && this.covers(c, s + m)) m += this.BIN; return m; }

  setType(t, manual = true) {
    if (!CAM_TYPES.includes(t)) return;
    if (manual) { this.auto = false; this.lockFocus = false; this.fight = null; this.wantLine = false; }
    if (t === 'free' && this.type !== 'free') {
      const cp = this.vis[this.focus.i].root.position;
      this.controls.target.copy(cp);
      this.cam.position.set(cp.x + 18, cp.y + 10, cp.z + 18);
    }
    this.type = t; this.controls.enabled = t === 'free'; this.first = true; this.trackCam = null; this.shotT = 0;
    this.changed();
  }
  setFocus(car, manual = true) {
    if (manual && !this.lockFocus) this.auto = false;
    if (car === this.focus) return;
    this.focus = car; this.first = true; this.trackCam = null; this.shotT = 0; this.changed();
  }
  setAuto(on) { this.auto = on; this.lockFocus = false; this.shotT = this.shotLen; this.holdFocus = 0; if (on && this.type === 'free') this.setType('track', false); this.changed(); }
  // realización automática pegada a un piloto: elige los planos, no el coche
  setAutoDriver(on) { this.auto = on; this.lockFocus = on; this.shotT = this.shotLen; if (on && this.type === 'free') this.setType('track', false); this.changed(); }

  onEvent(e) {
    // peso = interés; las salidas de pista pesan poco (no justifican dejar una buena pelea)
    const W = { retire: 16, spin: 14, off: 4, wide: 2, contact: 8 };
    if (e.type === 'mistake' || e.type === 'retire' || e.type === 'contact') {
      const k = e.type === 'mistake' ? e.kind : e.type;
      if (e.type === 'contact' && e.sev < 6) return;
      this.events.push({ car: e.car, w: W[k] || 6, big: k === 'retire' || k === 'spin' || (k === 'contact' && e.sev > 10), until: this.sim.t + (k === 'spin' || k === 'retire' ? 8 : 5) });
    }
    if (e.type === 'overtake') this.events.push({ car: e.car, w: 3 + 8 * posW(e.pos || e.car.pos), until: this.sim.t + 5 });
    if (e.type === 'pitstop' && this.sim.session?.id === 'RACE') this.events.push({ car: e.car, w: 2 + 6 * posW(e.car.pos), until: this.sim.t + 6, pit: true });
    if (e.type === 'fastest') this.events.push({ car: e.car, w: 4, until: this.sim.t + 4 });
    if (this.events.length > 40) this.events.splice(0, 10);
  }

  // ---- caos por el tiempo: el que se la juega con otra goma que casi nadie lleva (lluvia sobre lisos, lisos sobre húmedo)
  // interesa unas vueltas para ver cómo va; si va más rápido que los demás, más; si pierde mucho, deja de interesar
  gamble() {
    const sim = this.sim, W = sim.wx, now = sim.t;
    if (this._gbT != null && this._gbT <= now && now - this._gbT < 1) return this._gb;
    this._gbT = now; const m = this._gb = new Map();
    if (!W || (W.rain < 0.05 && W.wet < 0.05)) return m;
    const run = sim.cars.filter((c) => !c.out && !c.retired && !c.finished && c.state !== 'garage');
    const wetT = (c) => c.tyre.c === 'I' || c.tyre.c === 'W';
    const nW = run.filter(wetT).length;
    if (nW === 0 || nW === run.length) return m;
    const minWet = nW / run.length < 0.35, minSlick = nW / run.length > 0.65;
    if (!minWet && !minSlick) return m;
    const odd = run.filter((c) => (minWet ? wetT(c) : !wetT(c)) && c.tyre.age <= 5);
    const rest = run.filter((c) => (minWet ? !wetT(c) : wetT(c)) && c.lastLap > 0).map((c) => c.lastLap).sort((a, b) => a - b);
    const med = rest[rest.length >> 1];
    for (const c of odd) {
      let v = 5 + 6 * posW(c.pos);
      if (c.tyre.age >= 2 && c.lastLap > 0 && med) {
        const d = c.lastLap - med;
        if (d < -0.4) v *= 1.4 + Math.min(1, -d / 4);        // la apuesta sale bien: a verlo
        else if (d > 2.5) v = 0;                              // va mucho más lento: ya no interesa
        else if (d > 0.8) v *= 0.5;
      }
      if (v > 0) m.set(c, v);
    }
    return m;
  }

  // ---- interés de cada coche
  score(car) {
    const sim = this.sim, T = this.T, ss = sim.session;
    if (!ss || car.out || car.state === 'garage' || car.parked) return -1;
    let s = 0; const why = [];
    const race = ss.id === 'RACE';
    let battle = 0;
    if (race) {
      const started = ss.phase === 'green' || ss.phase === 'flag';
      const early = started && sim.t - sim.raceStart < 20;
      if (!started || early) s += car.pos === 1 ? 20 : car.pos <= 5 ? 6 - car.pos : 0;
      if (car.finished && this.sim.t - car.finishT < 6 && car.finishPos <= 3) { s += 25; why.push('meta'); }
      const gb = this.gamble().get(car);
      if (gb) { s += gb; why.push('lap'); }
      const ah = sim.carAheadOnTrack(car);
      if (ah && !car.inPit && !ah.inPit && started && !early && !car.finished) {
        const rel = T.ahead(car.s, ah.s);
        const gap = rel / Math.max(20, car.v);
        const lapDiff = Math.round((ah.dist - car.dist - rel) / T.L);
        if (rel > 0 && gap < 1.0 && lapDiff === 0 && !ah.retired) {
          // la pelea vale más cuanto más arriba: por la victoria, por el podio, por los puntos
          const w = posW(ah.pos);
          battle = (8 + 10 * (1 - gap) + (rel < 8 ? 5 : 0)) * w + 4 * w;
          s += battle; why.push('battle');
          if (rel < 8) why.push('side');
          if (car === this.focus || ah === this.focus) s += 1.5 + 3 * w;   // seguir con la misma pelea (más cuanto más arriba)
        }
        // se está acercando al de delante (a menos de 2 s) en las posiciones de arriba
        else if (rel > 0 && gap < 2.2 && lapDiff === 0 && ah.pos <= 6) { s += 5 * posW(ah.pos) * (2.2 - gap); why.push('chase'); }
      }
      if (car.mode === 'attack') s += 1.5 * posW(car.pos);
      // muy rápido ahora mismo (remontando): algo de prioridad
      if (car.lastLap && sim.fastest && car.lastLap < sim.fastest.t + 0.4 && car.lap > 1) { s += 2; why.push('fast'); }
      if (car.lap === sim.raceLaps - 1 && car.pos <= 3) s += 4;
      if (car.pos === 1) s += 1;                               // el líder solo, apenas
    } else if (car.lapKind === 'push' && !car.inPit) {
      // clasificación/libres: manda la vuelta lanzada, según lo buena que va
      s += 3;
      const best = sim.fastest?.t;
      if (car.delta != null && best) {
        const proj = best + car.delta;
        const cls = sim.classification(); let pp = cls.findIndex((c) => !(c.best < proj)); if (pp < 0) pp = cls.length;
        s += Math.max(0, 9 - pp * 1.1); why.push('lap');
        if (car.delta < 0) { s += 6; why.push('purple'); }
        const cut = !isFP(ss.id) ? SESSIONS_CUT[ss.id] : 0;
        if (cut && Math.abs(pp - cut) <= 2 && ss.dur - sim.t < 200) { s += 5; why.push('bubble'); }
        if (car.sector === 2) s += 2 + Math.max(0, 3 - Math.abs(car.delta) * 5);      // final de una vuelta buena
      } else if (!car.lapClean) s -= 3;
      else s += 1;
      if (car.secCol?.includes('purple')) { s += 2; why.push('purple'); }
      if (ss.id.startsWith('Q') && ss.phase === 'flag') s += 4;
      if (car === this.focus && car.lapClean) s += 5;              // no cortar una vuelta buena a medias
    } else if (car.lapKind === 'out') s += 0.5;
    else s -= 1;
    for (const ev of this.events) if (ev.car === car && sim.t < ev.until) { s += ev.w; why.push(ev.pit ? 'pit' : ev.big ? 'crash' : 'event'); }
    if (car.mistake?.type === 'spin') { s += 8; why.push('mistake'); }
    if (car.inPit && car.pitPhase === 'stop' && race) { s += 1 + 5 * posW(car.pos); why.push('pit'); }
    return { s, why, battle };
  }

  // ---- libres y clasificación: realización por historias
  // Cada coche en pista es una posible historia y se elige la de más valor y se sigue entera (la vuelta lanzada completa,
  // con los planos alternando dentro y fuera, la llegada a meta desde una cámara de meta y unos segundos para ver el tiempo).
  // Libres: lo que cuenta es cómo aprenden: quien está mejorando su propia vuelta (más si sube en la tabla), un error,
  // el tráfico (uno en vuelta rápida que se echa encima de otro) y, cuando no pasa nada, ir pasando por pilotos que hace
  // rato que no salen. Clasificación: la vuelta que va a mejorar la tabla y, sobre todo en Q1 y Q2, los que se juegan
  // quedar eliminados (los que están en la zona de corte o justo encima).
  storyOf(car, ctx) {
    const sim = this.sim, T = this.T, ss = sim.session, fp = isFP(ss.id);
    if (car.out || car.retired || car.state === 'garage' || car.parked) return null;
    const toLine = T.ahead(car.s, 0), frac = 1 - toLine / T.L;
    if (car.mistake && (car.mistake.type === 'spin' || car.mistake.type === 'off')) return { kind: 'mistake', v: car.mistake.type === 'spin' ? 16 : fp ? 7 : 8 };
    for (const ev of this.events) if (ev.car === car && sim.t < ev.until && ev.big) return { kind: 'mistake', v: 12 };
    if (car.inPit) {
      // salida de boxes: al principio de la sesión, un poco; luego apenas (no ir saltando de coche en coche por el pit lane)
      if (car.pitPhase === 'out' && T.ahead(car.s, T.pit.exitA) < 260) return { kind: 'pitexit', v: (sim.t < 150 ? 2.2 : 1.2) + (ctx.posNow(car) <= 5 ? 1 : 0) };
      return null;
    }
    const now = ctx.posNow(car), cut = ctx.cut;
    // en la zona de eliminación (o a dos puestos de ella) en Q1/Q2: interesa más todo lo que hace
    const danger = cut && (now > cut - 2) ? (now > cut ? 1 : 0.6) : 0;
    if (car.lapKind === 'push' && car.lapClean) {
      let v, p = null, good = true;
      if (car.delta != null && ctx.best) {
        const proj = ctx.best + car.delta;
        p = ctx.posOf(proj, car);
        const own = car.deltaOwn;
        if (isFinite(car.best) && (own != null ? own > 0.05 : proj > car.best + 0.05)) { good = false; v = 1.5 + 2.5 * danger; }   // no va a mejorar
        else {
          v = p === 1 ? 13 : p <= 3 ? 10 : p <= 6 ? 8 : p <= 10 ? 6 : 4;
          if (now > p) v += Math.min(fp ? 5 : 3, (now - p) * (fp ? 0.6 : 0.4));                 // sube puestos
          if (fp && own != null && own < -0.15) v += Math.min(3, -own * 3);                    // libres: aprende y mejora mucho
          if (cut && (now > cut || p > cut - 2)) v += (now > cut && p <= cut ? 6 : 4) + (ctx.late ? 4 : 0);   // se salva / se la juega
          if (car.delta < 0) v += 2;
        }
      } else if (!ctx.best) v = 7;                                                             // primeras vueltas lanzadas de la sesión
      else v = 3.5 + ctx.pace(car) + 3 * danger;                                              // aún sin referencia en esta vuelta
      v *= 0.55 + 0.45 * frac;                                                                 // cuanto más cerca de meta, más vale
      if (ctx.late && !fp) v *= 1.35;
      // tráfico: se le echa encima a uno más lento (a ver si le deja pasar)
      const ah = sim.carAheadOnTrack(car);
      if (ah && !ah.inPit && T.ahead(car.s, ah.s) < 160 && car.v > ah.v + 4 && (ah.lapKind !== 'push' || ah.mode === 'yield')) {
        v += fp ? 4 : 3;
        if (fp && T.ahead(car.s, ah.s) < 90) return { kind: 'traffic', v: v + 1, p, toLine, good, other: ah };
      }
      return { kind: toLine < 1100 && good ? 'finish' : 'hotlap', v, p, toLine, good };
    }
    // sin vuelta lanzada: vuelta de salida, tanda larga, enfriando
    let v = car.lapKind === 'out' ? 1.6 : car.lapKind === 'race' || car.lapKind === 'push' ? 1.4 : 0.6;
    v += ctx.pace(car) + (car.lapKind === 'out' ? 1.5 * danger : 0);
    return { kind: 'filler', v };
  }

  directSession() {
    const sim = this.sim, ss = sim.session, T = this.T;
    if (!ss || ss.id === 'RACE') return false;
    // sesión nueva: sim.t vuelve a 0 y todo lo guardado en tiempo de sesión es de la anterior (un qHold de 724 s
    // de Q1 dejaba el director clavado en un coche todo Q2 y Q3)
    if (this.storySess !== ss) {
      this.storySess = ss; this.qHold = 0; this.storyT = null; this.lastFill = undefined; this.seen = []; this.story = null; this.qLap = null; this.lineShot = -1;
      this.openCar = null; this.openDone = false; this.openWide = false;
    }
    // arranque: la realización se queda con el primero que sale de boxes durante toda su vuelta de salida, en vez de
    // ir saltando de un coche a otro según van saliendo
    if (!this.openDone) {
      if (!this.openCar) {
        const c = sim.cars.find((c) => c.state === 'track' && !c.out && !c.retired);
        if (c) { this.openCar = c; this.openLap = null; }
      }
      const c = this.openCar;
      if (c && this.openLap == null && !c.inPit) this.openLap = c.lap;     // la vuelta cuenta desde que pisa la pista
      if (c && ((this.openLap != null && c.lap !== this.openLap) || c.out || c.retired || c.state !== 'track' || sim.t > 240)) this.openDone = true;
      else if (c) {
        if (this.focus !== c) {
          this.focus = c; this.story = { kind: 'pitexit', car: c, t0: sim.t }; this.storyT = sim.t; this.qLap = c.lap; this.shotN = 0;
          // (en libres, el primer plano es una vista amplia del circuito y su entorno)
          this.seen[c.i] = sim.t; this.reason = 'pit'; if (isFP(ss.id) && !this.openWide) { this.openWide = true; this.cutTo('wide', 10); } else this.cutTo(this.sessionShot({ kind: 'pitexit' }));
        } else this.shotCycleS({ kind: 'filler', toLine: 1e9 });
        return true;
      }
    }
    const cls = sim.classification(), best = sim.fastest?.t;
    const cut = SESSIONS_CUT[ss.id] || 0, left = ss.dur - sim.t;
    const nPos = new Map(); cls.forEach((c, k) => nPos.set(c, isFinite(c.best) ? k + 1 : 99));
    const ctx = {
      best, cut, late: left < 200 || ss.phase === 'flag',
      posOf: (t, self) => { let p = 1; for (const c of cls) if (c !== self && c.best < t) p++; return p; },
      posNow: (c) => nPos.get(c) ?? 99,
      // los de arriba de la tabla (o del fin de semana) interesan algo más cuando no pasa nada
      pace: (c) => { const n = nPos.get(c) ?? 99; return n <= 3 ? 1.2 : n <= 10 ? 0.6 : 0; },
    };
    const f = this.focus, now = sim.t;
    // acaba de cerrar la vuelta: se queda a ver el tiempo
    if (f && f.lap !== this.qLap) { const was = this.qLap; this.qLap = f.lap; if (was != null && this.story?.kind !== 'filler' && this.story?.car === f) this.qHold = now + 4; }
    let top = null;
    const stories = [];
    for (const car of sim.cars) {
      const st = this.storyOf(car, ctx); if (!st) continue;
      st.car = car;
      // variedad: el relleno prefiere coches que hace rato que no salen
      if ((st.kind === 'filler' || st.kind === 'pitexit') && car !== f) st.v -= Math.max(0, 3 - (now - (this.seen[car.i] ?? -1e9)) / 40);
      stories.push(st);
      if (!top || st.v > top.v) top = st;
    }
    if (!top) return true;
    // viendo el tiempo del que acaba de cruzar: se aguanta, salvo que otra vuelta que cambia la clasificación (top 3 o
    // salvarse del corte) esté a punto de llegar a meta; entonces, tras 1,5 s, a por ella (antes se la perdía entera)
    if (this.qHold && now < this.qHold) {
      const hot = stories.find((x) => x.car !== f && x.kind === 'finish' && x.good && x.toLine < 260 && x.p != null &&
        (x.p <= 3 || (cut && x.p <= cut && ctx.posNow(x.car) > cut)));
      if (!hot || now < this.qHold - 2.5) { this.shotCycleS(null); return true; }
      this.qHold = 0; top = hot;
      this.story = { kind: hot.kind, car: hot.car, t0: now };
      this.focus = hot.car; this.storyT = now; this.qLap = hot.car.lap; this.lineShot = hot.car.lap; this.shotN = 0;
      this.seen[hot.car.i] = now; this.reason = 'lap';
      this.cutTo('track', 12, true);
      return true;
    }
    const cur = f ? stories.find((x) => x.car === f) : null;
    const curV = cur ? cur.v : -1;
    // tiempo siguiendo a este coche (no desde el último plano: los planos cambian cada pocos segundos)
    const held = (this.storyT != null && this.storyT <= now ? now - this.storyT : 1e9) * 1000;
    let go = false;
    if (!cur || !this.story) go = true;
    else if (top.car !== f) {
      if (top.kind === 'mistake' && top.v >= 12 && cur.kind !== 'mistake' && !(cur.kind === 'finish' && cur.toLine < 500 && cur.v > 8)) go = true;
      else if (cur.kind === 'hotlap' || cur.kind === 'finish') {
        // no dejar una vuelta buena a medias, salvo por otra que acaba ya y vale claramente más
        const bail = !cur.good && held > 4000;
        const steal = top.kind === 'finish' && top.toLine < 900 && top.v > curV + 3 && !(cur.kind === 'finish' && cur.toLine < 700) && held > 3500;
        go = bail || steal || (held > 5000 && top.v > curV + 6);
      } else go = held > (cur.kind === 'filler' || cur.kind === 'pitexit' ? 11000 : cur.kind === 'traffic' ? 6000 : 4000) && top.v > curV + 1.5 || (held > 20000 && top.v > curV - 0.5 && top.kind !== 'filler');
      if (!go && cur.kind === 'filler' && held > 16000 && !(this.lastFill <= now && now - this.lastFill < 16)) {
        // relleno largo: cambiar de coche para ver a otros
        const alt = stories.filter((x) => x.car !== f && (x.kind === 'filler' || x.kind === 'pitexit')).sort((x, y) => y.v - x.v)[0];
        if (alt) { top = alt; go = true; this.lastFill = now; }
      }
    }
    if (go && top.car !== f) {
      this.story = { kind: top.kind, car: top.car, t0: now };
      this.focus = top.car; this.storyT = now; this.qLap = top.car.lap; this.qHold = 0; this.lineShot = -1; this.shotN = 0;
      this.seen[top.car.i] = now;
      this.reason = { mistake: 'mistake', finish: 'lap', hotlap: 'lap', traffic: 'lap', pitexit: 'pit', filler: '' }[top.kind];
      this.cutTo(this.sessionShot(top));
      return true;
    }
    if (cur) { this.story = { ...(this.story || {}), kind: cur.kind, car: f }; this.seen[f.i] = now; }
    // llegada a meta: plano desde una cámara de meta (una vez por vuelta)
    if (cur && (cur.kind === 'finish' || cur.kind === 'hotlap') && cur.good && cur.toLine < 330 && this.lineShot !== f.lap) {
      this.lineShot = f.lap; this.cutTo('track', 12, true); return true;
    }
    this.shotCycleS(cur);
    return true;
  }

  // ---- carrera: peleas. Cada pareja a menos de 1,6 s es una pelea posible; se valora por la posición, lo cerca que
  // van, si el de detrás es más rápido (sus últimas vueltas), si lleva goma más blanda o más nueva y si tiene DRS.
  // Se elige una y se sigue entera (alternando los dos coches) hasta que se deshace; solo se deja por otra que valga
  // claramente más o, tras un buen rato, por variedad (y por un accidente gordo: eso lo lleva la lógica general)
  battles() {
    const sim = this.sim, T = this.T, out = [];
    const RANK = { S: 2, M: 1, H: 0, I: 1, W: 1 };
    const pace = (c) => { const L = c.laps, n = L.length; if (n < 2) return null; const a = L.slice(-2).filter((x) => x > 0); return a.length ? a.reduce((x, y) => x + y) / a.length : null; };
    for (const car of sim.cars) {
      if (car.out || car.retired || car.finished || car.inPit || car.state !== 'track') continue;
      const ah = sim.carAheadOnTrack(car);
      if (!ah || ah.retired || ah.finished || ah.inPit) continue;
      const rel = T.ahead(car.s, ah.s), gap = rel / Math.max(20, car.v);
      if (gap > 1.6 || Math.round((ah.dist - car.dist - rel) / T.L) !== 0) continue;
      const pa = pace(car), pb = pace(ah), dp = pa && pb ? Math.max(-1.5, Math.min(1.5, pb - pa)) : 0;   // + = el de detrás va más rápido
      const comp = (RANK[car.tyre.c] ?? 1) - (RANK[ah.tyre.c] ?? 1), age = Math.max(-1, Math.min(1, (ah.tyre.age - car.tyre.age) / 12));
      let v = (5 + 9 * (1 - gap / 1.6)) * (0.35 + posW(ah.pos)) + 4 * dp + 2.5 * comp + 2 * age + (car.drs ? 2 : 0) + (rel < 8 ? 4 : 0);
      if (dp < -0.7) v *= 0.6;                       // el de detrás es claramente más lento: no va a pasar nada
      out.push({ a: car, b: ah, v, gap, key: car.i < ah.i ? car.i * 100 + ah.i : ah.i * 100 + car.i });
    }
    return out;
  }

  directBattle() {
    const sim = this.sim, ss = sim.session, now = sim.t;
    if (!ss || ss.id !== 'RACE' || !(ss.phase === 'green' || ss.phase === 'flag') || now - (sim.raceStart ?? 0) < 20) { this.fight = null; return false; }
    // accidente o trompo gordo: manda la lógica general (y luego se vuelve a buscar pelea)
    for (const e of this.events) if (e.big && now < e.until && e.car !== this.focus && !(this.fight && e.car === this.fight.b)) { if (!this.fight || this.fight.v < 14 || e.w >= 16) { this.fight = null; return false; } }
    const list = this.battles();
    let F = this.fight;
    if (F) {
      let cur = list.find((b) => b.key === F.key);
      // la pelea sigue con otro: el que se mete entre ellos, o uno de los dos con el siguiente del tren
      if (!cur) { for (const b of list) if ((b.a === F.a || b.b === F.a || b.a === F.b || b.b === F.b) && (!cur || b.v > cur.v)) cur = b; if (cur) F.key = cur.key; }
      if (cur) { F.v = cur.v; F.a = cur.a; F.b = cur.b; F.lost = null; }
      else if ((F.lost ??= now) && now - F.lost > 5) F = this.fight = null;      // se ha deshecho: unos segundos más y fuera
    }
    // solo peleas que ya duran unos segundos (las que se hacen y deshacen en un momento hacían saltar la cámara)
    const age = this.bAge || (this.bAge = new Map()), live = new Set();
    for (const b of list) { live.add(b.key); if (!age.has(b.key)) age.set(b.key, now); }
    for (const k of age.keys()) if (!live.has(k)) age.delete(k);
    let best = null; for (const b of list) if (now - age.get(b.key) >= 4 && (!best || b.v > best.v)) best = b;
    if (F && best && best.key !== F.key) {
      const held = now - F.t0;
      if ((held > 20 && best.v > F.v * 1.4 + 4) || (held > 75 && best.v > F.v + 1) || (F.lost && now - F.lost > 2 && best.v > 6)) F = null;
    }
    if (!F) {
      if (!best || best.v < 6) { this.fight = null; return false; }
      F = this.fight = { ...best, t0: now, lost: null };
      this.shotT = 1e9;     // corte ya
    }
    if (this.focus !== F.a && this.focus !== F.b) this.shotT = 1e9;
    // la cámara trasera, solo en el de delante (en el de detrás no se ve la pelea)
    if (this.type === 'rear' && this.focus === F.a) this.shotT = 1e9;
    if (this.shotT > this.shotLen && performance.now() - (this.lastCut || 0) > 3500 || this.shotT > 1e8) {
      const r = Math.random(), chaser = this.focus !== F.a ? r < 0.6 : r < 0.4;   // alternar entre los dos
      const car = chaser ? F.a : F.b, q = Math.random();
      // preferencia: T-cam, pista y, en el de delante, la trasera (que enseña al que le persigue)
      const type = chaser ? (q < 0.45 ? 'tcam' : q < 0.85 ? 'track' : q < 0.93 ? 'cockpit' : 'chase')
        : (q < 0.55 ? (F.gap < 1.2 ? 'rear' : 'track') : q < 0.85 ? 'track' : 'tcam');
      this.focus = car; this.first = true; this.trackCam = null; this.type = type === this.type && type !== 'track' ? 'track' : type;
      this.shotT = 0; this.shotLen = 6 + Math.random() * 5; this.holdFocus = 8; this.reason = 'battle'; this.lastCut = performance.now();
      this.changed();
    }
    return true;
  }

  cutTo(type, len, line = false) {
    this.type = type; this.first = true; this.trackCam = null; this.shotT = 0; this.wantLine = line;
    this.shotLen = len || 5 + Math.random() * 4; this.lastCut = performance.now(); this.shotN = (this.shotN || 0) + 1;
    this.changed();
  }

  // plano para una historia: una vuelta lanzada alterna fuera (pista) y dentro (cockpit, T-cam, morro)
  sessionShot(st) {
    const r = Math.random(), n = this.shotN || 0;
    // vistas amplias: el circuito y lo que lo rodea (en libres, a menudo; en clasificación, alguna; nunca en el final de vuelta)
    const fp = isFP(this.sim.session?.id), calm = !st || ['filler', 'traffic', 'pitexit'].includes(st.kind) || (st.kind === 'hotlap' && st.toLine > 1500);
    if (calm && this.type !== 'wide' && Math.random() < (fp ? 0.3 : 0.08)) return 'wide';
    if (!st) return r < 0.45 ? 'track' : r < 0.8 ? 'tcam' : r < 0.9 ? 'chase' : 'heli';
    switch (st.kind) {
      case 'mistake': return r < 0.7 ? 'track' : 'heli';
      case 'pitexit': return r < 0.45 ? 'track' : r < 0.7 ? 'tcam' : 'heli';
      case 'traffic': return r < 0.45 ? 'track' : r < 0.8 ? 'tcam' : r < 0.9 ? (this.focus && this.chasedBy(this.focus) ? 'rear' : 'heli') : 'chase';
      case 'finish': case 'hotlap': {
        if (st.toLine < 330) return 'track';
        if (n % 2 === 0) return r < 0.8 ? 'track' : 'heli';
        // dentro del coche: la T-cam es la preferida
        return r < 0.7 ? 'tcam' : r < 0.85 ? 'cockpit' : r < 0.93 ? 'nose' : 'chase';
      }
      default: return r < 0.45 ? 'track' : r < 0.8 ? 'tcam' : r < 0.88 ? 'chase' : r < 0.94 ? 'heli' : (this.focus && this.chasedBy(this.focus) ? 'rear' : 'track');
    }
  }

  shotCycleS(cur) {
    if (this.shotT <= this.shotLen) return;
    if (this.wantLine && this.qHold && this.sim.t < this.qHold) return;   // viendo el tiempo: no cortar
    const st = cur || { kind: this.story?.kind || 'filler', toLine: 1e9 };
    let t = this.sessionShot(st);
    if (t === this.type && t !== 'track') t = 'track';
    this.cutTo(t, st.kind === 'filler' ? 6 + Math.random() * 5 : 5 + Math.random() * 4);
  }

  shotCycle() {
    if (this.shotT <= this.shotLen) return;
    const sc = this.score(this.focus);
    this.type = this.pickType(sc === -1 ? [] : sc.why); this.first = true; this.trackCam = null; this.shotT = 0; this.shotLen = 6 + Math.random() * 6;
    this.lastCut = performance.now();
    this.changed();
  }

  // ¿hay alguien pegado detrás? (entonces la trasera de este coche enseña algo)
  chasedBy(car, maxG = 45) { return !!this.chaser(car, maxG); }
  // el coche que va justo detrás (a menos de maxG metros), para la cámara trasera
  chaser(car, maxG = 45) {
    const T = this.T; let best = null, bg = maxG;
    for (const o of this.sim.cars) if (o !== car && o.state === 'track' && !o.inPit && !o.retired) { const g = T.rel(o.s, car.s); if (g > 3 && g < bg) { bg = g; best = o; } }
    return best;
  }

  // preferencia de planos: T-cam y pista sobre todo; la trasera, solo en el coche de delante (con uno pegado detrás)
  pickType(why) {
    const r = Math.random();
    const has = (w) => why.includes(w);
    const avoid = this.type;
    let t;
    if (this.sim.session?.id === 'RACE' && ['grid', 'lights'].includes(this.sim.session.phase)) return 'heli';
    if (this.sim.session?.id === 'RACE' && this.sim.t - (this.sim.raceStart ?? 0) < 12) return 'heli';
    const rear = this.chasedBy(this.focus, 30);   // (trasera: solo con uno bien pegado, que se vea grande)
    if (has('pit')) t = 'track';
    else if (has('mistake') || has('crash') || has('event')) t = r < 0.65 ? 'track' : 'heli';
    else if (has('side') || has('battle')) t = rear && r < 0.45 ? 'rear' : r < 0.7 ? 'tcam' : r < 0.93 ? 'track' : 'cockpit';
    else if (has('purple') || has('lap')) t = r < 0.45 ? 'tcam' : r < 0.82 ? 'track' : r < 0.92 ? 'cockpit' : 'chase';
    else t = rear && r < 0.35 ? 'rear' : r < 0.55 ? 'track' : r < 0.85 ? 'tcam' : r < 0.92 ? 'chase' : r < 0.96 ? 'cockpit' : r < 0.985 ? 'heli' : 'wide';
    if (t === avoid && t !== 'track') t = avoid === 'tcam' ? 'track' : 'tcam';
    if (t === 'rear' && !rear) t = 'tcam';
    return t;
  }

  direct(dt) {
    this.shotT += dt; this.holdFocus -= dt;
    this._acc = (this._acc || 0) + dt; if (this._acc < 0.4) return; this._acc = 0;
    // trasera sin nadie detrás (se ha quedado o ya ha pasado): fuera, no tiene gracia
    if (this.type === 'rear' && this.shotT > 1.2 && !this.chaser(this.focus, 60)) this.shotT = Math.max(this.shotT, this.shotLen + 1);
    // auto fijo en un piloto: solo cambia de plano
    if (this.lockFocus) {
      if (this.shotT > this.shotLen || (this.focus.mistake?.type === 'spin' && this.type !== 'track' && this.type !== 'heli' && this.shotT > 1.5)) {
        const sc = this.score(this.focus);
        this.type = this.pickType(sc === -1 ? [] : sc.why); this.first = true; this.trackCam = null; this.shotT = 0; this.shotLen = 5 + Math.random() * 6;
        this.changed();
      }
      return;
    }
    // clasificación: siempre en el coche que va en la vuelta más rápida (proyección con el delta en vivo)
    // libres y clasificación: historias
    if (this.directSession()) return;
    if (this.directBattle()) return;
    let best = null, bs = -1e9, cur = null;
    for (const car of this.sim.cars) {
      const sc = this.score(car); if (sc === -1) continue;
      if (car === this.focus) cur = sc;
      if (sc.s > bs) { bs = sc.s; best = { car, ...sc }; }
    }
    if (!best) return;
    const curS = cur ? cur.s : -1;
    // corte inmediato solo por un trompo o un accidente, y nunca dejando una pelea buena (salvo que el accidente sea gordo)
    const bigEv = best.why.includes('crash') || best.why.includes('mistake');
    const urgent = bigEv && best.car !== this.focus && !this.focus.mistake && (!cur || cur.battle < 14 || best.why.includes('crash') && best.s > curS + 10);
    // sin cortes seguidos: al menos 4 s entre planos salvo trompo/accidente
    if (!urgent && cur && performance.now() - (this.lastCut || 0) < 4000) return;
    if ((this.holdFocus <= 0 && best.car !== this.focus && best.s > curS + 2.5) || urgent || !cur) {
      this.focus = best.car; this.first = true; this.trackCam = null;
      this.type = this.pickType(best.why); this.shotT = 0; this.shotLen = 6 + Math.random() * 6; this.holdFocus = 8;
      this.reason = best.why[0] || '';
      this.lastCut = performance.now();
      this.changed();
    } else if (this.shotT > this.shotLen) {
      this.type = this.pickType(cur?.why || []); this.first = true; this.trackCam = null; this.shotT = 0; this.shotLen = 6 + Math.random() * 6;
      this.lastCut = performance.now();
      this.changed();
    }
  }

  update(dt) {
    if (this.auto) this.direct(dt);
    this.rig.update(dt);
  }
}
