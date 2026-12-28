// Lo que se ve de un accidente además del coche: ruedas y alerones arrancados (sólidos de verdad, con la física de rigid.js),
// chispas y tierra de lo que va arrastrando, vapor de los radiadores y la grúa. No escribe en la simulación.
import * as THREE from 'three';
import { newBody, stepBody, upOf, groundOf, wheelShape, wingShape } from '../physics/rigid.js';
import { mesh, group, Batch, box, rod } from '../car/kit.js';
import { PUFF } from './soft.js';
import { clamp } from './tyres.js';

const rnd = Math.random, spread = (a) => (rnd() - 0.5) * 2 * a, KEEP = 150;
const WHEEL = [wheelShape(0.15), wheelShape(0.15), wheelShape(0.2), wheelShape(0.2)];
const WING = { fw: { shape: wingShape(0.25, 0.94, 0.09), at: [0, 0.17, 2.72] }, rw: { shape: wingShape(0.25, 0.52, 0.27), at: [0, 0.7, -2.38] } };
// puntos bajos del coche que rozan (x izquierda, y arriba, z delante) y bujes sin rueda
const LOW = [[0.5, 0.07, 1.1], [-0.5, 0.07, 1.1], [0.6, 0.08, -1.5], [-0.6, 0.08, -1.5], [0, 0.15, 2.8], [0, 0.3, -2.45], [0.74, 0.5, 0.1], [-0.74, 0.5, 0.1], [0, 1, -0.35], [0.5, 0.95, -2.5], [-0.5, 0.95, -2.5]];

