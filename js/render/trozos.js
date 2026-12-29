// El decorado fijo va fundido en mallas de hasta 640 m para gastar pocas llamadas, así que asomarse a una esquina las dibujaba
// enteras: en las sombras de cerca (20 y 92 m) casi todos los triángulos caían fuera. Aquí cada malla grande se parte en tramos
// seguidos de su índice con su esfera, y a cada mapa solo van los que caen en él, en una llamada (WEBGL_multi_draw).
// En la escena no: ahí casi todo se ve y partir las órdenes cuesta más de lo que ahorra. El orden de los triángulos no cambia: la imagen es la misma.
import * as THREE from 'three';

const MIN = 1200, TOP = 320, LOW = 48, SIDE = 14, GAP = 6000;   // triángulos de malla para partirla · por tramo, máximo y mínimo · lado del tramo (m) · índices que sale mejor pintar de más que partir en otra orden

function cut(g) {
  const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p?.count; if (!p || p.isInterleavedBufferAttribute || p.itemSize !== 3 || n < MIN * 3) return null;
  const P = p.array, I = ix?.array, S = [], out = []; let s = 0, x0, y0, z0, x1, y1, z1; const open = () => { x0 = y0 = z0 = 1e9; x1 = y1 = z1 = -1e9; }; open();
  const close = (e) => { out.push(s, e - s); S.push((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 0.3); s = e; open(); };
  for (let i = 0; i + 2 < n; i += 3) {
    let a0 = 1e9, b0 = 1e9, c0 = 1e9, a1 = -1e9, b1 = -1e9, c1 = -1e9; for (let k = 0; k < 3; k++) { const v = (I ? I[i + k] : i + k) * 3, x = P[v], y = P[v + 1], z = P[v + 2]; if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; if (z < c0) c0 = z; if (z > c1) c1 = z; }
    const t = (i - s) / 3, w = Math.max(Math.max(x1, a1) - Math.min(x0, a0), Math.max(z1, c1) - Math.min(z0, c0)); if (t >= TOP || (t >= LOW && w > SIDE)) close(i);
    if (a0 < x0) x0 = a0; if (a1 > x1) x1 = a1; if (b0 < y0) y0 = b0; if (b1 > y1) y1 = b1; if (c0 < z0) z0 = c0; if (c1 > z1) z1 = c1;
  }
  if (n - s >= 3) close(n);
  // una esfera por cada ocho tramos: lo que queda lejos se descarta de una vez
  const N = S.length / 4, G = []; for (let q = 0; q < N; q += 8) { const m = Math.min(N, q + 8); let x = 0, y = 0, z = 0, r = 0; for (let i = q; i < m; i++) { x += S[i * 4]; y += S[i * 4 + 1]; z += S[i * 4 + 2]; } x /= m - q; y /= m - q; z /= m - q; for (let i = q; i < m; i++) r = Math.max(r, Math.hypot(S[i * 4] - x, S[i * 4 + 1] - y, S[i * 4 + 2] - z) + S[i * 4 + 3]); G.push(x, y, z, r); }
  return { g: Float32Array.from(G), r: Int32Array.from(out), s: Float32Array.from(S), n: S.length / 4, all: n, vp: p.version, vi: ix ? ix.version : 0 };
}

export class Trozos {
  constructor(renderer, sun) {
    this.on = true; this.list = new WeakMap(); this.sph = new THREE.Sphere(); this.sun = sun;
    const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_multi_draw'), me = this, one = renderer.renderBufferDirect, de = gl.drawElements, da = gl.drawArrays; let cap = 256, st = new Int32Array(cap), ct = new Int32Array(cap), k = 0, live = false;
    gl.drawElements = function (mode, count, type, off) {
      if (!live) return de.call(gl, mode, count, type, off); const B = type === gl.UNSIGNED_INT ? 4 : 2; if (ext && k > 1) { for (let i = 0; i < k; i++) st[i] *= B; ext.multiDrawElementsWEBGL(mode, ct, 0, type, st, 0, k); } else for (let i = 0; i < k; i++) de.call(gl, mode, ct[i], type, st[i] * B); };
    gl.drawArrays = function (mode, first, count) { if (!live) return da.call(gl, mode, first, count); if (ext && k > 1) ext.multiDrawArraysWEBGL(mode, st, 0, ct, 0, k); else for (let i = 0; i < k; i++) da.call(gl, mode, st[i], ct[i]); };
    renderer.renderBufferDirect = function (cam, scene, g, mat, o, group) {
      const F = me.on && !group && o.frustumCulled && cam.isOrthographicCamera && me.frustum(cam), T = F ? me.of(g, o) : null; if (!T) return one.call(this, cam, scene, g, mat, o, group);
      const S = T.s, R = T.r, G = T.g, sp = me.sph, c = sp.center, e = o.matrixWorld.elements, sc = o.matrixWorld.getMaxScaleOnAxis(); k = 0; let end = -1; if (T.n > cap) { cap = T.n * 2; st = new Int32Array(cap); ct = new Int32Array(cap); }
      const out = (S, i) => { const x = S[i], y = S[i + 1], z = S[i + 2]; c.x = e[0] * x + e[4] * y + e[8] * z + e[12]; c.y = e[1] * x + e[5] * y + e[9] * z + e[13]; c.z = e[2] * x + e[6] * y + e[10] * z + e[14]; sp.radius = S[i + 3] * sc; return !F.intersectsSphere(sp); };
      for (let q = 0; q < T.n; q++) {
        if (!(q & 7) && T.n > 8 && out(G, q >> 1)) { q += 7; continue; } if (out(S, q * 4)) continue;
        const a = R[q * 2], n = R[q * 2 + 1]; if (k && a - end <= GAP) ct[k - 1] = a + n - st[k - 1]; else { st[k] = a; ct[k++] = n; } end = a + n;
      }
      if (!k) return; live = true; try { one.call(this, cam, scene, g, mat, o, group); } finally { live = false; }
    };
  }
  of(g, o) {
    if (o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || !o.isMesh || g.isInstancedBufferGeometry || g.drawRange.start || g.drawRange.count !== Infinity) return null;
    let T = this.list.get(g); if (T === undefined || T && (T.vp !== g.attributes.position.version || T.vi !== (g.index ? g.index.version : 0))) this.list.set(g, T = T || Object.keys(g.morphAttributes).length ? null : cut(g)); return T;   // (lo que se reescribe no se parte)
  }
  frustum(cam) {
    for (const l of this.sun.lights) if (l.shadow.camera === cam) return l.shadow.getFrustum(); return null;
  }
  prepare(scene) { scene.traverse((o) => { if (o.isMesh && o.geometry?.attributes.position && o.frustumCulled) this.of(o.geometry, o); }); }
}
