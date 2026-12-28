// Virutas de goma fuera de la trazada: crecen con las vueltas, abundan en las curvas y la lluvia las borra.
// Solo existen alrededor de la cámara: una rueda de ranuras (una por metro de pista) que se rellena según avanza.
import * as THREE from 'three';

const AHEAD = 90, BACK = 40, SPAN = AHEAD + BACK, PER = 16;
const hash = (n) => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };

export function buildMarbles(scene, T, sim, quality) {
  if (quality === 'low') return { update() {}, clear() {} };
  const g = new THREE.IcosahedronGeometry(1, 0); g.scale(1, 0.55, 1.7);
  const M = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.92 }), SPAN * PER);
  M.frustumCulled = false; M.receiveShadow = true; M.visible = false; M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(M);
  const slot = new Int32Array(SPAN).fill(-1), zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), P = [0, 0, 0], L = Math.floor(T.L);
  let level = -1;
  function fill(k, metre, line) {
    const i = T.idx(metre), hw = T.hw[i], l = line?.[i] ?? 0, curve = Math.min(1, Math.abs(T.k[i]) * 70), want = Math.round(PER * level * (0.25 + 0.75 * curve));
    for (let j = 0; j < PER; j++) {
      const a = hash(metre * 31 + j), b = hash(metre * 17 + j * 7.7), side = b < 0.5 ? -1 : 1, off = l + side * (2.1 + a * a * 5.5), n = k * PER + j;
      if (j >= want || Math.abs(off) > hw + 0.4) { M.setMatrixAt(n, zero); continue; }
      T.pos(metre + hash(metre + j * 3.1), off, P); const z = 0.005 + 0.011 * hash(metre * 5 + j * 1.3);
      M.setMatrixAt(n, m.compose(p.set(P[0], P[1] + z * 0.5, P[2]), q.setFromEuler(e.set(0, a * 40, 0)), s.setScalar(z)));
    }
  }
  return {
    clear() { slot.fill(-1); },
    update(car, height, laps) {
      const lv = Math.round(Math.min(1, 0.15 + laps * 0.07) * Math.max(0, 1 - (sim.wx?.wet || 0) * 3) * 8) / 8; if (lv !== level) { level = lv; slot.fill(-1); }
      M.visible = level > 0 && height < 7 && !!car && !car.inPit && car.state === 'track'; if (!M.visible) return;
      const c = Math.floor(car.s); let work = 0;
      for (let d = -BACK + 1; d < AHEAD && work < 40; d++) { const metre = ((c + d) % L + L) % L, k = (c + d + SPAN) % SPAN; if (slot[k] === metre) continue; slot[k] = metre; fill(k, metre, car.line); work++; }
      if (work) M.instanceMatrix.needsUpdate = true;
    },
  };
}
