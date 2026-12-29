// Modelos de la vegetación, hechos al cargar: tronco y ramas de verdad más tarjetas de follaje horneadas (tools/nature/foliage.py).
// Un solo material para todo (árboles, matas, hierba, rocas): cada vértice dice qué capa de la textura usa.
import * as THREE from 'three';
import { rng, clamp, sstep, lerp } from './noise.js';
import { SHARED, noiseTex } from './terrainMat.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), a3 = V(), b3 = V(), c3 = V(), d3 = V();
export class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.t = []; this.i = []; }
  v(p, n, u, w, layer, ao, flex, leaf) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, w); this.t.push(layer, ao, flex, leaf); return this.p.length / 3 - 1; }
  tube(P, r0, r1, sides, layer, rep, ao = 1, flex = 0) {
    let k0 = -1, len = 0; for (let k = 0; k < P.length; k++) {
      const d = a3.copy(P[Math.min(P.length - 1, k + 1)]).sub(P[Math.max(0, k - 1)]).normalize(), u = b3.set(d.y, -d.x, 0.13).cross(d).normalize(), w = c3.copy(d).cross(u), f = k / (P.length - 1), r = lerp(r0, r1, f); if (k) len += P[k].distanceTo(P[k - 1]); const k1 = this.p.length / 3;
      for (let s = 0; s <= sides; s++) { const a = (s / sides) * 6.28319, c = Math.cos(a), q = Math.sin(a); const n = V(u.x * c + w.x * q, u.y * c + w.y * q, u.z * c + w.z * q); this.v(d3.copy(P[k]).addScaledVector(n, r), n, (s / sides) * rep, len / 1.7, layer, typeof ao === 'function' ? ao(P[k]) : ao, flex * f, 0); }
      if (k) for (let s = 0; s < sides; s++) this.i.push(k0 + s, k0 + s + 1, k1 + s, k0 + s + 1, k1 + s + 1, k1 + s); k0 = k1;
    }
  }
  // rama de follaje: tira de tarjeta doblada en V a lo largo de P; roll gira el plano, fold hunde los bordes
  card(P, W, layer, roll, fold, nrm, ao, flex, wide = 1) {
    const n = P.length - 1; let k0 = -1; const m = V(), L = V(), R = V(), nn = V();
    for (let k = 0; k <= n; k++) {
      const d = a3.copy(P[Math.min(n, k + 1)]).sub(P[Math.max(0, k - 1)]).normalize(), x = b3.copy(d).cross(UP); if (x.lengthSq() < 1e-3) x.set(1, 0, 0); x.normalize(); const y = c3.copy(x).cross(d).normalize(), cr = Math.cos(roll), sr = Math.sin(roll); x.multiplyScalar(cr).addScaledVector(y, sr); y.copy(x).cross(d).normalize();
      const f = k / n, w = W * 0.5 * wide; m.copy(P[k]); L.copy(m).addScaledVector(x, -w).addScaledVector(y, -fold * w); R.copy(m).addScaledVector(x, w).addScaledVector(y, -fold * w); const v = lerp(0.985, 0.015, f), k1 = this.p.length / 3;
      for (const [q, u] of [[L, 0.012], [m, 0.5], [R, 0.988]]) { nrm(q, y, nn); this.v(q, nn, u, v, layer, ao(q), flex * (0.4 + 0.6 * f), 1); }
      if (k) for (let s = 0; s < 2; s++) this.i.push(k0 + s, k0 + s + 1, k1 + s, k0 + s + 1, k1 + s + 1, k1 + s); k0 = k1;
    }
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aT', new THREE.Float32BufferAttribute(this.t, 4)); g.setIndex(this.i);
    let H = 0, R = 0; for (let k = 0; k < this.p.length; k += 3) { H = Math.max(H, this.p[k + 1]); R = Math.max(R, Math.hypot(this.p[k], this.p[k + 2])); } g.userData = { H, R }; return g;
  }
}
const path = (p0, d, L, n, droop, wob, r) => { const P = [p0.clone()], q = d.clone().normalize(); for (let k = 0; k < n; k++) { q.x += (r() - 0.5) * wob; q.z += (r() - 0.5) * wob; q.y += (r() - 0.5) * wob * 0.6 - droop; q.normalize(); P.push(P[P.length - 1].clone().addScaledVector(q, L / n)); } return P; };

