// Coche de seguridad: cupé GT de pocas piezas con puente de luces. Lee sim.sc (js/sim/control.js) y no escribe en él.
import * as THREE from 'three';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.2, roughness: 0.35, ...o });

// carrocería por secciones: cada una [z, medio ancho abajo, medio ancho arriba, altura abajo, altura arriba]
function hull(st) {
  const pos = [], idx = [], ring = 6;
  for (const [z, wb, wt, y0, y1] of st) {
    const ym = y0 + (y1 - y0) * 0.55;
    pos.push(-wb, y0, z, -wb * 1.02, ym, z, -wt, y1, z, wt, y1, z, wb * 1.02, ym, z, wb, y0, z);
  }
  for (let k = 0; k < st.length - 1; k++) for (let j = 0; j < ring; j++) {
    const a = k * ring + j, b = k * ring + (j + 1) % ring; idx.push(a, a + ring, b, b, a + ring, b + ring);
  }
  for (const k of [0, st.length - 1]) for (let j = 1; j < ring - 1; j++) { const a = k * ring; k ? idx.push(a, a + j + 1, a + j) : idx.push(a, a + j, a + j + 1); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}

export class SafetyCar {
  constructor(scene, T) {
    this.T = T; this.P = [0, 0, 0]; this.Q = [0, 0, 0];
    const root = this.root = new THREE.Group(); root.visible = false; root.rotation.order = 'YXZ';
    const paint = std(0xc6cbd2, { metalness: 0.45, roughness: 0.25 }), dark = std(0x14171c, { roughness: 0.6 }), glass = std(0x0c1118, { metalness: 0.7, roughness: 0.1 }), lime = std(0xc8ff2e, { roughness: 0.4 });
    const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; root.add(m); return m; };
    for (const m of [paint, glass]) m.side = THREE.DoubleSide;
    add(hull([[2.32, 0.72, 0.62, 0.2, 0.5], [2.05, 0.93, 0.8, 0.16, 0.66], [1.2, 0.97, 0.84, 0.16, 0.8], [0.4, 0.95, 0.82, 0.16, 0.86], [-0.9, 0.98, 0.84, 0.16, 0.9], [-1.9, 0.99, 0.8, 0.2, 0.92], [-2.3, 0.9, 0.74, 0.3, 0.84]]), paint);
    add(hull([[0.72, 0.8, 0.78, 0.82, 0.86], [0.0, 0.79, 0.6, 0.84, 1.27], [-0.75, 0.79, 0.59, 0.86, 1.29], [-1.85, 0.74, 0.62, 0.88, 0.94]]), glass);
    add(new THREE.BoxGeometry(1.14, 0.035, 0.85), paint, 0, 1.29, -0.38);
    add(new THREE.BoxGeometry(1.99, 0.09, 3.0), lime, 0, 0.33, -0.05);           // franja lateral
    add(new THREE.BoxGeometry(1.9, 0.06, 0.4), dark, 0, 0.17, 2.18);
    add(new THREE.BoxGeometry(1.72, 0.045, 0.36), dark, 0, 1.2, -2.12);            // alerón
    for (const x of [-0.6, 0.6]) add(new THREE.BoxGeometry(0.05, 0.32, 0.18), dark, x, 1.03, -2.08);
    // puente de luces y pilotos
    add(new THREE.BoxGeometry(1.0, 0.05, 0.2), dark, 0, 1.36, -0.35);
    this.amber = [-0.33, 0.33].map((x) => { const m = std(0x7a3d00, { emissive: 0xff8a00, emissiveIntensity: 0 }); add(new THREE.BoxGeometry(0.3, 0.1, 0.18), m, x, 1.42, -0.35); return m; });
    const head = std(0xffffff, { emissive: 0xfff3d8, emissiveIntensity: 1.6 }), tail = this.tail = std(0x5a0000, { emissive: 0xff1010, emissiveIntensity: 1 });
    for (const x of [-0.66, 0.66]) { add(new THREE.BoxGeometry(0.32, 0.09, 0.08), head, x, 0.58, 2.12); add(new THREE.BoxGeometry(0.4, 0.07, 0.06), tail, x, 0.74, -2.3); }
    const tyre = new THREE.CylinderGeometry(0.34, 0.34, 0.28, 20).rotateZ(Math.PI / 2), rim = new THREE.CylinderGeometry(0.22, 0.22, 0.29, 7).rotateZ(Math.PI / 2);
    const black = std(0x15161a, { roughness: 0.9 }), alu = std(0x9aa3ad, { metalness: 0.8, roughness: 0.3, flatShading: true });
    this.wheels = [[-0.85, 1.38], [0.85, 1.38], [-0.86, -1.35], [0.86, -1.35]].map(([x, z]) => { const g = new THREE.Group(); g.position.set(x, 0.34, z); for (const [ge, m] of [[tyre, black], [rim, alu]]) { const w = new THREE.Mesh(ge, m); w.castShadow = true; g.add(w); } root.add(g); return g; });
    scene.add(root);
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
    for (const w of this.wheels) w.rotation.x += Math.min(0.9, S.v * dt / 0.34);
    const t = performance.now() / 1000;
    this.amber.forEach((m, k) => { m.emissiveIntensity = S.lights && (t * 2.4 + k * 0.5) % 1 < 0.5 ? 5 : 0; });
  }
}
