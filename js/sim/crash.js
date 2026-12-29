// Accidentes: desde que el coche deja de conducirse hasta que se para del todo. Nada se coloca a mano: conserva la velocidad y el
// giro que llevaba, y de ahí en adelante manda el sólido rígido (js/physics/rigid.js). Las piezas saltan según el golpe que recibe cada una.
import { DT } from './const.js';
import { newBody, stepBody, twist, yawOf, upOf, groundOf, CAR, CG } from '../physics/rigid.js';

const HALF = [2.8, 0.97], IZ = 1.74, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const reach = (h) => Math.abs(Math.sin(h)) * HALF[0] + Math.abs(Math.cos(h)) * HALF[1];

export class Crash {
  clearWreck(car) {
    car.wreck = null; car.lost = 0; car.fly = car.qx = car.qy = car.qz = car.qw = car.grind = 0;
    car.dentF = car.dentB = car.dentL = car.dentR = 0; car.vs = null;
  }

  // kick: { up, roll } empujón vertical y de balanceo cuando una rueda se sube a otra; wheel: la que se rompe
  startWreck(car, { up = 0, roll = 0, wheel = -1 } = {}) {
    if (car.wreck || car.inPit) return;
    const v = car.v, h = car.psi + car.beta, side = car.d >= 0 ? 1 : -1;
    // que no empiece dentro del muro
    const over = side * car.d + reach(h) - this.T.wallIn(car.s, side);
    if (over > 0) { car.d -= side * over; car.dev -= side * over; car.jumpD = (car.jumpD || 0) - side * over; }
    car.wreck = newBody({ s: car.s, d: car.d, z: CG, yaw: h, v: [v * Math.cos(car.psi), v * Math.sin(car.psi), up], spin: [roll, 0, clamp(car.yawRate, -6, 6)] }, CAR);
    car.mistake = null; car.wreck.lastV = v; car.wreck.lastW = car.yawRate;
    if (car.parts.fw >= 0.92) car.wreck.off |= 0x30;
    if (wheel >= 0) this.loseWheel(car, wheel, v * 0.2);
  }

  loseWheel(car, j, hard) {
    const b = car.wreck; if (car.lost >> j & 1) return;
    car.lost |= 1 << j; b.off |= 1 << j;
    const [x, y] = CAR.discs[j].p, h = yawOf(b), rx = x * Math.cos(h) - y * Math.sin(h), ry = x * Math.sin(h) + y * Math.cos(h);
    this.damage(car, 'susp', 1);
    this.emit({ type: 'wheelOff', car, wheel: j, s: b.s + rx, d: b.d + ry, z: b.z + 0.1, yaw: h, v: [b.vx - b.wz * ry, b.vy + b.wz * rx, Math.max(0.5, b.vz) + Math.min(4, hard * 0.22)], roll: car.v / 0.36 });
  }

  // golpe nuevo de un apoyo: qué rompe y dónde se arruga la carrocería
  wreckHit(car, o, vn, kind, side) {
    const b = car.wreck;
    if (kind === 'g') {                                       // cae al suelo
      if (o.id < 4 && vn > 7.5) this.loseWheel(car, o.id, vn);
      else if (o.id > 3 && vn > 3) { if (o.id === 7 || o.id === 8) this.damage(car, 'rw', vn * 0.12); if (o.id < 7) this.damage(car, 'fw', vn * 0.1); }
      return;
    }
    if (vn > 3 && this.t - (b.wallT ?? -9) > 0.25) { b.wallT = this.t; this.emit({ type: 'contact', car, wall: true, sev: vn }); this.barrierHit(car, side, vn); }
    const k = Math.min(1, (vn - 2) / 17); if (k <= 0) return;
    if (o.id < 4) {
      if (vn > 8.5) this.loseWheel(car, o.id, vn); else this.damage(car, 'susp', vn * 0.06);
      if (o.id & 1) car.dentR = Math.max(car.dentR, k * 0.7); else car.dentL = Math.max(car.dentL, k * 0.7);
    } else if (o.id < 7 || o.id === 19) { car.dentF = Math.max(car.dentF, k); this.damage(car, 'fw', vn * 0.12); }
    else if (o.id < 9 || o.id === 13) { car.dentB = Math.max(car.dentB, k); this.damage(car, 'rw', vn * 0.1); }
    else if (o.p[1] > 0.1) car.dentL = Math.max(car.dentL, k); else if (o.p[1] < -0.1) car.dentR = Math.max(car.dentR, k);
    if (car.parts.fw >= 0.92) b.off |= 0x30;
    if (car.parts.rw >= 0.81) b.off |= 0x180;
  }