// conífera de pisos: abeto, alerce. o: H, R, y0 (0..1 inicio de copa), step (m entre pisos), per, leaf (capas), bark, sag, tip, gap (huecos)
export function conifer(o, lod, seed) {
  const g = new Geo(), r = rng(seed), { H, R } = o, lean = V((r() - 0.5) * 0.04, 1, (r() - 0.5) * 0.04), tr = path(V(0, -0.5, 0), lean, H + 0.4, lod ? 3 : 7, 0, 0.03, r), r0 = o.trunk ?? H * 0.016;
  g.tube(tr, r0, 0.03, lod ? 5 : 9, o.bark, 2, (p) => 0.35 + 0.65 * clamp(1 - (p.y / H - o.y0) * 3), 0);
  const at = (y) => { const f = clamp((y + 0.5) / (H + 0.4)) * (tr.length - 1), i = Math.min(tr.length - 2, Math.floor(f)); return tr[i].clone().lerp(tr[i + 1], f - i); };
  const step = o.step * (lod ? 1.9 : 1.25), per = lod ? Math.max(4, o.per - 1) : o.per, cw = lod ? 1.15 : 1; let az = r() * 6;
  const prof = o.prof || ((t) => Math.pow(1 - t, 0.82) * (0.55 + 0.45 * sstep(0, 0.16, t)));
  const nrm = (q, y, n) => { const l = Math.hypot(q.x, q.z) + 0.3; n.set(q.x / l * 0.85 + y.x * 0.35, 0.42 + Math.abs(y.y) * 0.25, q.z / l * 0.85 + y.z * 0.35).normalize(); };
  const ao = (q) => { const t = clamp((q.y / H - o.y0) / (1 - o.y0)), e = Math.hypot(q.x, q.z) / (R * prof(t) + 0.25); return clamp(0.3 + 0.75 * e, 0, 1) * (0.72 + 0.28 * t); };
  if (!lod && o.stubs) for (let k = 0; k < o.stubs; k++) { const y = H * lerp(0.08, o.y0, r()), a = r() * 6.28; g.tube(path(at(y), V(Math.cos(a), -0.15, Math.sin(a)), 0.5 + r() * R * 0.35, 3, 0.03, 0.2, r), 0.03, 0.008, 4, o.bark, 1, 0.7, 0.1); }
  for (let y = H * o.y0; y < H - 0.25; y += step * (0.55 + 0.6 * prof((y / H - o.y0) / (1 - o.y0)))) {
    const t = (y / H - o.y0) / (1 - o.y0), L0 = R * prof(t) + 0.25; az += 2.4; const n = t > 0.9 ? 3 : per;
    for (let k = 0; k < n; k++) {
      if (r() < (o.gap || 0)) continue; const a = az + (k / n) * 6.283 + (r() - 0.5) * 0.7, L = L0 * (0.78 + r() * 0.4), pit = lerp(o.low ?? -0.12, o.high ?? 0.75, t) + (r() - 0.5) * 0.2;
      const P = path(at(y + (r() - 0.5) * step * 0.7), V(Math.cos(a), Math.tan(pit), Math.sin(a)), L, lod ? 1 : 3, (o.sag ?? 0.1) * (1 - t) * (lod ? 0.4 : 1), 0.12, r); if (!lod && o.lift) P[3].y += L * o.lift * (1 - t);
      const lf = o.leaf[Math.floor(r() * o.leaf.length)], W = L * (o.wide ?? 0.95), ro = (r() - 0.5) * 0.7; if (lod || L < 0.9) { g.card(P, W * cw + 0.15, lf, ro, o.fold ?? 0.55, nrm, ao, 0.5 + t * 0.3); continue; }
      // de cerca: la rama central, estrecha, y ramas menores alternas a los lados (silueta dentada, sin «palas»)
      g.card([P[1], P[2], P[3]], W * 0.62, lf, ro, 0.4, nrm, ao, 0.5 + t * 0.3); const sd0 = r() < 0.5 ? 1 : -1;
      for (let q = 0; q < 5; q++) { const f = 0.22 + 0.15 * q, u = f * 3, i = Math.min(2, Math.floor(u)), b = P[i].clone().lerp(P[i + 1], u - i), dir = P[i + 1].clone().sub(P[i]).normalize(), s = q % 2 ? sd0 : -sd0, sx = V(-dir.z * s, -0.22 - 0.2 * r(), dir.x * s), l2 = L * (0.62 - 0.36 * f) * (0.85 + r() * 0.35); dir.multiplyScalar(0.75).add(sx).normalize(); g.card([b, b.clone().addScaledVector(dir, l2)], l2 * 0.95, lf, (r() - 0.5) * 0.9, 0.35, nrm, ao, 0.6 + t * 0.3); }
    }
  }
  { const top = at(H - 0.9); for (let k = 0; k < (lod ? 1 : 2); k++) g.card([top, top.clone().setY(H * 0.5 + top.y * 0.5 + 0.3), V(top.x, H + 0.25, top.z)], 1.0, o.leaf[0], k * 1.57, 0.2, nrm, ao, 0.8, 0.8); }
  return g.build();
}
// frondosa (haya, roble, abedul…) y pino de copa: ramas principales y secundarias, con ramilletes en la periferia
export function broadleaf(o, lod, seed) {
  const g = new Geo(), r = rng(seed), { H, R } = o, y0 = o.y0 * H, cy = (y0 + H) / 2, ch = (H - y0) / 2, r0 = o.trunk ?? H * 0.022, shape = o.shape || ((t) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 2.2))));   // t: 0 abajo, 1 arriba
  const th = y0 + (H - y0) * (o.lead ?? 0.6), stems = o.stems || 1, tips = [];
  const nrm = (q, y, n) => { n.set(q.x / R, (q.y - cy) / ch * 0.8 + 0.25, q.z / R).normalize(); const s = y.dot(n) < 0 ? -1 : 1; n.multiplyScalar(0.8).addScaledVector(y, 0.35 * s).normalize(); };
  const ao = (q) => { const t = clamp((q.y - y0) / (H - y0)), e = Math.hypot(Math.hypot(q.x, q.z) / (R * 0.98), (q.y - cy) / ch); return clamp(0.22 + 0.8 * sstep(0.3, 1.0, e), 0, 1) * (0.62 + 0.38 * t); };
  for (let s = 0; s < stems; s++) {
    const a0 = (s / stems) * 6.28 + r(), tr = path(V(stems > 1 ? Math.cos(a0) * 0.25 : 0, -0.4, stems > 1 ? Math.sin(a0) * 0.25 : 0), V(Math.cos(a0) * (stems > 1 ? 0.3 : 0.05), 1, Math.sin(a0) * (stems > 1 ? 0.3 : 0.05)), th + 0.4, lod ? 3 : 6, 0, o.wob ?? 0.14, r);
    if (r0 > 0.02) g.tube(tr, r0, r0 * 0.35, lod ? 5 : 9, o.bark, 2, (p) => (p.y < y0 ? 0.9 : 0.55), 0);
    const nl = lod ? Math.ceil(o.limbs * 0.7) : o.limbs;
    for (let k = 0; k < nl; k++) {
      const f = lerp(o.first ?? 0.42, 1, (k + r() * 0.6) / nl), i = Math.min(tr.length - 2, Math.floor(f * (tr.length - 1))), p = tr[i].clone().lerp(tr[i + 1], f * (tr.length - 1) - i), a = k * 2.4 + r() * 0.8 + s * 2;
      const tt = lerp(0.18, 0.93, (k + r()) / nl), rad = R * shape(tt) * 0.72, e = V(Math.cos(a) * rad, y0 + (H - y0) * tt, Math.sin(a) * rad), d = e.clone().sub(p), L = d.length(); d.normalize(); d.y += 0.25; const lb = path(p, d, L, lod ? 2 : 4, 0.05, 0.2, r); g.tube(lb, r0 * 0.42 * (1 - f * 0.4), r0 * 0.1, lod ? 3 : 5, o.bark, 1, 0.55, 0.15);
      for (let q = 1; q < lb.length; q++) tips.push(lb[q]);
      if (!lod) for (let q = 0; q < 4; q++) { const b = lb[1 + (q % (lb.length - 1))], a2 = a + (r() - 0.5) * 3, sb = path(b, V(Math.cos(a2), 0.35 + r() * 0.5, Math.sin(a2)), R * 0.38 * (0.6 + r() * 0.6), 3, 0.04, 0.3, r); g.tube(sb, r0 * 0.13, r0 * 0.04, 4, o.bark, 1, 0.55, 0.3); tips.push(sb[2], sb[3]); }
    }
  }
  const N = Math.round(o.cards * (lod ? 0.3 : 1)), cs = o.card * (lod ? 1.65 : 1);
  for (let k = 0; k < N; k++) {
    let p; if (k < N * 0.55 && tips.length) p = tips[k % tips.length].clone().add(V((r() - 0.5) * cs * 0.8, (r() - 0.5) * cs * 0.7, (r() - 0.5) * cs * 0.8)); else { const tt = 1 - Math.pow(r(), 0.8) * 0.97, a = r() * 6.283, rr = R * shape(tt) * (0.62 + 0.3 * r()); p = V(Math.cos(a) * rr, y0 + (H - y0) * tt * 0.95, Math.sin(a) * rr); }
    if (o.lump) { const a = Math.atan2(p.z, p.x), q = 1 + o.lump * (Math.sin(a * 3 + seed) * Math.sin(p.y / H * 9 + seed) ); p.x *= q; p.z *= q; }
    const d = V(p.x / R + (r() - 0.5) * 1.1, (p.y - cy) / ch * 0.6 + (o.rise ?? 0.15) + (r() - 0.5) * 0.9, p.z / R + (r() - 0.5) * 1.1).normalize(), L = cs * (0.8 + r() * 0.45); p.addScaledVector(d, -L * 0.35);
    const P = path(p, d, L, lod ? 1 : 2, o.sag ?? 0.12, 0.1, r), lf = o.leaf[Math.floor(r() * o.leaf.length)], ro = r() * 3.14; g.card(P, L, lf, ro, 0.25, nrm, ao, 0.9); if (!lod || o.cross) g.card(P, L * 0.9, lf, ro + 1.4, 0.25, nrm, ao, 0.9);
  }
  return g.build();
}
// árbol seco: tronco y ramas peladas
export function deadTree(o, lod, seed) {
  const g = new Geo(), r = rng(seed), H = o.H, tr = path(V(0, -0.5, 0), V((r() - 0.5) * 0.15, 1, (r() - 0.5) * 0.15), H, lod ? 4 : 8, 0, 0.16, r); g.tube(tr, H * 0.018, 0.06, lod ? 5 : 8, o.bark, 2, 0.95, 0);
  for (let k = 0, n = lod ? 24 : 46; k < n; k++) { const f = 0.18 + 0.8 * (k / n), i = Math.min(tr.length - 2, Math.floor(f * (tr.length - 1))), p = tr[i].clone().lerp(tr[i + 1], f * (tr.length - 1) - i), a = k * 2.4 + r(), L = (1 - f * 0.75) * o.R * (0.5 + r() * 1.1); const b = path(p, V(Math.cos(a), 0.05 - 0.4 * (1 - f) + r() * 0.2, Math.sin(a)), L, 3, 0.04, 0.25, r); g.tube(b, lod ? 0.075 : 0.055, 0.012, 3, o.bark, 1, 0.9, 0.1); if (!lod) { const s = path(b[1], V(Math.cos(a + 0.8), 0.1, Math.sin(a + 0.8)), L * 0.45, 2, 0.05, 0.3, r); g.tube(s, 0.016, 0.005, 3, o.bark, 1, 0.9, 0.2); } }
  return g.build();
}
// mata de hierba, flores o helecho: tarjetas cruzadas con la base oscura
export function tuft(layer, w, h, n, seed, flat = 0) {
  const g = new Geo(), r = rng(seed), nr = (q, y, o) => o.set(q.x * 0.5, 1, q.z * 0.5).normalize();
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 3.1416 + r() * 0.5, cx = Math.cos(a), cz = Math.sin(a), off = (r() - 0.5) * w * 0.35, H = h * (0.8 + r() * 0.4), tilt = (r() - 0.5) * 0.35 + flat * (k % 2 ? 1 : -1), P = [0, 0.5, 1].map((f) => V(-cz * off - cz * tilt * f * f * H, f * H - 0.03, cx * off + cx * tilt * f * f * H)), k0 = g.p.length / 3;
    P.forEach((p, j) => { const f = j / 2; for (const s of [-1, 1]) { const q = V(p.x + cx * s * w / 2, p.y, p.z + cz * s * w / 2); g.v(q, nr(q, null, V()), s < 0 ? 0.012 : 0.988, lerp(0.99, 0.01, f), layer, 0.5 + 0.5 * f, f * f * 1.6, 1); } });
    for (let j = 0; j < 2; j++) g.i.push(k0 + j * 2, k0 + j * 2 + 1, k0 + j * 2 + 2, k0 + j * 2 + 1, k0 + j * 2 + 3, k0 + j * 2 + 2);
  }
  return g.build();
}

