// Cámaras: on-board (cockpit, T-cam, morro, trasera), persecución, helicóptero, cámaras de pista tipo TV
// y cámara libre. El director automático elige piloto y plano según lo que está pasando.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CameraRig } from './show/rig.js';
import { SESSIONS, isFP } from './sim.js';
import { RaceStories, posW } from './show/stories.js';
import { SHOW } from './show/signals.js';
import { camPrefs, minShot } from './show/prefs.js';

const SESSIONS_CUT = { Q1: SESSIONS.Q1.cut, Q2: SESSIONS.Q2.cut, Q3: 0 };

export const CAM_TYPES = ['chase', 'cockpit', 'tcam', 'nose', 'rear', 'heli', 'track', 'wide', 'free', 'aerial', 'kerb'];
export const CAM_LABEL = { chase: 'Exterior', cockpit: 'Cockpit', tcam: 'T-Cam', nose: 'Morro', rear: 'Trasera', heli: 'Dron', track: 'Pista', wide: 'Vista', free: 'Libre', aerial: 'Heli', kerb: 'Piano' };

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
    this.rig = new CameraRig(this); this.race = new RaceStories(this);
    this.events = []; this.seen = []; this.clock = 0; this.clockT = null; this.aim = null;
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
    const night = T.id === 'night' || T.id === 'neon', hK = night ? 5 : 0, oK = night ? 3 : 0;
    const add = (s, side, h, off, tag) => {
      h += hK; off = this.world.camOff ?? off + oK;
      if (this.world.sitioCamara) {
        const delta = [0, 4, -4, 8, -8, 12, -12].find(d => this.world.sitioCamara(T.wrap(s + d), side, off));
        if (delta == null) return;
        s = T.wrap(s + delta);
      }
      const B = this.world.barrier(s, side);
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
    // cobertura: tramos de BIN m en los que cada cámara ve el coche (a menos de 290 m, sin nada en medio) y, como
    // mucho, dos cámaras por tramo: si una tercera ve lo mismo, sobra (antes en una recta cambiaba 3 veces).
    // Se quedan primero las de meta y curva; se descartan las que apenas ven un trozo.
    const BIN = this.BIN = 10, NB = this.NB = Math.ceil(T.L / BIN), tgt = new THREE.Vector3();
    for (const c of cams) {
      if (c.tag === 'boxes') continue;
      let run = [], best = [];
      for (let a = 320; a >= -140; a -= BIN) {           // a: cuánto le falta al coche para llegar a la cámara
        const sc = T.wrap(c.s - a); T.pos(sc, 0, P); tgt.set(P[0], P[1] + 0.8, P[2]);
        const ok = c.pos.distanceTo(tgt) < 290 && !this.world.losBlocked(c.pos, tgt) && !this.world.treeBlocked?.(c.pos, tgt);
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
  covLeft(c, s) { let m = 0; while (m < 460 && this.covers(c, s + m)) m += this.BIN; return m; }

  setType(t, manual = true) {
    if (!CAM_TYPES.includes(t)) return;
    if (manual) { this.auto = false; this.lockFocus = false; this.fight = null; this.wantLine = false; }
    if (t === 'free' && this.type !== 'free') {
      const cp = this.vis[this.focus.i].root.position;
      this.controls.target.copy(cp);
      this.cam.position.set(cp.x + 18, cp.y + 10, cp.z + 18);
    }
    this.aim = null; this.type = t; this.controls.enabled = t === 'free'; this.first = true; this.trackCam = null; this.shotT = 0;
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
    if (e.type === 'overtake') this.passed = { a: e.car, b: e.other, at: this.clock };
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
    const outLap = car.lapKind === 'out' || car.lapKind === 'outFast';
    let v = outLap ? 1.6 : car.lapKind === 'race' || car.lapKind === 'push' ? 1.4 : 0.6;
    v += ctx.pace(car) + (outLap ? 1.5 * danger : 0);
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
    if (go && f && !f.out && this.rig.age < minShot() && top.kind !== 'mistake') return true;      // nada de planos de un segundo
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
    if (cur && (cur.kind === 'finish' || cur.kind === 'hotlap') && cur.good && cur.toLine < 400 && (this.rig.age > 2 || cur.toLine < 230) && this.lineShot !== f.lap) {
      this.lineShot = f.lap; this.cutTo('track', 12, true); return true;
    }
    this.shotCycleS(cur);
    return true;
  }

  cutTo(type, len, line = false) {
    this.type = type; this.first = true; this.trackCam = null; this.shotT = 0; this.wantLine = line; this.pack = false;
    this.shotLen = len || 5 + Math.random() * 4; this.lastCut = this.clock; this.shotN = (this.shotN || 0) + 1;
    this.changed();
  }

  // plano para una historia: una vuelta lanzada alterna fuera (pista) y dentro (cockpit, T-cam, morro)
  sessionShot(st) {
    const r = Math.random(), n = this.shotN || 0;
    // Clasificación: seguir la trazada a bordo y reservar la meta para la cámara de pista.
    if (/^Q[123]$/.test(this.sim.session?.id)) {
      if (st?.kind === 'mistake') return 'track';
      const flying = st?.kind === 'hotlap' || st?.kind === 'finish';
      if (flying && st.toLine < 400) return 'track';
      return r < (flying ? .85 : .7) ? 'tcam' : 'track';
    }
    // vistas amplias: el circuito y lo que lo rodea (en libres, a menudo; en clasificación, alguna; nunca en el final de vuelta)
    const fp = isFP(this.sim.session?.id), calm = !st || ['filler', 'traffic', 'pitexit'].includes(st.kind) || (st.kind === 'hotlap' && st.toLine > 1500);
    if (calm && this.type !== 'wide' && Math.random() < (fp ? 0.3 : 0.08)) return 'wide';
    const calmT = () => (r < 0.42 ? 'track' : r < 0.75 ? 'tcam' : r < 0.85 ? 'aerial' : r < 0.94 ? 'kerb' : r < 0.95 ? 'heli' : 'chase');
    if (!st) return calmT();
    switch (st.kind) {
      case 'mistake': return r < 0.8 ? 'track' : 'tcam';
      case 'pitexit': return r < 0.52 ? 'track' : r < 0.99 ? 'tcam' : 'heli';
      case 'traffic': return r < 0.45 ? 'track' : r < 0.8 ? 'tcam' : r < 0.9 ? (this.focus && this.chasedBy(this.focus) ? 'rear' : 'tcam') : 'chase';
      case 'finish': case 'hotlap': {
        if (st.toLine < 400) return 'track';
        if (n % 2 === 0) return r < 0.72 ? 'track' : r < 0.8 ? 'kerb' : r < 0.9 ? 'tcam' : 'aerial';
        // dentro del coche: la T-cam es la preferida
        return r < 0.7 ? 'tcam' : r < 0.85 ? 'cockpit' : r < 0.93 ? 'nose' : 'chase';
      }
      default: return calmT();
    }
  }

  shotCycleS(cur, force = false) {
    if ((this.shotT <= this.shotLen || this.rig.age < minShot()) && !force) return;      // (la cámara fija puede haber cambiado hace nada)
    if (this.wantLine && this.qHold && this.sim.t < this.qHold) return;   // viendo el tiempo: no cortar
    const st = cur || { kind: this.story?.kind || 'filler', toLine: 1e9 };
    let t = this.sessionShot(st);
    // Si vuelve a salir T-Cam, prolonga el plano sin reiniciar la cámara.
    if (t === 'tcam' && this.type === t && /^Q[123]$/.test(this.sim.session?.id)) {
      this.shotT = 0;
      return;
    }
    if (t === this.type && t !== 'track') t = 'track';
    this.cutTo(t, st.kind === 'filler' ? 6 + Math.random() * 5 : 5 + Math.random() * 4);
  }

  // ¿hay alguien pegado detrás? (entonces la trasera de este coche enseña algo)
  chasedBy(car, maxG = 45) { return !!this.chaser(car, maxG); }
  // el coche que va justo detrás (a menos de maxG metros), para la cámara trasera
  chaser(car, maxG = 45) {
    const T = this.T; let best = null, bg = maxG;
    for (const o of this.sim.cars) if (o !== car && o.state === 'track' && !o.inPit && !o.retired) { const g = T.rel(o.s, car.s); if (g > 3 && g < bg) { bg = g; best = o; } }
    return best;
  }

  // ¿conviene esperar para meter una repetición?
  busy(m) { return this.sim.session?.id === 'RACE' ? this.race.busy(m) : !!this.qHold && this.sim.t < this.qHold || ['finish', 'mistake'].includes(this.story?.kind); }
  storyChanged(S) { this.fight = S.kind === 'duel' || S.kind === 'hunt' ? { a: S.a, b: S.b, key: S.id, t0: this.sim.t, v: S.v, gap: S.gap } : null; SHOW.emit('story', S); }
  stationLost(left) { return this.auto && this.clockT == null && this.sim.session?.id === 'RACE' && this.race.stationLost(left); }
  mine() { return window.__app?.manager?.cars || []; }

  direct(dt) {
    this.shotT += dt / camPrefs.hold;      // duración elegida por el jugador, también a mitad de plano
    const ss = this.sim.session; if (!ss) return;
    if (ss.id === 'RACE') { this.race.update(dt); const S = this.race.story; if (S && this.fight) { this.fight.a = S.a; this.fight.b = S.b; this.fight.gap = S.gap; this.fight.v = S.v; } return; }
    this._acc = (this._acc || 0) + dt; if (this._acc < 0.3) return; this._acc = 0;
    if (this.type === 'rear' && this.shotT > 1.2 && !this.chaser(this.focus, 60)) this.shotT = Math.max(this.shotT, this.shotLen + 1);
    // auto fijo en un piloto: solo cambia de plano
    if (this.lockFocus) {
      const spin = this.focus.mistake?.type === 'spin', st = { kind: spin ? 'mistake' : this.focus.inPit ? 'pitexit' : this.focus.lapKind === 'push' ? 'hotlap' : 'filler', toLine: this.T.ahead(this.focus.s, 0) };
      if (this.shotT > this.shotLen && this.rig.age >= minShot() || (spin && this.onboard && this.shotT > 1.5)) this.shotCycleS(st, true);
      return;
    }
    this.directSession();
  }

  update(dt) {
    this.clock += dt;
    if (this.auto) this.direct(dt);
    this.rig.update(dt);
    const N = SHOW.now; N.cam = this.actualType || this.type; N.focus = this.focus;
    if (this.rig.snap) { N.cut++; if (this.clockT == null) SHOW.emit('cut', { type: N.cam, car: this.focus, replay: false }); }
  }
}