  wreckStep(car) {
    const T = this.T, b = car.wreck, wet = Math.min(1, this.wx.wet), v0 = car.v;
    // lo que otro coche le haya hecho en este paso (empujones, alcances)
    b.s = car.s; b.d = car.d;
    if (car.v !== b.lastV) { if (b.lastV > 0.5) { const k = car.v / b.lastV; b.vx *= k; b.vy *= k; } else b.vx += car.v - b.lastV; }
    if (car.yawRate !== b.lastW) twist(b, CAR, 0, 0, car.yawRate - b.lastW);
    stepBody(T, b, CAR, DT, groundOf(T, wet), (o, vn, kind, side) => this.wreckHit(car, o, vn, kind, side));
    const v = Math.hypot(b.vx, b.vy), h = yawOf(b);
    car.dPrev = car.d; car.s = b.s; car.d = b.d; car.dist += b.ds; car.vs = b.ds / DT; car.dev = b.d - car.line[T.idx(b.s)];
    car.v = b.lastV = v; car.yawRate = b.lastW = b.wz; car.psi = v > 0.4 ? Math.atan2(b.vy, b.vx) : 0; car.yaw = car.psi;
    car.beta = car.slide = Math.atan2(Math.sin(h - car.psi), Math.cos(h - car.psi));
    car.fly = b.z - CG; car.qx = b.qx; car.qy = b.qy; car.qz = b.qz; car.qw = b.qw; car.grind = b.grind;
    car.a = (v - v0) / DT; car.alat = 0; car.throttle = 0; car.brake = v > 0.5 ? 1 : 0; car.gear = 0; car.rpm *= 0.97; car.pitch = car.roll = 0; car.rideHeight = 0.065;
    const down = upOf(b) > 0.6 && car.fly < 0.12;
    car.lock = down ? Math.min(1, v / 8) : 0;
    for (let j = 0; j < 4; j++) { const w = car.w[j]; w.lock = down && !(car.lost >> j & 1) ? car.lock : 0; w.omega *= 0.9; w.slip = 0; w.ang = down ? car.beta : 0; w.load = down ? 2200 : 0; w.susp = 0; }
    if (car.parts.susp > 0.5) car.deltaSteer += ((car.i & 1 ? 0.3 : -0.3) - car.deltaSteer) * Math.min(1, DT * 6);   // dirección partida
    car.steer = car.deltaSteer * 2.2;
    if (b.still > 0.5 || b.t > 25) { car.v = b.lastV = car.vs = car.yawRate = b.lastW = car.lock = car.grind = 0; for (const w of car.w) w.lock = w.omega = w.ang = 0; car.parked = true; }
  }

  // Golpe contra el muro del que se sale: choque de la esquina que llega primero. Frena, rebota poco y, según dónde pegue, gira el coche
  wallBounce(car, side) {
    const h = car.psi + car.beta, c = Math.cos(h), n = Math.sin(h); let rx = 0, ry = -9;
    for (const x of [-HALF[0], HALF[0]]) for (const y of [-HALF[1], HALF[1]]) { const e = side * (x * n + y * c); if (e > ry) { ry = e; rx = x * c - y * n; } }
    ry *= side;
    let vx = car.v * Math.cos(car.psi), vy = car.v * Math.sin(car.psi), w = car.yawRate;
    const vn = side * (vy + w * rx); if (vn <= 0) return 0;
    const J = 1.18 * vn / (1 + rx * rx / IZ), F = Math.min(0.32 * J, Math.abs(vx)) * Math.sign(vx);
    vy -= side * J; vx -= F; w += (-side * J * rx + F * ry) / IZ;
    car.v = Math.hypot(vx, vy); car.psi = clamp(Math.atan2(vy, vx), -1.4, 1.4); car.beta = h - car.psi; car.yawRate = clamp(w, -7, 7);
    car.yaw = car.psi; car.slide = car.beta;
    if (n * side > 0.25) car.dentF = Math.min(1, Math.max(car.dentF, (vn - 5) / 22)); else if (n * side < -0.25) car.dentB = Math.min(1, Math.max(car.dentB, (vn - 5) / 22));
    else { const f = side * Math.sign(c) > 0 ? 'dentL' : 'dentR'; car[f] = Math.min(1, Math.max(car[f], (vn - 5) / 26)); }
    return vn;
  }

  // La grúa: lo engancha, lo endereza en el aire, lo pasa por encima de la valla y lo deja detrás
  hoist(car) {
    const T = this.T, side = car.parkSide || (car.parkSide = car.d >= 0 ? 1 : -1), goal = side * (T.wallIn(car.s, side) + 3), left = goal - car.d, there = Math.abs(left) < 0.05;
    const i = T.idx(car.s), floor = T.yb[i] - T.y[i];           // (desde un tramo elevado lo baja a la calle)
    car.fly += there ? Math.max((floor < 0 ? -2.2 : -0.7) * DT, Math.min(0, floor - car.fly)) : clamp(3.4 - car.fly, -0.9 * DT, 0.9 * DT);
    if (car.qw || car.qz) {
      const h = Math.hypot(car.qz, car.qw) || 1, k = car.fly > 0.8 || there ? Math.min(1, DT * 1.4) : 0;
      car.qx -= car.qx * k; car.qy -= car.qy * k; car.qz += (h > 0.02 ? car.qz / h - car.qz : 0) * k; car.qw += (h > 0.02 ? car.qw / h - car.qw : 1 - car.qw) * k;
      const l = Math.hypot(car.qx, car.qy, car.qz, car.qw); car.qx /= l; car.qy /= l; car.qz /= l; car.qw /= l;
    }
    if (car.fly > 3 && !there) { const dd = clamp(left, -1.3 * DT, 1.3 * DT); car.d += dd; car.dev += dd; }
    car.dPrev = car.d;
  }
}
