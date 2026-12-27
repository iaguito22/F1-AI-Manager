// El operador trabaja en metros, segundos y ángulos. La cámara de TV, el dron y los
// soportes del coche comparten el encuadre del motivo, pero responden con inercias distintas.
import * as THREE from 'three';
import { CAM_MOUNTS } from '../carModel.js';
import { TEAMS } from '../teams.js';
import { clamp, tyreSignals } from './tyres.js';
import { camPrefs, minShot, widen } from './prefs.js';
import { SHOW } from './signals.js';

const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const TAU = Math.PI * 2, DEG = 180 / Math.PI;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const angle = x => x - Math.round(x / TAU) * TAU;
const isBoard = type => type === 'cockpit' || type === 'tcam' || type === 'nose' || type === 'rear';
// dos filtros en serie: quita la vibración sin quitar el movimiento de verdad
const calm = (o, x, k) => { o.a += (x - o.a) * k; o.b += (o.a - o.b) * k; return o.b; };
const TAIL = 1.6, TAIL_LOW = 1.3;      // segundos que una cámara fija sigue al coche después de que pase
const lens = (width, dist, aspect) => 2 * DEG * Math.atan(width / (2 * Math.max(.1, dist) * aspect));

export class CameraRig {
  constructor(d) {
    this.d = d; this.cam = d.cam; this.T = d.T;
    this.p = [0, 0, 0]; this.signals = {};
    for (const k of ['front', 'target', 'offset', 'future', 'side', 'test', 'goal', 'look', 'centre', 'lead', 'spring', 'path', 'vel', 'last', 'lastAim', 'dir', 'pan', 'right', 'top']) this[k] = new THREE.Vector3();
    this.rotation = new THREE.Quaternion(); this.inverse = new THREE.Quaternion(); this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.mount = { yaw: { a: 0, b: 0 }, pitch: { a: 0, b: 0 }, roll: { a: 0, b: 0 } };
    this.hiddenT = 0; this.rate = 1;
    this.clock = 0; this.age = 0; this.lastSide = 0; this.serial = 0;
    this.drone = new THREE.Vector3(); this.low = { pos: new THREE.Vector3() };
    this.flight = { pos: new THREE.Vector3() };
    this.safe = { pos: new THREE.Vector3() };
    this.cache = new Map();
    for (const station of d.trackCams) {
      if (station.tag === 'boxes') continue;
      for (const bin of station.cov) {
        if (!this.cache.has(bin)) this.cache.set(bin, []);
        this.cache.get(bin).push(station);
      }
    }
  }

  point(s, off, h, out) {
    this.T.pos(s, off, this.p);
    return out.set(this.p[0], this.p[1] + h, this.p[2]);
  }

  // Los cortes son discontinuidades reales. Luz puede invalidar su histórico y el audio
  // puede descartar la velocidad radial del micrófono anterior.
  cut() {
    this.snap = true; this.age = 0;
    this.cam.userData.cut = ++this.serial;
    this.d.lastLensCut = this.clock;
    this.cam.up.copy(UP);
  }