export function buildWreck(scene, T, sim, visuals, soft, bits) {
  const P = [0, 0, 0], Q = [0, 0, 0], v = new THREE.Vector3(), best = new THREE.Vector3(), up = new THREE.Vector3(), tilt = new THREE.Quaternion(), fwd = new THREE.Vector3();
  const add = (parent, m) => { const o = mesh(parent, m.geometry, m.material); o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); return o; };
  const items = [], slots = (n, kind, make) => { for (let i = 0; i < n; i++) { const root = group(scene); root.visible = false; items.push({ kind, root, on: false, rep: false, born: 0, life: 0, rest: 0, b: null, shape: null, ...make(root, i) }); } };
  if (visuals[0]?.wheels) {
    // 0-3 según la esquina: las traseras son más anchas y la tapa mira hacia fuera
    for (let j = 0; j < 4; j++) slots(5, 'w' + j, (root) => { const w = visuals[0].wheels[j], cov = w.spin.children.find((m) => m.geometry.type === 'CircleGeometry'); for (const m of w.spin.children) if (![w.band, w.tyre, w.tyreIn, w.lip, cov].includes(m)) add(root, m); return { sides: [add(root, w.tyre), add(root, w.tyreIn)], cover: add(root, cov) }; });
    for (const k of ['fw', 'rw']) slots(3, k, (root) => { const L = visuals[0].levels[1], [x, y, z] = WING[k].at, inner = group(root, -x, -y, -z); return { skin: k === 'fw' ? [add(inner, L.front)] : [add(inner, L.rear), add(inner, L.flap)] }; });
  }

  function frame(s, d, root) {
    T.pos(s + 1.5, d, P); T.pos(s - 1.5, d, Q); const dx = P[0] - Q[0], dz = P[2] - Q[2];
    const bank = Math.abs(d) <= T.hwAt(s) + 0.5 ? T.lerp(T.bank, s) : 0;
    root.rotation.set(-Math.atan((P[1] - Q[1]) / 3), Math.atan2(dx, dz), -bank, 'YXZ'); T.pos(s, d, root.position);
  }
  function draw(o) {
    const { b, root } = o; frame(b.s, b.d, root); up.set(0, 1, 0).applyQuaternion(root.quaternion);
    root.position.addScaledVector(up, b.z); root.quaternion.multiply(tilt.set(b.qy, b.qz, b.qx, b.qw));
  }
  function take(kind, rep) {
    const L = items.filter((o) => o.kind === kind), o = L.find((x) => !x.on) || L.filter((x) => x.rep === rep).sort((a, b) => a.born - b.born)[0]; if (!o) return null;
    o.on = true; o.rep = rep; o.born = sim.t; o.life = o.rest = 0; return o;
  }

  function event(e, rep) {
    const V = visuals[e.car?.i]; if (!V?.wheels) return;
    if (e.type === 'wheelOff') {
      const o = take('w' + e.wheel, rep); if (!o) return; const w = V.wheels[e.wheel], h = e.yaw, side = e.wheel & 1 ? -1 : 1;
      o.sides[0].material = o.sides[1].material = w.tyre.material; o.cover.material = w.spin.children.find((m) => m.geometry.type === 'CircleGeometry').material;
      o.shape = WHEEL[e.wheel]; const roll = e.roll * (0.5 + rnd() * 0.4), out = 1 + rnd() * 3.5;
      o.b = newBody({ s: e.s, d: e.d, z: Math.max(0.37, e.z), yaw: h, v: [e.v[0] - Math.sin(h) * side * out, e.v[1] + Math.cos(h) * side * out, e.v[2] + rnd() * 2.5], spin: [-Math.sin(h) * roll + spread(3), Math.cos(h) * roll + spread(3), spread(4)] }, o.shape);
    } else if (e.type === 'debris' && e.gone && WING[e.part]) {
      const o = take(e.part, rep); if (!o) return; const L = V.levels[1], [, y, z] = WING[e.part].at, c = e.car, h = (c.yaw || 0) + (c.slide || 0), sv = c.v || 0;
      o.skin.forEach((m, i) => { const src = e.part === 'fw' ? L.front : i ? L.flap : L.rear; m.geometry = src.geometry; m.material = src.material; });
      o.shape = WING[e.part].shape;
      o.b = newBody({ s: e.s + z * Math.cos(h), d: e.d + z * Math.sin(h), z: y + 0.1 + (c.fly || 0), yaw: h, v: [sv * Math.cos(c.yaw || 0) * 0.8 + spread(3), sv * Math.sin(c.yaw || 0) * 0.8 + spread(4), 1.5 + rnd() * 4], spin: [spread(6), -2 - rnd() * 7, spread(6)] }, o.shape);
    }
  }

  // ---------------------------------------------------------------- grúa: pluma desde detrás de la valla y eslinga hasta el coche
  const crane = group(scene); crane.visible = false;
  const yellow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }), tower = new Batch();
  tower.add(box(2.5, 1.5, 5.6, 0.12).translate(0, 1.15, 0), 0xe8a512); tower.add(box(2.1, 1.3, 1.5, 0.1).translate(0, 2.5, 1.9), 0x20262c); tower.add(box(1.5, 1.6, 2, 0.1).translate(0, 2.6, -0.7), 0xe8a512);
  for (const x of [-1.2, 1.2]) for (const z of [-1.9, 0, 1.9]) tower.add(rod([x - 0.2, 0.55, z], [x + 0.2, 0.55, z], 0.55, 16), 0x141517);
  const base = mesh(crane, tower.bake(), yellow), arm = new Batch(), rope = new Batch(); arm.add(box(0.34, 0.42, 1).translate(0, 0, 0.5), 0xe8a512); rope.add(rod([0, 0, 0], [0, 0, 1], 0.022, 6), 0x15171a);
  const boom = mesh(crane, arm.bake(), yellow), ropeGeo = rope.bake(), ropes = Array.from({ length: 5 }, () => mesh(crane, ropeGeo, yellow, false));
  const span = (o, a, b) => { o.position.copy(a); o.lookAt(b); o.scale.z = Math.max(0.01, a.distanceTo(b)); };
  const foot = new THREE.Vector3(), tip = new THREE.Vector3(), hook = new THREE.Vector3(), eye = new THREE.Vector3();
  function lifting(isReplay) {
    const c = isReplay ? null : sim.cars.find((x) => x.lift && x.retired && !x.out && x.state === 'track' && x.parkSide); crane.visible = !!c; if (!c) return;
    const side = c.parkSide, root = visuals[c.i].root; T.pos(c.s, side * (T.wallIn(c.s, side) + 8.5), P); { const i = T.idx(c.s); if (T.over[i]) P[1] = T.yb[i]; } base.position.set(P[0], P[1], P[2]);
    frame(c.s, 0, boom); base.quaternion.copy(boom.quaternion); foot.copy(base.position); foot.y += 3.2;
    tip.copy(root.position); tip.y += 7.2 - (c.fly || 0) * 0.55; hook.copy(tip).lerp(root.position, 0.45);
    span(boom, foot, tip); span(ropes[0], tip, hook);
    for (let i = 0; i < 4; i++) { eye.set(i & 1 ? 0.45 : -0.45, 0.6, i & 2 ? 1.1 : -0.95).applyQuaternion(root.quaternion).add(root.position); span(ropes[i + 1], hook, eye); }
  }

  // ---------------------------------------------------------------- lo que arrastra y lo que echa humo
  const st = sim.cars.map(() => ({ a: 0, b: 0, hot: 0 }));
  function drag(c, S, dt, cam, zoom) {
    const V = visuals[c.i], o = V.root.position, eff = o.distanceTo(cam) * zoom; if (eff > 420) return; const lod = clamp(1.25 - eff / 230, 0.15, 1), wet = sim.wx?.wet || 0;
    if (c.grind > 0.01 && c.v > 3) {
      let low = 1e9; const test = (x, y, z) => { v.set(x, y, z).applyQuaternion(V.root.quaternion); if (v.y < low) { low = v.y; best.copy(v); } };
      for (const p of LOW) test(...p); for (let i = 0; i < 4; i++) if (c.lost >> i & 1) test(i & 1 ? -0.55 : 0.55, 0.12, i > 1 ? -1.8 : 1.8);
      const h = (c.yaw || 0), i = T.idx(c.s); fwd.set(T.tx[i] * Math.cos(h) + T.lx[i] * Math.sin(h), 0, T.tz[i] * Math.cos(h) + T.lz[i] * Math.sin(h));
      const x = o.x + best.x, y = o.y + best.y, z = o.z + best.z, hard = Math.abs(c.d) <= T.hwAt(c.s) + 1.2 || T.surface(c.s, Math.sign(c.d)) >= 2, k = Math.min(1, c.grind * 2.5) * lod;
      S.a += k * (hard ? 620 * (1 - 0.7 * wet) : 130) * dt;
      for (let n = Math.min(40, Math.floor(S.a)); n > 0; n--) {
        const f = 0.3 + rnd() * 0.6;
        if (hard) bits.spark(x + spread(0.25), y + 0.03, z + spread(0.25), fwd.x * c.v * f + spread(2.4), 0.3 + rnd() * rnd() * 5, fwd.z * c.v * f + spread(2.4), 0.2 + rnd() * rnd() * 0.8, 0.004 + rnd() * 0.005, y);
        else bits.stone(x + spread(0.5), y + 0.05, z + spread(0.5), fwd.x * c.v * f + spread(3), 1 + rnd() * 5, fwd.z * c.v * f + spread(3), 2 + rnd() * 3, 0.012 + rnd() * rnd() * 0.045, y - 0.02, 0.6, 0.2, 9.81, 0, 0.12, 0.09, 0.06);
      } S.a %= 1;
      S.b += k * (hard ? 16 : 46) * dt; const [r, g, b] = hard ? [0.3, 0.3, 0.31] : [0.42, 0.35, 0.26];
      for (; S.b >= 1; S.b--) soft.emit(x + spread(0.3), y + 0.1, z + spread(0.3), fwd.x * c.v * 0.25 + spread(1.2), 0.5 + rnd() * 1.6, fwd.z * c.v * 0.25 + spread(1.2), 0.9 + rnd() * 1.4, 0.2, 1.5 + rnd() * 1.2, hard ? 0.16 : 0.34, 1.6, 0.05, r, g, b, PUFF + Math.floor(rnd() * 8));
    }
    // radiadores reventados: vapor blanco unos segundos, cada vez menos
    const broke = Math.max(c.dentF || 0, c.dentL || 0, c.dentR || 0, c.dentB || 0); if (broke < 0.35) { S.hot = 0; return; }
    S.hot += dt; const k = clamp(1 - S.hot / 32) * broke; if (k <= 0) return; S.b += k * 22 * lod * dt;
    for (; S.b >= 1; S.b--) { v.set(spread(0.6), 0.55, 0.2 + spread(0.5)).applyQuaternion(V.root.quaternion); const g = 0.62 + rnd() * 0.16; soft.emit(o.x + v.x, o.y + v.y, o.z + v.z, spread(0.5), 0.8 + rnd() * 1.1, spread(0.5), 1.6 + rnd() * 2, 0.22, 1.5 + rnd(), 0.2 * k + 0.05, 1.2, 0.55, g, g, g, PUFF + Math.floor(rnd() * 8)); }
  }

  let was = false;
  const drop = () => { for (const o of items) if (o.rep) { o.on = o.rep = false; o.root.visible = false; } };
  return {
    event, fresh: drop,
    reset() { for (const o of items) { o.on = o.rep = false; o.root.visible = false; } for (const S of st) S.a = S.b = S.hot = 0; crane.visible = false; },
    update(dt, cam, zoom, isReplay) {
      if (was !== isReplay) { was = isReplay; drop(); }
      const now = window.__app?.replay?.t ?? 0;
      for (const o of items) {
        if (!o.on) continue;
        const live = !isReplay || o.rep; o.root.visible = live || o.born <= now; if (!live) continue;
        if ((o.life += dt) > KEEP) { o.on = false; o.root.visible = false; continue; }
        if (o.rest < 0.6 && dt > 0) {
          stepBody(T, o.b, o.shape, dt, groundOf(T, sim.wx?.wet || 0)); o.rest = o.b.still;
          // una rueda tumbada o casi parada no baila para siempre
          if (o.kind[0] === 'w' && Math.abs(o.b.vx) + Math.abs(o.b.vy) < 0.6 && o.life > 6 && Math.abs(upOf(o.b)) > 0.9) o.rest = 1;
          draw(o);
          if (o.kind[0] !== 'w' && o.b.grind > 0.02 && rnd() < dt * 40) bits.spark(o.root.position.x + spread(0.5), o.root.position.y, o.root.position.z + spread(0.5), spread(4), rnd() * 2, spread(4), 0.2 + rnd() * 0.3, 0.004, o.root.position.y - 0.1);
        }
      }
      if (dt > 0) for (const c of sim.cars) { const S = st[c.i]; if (c.out || c.state === 'garage') { S.hot = 0; continue; } if (c.grind > 0 || c.dentF > 0.35 || c.dentB > 0.35 || c.dentL > 0.35 || c.dentR > 0.35) drag(c, S, dt, cam, zoom); }
      lifting(isReplay);
    },
  };
}
