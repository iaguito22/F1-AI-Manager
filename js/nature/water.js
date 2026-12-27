// Agua: ríos que bajan por el cauce del relieve (rápidos y espuma según la pendiente) y lagos.
import * as THREE from 'three';
import { SHARED, noiseTex } from './terrainMat.js';
import { curve, clamp, sstep } from './noise.js';

export function waterMaterial({ deep = [0.015, 0.06, 0.07], shallow = [0.10, 0.26, 0.25], lake = false, wave = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 0, transparent: !lake, depthWrite: true }); m.defines = { ...m.defines, NO_WET: '' };
  const u = { tNoise: { value: noiseTex() }, uTime: SHARED.uTime, uDeep: { value: new THREE.Vector3(...deep) }, uShal: { value: new THREE.Vector3(...shallow) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; varying vec4 vW; varying vec3 vP; varying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; vP = position; vF = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tNoise; uniform float uTime; uniform vec3 uDeep, uShal; varying vec4 vW; varying vec3 vP; varying vec2 vF; float gFoam; vec2 gW;')
      .replace('#include <map_fragment>', lake ? `{ vec2 p = vP.xz; float t = uTime; mat2 r1 = mat2(0.891, 0.454, -0.454, 0.891), r2 = mat2(0.342, 0.940, -0.940, 0.342); float d = length(cameraPosition - vP); vec2 w = texture2D(tNoise, r1 * p / 1370.0 + t * 0.002).rg, w2 = texture2D(tNoise, r2 * p / 431.0).rg; p += (w2 - 0.5) * 60.0; vec2 a = texture2D(tNoise, r1 * p / 83.0 + t * vec2(0.008, 0.005)).rg - 0.5, b = (texture2D(tNoise, r2 * p / 23.0 - t * vec2(0.018, 0.01)).gb - 0.5) * smoothstep(1500.0, 200.0, d), c = texture2D(tNoise, p / 7.3 + t * vec2(0.05, -0.03)).gb - 0.5;
          gW = (a * 0.07 * smoothstep(3500.0, 500.0, d) + b * 0.08 + c * 0.10 * smoothstep(260.0, 40.0, d)) * ${wave.toFixed(2)} * (0.35 + 1.3 * smoothstep(0.42, 0.62, w.r)); float edge = vW.x; diffuseColor.rgb = mix(uShal, uDeep, smoothstep(0.0, 0.5, edge)); gFoam = smoothstep(0.06, 0.0, edge + (b.x) * 0.05) * 0.5; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5), gFoam); }`
        : `{ float sp = 0.6 + vW.y * 5.0, t = uTime; vec2 p = vec2(vF.x, vF.y); float f1 = fract(t * 0.25), f2 = fract(t * 0.25 + 0.5), k = abs(f1 * 2.0 - 1.0); vec2 q1 = p / 9.0 - vec2(0.0, f1 * sp * 0.45), q2 = p / 9.0 + 0.37 - vec2(0.0, f2 * sp * 0.45); vec3 n1 = mix(texture2D(tNoise, q1).rgb, texture2D(tNoise, q2).rgb, k), n2 = mix(texture2D(tNoise, q1 * 3.7).rgb, texture2D(tNoise, q2 * 3.7).rgb, k);
          gW = (n1.rg - 0.5) * 0.5 + (n2.gb - 0.5) * 0.5; gW *= 0.4 + vW.y * 1.3; float n = n1.g * 0.55 + n2.r * 0.45; gFoam = smoothstep(0.62 - vW.y * 0.62, 0.75 - vW.y * 0.42, n) * clamp(0.35 + vW.y * 1.4, 0.0, 1.0); gFoam = max(gFoam, smoothstep(0.80, 1.0, abs(vW.z) + (n - 0.5) * 0.35) * 0.6); diffuseColor.rgb = mix(mix(uShal, uDeep, 0.55 - vW.y * 0.3), vec3(0.62, 0.66, 0.68), gFoam); diffuseColor.a = smoothstep(1.0, 0.86, abs(vW.z)) * mix(0.86, 1.0, gFoam); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.75, gFoam);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gW.x, 0.0, gW.y, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => 'nat-agua' + (lake ? 'L' + wave : 'R'); return m;
}
// río por el centro del cauce: superficie que nunca sube, ancha hasta meterse en las orillas
export function river(R, Y, { depth = 0.7, extra = 1.25, mat }) {
  const cv = new THREE.CatmullRomCurve3(R.pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), L = cv.getLength(), n = Math.round(L / 5), pos = [], uv = [], w4 = [], ix = [], a = new THREE.Vector3(), t = new THREE.Vector3(), ys = [];
  for (let k = 0; k <= n; k++) { cv.getPointAt(k / n, a); let m = 1e9; cv.getTangentAt(k / n, t); for (let d = -6; d <= 6; d += 3) m = Math.min(m, Y(a.x - t.z * d, a.z + t.x * d)); ys.push(m + depth); } for (let k = n - 1; k >= 0; k--) ys[k] = Math.max(ys[k], ys[k + 1] + 0.004); const y2 = ys.map((_, k) => { let s = 0, c = 0; for (let q = -2; q <= 2; q++) if (ys[k + q] != null) { s += ys[k + q]; c++; } return s / c; }), C = 6;
  // cada orilla llega hasta donde el terreno asoma por encima del agua (en las pozas el río se ensancha solo)
  const WD = [[], []]; for (let k = 0; k <= n; k++) { cv.getPointAt(k / n, a); cv.getTangentAt(k / n, t); const w = curve(R.wid, k / n) * extra; for (const e of [0, 1]) { const sg = e ? 1 : -1; let d = w * 0.6; while (d < w * 3.2 + 14 && Y(a.x - t.z * d * sg, a.z + t.x * d * sg) < y2[k] + 0.25) d += 1.5; WD[e].push(Math.max(w * 0.6, d + 1)); } }
  const W2 = WD.map((l) => l.map((_, k) => { let m = 0; for (let q = -2; q <= 2; q++) m = Math.max(m, l[clamp(k + q, 0, n)]); return m; })).map((l) => l.map((_, k) => { let s = 0; for (let q = -2; q <= 2; q++) s += l[clamp(k + q, 0, n)]; return s / 5; }));
  for (let k = 0; k <= n; k++) { cv.getPointAt(k / n, a); cv.getTangentAt(k / n, t); const sl = clamp((y2[Math.max(0, k - 1)] - y2[Math.min(n, k + 1)]) / 10); for (let q = 0; q <= C; q++) { const f = (q / C - 0.5) * 2, d = f * (f < 0 ? W2[0][k] : W2[1][k]); pos.push(a.x - t.z * d, y2[k], a.z + t.x * d); uv.push(d, k * L / n); w4.push(0, clamp(sl * 2.2), f, 0); if (k && q) { const b = k * (C + 1) + q, c = b - C - 1; ix.push(c - 1, b - 1, c, c, b - 1, b); } } }
  // altura del agua en un punto (−∞ si no hay): para no plantar nada debajo
  const gw = new Map(); for (let k = 0; k <= n; k += 2) { cv.getPointAt(k / n, a); const w = Math.max(W2[0][k], W2[1][k]) + 3, p = [a.x, a.z, y2[k], w * w]; for (let i = Math.floor((a.x - w) / 40); i <= Math.floor((a.x + w) / 40); i++) for (let j = Math.floor((a.z - w) / 40); j <= Math.floor((a.z + w) / 40); j++) { const q = i * 100003 + j; let l = gw.get(q); if (!l) gw.set(q, l = []); l.push(p); } }
  const level = (x, z) => { const l = gw.get(Math.floor(x / 40) * 100003 + Math.floor(z / 40)); let m = -1e9; if (l) for (const p of l) if (p[2] > m && (x - p[0]) ** 2 + (z - p[1]) ** 2 < p[3]) m = p[2]; return m; };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w4, 4)); g.setIndex(ix); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.setIndex(ix); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; m.userData.noOcclude = true; return { mesh: m, curve: cv, len: L, y: (f) => y2[Math.round(clamp(f) * n)], level };
}
// lago: rejilla con la profundidad en cada vértice (orilla clara, centro oscuro)
export function lake(H, level, x0, x1, z0, z1, step, mat) {
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), pos = [], w = [], ix = [], uv = [], id = (i, j) => j * (nx + 1) + i, dep = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * step, z = z0 + j * step, d = level - H(x, z); dep.push(d); pos.push(x, level, z); uv.push(x, z); w.push(clamp(d / 12), 0, 0, 0); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), d = id(i + 1, j + 1); if (Math.max(dep[a], dep[b], dep[c], dep[d]) < -1) continue; ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 4)); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.noOcclude = true; return m;
}
