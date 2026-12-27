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

  update(dt, sim, lead = 0, hide = false) {
    const S = sim.sc, root = this.root, T = this.T;
    root.visible = !!S && !S.off && !hide;
    if (!root.visible) return;
    const s = T.wrap(S.s + S.v * lead), P = this.P, Q = this.Q, i = T.idx(s);
    T.pos(T.wrap(s + 2), S.d, P); const y1 = P[1]; T.pos(T.wrap(s - 2), S.d, P); const grade = (y1 - P[1]) / 4;
    T.pos(s, S.d, Q);
    root.position.set(Q[0], Q[1], Q[2]);
    root.rotation.set(-Math.atan(grade), Math.atan2(T.lerp(T.tx, s), T.lerp(T.tz, s)) + S.yaw, Math.abs(S.d) < T.hwAt(s) + 0.5 ? -T.bank[i] : 0);
    const steer = Math.atan(T.k[i] * 2.825) + S.yaw;
    this.model.update(S.v, dt, steer, sim.t, S.lights, S.v < this.speed - 1.8*dt);
    this.speed = S.v;
  }
}
