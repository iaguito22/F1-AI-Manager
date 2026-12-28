// Tormenta: con lluvia fuerte, relámpagos. Un rayo ramificado a kilómetros o solo el resplandor dentro de las nubes; la luz llega a
// todo (cielo, entorno, agua) en dos o tres golpes de décimas de segundo. Solo aspecto: nada de esto toca la simulación.
//   storm.last = { t: segundos desde el último, dist: metros, power }   (el trueno llega a dist / 340 s)
import * as THREE from 'three';
import { ATM } from './chunks.js';

export const BOLT = { value: new THREE.Vector4(0, 1, 0, 0) };   // hacia dónde (unitario) · fuerza en las nubes
const f = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3();
export class Storm {
  constructor(scene) {
    this.n = 260; this.pos = new Float32Array(this.n * 12); this.uv = new Float32Array(this.n * 8); this.last = { t: 1e9, dist: 0, power: 0 }; this.next = 14; this.t = 9; this.hits = []; this.flash = 0; this.count = 0;
    const g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < this.n; i++) { const b = i * 4; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    this.k = { value: 0 }; const m = new THREE.ShaderMaterial({ uniforms: { uK: this.k }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'uniform float uK; varying vec2 vU; void main() { float x = 1.0 - abs( vU.x ); gl_FragColor = vec4( vec3( 0.72, 0.8, 1.0 ) * ( smoothstep( 0.66, 0.9, x ) + 0.045 * x * x ) * uK * vU.y, 1.0 ); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'rayo'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 901; this.mesh.matrixAutoUpdate = false; this.mesh.userData.noOcclude = true; this.mesh.userData.dynamic = true; scene.add(this.mesh);
  }
  strike(camera, power = 1) {
    camera.getWorldDirection(f); const a = Math.atan2(f.z, f.x) + (Math.random() < 0.6 ? (Math.random() - 0.5) * 1.3 : Math.random() * 6.28), dist = 1800 + Math.random() * 3600, seen = dist < 4600 && Math.random() < 0.75, C = camera.position;
    BOLT.value.set(Math.cos(a) * 0.97, 0.24, Math.sin(a) * 0.97, 0); this.last = { t: 0, dist, power }; this.t = 0; this.power = power * (seen ? 1 : 0.7); this.count = 0;
    this.hits = [[0, 1]]; let t = 0; const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { t += 0.06 + Math.random() * 0.13; this.hits.push([t, 0.35 + Math.random() * 0.6]); }
    if (seen) {
      side.set(-Math.sin(a), 0, Math.cos(a)); const w = dist * 0.0032, x = C.x + Math.cos(a) * dist, z = C.z + Math.sin(a) * dist, H = 620 + Math.random() * 420;
      const top = C.y + H, run = (x0, y0, y1, drift, lum, depth) => { let px = x0, py = y0; const N = Math.max(5, Math.round((y0 - y1) / 24)); let vx = drift;
        for (let i = 0; i < N && this.count < this.n; i++) { vx += (Math.random() - 0.5) * 1.5 - vx * 0.16 + drift * 0.12; const nx = px + vx * 15, ny = y0 + (y1 - y0) * (i + 1) / N + (Math.random() - 0.5) * 8, dx = nx - px, dy = ny - py, L = Math.hypot(dx, dy) || 1, q = w * (depth ? 0.62 : 1), lu = j => lum * (depth ? 1 - j / N * 0.85 : 1) * Math.min(1, 0.08 + (top - (y0 + (y1 - y0) * j / N)) / (H * 0.3)), ax = -dy / L * q, ay = dx / L * q, o = this.count++ * 12, b0 = lu(i), b1 = lu(i + 1); this.uv.set([-1, b0, 1, b0, -1, b1, 1, b1], o / 12 * 8);
          [[px - ax, py - ay], [px + ax, py + ay], [nx - ax, ny - ay], [nx + ax, ny + ay]].forEach(([s, y], k) => { this.pos[o + k * 3] = x + side.x * s; this.pos[o + k * 3 + 1] = y; this.pos[o + k * 3 + 2] = z + side.z * s; });
          if (depth < 2 && Math.random() < (depth ? 0.07 : 0.17)) run(nx, ny, ny - (ny - y1) * (0.25 + Math.random() * 0.5), (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random()), lum * 0.4, depth + 1);
          px = nx; py = ny; } };
      run(0, C.y + H, C.y - 60, (Math.random() - 0.5) * 0.5, 1, 0); this.mesh.geometry.setDrawRange(0, this.count * 6); this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.uv.needsUpdate = true;
    }
  }
  update(dt, rain, camera) {
    this.last.t += dt; this.t += dt; this.next -= dt * Math.max(0, (rain - 0.5) * 2);
    if (this.next <= 0 && rain > 0.55) { this.strike(camera, 0.7 + 0.5 * Math.random()); this.next = 12 + Math.random() * 38; }
    let k = 0; for (const [t, p] of this.hits) { const x = this.t - t; if (x >= 0) k = Math.max(k, p * (x < 0.03 ? 1 : Math.exp(-(x - 0.03) * 11))); }
    this.flash = k < 0.01 ? 0 : k * (this.power || 0); ATM[23] = this.flash; BOLT.value.w = this.flash;
    this.mesh.visible = this.count > 0 && this.flash > 0.02; this.k.value = 26 * this.flash;
  }
}