// ------------------------------------------------------------------ material
const DITHER = 'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
export const WIND = /* glsl */`
uniform float uTime; uniform vec4 uWind;
vec3 windAt(vec3 wp, float h, float flex, float ph) {   // balanceo del árbol entero + temblor de las hojas
  float g = 0.55 + 0.45 * sin(uTime * 0.7 - dot(wp.xz, uWind.xy) * 0.045), a = uWind.z;
  float sw = (sin(uTime * 1.3 + ph * 6.28) * 0.35 + 0.65 * g) * a * h * h;
  vec3 o = vec3(uWind.x, 0.0, uWind.y) * sw; float t = uTime * 5.0 + dot(wp, vec3(1.7, 2.3, 1.3)) + ph * 9.0;
  return o + vec3(sin(t), sin(t * 1.3 + 1.0) * 0.6, cos(t * 0.9)) * flex * 0.045 * (0.4 + g) * a;
}`;
// luz de las hojas: difusa envolvente y contraluz que atraviesa la copa
const LEAF_LIGHT = /* glsl */`
float gLeaf; vec3 gTrans; float gSunK;
void RE_Direct_Leaf(const in IncidentLight dl, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight r) {
  IncidentLight l2 = dl; l2.color *= gSunK; ReflectedLight q = r; RE_Direct_Physical(l2, gp, gn, gv, cn, m, r);
  if (gLeaf > 0.5) {
    float nl = dot(gn, dl.direction), wrap = clamp((nl + 0.55) / 1.55, 0.0, 1.0); vec3 E = l2.color * RECIPROCAL_PI; r.directDiffuse = q.directDiffuse + E * m.diffuseColor * wrap * wrap * 0.95;
    float back = pow(clamp(dot(-gv, dl.direction), 0.0, 1.0), 5.0) * 1.7 + clamp(-nl * 0.6 + 0.25, 0.0, 1.0) * 0.55; r.directDiffuse += E * gTrans * back; r.directSpecular = mix(q.directSpecular, r.directSpecular, 0.35);
  }
}
#define SUN_WRAP   // (también le llega de espaldas: render/chunks.js)
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;
const SUNK = 'smoothstep(-1.2, 1.2, vLH - vI.y)';
export function floraMaterial(tA, tN, { cover = 0, zoom = null, grove = false, woodland = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide });
  const u = { tFA: { value: tA }, tFN: { value: tN }, uTime: SHARED.uTime, uWind: SHARED.uWind, uZoom: zoom || { value: 1 }, uCover: { value: cover } }; m.userData.u = u;
  if (grove) u.tBarkNoise = { value: noiseTex() };
  const VP = `uniform float uZoom, uCover; attribute vec4 aT; attribute vec4 aI; varying vec2 vU; varying vec4 vT; varying vec4 vI; varying float vLH; flat varying float vRama; ${WIND}${grove ? '\ninvariant gl_Position;' : ''}`;
  const VB = `#include <begin_vertex>
    vU = uv; vT = aT; vI = aI; vLH = position.y; vRama = fract(float(gl_VertexID / 6) * 0.61803399); { vec3 b = instanceMatrix[3].xyz; float sc = length(instanceMatrix[1].xyz); vec3 o = windAt(b + position, min(position.y, 30.0) * ${grove ? '0.023' : '0.045'}, ${grove ? '(aT.z>1.5?.22:aT.z)' : 'aT.z'}, aI.w); transformed += (transpose(mat3(instanceMatrix)) * o) / (sc * sc); if (uCover > 0.5) { float cd = length(cameraPosition - b) / uZoom, r1 = uCover * (0.4 + 0.6 * aI.w); transformed *= 1.0 - smoothstep(r1 * 0.8, r1, cd); } }`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VP).replace('#include <begin_vertex>', VB);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2DArray tFA, tFN; uniform float uCover; varying vec2 vU; varying vec4 vT; varying vec4 vI; varying float vLH; flat varying float vRama; vec3 gNT; ${DITHER}`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_LIGHT)
      .replace('#include <map_fragment>', `{
        if (vI.z < 1.0) {   // relevo: el árbol se va (o viene, en negativo) rama a rama, y solo la rama que está cambiando enseña la trama
          float d = ign(gl_FragCoord.xy), f = abs(vI.z); if (vT.w > 0.5) f = (f * 1.25 - vRama) * 4.0; ${grove ? 'else f = abs(vI.z) * 2.;' : ''} if (vI.z >= 0.0 ? d > f : 1.0 - d > f) discard; }

        vec3 uvl = vec3(vU, floor(vT.x + 0.5)); vec3 tn = texture(tFN, uvl, ${grove ? '-1.1' : '-0.5'}).xyz;
        if (vT.w > 0.5) { vec2 dx = dFdx(vU) * 512.0, dy = dFdy(vU) * 512.0; ${grove ? `
          if (tn.z < .46) discard;
          float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))) - 0.5);
          // A media distancia no rellenar los huecos al promediar el alfa.
          // La máscara de los racimos sigue la UV, nunca la pantalla.
          if (lod > 2.0) {
            float mid = smoothstep(2.,4.7,lod);
            float holes = smoothstep(.49,.74,texture(tBarkNoise,vU*.164+vI.w).g);
            if(tn.z < .46 + mid*(.087 + holes*.196)) discard;
          }
        ` : 'float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))) - 0.5); if (tn.z * (1.0 + lod * 0.10) < 0.48) discard;'} } gNT = vec3(tn.xy * 2.0 - 1.0, 0.0); gNT.z = sqrt(max(0.05, 1.0 - dot(gNT.xy, gNT.xy)));
        vec3 a = texture(tFA, uvl, -0.3).rgb; float s = fract(vI.w * 7.31), s2 = fract(vI.w * 3.17); a *= (0.8 + 0.42 * s) * mix(vec3(1.0), vec3(1.16, 1.02, 0.72), vT.w * s2 * 0.75); { float s3 = fract(vI.w * 11.93); a = mix(a, dot(a, vec3(0.3, 0.6, 0.1)) * vec3(1.25, 0.98, 0.62), vT.w * s3 * s3 * 0.3); }
        ${grove ? `
        if (vT.w < .5) {
          // La humedad trepa por la cara norte y se acumula en los surcos.
          vec3 N = normalize(vNormal * mat3(viewMatrix));
          vec3 patina = texture(tBarkNoise, vU * vec2(.48,.29) + vI.w).rgb;
          float moss = smoothstep(.49,.74, patina.r + .13 * N.z + .22 * patina.b - .074 * vLH);
          float lichen = smoothstep(.64,.8,patina.g*.7+patina.b*.3);
          a = mix(a, vec3(dot(a,vec3(.3,.55,.15))), .26) * vec3(.78,.608,.455);
          a *= .69+.44*patina.r+.14*patina.g;
          a = mix(a, vec3(.034,.064,.012) * (.44 + patina.b), moss);
          a += vec3(.082,.096,.065) * lichen;
          if(vT.z > 1.5) {
            float ring = step(2.5,vT.z);
            a = mix(vec3(.091,.141,.032),vec3(.19,.198,.064),ring) * (.65 + patina.b*.49 + .19*sin(vU.x*83.));
          }
          gNT.xy *= 1.34;
        } else {
          float hue = .5 + .5 * sin(vT.x * 1.7 + vI.w * 9.24 + vLH * .21 + .45 * gNT.x);
          a *= mix(vec3(.83, .96, .87), vec3(1.09,.975,.79),hue);
          float value = dot(a, vec3(.25,.65,.1));
          a = mix(a, value * vec3(1.13,1.,.79), .09 + .12 * s);
          a *= (.47 + .6 * vT.y) * vec3(.85,.982,1.11);
          a *= clamp(.52 + .69*tn.z,.74,1.16);
        }
        ` : ''}
        if (uCover > 0.5 && vT.w > 0.5) {
          ${woodland ? 'a = min(a, vec3(.083,.18,.041)) * vec3(.58,.78,.47);' : 'a *= vec3(1.5, 1.42, 1.25);'}
        }
        diffuseColor.rgb = a; gLeaf = vT.w; gTrans = a * ${grove ? 'vec3(1.84,1.5,.51)' : 'vec3(1.15,1.2,.55)'} * vT.y; gSunK = ${SUNK}; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vT.w > 0.5 ? 0.62 : 0.92;')
      .replace('#include <normal_fragment_maps>', `{ vec3 n0 = normalize(vNormal); float nk = 1.0 - smoothstep(1600.0, 3600.0, dot(vViewPosition, vViewPosition)); if (nk > 0.0) {   // (el relieve se apaga entre 40 y 60 m)
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vU), s1 = dFdy(vU); vec3 q1p = cross(q1, n0), q0p = cross(n0, q0); vec3 Tn = q1p * s0.x + q0p * s1.x, Bn = q1p * s0.y + q0p * s1.y; float dt = max(dot(Tn, Tn), dot(Bn, Bn)); float sc = dt == 0.0 ? 0.0 : inversesqrt(dt);
        normal = normalize(n0 * (vT.w > 0.5 ? 1.1 : 1.0) + (Tn * gNT.x - Bn * gNT.y) * sc * nk * (vT.w > 0.5 ? 0.6 : 1.0)); } else { normal = n0; } }`)
      .replace('#include <aomap_fragment>', `{ float ao = uCover > 0.5 ? mix(vT.y, 1.0, 0.55 * step(0.5, vT.w)) : vT.y; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao; if (vT.w > 0.5) reflectedLight.directDiffuse *= 0.45 + 0.55 * ao; }`);
    if (woodland) {
      // Frenar el reflejo del cielo en las matas bajo el dosel.
      sh.fragmentShader = sh.fragmentShader
        .replace('r.directSpecular, 0.35', 'r.directSpecular, .016')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if(vT.w > .5){
            reflectedLight.indirectSpecular *= .012;
            reflectedLight.indirectDiffuse *= vec3(.67,.81,.39) * (.5+.5*vT.y);
          }`);
    }
    if (grove) {
      // La sombra recibe luz rebotada del suelo. Evitar el reflejo del cielo
      // en el envés y mantener la transmisión dentro de la luz directa.
      sh.fragmentShader = 'uniform sampler2D tBarkNoise;\n' + sh.fragmentShader
        .replace('gTrans * back', 'gTrans * back * (.59 + .64 * vT.y + .31 * gNT.y)')
        .replace('r.directSpecular, 0.35', 'r.directSpecular, 0.018')
        .replace('0.62 : 0.92', '0.83 : 0.92')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if (vT.w > .5) {
            reflectedLight.indirectSpecular *= .018;
            reflectedLight.indirectDiffuse *= vec3(1.11,1.035,.72) * (.61 + .51 * vT.y);
          }`);
    }
  };
  m.customProgramCacheKey = () => grove ? 'nat-grove' : woodland ? 'nat-understory' : 'nat-flora';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  d.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VP).replace('#include <begin_vertex>', VB); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2DArray tFN; varying vec2 vU; varying vec4 vT; varying vec4 vI; varying float vLH;').replace('#include <map_fragment>', 'if (vT.w > 0.5 && texture(tFN, vec3(vU, floor(vT.x + 0.5))).z < 0.4) discard;'); };
  d.customProgramCacheKey = () => grove ? 'nat-grove-prof' : 'nat-flora-prof'; m.userData.depth = d;
  return m;
}

// Prepasada de profundidad del follaje: fija qué hoja se ve con un sombreador mínimo (los mismos descartes que floraMaterial con grove) y así
// la luz, las sombras y el terreno de detrás solo se calculan una vez por píxel.
export function floraPrepass(m) {
  const d = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 1 }); d.toneMapped = false;
  d.onBeforeCompile = (sh) => {
    m.onBeforeCompile(sh);
    sh.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray tFN; uniform sampler2D tBarkNoise; varying vec2 vU; varying vec4 vT; varying vec4 vI; flat varying float vRama; ${DITHER}
      void main() {
        if (vI.z < 1.0) { float f = abs(vI.z); if (vT.w > 0.5) f = (f * 1.25 - vRama) * 4.0; else f = abs(vI.z) * 2.; float d = ign(gl_FragCoord.xy); if (vI.z >= 0.0 ? d > f : 1.0 - d > f) discard; }
        if (vT.w > 0.5) {
          vec2 dx = dFdx(vU) * 512.0, dy = dFdy(vU) * 512.0; float z = texture(tFN, vec3(vU, floor(vT.x + 0.5)), -1.1).z; if (z < .46) discard;
          float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))) - 0.5);
          if (lod > 2.0) { float mid = smoothstep(2.,4.7,lod), holes = smoothstep(.49,.74,texture(tBarkNoise,vU*.164+vI.w).g); if (z < .46 + mid*(.087 + holes*.196)) discard; }
        }
        gl_FragColor = vec4(0.0);
      }`;
  };
  d.customProgramCacheKey = () => 'nat-grove-pre'; m.depthWrite = false; return d;
}

