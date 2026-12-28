// Público a pie de una ciudad: recortes de world/crowd.js por zonas de 110 m, con sombra propia; los sentados, de bulto.
import * as THREE from 'three';
import { PEOPLE, peoplePal } from './props.js';
import { addCrowd } from '../world/crowd.js';

export class Gente {
  constructor(scene, PE, r, low, ver = 420) { this.scene = scene; this.PE = PE; this.r = r; this.low = low; this.d = ver; this.G = new Map(); this.M = []; this.PP = peoplePal(); this.S = PEOPLE.map(([p], k) => (p === 'sienta' ? 'p' + k : null)).filter(Boolean); this.n = 0; }
  add(pose, x, y, z, yaw) {
    const r = this.r; this.n++; if (pose === 'sienta') { this.PE.add(this.S[Math.floor(r() * this.S.length)], x, y, z, yaw, 0.94 + r() * 0.12, this.PP[Math.floor(r() * this.PP.length)]); return; }
    const k = Math.floor(x / 110) * 1009 + Math.floor(z / 110); let l = this.G.get(k); if (!l) this.G.set(k, l = []); l.push({ p: [x, y, z], yaw });
  }
  finish(opt = { fans: 0.35 }) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.16, 0, 0, 0.16, 0, 0, 0.24, 1.4, 0, 0.1, 1.78, 0, -0.1, 1.78, 0, -0.24, 1.4, 0, 0, 0, -0.14, 0, 0, 0.14, 0, 1.4, 0.17, 0, 1.78, 0.1, 0, 1.78, -0.1, 0, 1.4, -0.17], 3)); g.setIndex([0, 1, 2, 0, 2, 5, 5, 2, 3, 5, 3, 4, 6, 7, 8, 6, 8, 11, 11, 8, 9, 11, 9, 10]);
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), t = new THREE.Matrix4(); let n = 3;
    for (const l of this.G.values()) {
      const h = (e) => Math.abs(Math.sin(e.p[0] * 12.9898 + e.p[2] * 78.233) * 43758.5453) % 1; l.sort((a, b) => h(a) - h(b));   // salteados: ver() los va quitando uno a uno, no por un lado
      const gm = addCrowd(this.scene, l, { seed: n++, ...opt }); gm.userData.dynamic = true; this.M.push(gm); if (this.low) continue;
      const q = new THREE.InstancedMesh(g, m, l.length); l.forEach((e, k) => { t.makeRotationY(e.yaw).setPosition(...e.p); q.setMatrixAt(k, t); }); q.castShadow = true; q.layers.set(7); q.userData.dynamic = q.userData.noOcclude = true; q.raycast = () => {}; q.matrixAutoUpdate = false; q.computeBoundingSphere(); this.scene.add(q);   // capa 7: solo la ve la cascada media
    } this.G.clear();
  }
  ver(cam) { const z = Math.min(1, Math.tan(cam.fov * Math.PI / 360) / 0.577); for (const m of this.M) { const b = m.geometry.boundingSphere; const d = (b.center.distanceTo(cam.position) - b.radius) * z, g = m.geometry; g.userData.n ??= g.instanceCount; g.instanceCount = Math.ceil(g.userData.n * Math.min(1, Math.max(0, (this.d - d) / 110))); m.visible = d < this.d; } }
}
// quita árboles, farolas y banderas que estorban a una cámara de TV
export function despeja(sets, id, list, R = 9.5) {
  const quita = new Set(Object.keys(id).filter((n) => /^(platano|tilo|jacaranda|pino|alamo|olivo|palma|palmera|cipres|lampOld|flagpole|parasol|kiosk|farol|espiral|focos|pilon)/.test(n)).map((n) => id[n]));
  for (const D of sets) for (const c of D.chunks) { const cs = list.filter((q) => Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < c.r + 10); if (cs.length) for (const [t, a] of c.items) if (quita.has(t)) for (let k = 0; k < a.length; k += 20) if (cs.some((q) => Math.hypot(q.pos.x - a[k + 12], q.pos.z - a[k + 14]) < R)) for (let j = 0; j < 12; j++) a[k + j] = 0; }
}
