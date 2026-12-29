// Coche fantasma: en libres y clasificación, la mejor vuelta de la sesión corre junto al coche enfocado en su vuelta lanzada.
// Sale de los tiempos de paso cada 50 m que ya guarda el cronometraje (sim.bestCP) y de la trazada: no hay que grabar nada.
import * as THREE from 'three';
import { CP_STEP } from '../sim/const.js';
import { SHOW } from './signals.js';

const join = (L) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const n = L.reduce((a, x) => a + x.attributes[k].array.length, 0), A = new Float32Array(n); let o = 0; for (const x of L) { A.set(x.attributes[k].array, o); o += x.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(A, 3)); } return g; };

export class Ghost {
  constructor(scene, T, sim, dir, visuals) {
    this.T = T; this.sim = sim; this.dir = dir; this.k = 0; this.P = [0, 0, 0]; this.Q = [0, 0, 0];
    const V = visuals[0], inv = new THREE.Matrix4(), geos = []; V.root.updateMatrixWorld(true); inv.copy(V.root.matrixWorld).invert();
    (V.hi || V.lo).traverse((o) => { if (!o.isMesh || !o.geometry.attributes.normal || o.material?.colorWrite === false) return; for (let q = o; q; q = q.parent) if (q === V.levels?.[1].parent || q === V.pilot?.column) return; if (V.wheels?.some((w) => w.midBand === o)) return; const s = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), g = new THREE.BufferGeometry(); g.setAttribute('position', s.attributes.position.clone()); g.setAttribute('normal', s.attributes.normal.clone()); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); geos.push(g); });
    // solo la cara de delante de cada píxel: primero la profundidad y luego el brillo, si no se ven las tripas
    const geo = join(geos), U = this.U = { uK: { value: 0 }, uT: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'varying vec3 vN, vV; varying vec3 vP; void main() { vP = position; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4( position, 1.0 ); vV = - m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: `uniform float uK, uT; varying vec3 vN, vV, vP; void main() {
        float f = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), scan = 0.8 + 0.2 * sin( vP.z * 26.0 - uT * 9.0 );
        float a = uK * ( 0.10 + 0.55 * f * f ) * scan; gl_FragColor = vec4( vec3( 0.36, 0.10, 1.0 ) * ( 0.5 + 2.6 * f * f ) * uK * scan * 0.85, a ); }`,
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5; this.mesh.userData.dynamic = true; scene.add(this.mesh);
    const z = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })); z.frustumCulled = false; z.renderOrder = 4; this.mesh.add(z);
  }
  // metros recorridos por la mejor vuelta a los t segundos de empezar
  at(t) {
    const C = this.sim.bestCP, n = C.length; let a = 0, ta = 0;
    for (let k = 1; k <= n; k++) { const tb = k < n ? C[k] : this.sim.fastest?.t ?? null; if (tb == null) continue; const s = Math.min(k * CP_STEP, this.T.L); if (tb >= t) return a + (s - a) * (t - ta) / Math.max(1e-3, tb - ta); a = s; ta = tb; }
    // Si la referencia ya cruzó meta, continúa por el inicio de su trazada hasta que llegue el piloto.
    const extra = t - this.sim.fastest?.t;
    return extra > 0 && extra < 4 && ta > 4 ? this.at(extra) : null;
  }
  update(dt) {
    const { sim, T, mesh } = this, c = this.dir.focus, ss = sim.session, ok = ss && ss.id !== 'RACE' && !ss.done && sim.bestCP && !SHOW.now.replay && !SHOW.now.photo && c && c.lapKind === 'push' && c.lapClean && !c.inPit && c.state === 'track';
    const t = ok ? (this.dir.renderTime ?? sim.t) - c.lapStart : 0;
    const s = ok ? this.at(t) : null;
    let k = 0;
    if (s != null) {
      const g = Math.abs(T.rel(s, this.dir.vis[c.i].trackS ?? c.s));
      const finish = Math.min(1, (sim.fastest?.t ?? Infinity) + 4 - t);
      k = Math.min(1, Math.max(0, (250 - g) / 100)) * (0.45 + 0.55 * Math.min(1, g / 7)) * finish;
    }
    if (this.car !== c) { this.car = c; this.k = 0; } this.k += (k - this.k) * Math.min(1, dt * 3); mesh.visible = this.k > 0.02 && s != null; if (!mesh.visible) return;
    this.U.uK.value = this.k; this.U.uT.value = (this.U.uT.value + dt) % 700;
    const d = (x) => { const L = c.line; if (!L) return 0; const f = T.wrap(x) / T.ds, i = Math.floor(f) % T.N; return L[i] + (L[(i + 1) % T.N] - L[i]) * (f - Math.floor(f)); }, { P, Q } = this;
    T.pos(s + 1.8, d(s + 1.8), Q); T.pos(s - 1.8, d(s - 1.8), P); const dx = Q[0] - P[0], dy = Q[1] - P[1], dz = Q[2] - P[2];
    mesh.position.set((P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2 + 0.01, (P[2] + Q[2]) / 2); mesh.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), -T.tilt(s, d(s)), 'YXZ');
  }
}