// ------------------------------------------------------------------ impostores: cada árbol fotografiado desde 8 rumbos × 3 alturas
export const IMP = { AZ: 8, EL: [0, 0.42, 0.95], W: 128, H: 192 };
export function bakeImpostors(renderer, geos, tA, tN, hi = true, grove = false) {
  const { AZ, EL } = IMP, W = hi ? (grove ? 144 : IMP.W) : 64, H = hi ? (grove ? 216 : IMP.H) : 96, cols = AZ * EL.length, rows = geos.length;
  const rt = () => { const t = new THREE.WebGLRenderTarget(cols * W, rows * H, { samples: 2, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2 }); t.texture.colorSpace = THREE.NoColorSpace; return t; };
  const col = rt(), nor = rt(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400), sc = new THREE.Scene(), dims = [];
  const mat = (mode) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tFA: { value: tA }, tFN: { value: tN } }, vertexShader: 'attribute vec4 aT; varying vec2 vU; varying vec4 vT; varying vec3 vN; void main(){ vU = uv; vT = aT; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray tFA, tFN; varying vec2 vU; varying vec4 vT; varying vec3 vN; void main(){ vec3 l = vec3(vU, floor(vT.x + 0.5)); vec3 n = texture(tFN, l${grove ? ', -.75' : ''}).xyz; if (vT.w > 0.5 && ${grove ? 'n.z < .537' : 'n.z * 1.35 < 0.45'}) discard; ${grove ? 'vec3 cn = normalize(vN+vec3(n.xy-.5,0.)*.65);' : ''} ${grove && mode ? 'gl_FragColor=vec4(cn*.5+.5,vT.w*.5+.5);' : grove ? 'gl_FragColor = vec4(sqrt(texture(tFA,l).rgb * (.15+.85*vT.y*vT.y)),1.);' : mode ? 'gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, vT.w * 0.5 + 0.5);' : 'gl_FragColor = vec4(sqrt(texture(tFA, l).rgb * (0.35 + 0.65 * vT.y)), 1.0);'} }` });
  const ma = mat(0), mn = mat(1), keep = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(), auto = renderer.autoClear, sh = renderer.shadowMap.enabled; renderer.getClearColor(cc); renderer.shadowMap.enabled = false; renderer.autoClear = false;
  for (const [t, m] of [[col, ma], [nor, mn]]) {
    t.scissorTest = false; t.viewport.set(0, 0, cols * W, rows * H); renderer.setRenderTarget(t); renderer.setClearColor(m === ma ? 0x000000 : 0x808080, 0); renderer.clear();
    renderer.state.setScissorTest(true);
    geos.forEach((g, row) => {
      const { H: h, R } = g.userData, hw = R * 1.02, hh = Math.max(h / 2, (h / 2) * Math.cos(EL[2]) + R * Math.sin(EL[2])) * 1.01; dims[row] = [hw, hh, h / 2]; const me = new THREE.Mesh(g, m); me.frustumCulled = false; sc.add(me);
      for (let e = 0; e < EL.length; e++) for (let a = 0; a < AZ; a++) {
        const az = (a / AZ) * 6.283185, el = EL[e], D = 150; cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.near = 1; cam.far = 300; cam.position.set(Math.cos(az) * Math.cos(el) * D, h / 2 + Math.sin(el) * D, Math.sin(az) * Math.cos(el) * D); cam.up.set(0, 1, 0); cam.lookAt(0, h / 2, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        t.viewport.set((e * AZ + a) * W, row * H, W, H); t.scissor.copy(t.viewport); renderer.state.viewport(t.viewport); renderer.state.scissor(t.scissor); renderer.render(sc, cam);
      } sc.remove(me);
    });
    renderer.state.setScissorTest(false);
  }
  renderer.setRenderTarget(keep); renderer.setClearColor(cc, ca); renderer.autoClear = auto; renderer.shadowMap.enabled = sh; ma.dispose(); mn.dispose();
  // los búferes multimuestra solo sirven para esta foto: three los guardaba toda la carrera (570 MB en Cascade Valley); la textura no se toca
  { const gl = renderer.getContext(); for (const t of [col, nor]) { const q = renderer.properties.get(t); for (const r of [...(q.__webglColorRenderbuffer || []), q.__webglDepthRenderbuffer, q.__webglDepthbuffer]) if (r) gl.deleteRenderbuffer(r); if (q.__webglMultisampledFramebuffer) gl.deleteFramebuffer(q.__webglMultisampledFramebuffer); } }
  return { col: col.texture, nor: nor.texture, dims, rows, cols };
}
// Relevo de un árbol por su versión más ligera, dentro del intervalo de distancias en que cambia el bosque: cada uno empieza a su turno (parte
// `turno` del intervalo) y tarda el resto. Entra el nuevo en el primer `tramo` y se va el viejo en el último: entre los dos siempre tapan el cielo.
export const RELEVO = { turno: 0.4, tramo: 0.6 };
export const entra = (t, seed) => clamp((t - RELEVO.turno * seed) / ((1 - RELEVO.turno) * RELEVO.tramo)), sale = (t, seed) => clamp((1 - (t - RELEVO.turno * seed) / (1 - RELEVO.turno)) / RELEVO.tramo);
export function impostorMaterial(B, sunDir, uLod, grove = false) {
  const dims = []; for (let k = 0; k < 24; k++) { const d = B.dims[k] || [1, 1, 1]; dims.push(new THREE.Vector3(...d)); }
  const sd = sunDir.clone().normalize(), sr = new THREE.Vector3(sd.z, 0, -sd.x).normalize(), su = new THREE.Vector3().crossVectors(sd, sr);
  const u = { tIC: { value: B.col }, tIN: { value: B.nor }, uDim: { value: dims }, uSunD: { value: sd }, uSunR: { value: sr }, uSunU: { value: su }, uSunA: { value: new THREE.Vector2(Math.asin(clamp(sd.y, -1, 1)), Math.atan2(sd.z, sd.x)) }, uLod, uTime: SHARED.uTime, uWind: SHARED.uWind };
  const VPARS = (depth) => depth
    ? `attribute vec4 aP; attribute vec4 aQ; uniform vec3 uDim[24]; uniform vec3 uSunR, uSunU; uniform vec2 uSunA; varying vec2 vA;
      vec3 iC; bool iSkip; void impo() {
        iSkip = aP.w <= 0.0; if (iSkip) { iC = vec3(0.0); return; }
        int k = int(aQ.x + 0.5); vec3 dm = uDim[k] * aP.w; iC = aP.xyz + vec3(0.0, dm.z, 0.0);
        float el = uSunA.x + (fract(aQ.w * 5.7) - 0.5) * 0.12, e = el < 0.21 ? 0.0 : el < 0.68 ? 1.0 : 2.0, a0 = mod(floor(fract((uSunA.y + aQ.y) / 6.283185) * 8.0), 8.0);
        vec2 q = uv, p = q * 2.0 - 1.0; vA = vec2((e * 8.0 + a0 + q.x) / ${B.cols}.0, (float(k) + q.y) / ${B.rows}.0);
        iC += uSunR * p.x * dm.x + uSunU * p.y * dm.y; }`
    : `attribute vec4 aP; attribute vec4 aQ; uniform vec3 uDim[24]; uniform vec3 uSunD; uniform vec3 uLod; uniform float uTime; uniform vec4 uWind; varying vec2 vA; varying vec2 vB; varying float vMix; varying float vFade; varying float vSh; varying float vYaw; varying float vSeed; varying float vHt;
      vec3 iC, iR, iU, iD; bool iSkip; void impo() {
        iSkip = aP.w <= 0.0; if (iSkip) { iC = vec3(0.0); iD = vec3(0.0, 1.0, 0.0); vFade = 0.0; return; }
        int k = int(aQ.x + 0.5); vec3 dm = uDim[k] * aP.w; iC = aP.xyz + vec3(0.0, dm.z, 0.0); vec3 d = cameraPosition - iC; float dist = length(d);
        vFade = clamp(((dist * uLod.z ${grove ? '- 80. * fract(aQ.x)' : ''} - uLod.x) / (uLod.y - uLod.x) - ${RELEVO.turno} * aQ.w) / ${(1 - RELEVO.turno) * RELEVO.tramo}, 0.0, 1.0);
        if (vFade <= 0.001) { iSkip = true; iD = vec3(0.0, 1.0, 0.0); return; }
        d /= dist; iD = d;
        float el = asin(clamp(d.y, -1.0, 1.0)) + (fract(aQ.w * 5.7) - 0.5) * 0.12, e = el < 0.21 ? 0.0 : el < 0.68 ? 1.0 : 2.0, az = atan(d.z, d.x) + aQ.y; az = fract(az / 6.283185) * 8.0; float a0 = floor(az); vMix = smoothstep(0.25, 0.75, az - a0); float a1 = mod(a0 + 1.0, 8.0); a0 = mod(a0, 8.0);
        iR = normalize(vec3(d.z, 0.0, -d.x)); iU = cross(d, iR); vec2 q = uv; vec2 p = q * 2.0 - 1.0; vA = vec2((e * 8.0 + a0 + q.x) / ${B.cols}.0, (float(k) + q.y) / ${B.rows}.0); vB = vec2((e * 8.0 + a1 + q.x) / ${B.cols}.0, vA.y);
        vHt = q.y; vSh = (p.y * dm.y * iU.y + dm.z) / aP.w - aQ.z; vYaw = aQ.y; vSeed = aQ.w;
        iC += iR * p.x * dm.x + iU * p.y * dm.y; iC.xz += uWind.xy * uWind.z * 0.02 * q.y * q.y * dm.z * (0.6 + 0.4 * sin(uTime * 1.3 + aQ.w * 6.28)); }`;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS(false)).replace('#include <beginnormal_vertex>', 'impo(); vec3 objectNormal = iD;').replace('#include <begin_vertex>', 'vec3 transformed = iC;').replace('#include <project_vertex>', '#include <project_vertex>\nif (iSkip) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tIC, tIN; varying vec2 vA; varying vec2 vB; varying float vMix; varying float vFade; varying float vSh; varying float vYaw; varying float vSeed; varying float vHt; vec4 gIN; ${DITHER}`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_LIGHT)
      .replace('#include <map_fragment>', `{ if (vFade < 1.0 && ${grove ? 'fract(vSeed * 37.25 + floor(vHt * 30.) * .618 + floor(vA.x*512.)*.39)' : 'ign(gl_FragCoord.xy)'} < 1.0 - vFade) discard; vec2 dx = dFdx(vA) * vec2(${(B.cols * 128).toFixed(1)}, ${(B.rows * 192).toFixed(1)}), dy = dFdy(vA) * vec2(${(B.cols * 128).toFixed(1)}, ${(B.rows * 192).toFixed(1)}); float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        vec4 c = vMix < 0.01 ? texture2D(tIC, vA) : vMix > 0.99 ? texture2D(tIC, vB) : mix(texture2D(tIC, vA), texture2D(tIC, vB), vMix);
        if (c.a * (1.0 + ${grove?'0.09':'0.16'} * lod) < 0.5) discard; gIN = vMix < 0.01 ? texture2D(tIN, vA) : vMix > 0.99 ? texture2D(tIN, vB) : mix(texture2D(tIN, vA), texture2D(tIN, vB), vMix); vec3 a = c.rgb / max(c.a, 0.01); a *= a; float s = fract(vSeed * 7.31), s2 = fract(vSeed * 3.17); a *= (0.8 + 0.42 * s) * mix(vec3(1.0), vec3(1.16, 1.02, 0.72), s2 * 0.75); { float s3 = fract(vSeed * 11.93); a = mix(a, dot(a, vec3(0.3, 0.6, 0.1)) * vec3(1.25, 0.98, 0.62), s3 * s3 * 0.3); }
        ${grove ? 'a = mix(a, vec3(dot(a,vec3(.29,.64,.07))), .16); a *= vec3(.63,.70,.64) * (.57 + .43 * vHt) * (.36+.72*c.a);' : ''}
        diffuseColor.rgb = a; gLeaf = 1.0; gTrans = a * vec3(1.15, 1.2, 0.55) * 0.8; gSunK = smoothstep(-1.2, 1.2, vSh); }`)
      .replace('#include <normal_fragment_maps>', '{ vec3 n = gIN.xyz * 2.0 - 1.0; float c = cos(-vYaw), s = sin(-vYaw); n = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z); normal = normalize((viewMatrix * vec4(n, 0.0)).xyz); }')
      .replace('#include <aomap_fragment>', '{ float ao = mix(0.32, 1.12, smoothstep(0.0, 0.85, vHt)); reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= 0.55 + 0.45 * ao; }');
    if (grove) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight -= .9 * totalSpecular;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => grove ? 'nat-impostor-grove' : 'nat-impostor';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  d.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS(true)).replace('#include <begin_vertex>', 'impo(); vec3 transformed = iC;').replace('#include <project_vertex>', '#include <project_vertex>\nif (iSkip) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tIC; varying vec2 vA;').replace('#include <map_fragment>', 'if (texture2D(tIC, vA).a < 0.45) discard;'); };
  d.customProgramCacheKey = () => 'nat-impostor-prof'; m.userData.depth = d; m.userData.u = u; return m;
}