  update(dt) {
    const d = this.d, T = this.T, sim = d.sim, car = d.focus, V = d.vis[car?.i];
    if (!V) return;
    const cam = this.cam, root = V.root, p = root.position;
    root.updateMatrixWorld();
    this.car = car; this.pos = p; this.V = V;
    this.front.copy(Z).applyQuaternion(root.quaternion);
    this.centre.copy(p); this.centre.y += .61;
    this.clock += dt; this.age += dt;
    // El filtro sigue al coche a velocidad de simulación. A 8× no puede ir ocho coches por detrás.
    const now = d.clockT ?? sim.t;
    const renderTime = d.clockT ?? d.renderTime ?? now;
    const delta = renderTime - (this.simT ?? renderTime);
    this.step = clamp(delta > 0 ? delta : d.clockT != null ? 0.0005 : dt, 0, .15); this.simT = renderTime;
    // segundos de carrera por segundo real: a 4× un plano fijo dura la cuarta parte
    this.rate = d.clockT != null ? clamp(SHOW.now.rate || 1, .2, 2) : clamp(globalThis.window?.__app?.speed || 1, 1, 16);
    const race = sim.session?.id === 'RACE', launch = now - (sim.raceStart ?? now);
    let kind = d.type;
    if (kind !== 'free') {
      if (car.state === 'garage' || car.out) kind = 'garage';
      // la cámara del box ya está puesta cuando el coche llega: se ve entrar y clavarse, sin otro corte al pararse
      else if (car.inPit && !isBoard(kind) && (car.pitPhase === 'stop' || car.pitPhase === 'in' && T.rel(car.s, T.pit.boxes[Math.max(0, TEAMS.indexOf(car.team))].s) < 58 && (d.first || this.index !== car.i || this.kind === 'pit' || this.age > 2.2))) kind = 'pit';
      else if (kind === 'heli' && race && (car.state === 'grid' || launch < (d.auto ? 0 : 3.1))) kind = 'grid';
      else if (kind === 'track' && race && !d.holdCam && (car.state === 'grid' || launch >= 0 && launch < (d.auto && d.reason === 'lights' ? 4.1 : 1.75))) kind = 'front';
      else if (kind === 'heli' && race && !d.lockFocus && (d.pack || launch < 10 && d.clockT == null)) kind = 'pack';
      else if ((kind === 'heli' || kind === 'aerial' || kind === 'wide') && !car.inPit && (T.inTunnel(car.s) || d.first && T.inTunnel(car.s + 2.6 * car.v) ||
        !d.first && this.index === car.i && this.request === kind && this.kind === 'track' && this.age < minShot())) kind = 'track';      // (al salir del túnel no se corta enseguida)
    }
    if (d.reason === 'scOut' && d.auto && d.clockT == null && kind === 'track' && sim.sc) kind = 'sc';
    const change = d.first || this.index !== car.i || this.request !== d.type || kind !== this.kind || delta < -.005 || delta > 3;
    this.snap = false;
    if (change) {
      this.cut(); this.retry = 0; this.check = 0; this.hiddenT = 0;
      this.index = car.i; this.request = d.type; this.kind = kind; this.safeMode = false;
      d.trackCam = null; d.station = null;
    }
    cam.up.copy(UP);
    this.dt = dt;
    this.other = this.companion();
    this.distance = 0;
    let fov;
    switch (kind) {
      case 'garage': case 'pit': fov = this.boxes(kind); break;
      case 'cockpit': case 'tcam': case 'rear': case 'nose': fov = this.onboard(kind); break;
      case 'heli': case 'aerial': case 'wide': fov = this.fly(kind); break;
      case 'sc': fov = this.safetyShot(); break;
      case 'grid': case 'pack': case 'front': fov = this.start(kind, launch); break;
      case 'kerb': case 'track': fov = this.tv(kind === 'kerb'); break;
      case 'free': {
        const c = d.controls;
        // sigue al coche; en el modo foto, conservando a dónde apunta
        this.offset.copy(p).sub(d.freeAnchor || c.target); d.freeAnchor?.copy(p);
        c.target.add(this.offset); cam.position.add(this.offset); c.update(); if (d.photoRoll) cam.rotateZ(d.photoRoll);
        fov = d.photoFov ?? 55; break;
      }
      default: fov = this.chase();
    }
    if (this.redone) { this.redone = false; return; }   // (ya lo ha dejado todo puesto el plano nuevo)
    const actual = this.fallback || kind;
    d.actualType = actual === 'pack' || actual === 'grid' ? 'heli' : actual === 'pit' || actual === 'garage' || actual === 'front' || actual === 'sc' ? 'track' : actual;
    this.fallback = null;
    if (kind !== 'free' && !isBoard(kind)) fov = widen(fov);
    // La distancia publicada no añade otra pasada de render.
    const range = this.distance || cam.position.distanceTo(this.centre);
    cam.focus = this.snap ? range : cam.focus + ease(15, this.step) * (range - cam.focus);
    const near = actual === 'wide' ? 1.8 : actual === 'aerial' ? .9 : actual === 'heli' ? .3 : actual === 'track' ? clamp(range * .008, .12, 1.2) : .064;
    d.fov = fov;
    if (Math.abs(cam.fov - fov) > .003 || near !== cam.near) {
      cam.near = near; cam.fov = fov; cam.updateProjectionMatrix();
    }
    d.first = false;
  }

  // el realizador ha cambiado de plano a mitad del cálculo: se hace el nuevo en este mismo fotograma
  redo() { this.fallback = null; this.depth = (this.depth || 0) + 1; this.update(0); this.depth--; this.redone = true; return this.d.fov; }
  // ¿ha puesto el realizador otro plano? Dos veces como mucho por fotograma
  lost(left) { return (this.depth || 0) < 2 && this.d.stationLost(left); }

  companion() {
    const d = this.d, c = this.car;
    const fight = d.fight, b = fight && (c === fight.a ? fight.b : c === fight.b ? fight.a : null);
    if (b && !b.out && !b.inPit && !b.retired && Math.abs(this.T.rel(c.s, b.s)) < 125) return b;
    if (c.inPit || c.retired || c.mistake?.type === 'spin') return null;
    let near = null, dist = 20;
    for (const other of d.sim.cars) {
      if (c === other || other.inPit || other.retired || other.out || other.state !== 'track') continue;
      const gap = Math.abs(this.T.rel(c.s, other.s));
      if (gap < dist) { near = other; dist = gap; }
    }
    return near;
  }

  // El coche de seguridad saliendo a pista: cámara fija en la valla, delante de él; pasa y se va.
  safetyShot() {
    const S = this.d.sim.sc, T = this.T, at = this.scPos ||= this.centre.clone(), i = T.idx(S.s), W = this.d.world;
    this.other = null; this.car = Object.assign(this.scCar ||= {}, { v: S.v, s: S.s, d: S.d });
    this.point(S.s, S.d, .75, this.centre); this.pos = this.centre; this.front.set(T.tx[i], 0, T.tz[i]);
    if (this.snap || T.rel(this.scAt, S.s) > 32) {
      const far = -Math.sign(S.d || T.pit.d) || 1;
      for (let k = 0; k < 6; k++) {
        const side = k % 2 ? -far : far, s = T.wrap(S.s + 74 - 14 * (k >> 1)); this.scAt = s;
        this.point(s, side * Math.min(T.hwAt(s) + 2.5, T.wall(s, side) - .8), k > 3 ? 6 : 2.3, at);
        if (!W.losBlocked(at, this.centre)) break;
      }
      if (!this.snap) this.cut();
    }
    this.cam.position.copy(at);
    return this.compose(17, 0, .05, true);
  }

