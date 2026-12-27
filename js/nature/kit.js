// Kit de construcción: junta casas, viaductos, muros, torres… en pocas mallas con un solo material (capas de textura CC0 + pintura).
// Medidas en metros; las texturas se proyectan a escala real. m = { l: capa, c: [r,g,b] lineal, r: rugosidad, e: emisión, k: metal, s: m por repetición }
import * as THREE from 'three';
import { loadArray } from './assets.js';
import { SHARED } from './terrainMat.js';
export const LAYERS = ['silleria', 'mamposteria', 'piedra', 'enlucido', 'tabla', 'tablaClara', 'tablaOscura', 'lajas', 'teja', 'hormigon', 'chapa', 'adoquin', 'grava'];
const SIZE = { silleria: 3.2, mamposteria: 2.4, piedra: 2.6, enlucido: 3, tabla: 1.9, tablaClara: 1.7, tablaOscura: 1.8, lajas: 3.6, teja: 3.4, hormigon: 4, chapa: 2.2, adoquin: 1.9, grava: 3 };
export const PAINT = (r, g, b, o = {}) => ({ c: [r, g, b], r: 0.6, ...o });
export const GLASS = { c: [0.03, 0.04, 0.05], r: 0.08, k: 0.0 }, LIT = (e = 1) => ({ c: [0.35, 0.22, 0.1], r: 0.3, e }), METAL = { c: [0.42, 0.43, 0.45], r: 0.38, k: 0.9 };
let arr = null;
export function kitTextures(hi) { return arr || (arr = Promise.all([loadArray(LAYERS.map((l) => `kit/${l}_a.jpg`), { size: hi ? 512 : 256, aniso: 8 }), loadArray(LAYERS.map((l) => `kit/${l}_n.jpg`), { srgb: false, size: hi ? 512 : 256, aniso: 4 })])); }

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3();
export class Kit {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.k = []; this.i = []; this.m = new THREE.Matrix4(); this.st = []; }
  push(x, y, z, yaw = 0, s = 1) { this.st.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s))); return this; }
  mul(m) { this.st.push(this.m.clone()); this.m.multiply(m); return this; }
  pop() { this.m = this.st.pop(); return this; }
  vert(p, n, u, v, m) { const c = m.c || [1, 1, 1], l = m.l ? LAYERS.indexOf(m.l) : -1; this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.c.push(c[0], c[1], c[2]); this.k.push(l, m.r ?? 0.85, m.e || 0, m.k || 0); return this.p.length / 3 - 1; }
  // cara plana (a→b→c→d en sentido antihorario vista desde fuera); uv en metros según sus lados
  face(P, m, uvo = null, both = false) {
    const s = 1 / (m.s || SIZE[m.l] || 1), Q = P.map((p) => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(this.m)); A.subVectors(Q[1], Q[0]); B.subVectors(Q[Q.length - 1], Q[0]); N.crossVectors(A, B).normalize(); if (!isFinite(N.x) || N.lengthSq() < 0.5) return;
    if (Math.abs(N.y) > 0.98) { U.set(1, 0, 0); W.set(0, 0, 1); } else { U.set(-N.z, 0, N.x).normalize().negate(); W.crossVectors(N, U).normalize(); if (W.y < 0) { W.negate(); } }   // u horizontal, v hacia arriba por la cara
    if (m.rot) { const t = U.clone(); U.copy(W); W.copy(t); } const k = Q.map((q, j) => this.vert(q, N, uvo ? uvo[j][0] : q.dot(U) * s, uvo ? uvo[j][1] : -q.dot(W) * s, m)); for (let j = 1; j < k.length - 1; j++) this.i.push(k[0], k[j], k[j + 1]);
    if (both) this.face(P.slice().reverse(), m, uvo && uvo.slice().reverse());
  }
  // caja con la base en y; f: caras que se dibujan
  box(x, y, z, w, h, d, m, f = 'nsewt') {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h, M = (q) => (m[q] ? { ...m, ...m[q] } : m);
    if (f.includes('s')) this.face([[a, y, e], [b, y, e], [b, t, e], [a, t, e]], M('S')); if (f.includes('n')) this.face([[b, y, c], [a, y, c], [a, t, c], [b, t, c]], M('N')); if (f.includes('e')) this.face([[b, y, e], [b, y, c], [b, t, c], [b, t, e]], M('E')); if (f.includes('w')) this.face([[a, y, c], [a, y, e], [a, t, e], [a, t, c]], M('W'));
    if (f.includes('t')) this.face([[a, t, e], [b, t, e], [b, t, c], [a, t, c]], M('T')); if (f.includes('b')) this.face([[a, y, c], [b, y, c], [b, y, e], [a, y, e]], M('B'));
  }
  // viga entre dos puntos, sección w×h
  beam(a, b, w, h, m) {
    A.set(...a); B.set(...b); const L = A.distanceTo(B); if (L < 1e-4) return; C.subVectors(B, A).divideScalar(L); const up = Math.abs(C.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(up, C).normalize(), y = new THREE.Vector3().crossVectors(C, x); this.mul(new THREE.Matrix4().makeBasis(x, y, C.clone()).setPosition(A)); this.box(0, -h / 2, L / 2, w, h, L, m, 'nsewtb'); this.pop();
  }
  cyl(x, y, z, r0, r1, h, n, m, cap = true) {
    const s = 1 / (m.s || SIZE[m.l] || 1), per = Math.max(1, Math.round(6.283 * Math.max(r0, r1) * s)) , P = (a, r, yy) => new THREE.Vector3(x + Math.cos(a) * r, yy, z + Math.sin(a) * r).applyMatrix4(this.m), nm = new THREE.Matrix3().setFromMatrix4(this.m); let p0 = -1; const sl = (r0 - r1) / Math.max(h, 1e-3);
    for (let k = 0; k <= n; k++) { const a = (k / n) * 6.28319; N.set(Math.cos(a), sl, Math.sin(a)).normalize().applyMatrix3(nm).normalize(); const q = this.vert(P(a, r0, y), N, -(k / n) * per, -y * s, m); this.vert(P(a, r1, y + h), N, -(k / n) * per, -(y + h) * s, m); if (k) this.i.push(p0, p0 + 1, q, q, p0 + 1, q + 1); p0 = q; }
    if (cap && r1 > 0.01) { const T = []; for (let k = 0; k < n; k++) { const a = -(k / n) * 6.28319; T.push([x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1]); } this.face(T, m); }
  }
  // tejado a dos aguas (cumbrera a lo largo de z), con vuelo o, canto g; y: altura del alero en la pared
  gable(x, y, z, w, d, rise, o, m, under, g = 0.22) {
    const k = rise / (w / 2), e = o * k, L = d / 2 + o, ex = w / 2 + o; for (const s of [-1, 1]) {
      const a = [x + s * ex, y - e, z + L], b = [x + s * ex, y - e, z - L], c = [x, y + rise, z - L], dd = [x, y + rise, z + L], up = (p) => [p[0], p[1] + g, p[2]], F = (l, mm) => this.face(s > 0 ? l : l.slice().reverse(), mm); F([up(a), up(b), up(c), up(dd)], m); F([dd, c, b, a], under); F([a, b, up(b), up(a)], under); F([a, up(a), up(dd), dd].reverse(), under); F([b, c, up(c), up(b)].reverse(), under);
    }
  }
  tri(x, y, z, w, rise, side, m) { this.face(side > 0 ? [[x - w / 2, y, z], [x + w / 2, y, z], [x, y + rise, z]] : [[x + w / 2, y, z], [x - w / 2, y, z], [x, y + rise, z]], m); }
  get empty() { return !this.i.length; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 4)); g.setIndex(this.i); return g; }
  mesh(mat, { shadow = true, occlude = false } = {}) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = shadow; m.receiveShadow = true; if (!occlude) m.userData.noOcclude = true; return m; }
}
export function kitMaterial([tA, tN], o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...o }), u = { tKA: { value: tA }, tKN: { value: tN } }; m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK; varying vec4 vK; varying vec2 vKU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK; vKU = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2DArray tKA, tKN; varying vec4 vK; varying vec2 vKU; vec3 gK;')
      .replace('#include <map_fragment>', '{ gK = vec3(0.5, 0.5, 0.5); vec3 q = vec3(vKU, max(0.0, floor(vK.x + 0.5))); vec3 ka = texture(tKA, q).rgb, kn = texture(tKN, q).xyz; if (vK.x > -0.5) { diffuseColor.rgb *= ka; gK = kn; } }')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vK.y * (1.0 - 0.25 * (gK.z - 0.5));').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vK.w;')
      .replace('#include <normal_fragment_maps>', `if (vK.x > -0.5) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vKU), s1 = dFdy(vKU); vec3 a = cross(q1, normal), b = cross(normal, q0), Tn = a * s0.x + b * s1.x, Bn = a * s0.y + b * s1.y; float dt = max(dot(Tn, Tn), dot(Bn, Bn)), sc = dt == 0.0 ? 0.0 : inversesqrt(dt); vec2 n = (gK.xy * 2.0 - 1.0) * 1.2; normal = normalize(normal + (Tn * n.x - Bn * n.y) * sc); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vK.z;')
      .replace('#include <aomap_fragment>', 'if (vK.x > -0.5) { float o = 0.55 + 0.45 * smoothstep(0.05, 0.5, gK.z); reflectedLight.indirectDiffuse *= o; }');
  };
  m.customProgramCacheKey = () => 'nat-kit'; return m;
}
// cinta pegada al suelo: caminos, calles, carreteras. pts: [[x, z]…]; m: capa del kit
export function ribbon(kit, Y, pts, w, m, lift = 0.05, step = 2) {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), L = cv.getLength(), n = Math.max(2, Math.round(L / step)), s = 1 / (m.s || SIZE[m.l] || 3), cols = Math.max(3, Math.ceil(w / 1.6)); lift += 0.1; let prev = null; const a = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), base = kit.p.length / 3;
  for (let k = 0; k <= n; k++) { cv.getPointAt(k / n, a); cv.getTangentAt(k / n, t); const row = []; for (let q = 0; q <= cols; q++) { const d = (q / cols - 0.5) * w, x = a.x - t.z * d, z = a.z + t.x * d; row.push(kit.vert(new THREE.Vector3(x, Y(x, z) + lift - (q === 0 || q === cols ? lift + 0.12 : 0), z), up, d * s, (k / n) * L * s, m)); } if (prev) for (let q = 0; q < cols; q++) kit.i.push(prev[q], prev[q + 1], row[q], prev[q + 1], row[q + 1], row[q]); prev = row; }
  // normales del terreno
  for (let k = base; k < kit.p.length / 3; k++) { const x = kit.p[k * 3], z = kit.p[k * 3 + 2], e = 1.5; N.set(Y(x - e, z) - Y(x + e, z), 2 * e, Y(x, z - e) - Y(x, z + e)).normalize(); kit.n[k * 3] = N.x; kit.n[k * 3 + 1] = N.y; kit.n[k * 3 + 2] = N.z; } return cv;
}

// ------------------------------------------------------------------ piezas reutilizables
const WOODS = [[1, 1, 1], [0.8, 0.72, 0.66], [1.15, 1.02, 0.9], [0.62, 0.55, 0.5]], SHUT = [[0.05, 0.14, 0.07], [0.28, 0.04, 0.03], [0.05, 0.1, 0.18], [0.3, 0.2, 0.1]];
export function windowAt(k, x, y, z, w, h, side, r, shut = null, lit = 0.35) {   // en una pared que mira a ±z (side) — marco, cristal y contraventanas
  const f = PAINT(0.55, 0.53, 0.48), zz = z + side * 0.05, g = r() < lit * (k.lit ?? 1) ? { c: [1, 0.55, 0.22], r: 0.4, e: 1.1 + r() * 1.4 } : GLASS, F = (a, b, c, d, zq, m) => k.face(side > 0 ? [[a, b, zq], [c, b, zq], [c, d, zq], [a, d, zq]] : [[c, b, zq], [a, b, zq], [a, d, zq], [c, d, zq]], m);
  F(x - w / 2, y, x + w / 2, y + h, z + side * 0.02, g); for (const [a, b, c, d] of [[-w / 2 - 0.07, -0.07, w / 2 + 0.07, 0.05], [-w / 2 - 0.07, h - 0.05, w / 2 + 0.07, h + 0.07], [-w / 2 - 0.07, 0, -w / 2 + 0.05, h], [w / 2 - 0.05, 0, w / 2 + 0.07, h], [-0.03, 0, 0.03, h], [-w / 2, h * 0.52, w / 2, h * 0.52 + 0.05]]) F(x + a, y + b, x + c, y + d, zz, f);
  if (shut) for (const s of [-1, 1]) k.box(x + s * (w * 0.75 + 0.12), y - 0.02, z + side * 0.06, w * 0.5, h + 0.04, 0.06, shut, 'nsewtb');
}
export function chalet(k, x, y, z, yaw, r, o = {}) {
  const w = o.w ?? 8 + r() * 4, d = o.d ?? 9 + r() * 5, fl = o.fl ?? (r() < 0.45 ? 2 : 1), hb = 2.7, hf = 2.55, rise = w * (0.24 + r() * 0.06), wood = { l: r() < 0.6 ? 'tabla' : 'tablaClara', c: WOODS[Math.floor(r() * 4)] }, base = r() < 0.5 ? { l: 'enlucido', c: [1.35, 1.35, 1.3] } : { l: 'mamposteria', c: [1.7, 1.75, 1.8] }, roof = { l: 'lajas', c: r() < 0.5 ? [0.55, 0.55, 0.58] : [0.42, 0.36, 0.33], s: 3 }, dark = { l: 'tablaOscura', c: [0.8, 0.7, 0.6] }, sh = r() < 0.75 ? PAINT(...SHUT[Math.floor(r() * 4)], { r: 0.7 }) : null, top = hb + fl * hf;
  k.push(x, y, z, yaw); k.box(0, -3.5, 0, w, hb + 3.5, d, base); k.box(0, hb, 0, w + 0.24, fl * hf, d + 0.24, wood); k.tri(0, top, d / 2 + 0.12, w + 0.24, rise, 1, wood); k.tri(0, top, -d / 2 - 0.12, w + 0.24, rise, -1, wood); k.gable(0, top, 0, w + 0.24, d + 0.24, rise, 1.25, roof, dark);
  k.box(w * 0.22, top + rise * 0.3, -d * 0.18, 0.9, rise * 0.7 + 1.3, 0.9, { l: 'mamposteria', c: [1.6, 1.6, 1.65] }); if (o.smoke) o.smoke.push(new THREE.Vector3(w * 0.22, top + rise + 1.7, -d * 0.18).applyMatrix4(k.m));
  for (const s of [1, -1]) {
    const zz = s * (d / 2 + 0.12), n = Math.max(2, Math.round(w / 3)); for (let f = 0; f < fl; f++) for (let q = 0; q < n; q++) windowAt(k, (q - (n - 1) / 2) * (w / n), hb + f * hf + 0.75, zz, 1.05, 1.25, s, r, sh); for (let q = 0; q < n; q++) { const xx = (q - (n - 1) / 2) * (w / n); if (s > 0 && q === 0) { k.box(xx, 0, s * d / 2, 1.05, 2.15, 0.12, { l: 'tablaOscura', c: [0.9, 0.6, 0.45] }, 'nsewt'); k.box(xx, -0.4, s * d / 2 + 0.6, 1.8, 0.4, 1.2, { l: 'piedra' }); } else windowAt(k, xx, 0.95, s * d / 2, 1.0, 1.1, s, r, sh, 0.45); } windowAt(k, 0, top + rise * 0.18, zz, 0.9, 0.9, s, r, sh);
    if (s > 0 || r() < 0.35) for (let f = 0; f < fl; f++) { const by = hb + f * hf, bz = zz + s * 0.65; k.box(0, by - 0.12, bz, w * 0.94, 0.14, 1.3, dark, 'nsewtb'); for (const u of [-1, 1]) k.beam([u * w * 0.44, by - 0.15, zz + s * 1.2], [u * w * 0.44, by - 0.95, zz], 0.14, 0.14, dark); k.box(0, by + 0.92, zz + s * 1.25, w * 0.94, 0.1, 0.1, dark, 'nsewtb'); k.box(0, by + 0.12, zz + s * 1.25, w * 0.94, 0.66, 0.05, wood, 'nsewtb'); const fc = [[0.5, 0.03, 0.05], [0.6, 0.12, 0.2], [0.55, 0.3, 0.05]][Math.floor(r() * 3)]; k.box(0, by + 0.62, zz + s * 1.42, w * 0.84, 0.2, 0.24, PAINT(0.06, 0.13, 0.03, { r: 0.95 }), 'nsewtb'); for (let u = 0; u < w * 1.6; u++) k.box((r() - 0.5) * w * 0.82, by + 0.78 + r() * 0.08, zz + s * (1.38 + r() * 0.12), 0.16, 0.13, 0.16, PAINT(...fc, { r: 0.9 }), 'nsewt'); }
  }
  k.mul(new THREE.Matrix4().makeRotationY(Math.PI / 2)); for (const s of [1, -1]) { const n = Math.max(2, Math.round(d / 3.4)); for (let q = 0; q < n; q++) { const xx = (q - (n - 1) / 2) * (d / n); windowAt(k, xx, 0.95, s * w / 2, 0.95, 1.1, s, r, sh, 0.4); for (let f = 0; f < fl; f++) windowAt(k, xx, hb + f * hf + 0.7, s * (w / 2 + 0.12), 1.0, 1.2, s, r, sh); } } k.pop();
  if (r() < 0.6) for (let u = 0; u < 3; u++) for (let v = 0; v < 5; v++) k.box(-w / 2 - 0.45, u * 0.32, -d * 0.3 + v * 0.55, 0.7, 0.3, 0.5, { l: 'tablaClara', c: [1.1, 0.95, 0.75], s: 0.5 }, 'nsewt');   // leña
  k.pop(); return Math.hypot(w, d) / 2 + 2.5;
}
// iglesia con torre y aguja
export function church(k, x, y, z, yaw, r) {
  const st = { l: 'enlucido', c: [1.5, 1.48, 1.4] }, cn = { l: 'piedra', c: [1.3, 1.25, 1.2] }, roof = { l: 'lajas', c: [0.3, 0.33, 0.38], s: 2.6 }, dk = { l: 'tablaOscura' }; k.push(x, y, z, yaw);
  k.box(0, -4, 0, 11, 11, 22, st); k.tri(0, 7, 11, 11, 7, 1, st); k.tri(0, 7, -11, 11, 7, -1, st); k.gable(0, 7, 0, 11, 22, 7, 0.7, roof, dk); for (const s of [-1, 1]) for (let q = 0; q < 5; q++) { k.box(s * 5.8, -4, -9 + q * 4.5, 0.9, 9.2, 0.9, cn); if (q < 4) { const zz = -6.75 + q * 4.5; k.box(s * 5.46, 2, zz, 0.2, 3.2, 1.1, { c: [0.9, 0.5, 0.22], r: 0.4, e: 0.9 }, 'ew'); } }
  k.cyl(0, -4, -11, 5, 5, 10.5, 12, st, false); k.cyl(0, 6.5, -11, 5.6, 0.1, 5, 12, roof, false);
  k.push(0, 0, 13.6); k.box(0, -4, 0, 5.6, 25, 5.6, st); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(a * 2.75, -4, b * 2.75, 0.75, 25, 0.75, cn); k.box(0, 20.6, 0, 6.5, 0.6, 6.5, cn, 'nsewtb'); k.box(0, 14.2, 0, 6.1, 0.35, 6.1, cn, 'nsewtb'); for (let q = 0; q < 4; q++) { k.mul(new THREE.Matrix4().makeRotationY(q * Math.PI / 2)); k.box(0, 15.4, 2.75, 1.7, 3.6, 0.2, PAINT(0.02, 0.02, 0.025), 's'); for (let u = 0; u < 6; u++) k.box(0, 15.6 + u * 0.55, 2.88, 1.6, 0.12, 0.1, dk, 'nst'); k.cyl(0, 0, 0, 0, 0, 0.001, 3, st, false); { const n = 24, P = []; for (let a = 0; a < n; a++) P.push([Math.cos(a / n * 6.2832) * 1.15, 11.6 + Math.sin(a / n * 6.2832) * 1.15, 2.84]); k.face(P, PAINT(0.8, 0.78, 0.7)); k.box(0, 11.55, 2.88, 0.09, 0.95, 0.03, PAINT(0.02, 0.02, 0.02), 's'); k.box(0.3, 11.55, 2.88, 0.7, 0.09, 0.03, PAINT(0.02, 0.02, 0.02), 's'); } k.pop(); }
  k.cyl(0, 21.2, 0, 4.3, 2.4, 3.2, 8, roof, false); k.cyl(0, 24.4, 0, 2.4, 0.08, 13, 8, roof, false); k.box(0, 37.2, 0, 0.12, 2.2, 0.12, METAL, 'nsewt'); k.box(0, 38.4, 0, 1.1, 0.12, 0.12, METAL, 'nsewtb'); k.box(0, 0, 2.85, 2, 3.4, 0.15, { l: 'tablaOscura', c: [0.8, 0.55, 0.4] }, 'nsewt'); k.pop(); k.pop();
}
// viaducto de piedra bajo la pista, de s=a a s=b: tablero, arcos de medio punto y pilas hasta el terreno
export function viaduct(k, T, a, b, G, { span = 22, pier = 4.2, stone = { l: 'silleria', c: [1.25, 1.2, 1.12] }, trim = { l: 'silleria', c: [1.5, 1.45, 1.35] }, over = 1.0 } = {}) {
  const L = T.ahead(a, b), n = Math.max(1, Math.round((L - pier) / (span + pier))), sp = (L - pier * (n + 1)) / n, P = [0, 0, 0], at = (s, sd, dy, ex = 0) => { const q = T.wrap(a + s), B = T.barrier(q, sd) + over + ex; T.pos(q, sd * B, P); return [P[0], P[1] + dy, P[2]]; }, R = sp / 2, NS = 14, crown = 2.6;
  const strip = (s0, s1, y0a, y0b, y1, sd, m) => { const p = at(s0, sd, 0), q = at(s1, sd, 0), f = [[p[0], y0a, p[2]], [q[0], y0b, q[2]], [q[0], q[1] + y1, q[2]], [p[0], p[1] + y1, p[2]]]; k.face(sd > 0 ? f.reverse() : f, m); };
  for (const sd of [1, -1]) for (let s = 0; s < L; s += 4) { const e = Math.min(L, s + 4), c = (x, dy, ex) => at(x, sd, dy, ex); const F = (l, m) => k.face(sd > 0 ? l.reverse() : l, m); F([c(s, -0.75, 0.5), c(e, -0.75, 0.5), c(e, -0.12, 0.5), c(s, -0.12, 0.5)], trim); F([c(s, -0.75, 0), c(e, -0.75, 0), c(e, -0.75, 0.5), c(s, -0.75, 0.5)], trim); F([c(s, -0.12, 0.5), c(e, -0.12, 0.5), c(e, -0.12, -1.6), c(s, -0.12, -1.6)], trim); }
  for (let j = 0; j < n; j++) {   // arcos
    const s0 = pier + j * (sp + pier); for (let q = 0; q < NS; q++) { const u0 = -Math.cos(q / NS * Math.PI), u1 = -Math.cos((q + 1) / NS * Math.PI), h0 = Math.sqrt(Math.max(0, 1 - u0 * u0)) * R, h1 = Math.sqrt(Math.max(0, 1 - u1 * u1)) * R, A0 = s0 + R + u0 * R, A1 = s0 + R + u1 * R, yc = at(s0 + R, 1, 0)[1] - crown - R; for (const sd of [1, -1]) { strip(A0, A1, yc + h0, yc + h1, -0.7, sd, stone); const v = (s, h, ex) => { const p = at(s, sd, 0, ex); return [p[0], yc + h, p[2]]; }, F = (l) => k.face(sd > 0 ? l.reverse() : l, trim); F([v(A0, h0, 0.14), v(A1, h1, 0.14), v(s0 + R + u1 * (R + 0.75), h1 * (R + 0.75) / R, 0.14), v(s0 + R + u0 * (R + 0.75), h0 * (R + 0.75) / R, 0.14)]); }
      const l0 = at(A0, 1, 0), r0 = at(A0, -1, 0), l1 = at(A1, 1, 0), r1 = at(A1, -1, 0); k.face([[l0[0], yc + h0, l0[2]], [r0[0], yc + h0, r0[2]], [r1[0], yc + h1, r1[2]], [l1[0], yc + h1, l1[2]]].reverse(), stone); }
  }
  for (let j = 0; j <= n; j++) {   // pilas, algo más anchas abajo, con tajamar
    const s0 = j * (sp + pier), s1 = s0 + pier; let lo = 1e9; for (const sd of [1, -1, 0]) for (const s of [s0, s1]) { const p = sd ? at(s, sd, 0) : (T.pos(T.wrap(a + s), 0, P), P); lo = Math.min(lo, G(p[0], p[2])); } lo -= 2.5; const yt = Math.min(...[1, -1].flatMap((sd) => [s0, (s0 + s1) / 2, s1].map((s) => at(s, sd, 0)[1]))) - 0.4, H = yt - lo, nb = Math.max(1, Math.ceil(H / 9));
    for (let q = 0; q < nb; q++) { const y0 = lo + H * q / nb, y1 = lo + H * (q + 1) / nb, t0 = Math.max(0, yt - y0 - 12) * 0.022, t1 = Math.max(0, yt - y1 - 12) * 0.022, c = (s, sd, y, t) => { const p = at(s + (s === s0 ? -t : t), sd, 0, t); return [p[0], y, p[2]]; }; for (const [x, xs, y, ys] of [[s0, 1, s0, -1], [s0, -1, s1, -1], [s1, -1, s1, 1], [s1, 1, s0, 1]]) k.face([c(x, xs, y0, t0), c(y, ys, y0, t0), c(y, ys, y1, t1), c(x, xs, y1, t1)].reverse(), stone); }
    for (const sd of [1, -1]) { const p = at((s0 + s1) / 2, sd, 0), i = T.idx(T.wrap(a + (s0 + s1) / 2)), yw = Math.atan2(T.tx[i], T.tz[i]); k.push(p[0], 0, p[2], yw); k.box(sd * 0.1, lo, 0, 1.5, yt - lo - 0.75, pier * 0.62, trim, 'nsew'); k.pop(); }
  }
}
