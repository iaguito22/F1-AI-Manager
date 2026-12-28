// La física y las señales se leen de sim.sc. El modelo también se usa en el estudio.
import { buildSafety } from './car/safety.js';

export class SafetyCar {
  constructor(scene, T) {
    this.T = T;
    this.P = [0, 0, 0];
    this.Q = [0, 0, 0];
    this.model = buildSafety();
    this.root = this.model.root;
    this.root.visible = false;
    this.speed = 0;
    scene.add(this.root);
  }

  capture(S) {
    this.source = S;
    if (S) Object.assign(this.prev ||= {}, { s: S.s, d: S.d, v: S.v, yaw: S.yaw });
  }

  update(dt, sim, alpha = 1, hide = false) {
    let S = sim.sc;
    const root = this.root, T = this.T;
    root.visible = !!S && !S.off && !hide;
    if (!root.visible) return;
    const p = this.prev;
    if (alpha < 1 && this.source === S && Math.abs(T.rel(p.s, S.s)) < 5) {
      const pose = this.pose ||= {};
      pose.s = T.wrap(p.s + T.rel(p.s, S.s) * alpha);
      pose.d = p.d + (S.d - p.d) * alpha;
      pose.yaw = p.yaw + (S.yaw - p.yaw) * alpha;
      pose.v = p.v + (S.v - p.v) * alpha;
      pose.lights = S.lights;
      S = pose;
    }
    const s = S.s, P = this.P, Q = this.Q;
    T.pos(T.wrap(s + 2), S.d, P); const y1 = P[1]; T.pos(T.wrap(s - 2), S.d, P); const grade = (y1 - P[1]) / 4;
    T.pos(s, S.d, Q);
    root.position.set(Q[0], Q[1], Q[2]);
    root.rotation.set(-Math.atan(grade), Math.atan2(T.lerp(T.tx, s), T.lerp(T.tz, s)) + S.yaw, Math.abs(S.d) < T.hwAt(s) + 0.5 ? -T.lerp(T.bank, s) : 0, 'YXZ');
    const steer = Math.atan(T.lerp(T.k, s) * 2.825) + S.yaw;
    this.model.update(S.v, dt, steer, sim.t, S.lights, S.v < this.speed - 1.8*dt);
    this.speed = S.v;
    return S;
  }
}