  boxes(kind) {
    const c = this.car, d = this.d, T = this.T, cam = this.cam, pit = kind === 'pit';
    const box = T.pit.boxes[Math.max(0, TEAMS.indexOf(c.team))];
    const high = d.type === 'heli' || d.type === 'aerial';
    const side = d.sim.cars.find(o => o.team === c.team)?.i === c.i ? 1 : -1;
    // tres sitios para la misma parada, por turnos: delante, detrás y a ras de suelo con teleobjetivo
    if (this.snap) this.boxView = ((this.boxView ?? -1) + 1) % 3;
    const w = [[8.2, 3.2, 3.5, 38], [-8.4, 3.3, 3.1, 38], [13.5, 2.6, 1.3, 25]][this.boxView || 0];
    if (pit) this.point(box.s + (high ? -1.65 : w[0]), high ? box.d - 0.4 : T.pit.d + w[1], high ? 12.8 : w[2], cam.position);   // (por encima de los mecánicos)
    else this.point(box.s + side * (isBoard(d.type) ? 7 : .8), isBoard(d.type) ? -43 : -30.5, isBoard(d.type) ? 3.6 : 2.6, cam.position);
    cam.lookAt(this.centre);
    return pit ? (high ? 42 : w[3]) : isBoard(d.type) ? 62 : 50;
  }

  start(kind, launch) {
    const d = this.d, T = this.T, sim = d.sim, cam = this.cam;
    if (kind === 'front') {
      // a ras de suelo delante de la primera fila, con un tele: toda la parrilla apretada
      const g = T.grid[0].s;
      this.point(g + 46 - Math.min(6, this.age * .6), 1.6, 2.5, cam.position);
      this.point(g - 22, -.2, .9, this.look); cam.lookAt(this.look);
      return 16 + 9 * clamp(launch / 1.7);
    }
    if (kind === 'grid') {
      const grid = T.grid, t = Math.min(13, sim.t);
      this.point(grid[grid.length - 1].s - 62 + 1.64 * t, 1.4, 17.4 - .39 * t, cam.position);
      this.point(grid[0].s - 64 + this.car.v * .5, 0, .7, this.look);
      cam.lookAt(this.look);
      return 28 - .27 * t;
    }
    // Salida: el eje lo define el pelotón, sin heredar los cambios de dirección del líder.
    let n = 0;
    this.target.set(0, 0, 0);
    for (const c of sim.raceOrder || sim.cars) {
      if (c.out || c.retired) continue;
      this.target.add(d.vis[c.i].root.position);
      if (++n === 9) break;
    }
    if (!n) return this.chase();
    this.target.multiplyScalar(1 / n);
    const s = this.car.s - 26, i = T.idx(s);
    const yaw = Math.atan2(T.tx[i], T.tz[i]);
    if (this.snap) this.heading = yaw;
    this.heading += angle(yaw - this.heading) * ease(1.7, this.step);
    const f = this.dir.set(Math.sin(this.heading), 0, Math.cos(this.heading));
    const side = this.side.set(f.z, 0, -f.x);
    const cross = clamp((launch - 3) / 7);
    // por delante del pelotón y mirando atrás: se les ve venir a todos. Si algo tapa, por detrás; y si no, más arriba.
    if (this.snap) this.packWay = -1;
    const spot = (k) => { const back = k % 2, up = k > 1 ? 12 : 0; this.goal.copy(back ? this.target : this.centre).addScaledVector(f, back ? -50 + cross * 14 : 40 - cross * 4).addScaledVector(side, (back ? 9 : -10) + 12 * cross); this.goal.y += (back ? 19 : 14) + up + 3 * cross; };
    if (this.packWay < 0 || (this.check -= this.dt) < 0) {
      this.check = .2; const was = this.packWay; this.packWay = -1;
      for (const k of [was, 0, 1, 2, 3]) if (k >= 0) { spot(k); if (!this.d.world.losBlocked(this.goal, this.centre)) { this.packWay = k; break; } }
      if (this.packWay < 0) return this.safety(); if (was >= 0 && was !== this.packWay) this.cut();
    }
    this.clearSafety(); spot(this.packWay);
    cam.position.lerp(this.goal, this.snap ? 1 : ease(8, this.step));
    this.look.copy(this.target); if (this.packWay % 2) this.look.addScaledVector(f, 8); else this.look.lerp(this.centre, .66);
    cam.lookAt(this.look);
    return (this.packWay % 2 ? 40 : 34) + 4 * cross;
  }

  chase() {
    const c = this.car, cam = this.cam, f = this.front, T = this.T;
    const { trackS, speed, slide, roll } = this.V;
    const spin = c.mistake?.type === 'spin', v = clamp(speed / 88);
    const yaw = Math.atan2(f.x, f.z) - (spin ? slide : 0);
    if (this.snap || this.cyaw == null) this.cyaw = yaw;
    this.cyaw += angle(yaw - this.cyaw) * ease(spin ? 4 : 9, this.step);
    this.dir.set(Math.sin(this.cyaw), 0, Math.cos(this.cyaw));
    const length = 7.7 + .9 * v;
    cam.position.copy(this.pos).addScaledVector(this.dir, -length);
    cam.position.y += 2.05 + .27 * (1 - v) + (T.lerp(T.y, trackS - length) - T.lerp(T.y, trackS));
    this.look.copy(this.pos).addScaledVector(this.dir, 4.7);
    this.look.y += .71 + 4.7 * f.y;
    cam.lookAt(this.look);
    cam.rotateZ(.18 * (roll || 0));
    return 57 + 8 * v;
  }

  wing(V) {
    const box = new THREE.Box3(), part = new THREE.Box3(), inv = new THREE.Matrix4().copy(V.body.matrixWorld).invert(), m = new THREE.Matrix4();
    V.body.updateWorldMatrix(true, true); inv.copy(V.body.matrixWorld).invert(); box.makeEmpty();
    V.levels?.[0].rear.traverse(o => { if (!o.isMesh) return; o.geometry.boundingBox || o.geometry.computeBoundingBox(); box.union(part.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))); });
    return box.isEmpty() ? { y: 1.04, z: -2.7 } : { y: box.max.y, z: box.min.z };
  }

  onboard(kind) {
    const c = this.car, T = this.T, cam = this.cam, V = this.V;
    const m = CAM_MOUNTS[kind], rear = kind === 'rear', driver = kind === 'cockpit', nose = kind === 'nose';
    const sig = tyreSignals(T, c, this.signals), shake = camPrefs.shake;
    const v = clamp(V.speed / 85), steer = Math.sign(T.k[T.idx(c.s)] || c.steer || 1);
    const g = clamp((c.alat || 0) * steer / 43 + sig.transfer * .3, -1.2, 1.2);
    const longitudinal = clamp((c.a || 0) / 42, -1.25, 1.25);
    const mix = this.snap ? 1 : ease(driver ? 4.5 : 6, this.step);
    this.lat = (this.lat || 0) * (1 - mix) + g * mix;
    this.ax = (this.ax || 0) * (1 - mix) + longitudinal * mix;
    const road = sig.kerb * .9 + sig.rough + sig.lock * .45 + clamp((c.tyre?.flat ?? 0) * 6) * .32;
    this.shock = Math.max(road, this.snap ? 0 : (this.shock || 0) * Math.exp(-this.step * 13));
    // Ondas por debajo de 10 Hz y ligadas al tiempo. Atadas a los metros de pista pasaban de 60 Hz en recta y a 60 imágenes
    // por segundo eran un temblor sin forma. Sobre el piano, la cámara del morro transmite más que el casco.
    const t = this.simT, j = c.i * .47;
    const wave = .6 * Math.sin(t * 27 + j) + .4 * Math.sin(t * 43 - .6), strike = Math.sin(t * 58 + j);
    const amp = shake * (nose ? 1.3 : driver ? .7 : 1) * (.0011 * v * v + .0046 * this.shock * Math.sqrt(v));
    const y = amp * (wave + strike * this.shock), x = amp * .4 * Math.cos(t * 33 + j);
    const body = V.body.matrixWorld; this.steady(shake);
    if (rear) {
      // Sobre el borde de salida del alerón (se mide en cada modelo): por delante de él, tapaba un tercio del cuadro.
      const wing = V.camWing ||= this.wing(V);
      cam.position.set(x, wing.y + .075 + y, wing.z + .10);
      const ch = this.d.chaser(c, 58), point = ch && this.d.vis[ch.i]?.root.position;
      let pan = 0, pitch = -.038;
      if (point) {
        const delta = this.offset.copy(point).sub(this.centre);
        const dist = Math.max(1, delta.length());
        delta.applyQuaternion(this.inverse.copy(this.rotation).invert());
        pan = clamp(delta.x / dist, -.47, .47) * .83;
        pitch = clamp((delta.y - .54) / dist, -.19, .035);
      }
      const k = this.snap ? 1 : ease(8, this.step);
      this.rearPan = (this.rearPan || 0) * (1 - k) + pan * k;
      this.rearPitch = (this.rearPitch || 0) * (1 - k) + pitch * k;
      this.look.copy(cam.position).add(this.offset.set(this.rearPan * 9, this.rearPitch * 9, -9));
    } else {
      cam.position.set(...m.pos);
      cam.position.x += x - this.lat * (driver ? .025 : .002);
      cam.position.y += y + (driver ? .009 * this.ax : 0);
      cam.position.z -= this.ax * (driver ? .037 : .003);
      this.look.set(...m.look);
      this.look.x += (driver ? .22 : .03) * this.lat + 1.8 * x;
      this.look.y += (driver ? .07 : .014) * this.ax + y * 1.72;
    }
    // el sitio lo marca la carrocería (no la atraviesa); la dirección, el soporte amortiguado
    this.look.sub(cam.position).applyQuaternion(this.rotation); cam.position.applyMatrix4(body); this.look.add(cam.position);
    cam.up.copy(UP).applyQuaternion(this.rotation);
    cam.lookAt(this.look);
    cam.rotateZ((driver ? -.018 : -.0024) * this.lat + x * .49);
    this.distance = rear ? 12 : 22 + 15 * v;
    return rear ? 48 : nose ? 66 + 5.5 * v : m.fov;
  }

  // El soporte no va atornillado a la carrocería: lo que cabecea, balancea y culea por encima de ~1 Hz le llega muy rebajado.
  // El rumbo se filtra respecto a la pista, así la cámara no llega tarde a las curvas.
  steady(shake) {
    const V = this.V, T = this.T, M = this.mount, k = this.snap ? 1 : ease(13, this.step), raw = .07 * shake;
    const e = this.euler.setFromQuaternion(V.body.getWorldQuaternion(this.rotation), 'YXZ');
    const track = Math.atan2(T.lerp(T.tx, V.trackS), T.lerp(T.tz, V.trackS)), rel = angle(e.y - track);
    if (this.snap) for (const [o, x] of [[M.yaw, rel], [M.pitch, e.x], [M.roll, e.z]]) o.a = o.b = x;
    M.yaw.a = rel - angle(rel - M.yaw.a); M.yaw.b = rel - angle(rel - M.yaw.b);      // un trompo da la vuelta entera
    const soft = (o, x, max) => { const f = calm(o, x, k), d = x - f; return x - max * Math.tanh(d * (1 - raw) / max); };
    e.set(soft(M.pitch, e.x, .035), track + soft(M.yaw, rel, .05), soft(M.roll, e.z, .05), 'YXZ');
    this.rotation.setFromEuler(e);
  }

  // Vista de seguridad de una cámara solicitada sin línea de visión. Nunca se muestra
  // el último fotograma del plano anterior ni se cambia el botón elegido por el usuario.
  safety() {
    if (!this.safeMode) { this.cut(); this.safeMode = true; }
    this.fallback = 'chase';
    return this.chase();
  }
  clearSafety() {
    if (this.safeMode) { this.cut(); this.safeMode = false; }
  }

  // Colocación de vuelo en coordenadas del mundo. En las zonas estrechas se prueba
  // también la vertical de la propia calzada. Los ensayos se hacen por tiempo, no por FPS.
  fly(kind) {
    const d = this.d, T = this.T, c = this.car, cam = this.cam, wide = kind === 'wide', heli = kind === 'aerial';
    const step = this.step, yaw = Math.atan2(this.front.x, this.front.z);
    const side = this.lastSide || (T.k[T.idx(c.s + 40)] >= 0 ? 1 : -1);
    const span = wide ? 152 : heli ? 84 : 17.5;
    const h = wide ? 88 : heli ? 35 : this.tight ? 5 : 4;      // (el rival va lejos: casi en fila con los dos y algo más alto)
    const world = d.world;
    if (this.snap) {
      this.heading = yaw; this.flightSide = side; { const rel = d.fight && this.other ? T.rel(c.s, this.other.s) : 0; this.tight = Math.abs(rel) > 12; this.lead3 = !heli && !wide && (d.sim.wx?.wet > .25 || (this.tight ? rel < 0 : Math.random() < .42)); }      // en mojado, por delante: detrás solo hay agua
      this.check = 0; this.flank = 0; this.boom = 1; this.lift = 0;
      this.vel.set(0, 0, 0);
    }
    const s = this.flightSide;
    this.heading += clamp(angle(yaw - this.heading), -1.5, 1.5) * ease(wide ? .22 : heli ? .39 : .94, step);
    const orbit = s * (heli ? 1.18 : wide ? 1.54 : (this.lead3 ? this.tight ? .4 : .78 : this.tight ? 2.76 : 2.45) + (this.tight ? .16 : .42) * Math.sin(this.age * .42 - .6));
    const azimuth = this.heading + orbit;
    const radius = span * (1 + .11 * Math.sin(this.age * .65));
    const target = this.target.copy(this.centre), hidden = (a, b) => world.losBlocked(a, b) || !!world.treeBlocked?.(a, b);
    const candidate = (az, r, lift) => {
      this.goal.set(target.x + Math.sin(az) * r, target.y + h + lift, target.z + Math.cos(az) * r);
      if (c.inPit && !wide) this.offGarages(this.goal);
      this.goal.y = Math.max(this.goal.y, world.groundY(this.goal.x, this.goal.z) + 3);
      if (wide || heli) return;
      // el dron vuela sobre la calzada; si el giro lo saca de ella, sube por encima de vallas y pianos
      const n = world.nearest(this.goal.x, this.goal.z, 4), out = n.i >= 0 ? n.d - T.hw[n.i] - 2 : 8;
      if (out > 0) this.goal.y = Math.max(this.goal.y, target.y + h + Math.min(7, out * 1.1));
    };
    this.check -= this.dt;
    if (this.check <= 0) {
      this.check = wide ? .25 : .13;
      const prev = this.flank;
      this.point(c.s + (heli ? .7 : .35) * c.v, c.d * .75, .76, this.future);      // el helicóptero tarda más en apartarse
      // Se conserva una solución válida antes de cambiar de lado. Evita la oscilación
      // entre fachadas al bordear una manzana o atravesar una pasarela.
      // Al entrar se busca primero un sitio desde el que se le siga viendo dentro de dos segundos y medio.
      let found = false;
      for (let pass = this.snap ? 0 : 1; pass < 2 && !found; pass++) for (let k = -1; k < 7; k++) {
        const mode = k < 0 ? prev : k;
        if (k === prev) continue;
        const offset = [0, .63, -.65, .05, .86, -1.3, .12][mode] * s;
        const boom = [1, .84, .93, .53, .42, .69, .14][mode];
        const rise = [0, 3, 5, 8, 7, 9, 4][mode];
        candidate(azimuth + offset, radius * boom, rise);
        if (hidden(this.goal, target) || heli && this.eaves(this.goal, target)) continue;
        if (mode < 6) {
          this.test.copy(this.goal).add(this.offset.copy(this.future).sub(target));
          if (hidden(this.test, this.future)) continue;
        }
        if (!pass) {
          let shut = false;
          for (const w of [1.2, 2.4]) { this.point(c.s + w * c.v, c.d * .6, .76, this.look); this.test.copy(this.goal).add(this.offset.copy(this.look).sub(target)); if (shut = hidden(this.test, this.look)) break; }
          if (shut) continue;
        }
        this.flank = mode; this.boom = boom; this.lift = rise; this.azOff = offset;
        found = true; break;
      }
      this.flightOK = found;
    }
    // Una pasarela o un árbol que tapan un instante no son motivo para cortar; un edificio, sí.
    if (this.safeMode && this.age < minShot()) return this.safety();
    if (!this.flightOK && (this.snap || this.safeMode || this.hiddenT > .9)) {
      if (!this.snap && !this.safeMode && this.age < minShot() && this.hiddenT < 1.6) { /* aguanta */ }
      else { if (!this.snap && !this.safeMode && this.lost(0)) return this.redo(); return this.safety(); }
    }
    this.clearSafety();
    candidate(azimuth + this.azOff, radius * this.boom, this.lift + .92 * Math.sin(this.age * .58));
    // Muelle amortiguado con anticipación de la trayectoria. Solución analítica estable
    // incluso al acelerar el juego. El helicóptero tarda más en cambiar de rumbo.
    const omega = wide ? 1.42 : heli ? 2.52 : 5.35;
    if (this.snap) {
      this.drone.copy(this.goal);
      this.vel.copy(this.front).multiplyScalar(c.v * (wide ? .22 : heli ? .62 : .94));
    } else {
      this.point(this.V.trackS + this.V.speed / omega * (wide ? .82 : 1.65), this.V.trackD, .61, this.lead);
      this.goal.add(this.lead.sub(this.centre));
      const decay = Math.exp(-omega * step);
      this.offset.copy(this.drone).sub(this.goal);
      this.spring.copy(this.vel).addScaledVector(this.offset, omega);
      this.drone.copy(this.goal).addScaledVector(this.offset, decay).addScaledVector(this.spring, step * decay);
      this.vel.addScaledVector(this.spring, -omega * step).multiplyScalar(decay);
      const max = span * 1.7;
      if (this.drone.distanceTo(this.pos) > max + h) { this.drone.lerp(this.goal, .8); this.cut(); }
    }
    this.drone.y = Math.max(this.drone.y, this.pos.y + h * .7);
    if (c.inPit && !wide) this.offGarages(this.drone);
    cam.position.copy(this.drone);
    if (this.check + this.dt >= (wide ? .25 : .13)) this.shut = hidden(cam.position, target);
    this.hiddenT = this.shut ? this.hiddenT + this.dt : 0;
    if (this.shut && this.flightOK && this.hiddenT > (this.age < minShot() ? 1.6 : .8)) {
      candidate(azimuth + this.azOff, radius * this.boom, this.lift);
      this.drone.copy(this.goal); cam.position.copy(this.goal); this.hiddenT = 0; this.shut = false; this.cut();
    }
    const frame = this.compose(wide ? 195 : heli ? (this.other ? 60 : 46) : 22, wide ? 0 : .46, .06, false);
    if (!wide && !heli) {
      const turn = clamp(angle(yaw - this.heading), -.9, .9);
      cam.rotateZ(.037 * turn + .003 * Math.sin(this.age * 1.8));
    }
    return frame;
  }

  // En la calle de boxes el dron se queda siempre del lado de la pista: nunca entra en los garajes.
  offGarages(p) {
    const T = this.T, i = this.d.world.nearest(p.x, p.z, 4).i; if (i < 0) return;
    const d = (p.x - T.x[i]) * T.lx[i] + (p.z - T.z[i]) * T.lz[i], k = T.pit.d - 5 - d; if (k > 0) { p.x += T.lx[i] * k; p.z += T.lz[i] * k; }
  }

  // Desde el helicóptero no basta con ver el coche: el tejado de una tribuna puede taparle todo el asfalto de delante.
  eaves(from, target) {
    const dx = from.x - target.x, dz = from.z - target.z, k = 8 / Math.max(8, Math.hypot(dx, dz)), q = this.near ||= target.clone();
    q.set(target.x + dx * k, target.y, target.z + dz * k); return this.d.world.losBlocked(from, q);
  }

  // Tamaño de plano en el plano focal: un coche longitudinal y uno de perfil ocupan
  // anchos distintos. Proyectar también el rival en vertical resuelve horquillas y peraltes.
  compose(baseWidth, amount, anticipation, fixed) {
    const d = this.d, speed = this.V.speed, cam = this.cam, p = cam.position;
    const dist = p.distanceTo(this.centre), step = this.step;
    this.dir.copy(this.centre).sub(p).normalize();
    this.right.crossVectors(this.dir, UP).normalize();
    this.top.crossVectors(this.right, this.dir);
    const lateral = Math.abs(this.right.dot(this.front));
    let width = baseWidth + (fixed ? 4.1 * lateral : 0), minWidth = fixed ? 10 + lateral * 5 : 14;
    const otherPos = this.other && d.vis[this.other.i]?.root.position;
    this.offset.set(0, 0, 0);
    if (otherPos && amount) {
      this.offset.copy(otherPos).sub(this.pos);
      // Lo que cuenta es lo que separa a los dos en pantalla: el rival se lleva al plano focal por su línea de visión.
      // Con un teleobjetivo de frente caben juntos aunque haya 80 m entre ellos; de perfil, no, y se deja de intentar.
      this.offset.add(this.centre).sub(p);
      const far = Math.max(.1, this.offset.length()), depth = Math.max(.25 * far, this.offset.dot(this.dir)), near = dist / depth;
      const facing = clamp((this.offset.dot(this.dir) / far - .55) / .25);
      this.offset.multiplyScalar(near).add(p).sub(this.centre);
      const spread = Math.max(Math.abs(this.offset.dot(this.right)), cam.aspect * Math.abs(this.offset.dot(this.top))) * 1.38 + clamp((near - 1) * 2.6, 0, 8);
      const own = 6.2 + lateral * 3.8, limit = fixed ? 30 + 18 * lateral : baseWidth > 30 ? 90 : 38;
      const weight = facing * clamp((limit - own - spread) / (limit * .28));
      minWidth = Math.max(minWidth, own + spread * weight);
      width = Math.max(width, minWidth + 1.8);
      this.offset.multiplyScalar(amount * weight);
    }
    this.pan.lerp(this.offset, this.snap ? 1 : ease(7, step));
    // Aire por delante del coche, y hacia donde va a girar: la curva entra en cuadro antes que él.
    const lead = Math.min(width * .13, speed * anticipation), i = this.T.idx(this.V.trackS + speed * .5);
    this.side.copy(this.front);
    if (!this.car.inPit && this.car.mistake?.type !== 'spin') this.side.x += this.T.tx[i], this.side.z += this.T.tz[i];
    this.target.copy(this.centre).add(this.pan).addScaledVector(this.side.normalize(), lead);
    this.target.y += fixed ? .18 : .05;
    // Cabeza fluida: retardo corto con velocidad aprendida y límite de error en el
    // visor. No arrastra el plano en las frenadas ni se adelanta en la salida de curva.
    if (this.snap) {
      this.look.copy(this.target); this.lastAim.copy(this.target); this.path.copy(this.front).multiplyScalar(speed);
    }
    this.test.copy(this.target).sub(this.lastAim).multiplyScalar(1 / Math.max(.002, step)).clampLength(0, 110);
    this.path.lerp(this.test, ease(11, step)); this.lastAim.copy(this.target);
    this.look.addScaledVector(this.path, step * .88).lerp(this.target, ease(17, step));
    this.look.sub(this.target).clampLength(0, width * .046).add(this.target);
    cam.lookAt(this.look);
    this.distance = Math.max(1, p.distanceTo(this.look));
    const aim = lens(width, this.distance, cam.aspect);
    const safe = lens(minWidth, this.distance, cam.aspect);
    const prediction = fixed ? clamp(this.dir.dot(this.front) * speed * -.085 / Math.max(6, dist), -.2, .22) : 0;
    const target = Math.log(clamp(aim * (1 + prediction), 2.65, 78));
    this.zoom = this.snap ? Math.log(aim) : this.zoom + clamp((target - this.zoom) * ease(10, step), -step * 2.6, step * 3.25);
    return clamp(Math.max(safe, Math.exp(this.zoom)), 2.65, 78);
  }

  visible(cam, lead, kerb = false) {
    const c = this.car, T = this.T;
    const W = this.d.world, shut = (b) => W.losBlocked(cam.pos, b) || !!W.treeBlocked?.(cam.pos, b);
    if (shut(this.centre)) return false;
    // A partir del punto de giro predecir la trazada, sin prolongar en recta el volante actual.
    const ds = Math.min(lead, Math.max(0, T.rel(c.s, cam.s) + (kerb ? 0 : 14)));
    if (ds < 3 || c.inPit) return true;
    const future = c.s + ds, offset = c.line?.[T.idx(future)] ?? c.d;
    this.point(future, c.d + (offset - c.d) * clamp(ds / 46), .74, this.future);
    return !shut(this.future);
  }

  // Cámaras a ras de piano y soportes en las vallas llenan huecos entre torres.
  // El punto de anclaje se conserva inmóvil durante toda la pasada.
  fixed(low, preferred) {
    const c = this.car, T = this.T, station = low ? this.low : this.safe;
    const corner = T.corners[T.nextCorner[T.idx(c.s)]];
    const apex = T.ahead(c.s, corner.apex);
    const reach = clamp(c.v * (low ? 2.4 : 3), low ? 55 : 80, low ? 165 : 230);
    const apexOK = low && apex > reach * .72 && apex < reach * 1.33;
    const side = apexOK ? corner.dir : preferred || Math.sign(c.d) || corner.dir;
    for (let k = 0; k < (low ? 4 : 8); k++) {
      const dir = k % 2 ? -side : side;
      const s = T.wrap(c.s + (k < 2 && apexOK ? apex + 2.4 : reach * (1 - .22 * (k >> 1))));
      let off = dir * Math.min(T.hwAt(s) + (low ? .4 : 2.5), T.wall(s, dir) - .8);
      let h = low ? .34 : T.inTunnel(s) ? 4.65 : k >= 4 ? 5.3 : 7.7;
      if (c.inPit) { off = T.pit.wallD - 1.1; h = low ? .61 : 3.75; }
      this.point(s, off, h, station.pos);
      station.s = s; station.side = dir; station.tag = low ? 'piano' : 'muro';
      if (!this.visible(station, reach * .55, low)) continue;
      return station;
    }
    return null;
  }

  tail(low) { return (low ? TAIL_LOW : this.d.wantLine ? 1.8 : TAIL) * Math.max(1, camPrefs.hold); }
  // segundos reales que esta cámara seguirá viendo al coche
  left(station, low) {
    const c = this.car, v = Math.max(20, c.v), a = this.T.rel(c.s, station.s) + v * this.tail(low);
    return Math.min(a, station.covSet ? this.d.covLeft(station, c.s) : 1e9) / v / this.rate;
  }

  choose(low, avoid) {
    const d = this.d, T = this.T, c = this.car;
    const preferred = this.clock - (this.axisTime || -100) < 14 ? this.lastSide : 0;
    if (low) return this.fixed(true, preferred);
    const bin = Math.floor(T.wrap(c.s) / d.BIN) % d.NB;
    const list = c.inPit ? d.trackCams : this.cache.get(bin) || [];
    const toLine = T.ahead(c.s, 0), finish = d.wantLine && (toLine < 420 || toLine > T.L - 18);
    // la llegada se ve desde el muro, pasada la línea: el coche crece bajo el pórtico con la grada detrás
    if (finish && !c.inPit) {
      const L = this.lineCam ||= { pos: this.centre.clone(), tag: 'linea', s: 36, side: Math.sign(T.pit.d) || -1 };
      this.point(L.s, L.side * Math.min(T.hwAt(L.s) + 2.4, T.wall(L.s, L.side) - .7), 2.9, L.pos);
      if (L !== avoid && T.rel(c.s, L.s) > 20 && this.visible(L, 0)) return L;
    }
    let best = null, top = -Infinity;
    for (const cam of list) {
      if (cam === avoid || (cam.tag === 'boxes') !== !!c.inPit) continue;
      const a = T.rel(c.s, cam.s);
      if (a < -8 || a > (finish ? 450 : d.aim ? 360 : 310)) continue;
      const remain = c.inPit ? a + 15 : Math.min(a + this.tail(false) * Math.max(20, c.v), d.covLeft(cam, c.s));
      if (!finish && remain < Math.max(20, c.v * .83)) continue;
      const aim = d.aim && !c.inPit ? T.ahead(c.s, d.aim.s) : 0, at = aim > 0 && aim < 420 ? T.rel(d.aim.s, cam.s) : null;
      const plan = at != null && d.covers(cam, d.aim.s) ? 130 - 1.1 * Math.abs(at - 40) : 0;       // que vea la frenada, un poco más allá
      const score = plan + Math.min(remain, 5 * Math.max(c.v, 27)) - .19 * Math.abs(a - c.v * 3)
        - (!finish && !c.inPit && remain < 3 * this.rate * Math.max(20, c.v) ? 170 : 0)      // un plano de un segundo no es un plano
        + (cam.side === preferred ? 46 : 0) + (cam.tag === 'curva' ? 12 : 0)
        + (finish && cam.tag === 'meta' ? 95 - Math.abs(T.rel(cam.s, 30)) : 0) - (c.inPit ? 0 : this.apart(cam.pos));
      if (score <= top || !this.visible(cam, .73 * c.v) || !this.visible(cam, .2 * c.v)) continue;
      best = cam; top = score;
    }
    // si la mejor torre lo pierde enseguida, un soporte en la valla más adelante da el plano entero
    if (best && (finish || this.left(best, false) >= minShot())) return best;
    const wall = this.fixed(false, preferred);
    return wall && (!best || this.left(wall, false) > this.left(best, false)) ? wall : best;
  }

  // cuánto se separarían en pantalla los dos del duelo vistos desde aquí: mejor la torre que los apila que la que solo ve a uno
  apart(from) {
    const c = this.car, o = this.d.fight && this.other; if (!o) return 0;
    const a = this.point(c.s + .7 * c.v, c.d, .6, this.test).sub(from), b = this.point(o.s + .7 * o.v, o.d, .6, this.look2 ||= a.clone()).sub(from), A = a.length(), cos = a.dot(b) / Math.max(1, A * b.length());
    return cos < .3 ? 60 : 60 * clamp((A * Math.sqrt(1 - Math.min(1, cos * cos)) / cos * 1.38 - 10) / 24);
  }

  tv(wantLow) {
    let low = wantLow && (!this.d.trackCam || this.d.trackCam === this.low);
    const d = this.d, c = this.car, T = this.T, cam = this.cam;
    let station = d.trackCam;
    this.check -= this.dt;
    if (d.holdCam && !low) { if (station !== d.holdCam) { station = d.trackCam = d.holdCam; station.pit = !!c.inPit; this.lastSide = station.side; this.safeMode = false; } }
    else if (station) {
      const a = T.rel(c.s, station.s);
      if (this.check <= 0) { this.check = .11; this.shut = !this.visible(station, c.v * .16, low); }
      this.hiddenT = this.shut ? this.hiddenT + this.dt * this.rate : 0;
      // tapado un momento (un poste, un árbol): se aguanta. Tapado de verdad: siguiente cámara.
      const lost = a < -Math.max(low ? 9 : 14, c.v * this.tail(low)) || a > (d.wantLine ? 460 : 370) ||
        (c.inPit !== !!station.pit && this.age > minShot()) || this.hiddenT > (this.age < minShot() ? .9 : .4);
      if (lost) {
        // Si un decorado acaba de tapar la posición, sostener el siguiente ángulo
        // y no encadenar dos o tres intentos de teleobjetivo en un segundo.
        if (!low && this.age < .92 && d.auto) this.retry = this.clock + 2.1;
        station = null;
      }
    }
    if (!station) {
      if (this.clock < this.retry || this.safeMode && this.age < minShot()) return this.safety();
      low = wantLow; station = this.choose(low, d.trackCam);
      if (low && !station) { low = false; station = this.choose(false, d.trackCam); }
      // la cámara siguiente (o la primera, si el plano nace ya corto) apenas lo vería: que decida el realizador
      const left = station ? this.left(station, low) : 0;
      if ((this.snap ? left < minShot() && !d.wantLine : d.trackCam) && this.lost(left)) return this.redo();
      if (!station) { d.trackCam = null; this.retry = this.clock + 1.6; return this.safety(); }
      station.pit = !!c.inPit;
      d.trackCam = station;
      this.check = .13; this.safeMode = false; this.hiddenT = 0; this.shut = false;
      if (!this.snap) this.cut();
      this.lastSide = station.side; this.axisTime = this.clock;
    }
    cam.position.copy(station.pos);
    const dist = cam.position.distanceTo(this.pos);
    let width = (low ? 14 : 17) + Math.max(0, dist - 56) * .03;
    if (c.inPit) width *= .87;
    if (station.tag === 'linea') width = 17 + Math.min(12, dist * .04);
    else if (d.wantLine) width *= 1.14;
    return this.compose(width, low ? .25 : .45, low ? .026 : .055, true);
  }
}

