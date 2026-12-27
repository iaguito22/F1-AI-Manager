// Paddock de todos los circuitos: transportes detrás de los garajes, motorhomes de los equipos, zona de televisión, carpas, coches
// aparcados y gente; y el helicóptero de la tele. Todo con el kit de construcción en unas pocas mallas.
import * as THREE from 'three';
import { TEAMS } from '../teams.js';
import { rng } from './noise.js';
import { Kit, kitMaterial, PAINT, GLASS, METAL } from './kit.js';
import { addCrowd } from '../world/crowd.js';

let flat = null;
/** Material del kit para lo que solo va pintado (sin texturas que cargar). */
export function paintMaterial() { if (flat) return flat; const t = new THREE.DataArrayTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, 1); t.needsUpdate = true; return (flat = kitMaterial([t, t])); }

const lin = (hex, k = 0.72) => { const c = new THREE.Color(hex), m = Math.max(c.r, c.g, c.b), s = m > k ? k / m : 1; return [c.r * s + 0.008, c.g * s + 0.008, c.b * s + 0.008]; };
const WHITE = PAINT(0.66, 0.65, 0.62, { r: 0.45 }), GREY = PAINT(0.16, 0.165, 0.175, { r: 0.5 }), BLACK = PAINT(0.018, 0.018, 0.02, { r: 0.75 }), ALU = { c: [0.5, 0.51, 0.53], r: 0.35, k: 0.7 }, DECK = PAINT(0.2, 0.13, 0.08, { r: 0.8 }), LAMP = { c: [1, 0.86, 0.66], r: 0.4, e: 1.6 };
const C0 = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
// cara orientada hacia fuera respecto a un centro
function out(k, P, m, c) { A.set(P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]); B.set(P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]); N.crossVectors(A, B); C0.set(P[0][0] - c[0], P[0][1] - c[1], P[0][2] - c[2]); k.face(N.dot(C0) < 0 ? P.slice().reverse() : P, m); }
// cuerpo de secciones elípticas con normales suaves: S = [z, cx, cy, rx, ry]; pick(j, a) elige pintura
function hull(k, S, n, pick) {
  const nm = new THREE.Matrix3().setFromMatrix4(k.m), row = (j) => { const [z, x, y, a, b] = S[j], p = S[Math.max(0, j - 1)], q = S[Math.min(S.length - 1, j + 1)], sl = -((q[3] + q[4]) - (p[3] + p[4])) / 2 / Math.max(1e-3, Math.abs(q[0] - p[0])) * Math.sign(q[0] - p[0]); return (e, m) => { const w = e / n * 6.28318, c = Math.cos(w), s = Math.sin(w), v = new THREE.Vector3(c / Math.max(a, 0.05), s / Math.max(b, 0.05), 0).normalize(); v.z = sl; return k.vert(new THREE.Vector3(x + c * a, y + s * b, z).applyMatrix4(k.m), v.normalize().applyMatrix3(nm).normalize(), 0, 0, m); }; };
  for (let j = 1; j < S.length; j++) { const a = row(j - 1), b = row(j); for (let e = 0; e < n; e++) { const m = pick(j, (e + 0.5) / n * 6.28318), f = S[j][0] > S[j - 1][0], i = [a(e, m), a(e + 1, m), b(e + 1, m), b(e, m)]; f ? k.i.push(i[0], i[1], i[2], i[0], i[2], i[3]) : k.i.push(i[0], i[2], i[1], i[0], i[3], i[2]); } }
}
function wheel(k, x, y, z, r = 0.5, w = 0.32) { k.push(x, y, z); k.mul(new THREE.Matrix4().makeRotationZ(Math.PI / 2)); k.cyl(0, -w / 2, 0, r, r, w, 14, BLACK); k.cyl(0, -w / 2 - 0.01, 0, r * 0.55, r * 0.55, w + 0.02, 10, ALU); k.mul(new THREE.Matrix4().makeRotationX(Math.PI)); k.cyl(0, -w / 2, 0, r, r, w, 14, BLACK); k.cyl(0, -w / 2 - 0.01, 0, r * 0.55, r * 0.55, w + 0.02, 10, ALU); k.pop(); k.pop(); k.pop(); }

/** Transporte: el remolque mira con la trasera a −z y la cabeza tractora a +z. signs recibe los rótulos. */
export function truck(k, c1, c2, sign) {
  const b = { c: c1, r: 0.32 }, s = { c: c2, r: 0.32 };
  k.box(0, 1.05, -1.6, 2.55, 2.95, 13.4, b, 'nsewtb'); k.box(0, 1.03, -1.6, 2.58, 0.42, 13.44, s, 'nsew'); k.box(0, 3.72, -1.6, 2.58, 0.09, 13.44, s, 'nsew'); k.box(0, 4.0, -3.5, 1.7, 0.28, 2.1, WHITE); k.box(0, 4.0, 1.5, 1.7, 0.28, 2.1, WHITE);
  for (const e of [-1, 1]) { k.box(e * 1.2, 0.42, -1.2, 0.06, 0.64, 5.4, GREY, 'ewnsb'); k.box(e * 1.285, 1.5, -5.4, 0.03, 2.1, 1.1, GREY, 'ew'); k.box(e * 1.29, 1.5, -5.4, 0.035, 2.0, 0.04, BLACK, 'ew'); for (const z of [-7.0, -5.75, -4.5]) wheel(k, e * 1.05, 0.5, z); for (const z of [3.9, 7.3]) wheel(k, e * 1.05, 0.5, z); }
  for (const x of [-0.62, 0.62]) { k.box(x, 1.2, -8.32, 1.1, 2.65, 0.04, GREY, 'n'); k.box(x, 1.5, -8.35, 0.05, 2.1, 0.05, ALU, 'nsew'); }
  k.box(0, 0.45, 5.5, 2.3, 0.55, 5.0, GREY, 'nsewtb'); k.box(0, 0.75, 6.5, 2.48, 1.35, 2.5, b, 'nsewt'); k.box(0, 0.45, 7.8, 2.5, 0.55, 0.3, s, 'nsewtb');
  const cb = [0, 2.6, 6.6], y0 = 2.1, y1 = 3.75, F = (P, m) => out(k, P, m, cb), g = [[-1.2, y0, 7.76], [1.2, y0, 7.76], [1.12, y1 - 0.45, 7.38], [-1.12, y1 - 0.45, 7.38]]; F(g, GLASS); F([[-1.12, y1 - 0.45, 7.38], [1.12, y1 - 0.45, 7.38], [1.0, y1, 6.8], [-1.0, y1, 6.8]], b); F([[-1.0, y1, 6.8], [1.0, y1, 6.8], [1.1, 4.0, 5.3], [-1.1, 4.0, 5.3]], b); F([[-1.24, y0, 5.26], [1.24, y0, 5.26], [1.1, 4.0, 5.3], [-1.1, 4.0, 5.3]], b);
  for (const e of [-1, 1]) { F([[e * 1.24, y0, 7.76], [e * 1.24, y0, 6.4], [e * 1.2, 3.2, 6.4], [e * 1.12, 3.3, 7.38]], GLASS); F([[e * 1.24, y0, 6.4], [e * 1.24, y0, 5.26], [e * 1.1, 4.0, 5.3], [e * 1.0, y1, 6.8], [e * 1.12, 3.3, 7.38], [e * 1.2, 3.2, 6.4]], b); k.box(e * 1.42, 2.3, 7.7, 0.22, 0.75, 0.12, BLACK, 'nsewtb'); k.box(e * 0.85, 0.95, 7.76, 0.45, 0.22, 0.05, { c: [0.8, 0.8, 0.76], r: 0.15 }, 's'); }
  if (sign) for (const e of [-1, 1]) sign(e * 1.3, 2.62, -1.4, 9.5, 1.19, e > 0 ? Math.PI / 2 : -Math.PI / 2);
}
/** Motorhome de equipo: tres plantas de cristal y paneles con terraza. +z mira al paseo. */
function motorhome(k, c1, c2, kind, sign, r) {
  const W = 25, b = { c: c1, r: 0.35 }, s = { c: c2, r: 0.35 }, fr = kind === 1 ? WHITE : GREY, h = 3.3, glassWall = (y, w, d, hh, z = 0) => { k.box(0, y, z, w, hh, d, GLASS, 'nsew'); const n = Math.round(w / 1.9); for (let q = 0; q <= n; q++) for (const e of [1, -1]) k.box((q / n - 0.5) * w, y, z + e * (d / 2 + 0.02), 0.07, hh, 0.08, fr, 'nsew'); const m = Math.round(d / 1.9); for (let q = 0; q <= m; q++) for (const e of [1, -1]) k.box(e * (w / 2 + 0.02), y, z + (q / m - 0.5) * d, 0.08, hh, 0.07, fr, 'nsew'); };
  const rail = (y, x0, x1, z0, z1) => { for (const [a, c] of [[[x0, z1], [x1, z1]], [[x0, z0], [x0, z1]], [[x1, z0], [x1, z1]]]) { k.beam([a[0], y + 1.08, a[1]], [c[0], y + 1.08, c[1]], 0.06, 0.05, ALU); const L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.round(L / 1.6); for (let q = 0; q <= n; q++) k.box(a[0] + (c[0] - a[0]) * q / n, y, a[1] + (c[1] - a[1]) * q / n, 0.05, 1.08, 0.05, ALU, 'nsew'); k.beam([a[0], y + 0.5, a[1]], [c[0], y + 0.5, c[1]], 0.02, 0.85, { c: [0.10, 0.13, 0.14], r: 0.1 }); } };
  const table = (x, y, z, sun) => { k.cyl(x, y + 0.7, z, 0.42, 0.42, 0.04, 10, WHITE); k.cyl(x, y, z, 0.04, 0.04, 0.7, 5, GREY, false); for (let q = 0; q < 3; q++) { const a = q * 2.1 + x; k.box(x + Math.cos(a) * 0.72, y, z + Math.sin(a) * 0.72, 0.4, 0.45, 0.4, q ? s : fr); } if (sun) { k.cyl(x, y, z, 0.03, 0.03, 2.35, 5, ALU, false); k.cyl(x, y + 2.15, z, 1.45, 0.05, 0.5, 8, { c: r() < 0.5 ? c1 : [0.62, 0.6, 0.56], r: 0.85 }, false); k.cyl(x, y + 2.16, z, 0.02, 1.45, 0.01, 8, GREY, false); } };
  k.box(0, -0.3, 0.6, W + 2.4, 0.5, 15.5, DECK); k.box(0, -0.3, 8.6, W + 2.4, 0.28, 0.6, DECK); k.box(0, -0.3, 0, W, 0.62, 12.6, fr);
  glassWall(0.3, W - 3, 10.6, h - 0.45, -0.6); for (const e of [-1, 1]) k.box(e * (W / 2 - 1.7), 0.3, -0.6, 3.4, h - 0.3, 11, b); k.box(0, 0.3, 4.85, 2.4, 2.5, 0.3, { c: [0.2, 0.22, 0.23], r: 0.1 }, 'nsewt'); k.box(0, 2.85, 5.5, 4.4, 0.18, 1.9, s, 'nsewtb');
  if (kind === 0) { k.box(0, h, 0, W, 0.35, 13, s, 'nsewtb'); k.box(0, h + 0.35, 0, W, h - 0.5, 13, b); k.box(0, h + 1.15, 0, W - 1.2, 1.5, 13.06, GLASS, 'ns'); k.box(0, h + 1.15, 0, W + 0.06, 1.5, 10.5, GLASS, 'ew'); k.box(0, 2 * h - 0.15, 0, W + 0.5, 0.2, 13.5, fr, 'nsewtb'); }
  else if (kind === 1) { k.box(0, h - 0.05, 0.4, W + 0.6, 0.3, 14, fr, 'nsewtb'); glassWall(h + 0.25, W - 0.6, 12.4, h - 0.5); k.box(0, 2 * h - 0.25, 0.4, W + 0.6, 0.35, 14, b, 'nsewtb'); for (let q = 0; q < 14; q++) { const x = -W / 2 + 1.3 + q * (W - 2.6) / 13; if (Math.abs(x) > 5) k.box(x, h + 0.25, 6.9, 0.16, h - 0.5, 0.55, q % 3 ? b : s, 'nsewtb'); } }
  else { k.box(0, h, 0, W, h - 0.1, 12.6, fr); for (let q = 0; q < 5; q++) { const x = (q - 2) * W / 5; k.box(x, h + 0.45, 6.5, W / 5 - 0.7, h - 1.0, 0.5, q % 2 ? b : s, 'nsewtb'); k.box(x, h + 0.7, 6.77, W / 5 - 1.2, h - 1.5, 0.02, GLASS, 's'); k.box(x, h + 0.6, -6.33, W / 5 - 0.9, h - 1.3, 0.06, GLASS, 'n'); } k.box(0, 2 * h - 0.1, 0, W + 0.4, 0.22, 13.4, b, 'nsewtb'); }
  const y2 = 2 * h + 0.12; k.box(0, y2 - 0.02, 0.4, W - 0.6, 0.06, 13, DECK, 't'); glassWall(y2, W * 0.52, 7.6, 2.75, -2.4); k.box(0, y2 + 2.75, -1.4, W * 0.6, 0.28, 11.4, b, 'nsewtb'); for (const e of [-1, 1]) for (const z of [3.9]) k.box(e * W * 0.28, y2, z, 0.14, 2.75, 0.14, fr, 'nsew'); rail(y2, -W / 2 + 0.4, W / 2 - 0.4, -6, 6.6);
  for (let q = 0; q < 4; q++) { table(-W / 2 + 3 + q * 2.4 * (q > 1 ? 1 : 1), 0.2, 7.0, true); table(W / 2 - 3 - q * 2.4, 0.2, 7.0, q % 2 === 0); } for (const e of [-1, 1]) for (let q = 0; q < 3; q++) table(e * (W / 2 - 1.9), y2, -4 + q * 3.6, q === 1);
  for (const e of [-1, 1]) { k.box(e * 3.6, 0.2, 7.6, 0.7, 0.62, 0.7, GREY); k.cyl(e * 3.6, 0.8, 7.6, 0.42, 0.34, 0.9, 8, PAINT(0.05, 0.1, 0.03, { r: 0.95 })); k.cyl(e * 3.6, 1.6, 7.6, 0.36, 0.05, 0.4, 8, PAINT(0.05, 0.1, 0.03, { r: 0.95 })); }
  sign(0, y2 + 0.55 - h * 0.08 - 0.62 + (kind === 0 ? 0.03 : 0), 7.02 + (kind === 1 ? 0.45 : kind === 0 ? -0.38 : 0.1), 9.6, 1.2, 0); sign(0, y2 + 0.4 - 0.4, -6.95, 9.6, 1.2, Math.PI);
}
function dish(k, x, y, z, yaw) { k.push(x, y, z, yaw); k.cyl(0, 0, 0, 0.09, 0.09, 1.2, 6, METAL, false); k.mul(new THREE.Matrix4().makeRotationX(-0.85).setPosition(0, 1.35, 0)); k.mul(new THREE.Matrix4().makeRotationX(Math.PI / 2)); for (let q = 0; q < 3; q++) { const f = [0.02, 0.5, 0.9, 1.15], h = f.map((v) => v * v * 0.28); k.cyl(0, h[q], 0, f[q], f[q + 1], h[q + 1] - h[q], 16, WHITE, false); } k.pop(); k.pop(); k.pop(); }
export function marquee(k, w, d, c) {   // carpa de lona con caída curva
  const e = 2.6, t = 5.2, n = 6, m = { c, r: 0.8 }; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(a * (w / 2 - 0.1), -0.3, b * (d / 2 - 0.1), 0.12, e + 0.3, 0.12, ALU, 'nsew'); const P = (f, s, q) => { const y = e + (t - e) * Math.pow(f, 1.9), r = 1 - f; const x = s % 2 ? (s === 1 ? 1 : -1) * w / 2 * r : q * w / 2 * r, z = s % 2 ? q * d / 2 * r : (s ? -1 : 1) * d / 2 * r; return [x, y, z]; };
  for (let s = 0; s < 4; s++) { for (let j = 0; j < n; j++) out(k, [P(j / n, s, -1), P(j / n, s, 1), P((j + 1) / n, s, 1), P((j + 1) / n, s, -1)].filter((p, i, l) => i < 2 || j < n - 1 || i === 2), m, [0, 1, 0]); const a = P(0, s, -1), b = P(0, s, 1); out(k, [a, b, [b[0], e - 0.45, b[2]], [a[0], e - 0.45, a[2]]], m, [0, e, 0]); } k.box(0, -0.2, 0, w - 0.4, 0.3, d - 0.4, DECK);
}
/** Turismo aparcado: tres siluetas. */
export function carGeometry(kind = 0) {
  const k = new Kit(), body = PAINT(0.8, 0.8, 0.8, { r: 0.28 }), gl = { c: [0.05, 0.055, 0.06], r: 0.08 }, W = 0.9, H = [0.92, 1.0, 0.98][kind], T = [1.42, 1.72, 1.46][kind], x = [[2.15, 0.62], [2.05, 0.74], [0.95, H]], cab = kind === 1 ? [0.95, 0.3, -1.75, -2.05] : kind === 2 ? [0.9, 0.05, -1.55, -2.1] : [0.9, 0.1, -0.95, -1.55], cen = [0, 0.7, 0], z1 = -2.15;
  const top = [[2.18, 0.45], [2.12, 0.72], [cab[0], H], [cab[3], H], [z1, H - (kind ? 0.02 : 0.05)], [z1 - 0.03, 0.45]]; for (let j = 1; j < top.length; j++) out(k, [[-W, top[j - 1][1], top[j - 1][0]], [W, top[j - 1][1], top[j - 1][0]], [W, top[j][1], top[j][0]], [-W, top[j][1], top[j][0]]], body, cen);
  for (const e of [-1, 1]) { out(k, [...top.map((p) => [e * W, p[1], p[0]]), [e * W, 0.24, z1 + 0.1], [e * W, 0.24, 2.1]], body, cen); const w = W - 0.05, t = W - 0.2; out(k, [[e * w, H, cab[0]], [e * w, H, cab[3]], [e * t, T, cab[2]], [e * t, T, cab[1]]], gl, [0, H, -0.4]); for (const z of [1.36, -1.36]) { k.push(e * (W - 0.08), 0.32, z); k.mul(new THREE.Matrix4().makeRotationZ(-e * Math.PI / 2)); k.cyl(0, -0.1, 0, 0.32, 0.32, 0.2, 10, BLACK); k.cyl(0, 0, 0, 0.2, 0.2, 0.11, 8, ALU); k.pop(); k.pop(); } }
  const w = W - 0.05, t = W - 0.2; out(k, [[-w, H, cab[0]], [w, H, cab[0]], [t, T, cab[1]], [-t, T, cab[1]]], gl, [0, H, -0.4]); out(k, [[-w, H, cab[3]], [w, H, cab[3]], [t, T, cab[2]], [-t, T, cab[2]]], gl, [0, H, -0.4]); out(k, [[-t, T, cab[1]], [t, T, cab[1]], [t, T, cab[2]], [-t, T, cab[2]]], body, [0, H, -0.4]);
  for (const e of [-1, 1]) { k.box(e * 0.66, 0.58, 2.16, 0.36, 0.13, 0.06, { c: [0.75, 0.75, 0.72], r: 0.12 }, 's'); k.box(e * 0.68, 0.66, z1 - 0.02, 0.32, 0.14, 0.06, PAINT(0.35, 0.01, 0.01, { r: 0.2 }), 'n'); } return k.geometry();
}
const PARK = [0xb8bcc0, 0xe4e4e0, 0x1b1c1f, 0x3b3f45, 0x7d8288, 0x8c1f1c, 0x1d3a66, 0x27492f, 0x9a8b70, 0x2f5f86, 0xd8d5cc, 0x55585c];
/** Coches aparcados: list [x, y, z, rumbo]. */
export function parkedCars(group, list, seed = 4) {
  const r = rng(seed), by = [[], [], []]; for (const p of list) by[Math.floor(r() * 3)].push(p); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  by.forEach((l, kind) => { if (!l.length) return; const im = new THREE.InstancedMesh(carGeometry(kind), paintMaterial(), l.length); l.forEach((p, j) => { im.setMatrixAt(j, M.compose(new THREE.Vector3(p[0], p[1], p[2]), q.setFromAxisAngle(U, p[3]), new THREE.Vector3(1, 1, 1))); im.setColorAt(j, c.setHex(PARK[Math.floor(r() * PARK.length)])); }); im.castShadow = false; im.receiveShadow = true; im.userData.noOcclude = true; im.computeBoundingSphere(); group.add(im); });
}

let atlas = null;
function names() {   // rótulos de los equipos: fila por equipo
  if (atlas) return atlas; const cv = document.createElement('canvas'), n = TEAMS.length + 1; cv.width = 1024; cv.height = 128 * n; const g = cv.getContext('2d'); [...TEAMS.map((t) => [t.name.toUpperCase(), t.c1, t.c2, t.c3]), ['NGP TELEVISIÓN', '#e9e9e6', '#16181c', '#d3222a']].forEach(([s, a, b, c], i) => { g.fillStyle = a; g.fillRect(0, i * 128, 1024, 128); g.fillStyle = b; g.fillRect(0, i * 128 + 116, 1024, 12); g.fillStyle = c; g.fillRect(0, i * 128 + 110, 1024, 6); const l = new THREE.Color(a), dark = l.r * 0.3 + l.g * 0.6 + l.b * 0.1 > 0.32; g.fillStyle = dark ? '#14161b' : '#f3f3ef'; let f = 76; do { g.font = `italic 800 ${f}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; f -= 4; } while (g.measureText(s).width > 930); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 512, i * 128 + 58); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; atlas = new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 }); atlas.color.setScalar(0.8); return atlas;
}

/** ctx = { T, world, scene, quality }. El paseo va de d = −52 (garajes) a d = −150. */
export function buildPaddock(ctx, { follow = false, ground = null } = {}) {
  const { T, world, scene } = ctx, r = rng(8123), P = [0, 0, 0], boxes = T.pit.boxes, gap = T.ahead(boxes[0].s, boxes[1].s), s0 = T.wrap(boxes[0].s - 70), len = T.ahead(s0, T.wrap(boxes[boxes.length - 1].s + 90));
  const yAt = follow ? (x, z) => world.meshY(x, z) : null, pt = (s, d) => { T.pos(T.wrap(s), d, P); return [P[0], follow ? yAt(P[0], P[2]) + 0.06 : P[1] - 0.05, P[2]]; }, yaw = (s) => { const i = T.idx(T.wrap(s)); return Math.atan2(T.lx[i], T.lz[i]); };
  const group = new THREE.Group(); group.name = 'paddock'; const K = [], kit = (s) => (K[Math.floor(T.ahead(s0, T.wrap(s)) / 170)] ||= new Kit()), SP = [], SU = [], SN = [], SI = [], M = new THREE.Matrix4(), v = new THREE.Vector3(), people = [], cars = [];
  const signer = (k, row) => (x, y, z, w, h, a) => { M.copy(k.m).multiply(new THREE.Matrix4().makeRotationY(a).setPosition(x, y, z)); const b = SP.length / 3, n = TEAMS.length + 1; for (const [i, j] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { v.set(i * w, j * h, 0).applyMatrix4(M); SP.push(v.x, v.y, v.z); v.set(0, 0, 1).transformDirection(M); SN.push(v.x, v.y, v.z); SU.push(i + 0.5, 1 - (row + 0.5 - j) / n); } SI.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const ppl = (s, d, n, ds, dd) => { for (let q = 0; q < n; q++) { const p = pt(s + (r() - 0.5) * ds, d + (r() - 0.5) * dd); people.push({ p, yaw: r() * 6.28, cell: 7 + Math.floor(r() * 5) }); } };
  TEAMS.forEach((t, i) => {
    const s = boxes[i].s, k = kit(s), c1 = lin(t.c1, 0.62), c2 = lin(t.c2, 0.62), y = yaw(s), put = (ds, d, a = 0) => { const p = pt(s + ds, d); k.push(p[0], p[1], p[2], y + a); }, sg = signer(k, i);
    const nT = gap > 50 ? 4 : 3, st = gap > 50 ? 6.2 : 6; for (let q = 0; q < nT; q++) { put((q - (nT - 1) / 2) * st, -68, Math.PI); truck(k, c1, c2, sg); k.pop(); }   // (la trasera, hacia los garajes)
    for (let q = 0; q < nT - 1; q++) { put((q - (nT - 2) / 2) * st, -66.5); k.face([[-1.8, 3.9, -5], [-1.8, 3.9, 6], [1.8, 3.9, 6], [1.8, 3.9, -5]], { c: q % 2 ? c2 : c1, r: 0.8 }, null, true); k.box(0, 0, 5, 1.6, 0.95, 0.7, GREY); k.box(-1.2, 0, 2, 0.8, 1.5, 0.6, { c: c1, r: 0.4 }); k.box(1.0, 0, -1, 1.2, 0.8, 0.8, ALU); for (let u = 0; u < 4; u++) { k.push(1.2, 0.36 * u + 0.2, -3); k.cyl(0, -0.18, 0, 0.36, 0.36, 0.34, 12, BLACK); k.pop(); } k.pop(); }
    if (gap < 43 ? true : true) { put(0, -99); if (gap < 42) k.mul(new THREE.Matrix4().makeScale(0.94, 1, 1)); motorhome(k, c1, c2, i % 3, sg, r); if (gap < 42) k.pop(); k.pop(); }
    if (gap > 50) { put(gap / 2, -98); k.box(0, -0.2, 0, 11, 0.35, 11, PAINT(0.07, 0.12, 0.035, { r: 0.95 })); for (const [a, b] of [[-3.4, -3], [3.2, -2.4], [0, 3.2]]) { k.cyl(a, 0, b, 0.13, 0.1, 2.2, 6, DECK, false); for (const [ry, rr, h] of [[1.8, 1.5, 1.3], [2.8, 1.3, 1.2], [3.7, 0.8, 1.0]]) k.cyl(a, ry, b, rr * 0.75, rr * 0.5, h, 9, PAINT(0.05, 0.1, 0.025, { r: 0.95 })); } k.box(0, 0, 5.8, 9, 0.45, 0.5, DECK); k.pop(); }
    ppl(s, -84, 15, gap * 0.9, 9); ppl(s, -92, 7, 22, 3); ppl(s, -58, 5, 22, 3); { const y2 = 6.75; for (let q = 0; q < 6; q++) { const p = pt(s + (r() - 0.5) * 22, -99 + 3 + r() * 3); p[1] += y2; people.push({ p, yaw: y + (r() - 0.5), cell: 7 + Math.floor(r() * 5) }); } }
  });
  // farolas, zona de televisión, carpas y coches
  for (let s = 12; s < len; s += 34) { const k = kit(s0 + s), p = pt(s0 + s, -88); k.push(p[0], p[1], p[2], yaw(s0 + s)); k.cyl(0, 0, 0, 0.11, 0.07, 8.4, 8, METAL, false); k.box(0, 0, 0, 0.5, 0.35, 0.5, GREY); for (const e of [-1, 1]) { k.beam([0, 8.3, 0], [0, 8.6, e * 1.7], 0.07, 0.07, METAL); k.box(0, 8.55, e * 1.8, 0.34, 0.1, 0.8, GREY, 'nsewt'); k.box(0, 8.54, e * 1.8, 0.28, 0.02, 0.7, world.night ? LAMP : WHITE, 'b'); } k.pop(); }
  const tvS = s0 + len * 0.5; for (let q = 0; q < 7; q++) { const s = tvS + (q - 3) * 8, k = kit(s), p = pt(s, -126); k.push(p[0], p[1], p[2], yaw(s) + (q % 2 ? 0 : Math.PI)); truck(k, [0.6, 0.6, 0.58], q % 3 ? [0.02, 0.03, 0.05] : [0.5, 0.02, 0.03], q % 2 ? null : signer(k, TEAMS.length)); k.pop(); if (q < 5) { const e = pt(s, -143); dish(k, e[0], e[1], e[2], yaw(s) + 0.6); k.push(e[0] + 2.5, e[1], e[2], yaw(s)); k.box(0, 0, 0, 2.2, 1.7, 1.1, PAINT(0.55, 0.4, 0.05, { r: 0.6 })); k.box(0, 0.5, 0.56, 1.6, 0.8, 0.04, BLACK, 's'); k.pop(); } }
  ppl(tvS, -134, 14, 60, 6);
  for (const f of [0.1, 0.17, 0.24, 0.76, 0.83, 0.9]) { const s = s0 + len * f, k = kit(s), p = pt(s, -124); k.push(p[0], p[1], p[2], yaw(s)); marquee(k, 12, 12, [0.6, 0.59, 0.55]); k.pop(); ppl(s, -124, 9, 9, 9); }
  for (let s = 6; s < len - 6; s += 2.75) { const f = s / len; for (const d of [-140, -147]) { if (Math.abs(f - 0.5) < 0.13 && len * 0.26 > 0) continue; if (r() < 0.14) continue; const p = pt(s0 + s, d); cars.push([p[0], p[1], p[2], yaw(s0 + s) + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.05]); } }
  // valla del fondo
  { let a = null; for (let s = 0; s <= len; s += 3) { const k = kit(Math.min(s0 + s, s0 + len - 0.01)), p = pt(s0 + s, -150.6); k.box(p[0], p[1] - 0.6, p[2], 0.07, 2.6, 0.07, METAL, 'nsew'); if (a) for (const h of [0.12, 1.0, 1.95]) k.beam([a[0], a[1] + h, a[2]], [p[0], p[1] + h, p[2]], 0.045, 0.045, METAL); a = p; } }
  const mat = paintMaterial(); for (const k of K) if (k && !k.empty) { const m = k.mesh(mat, { occlude: true }); m.userData.dynamic = true; group.add(m); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(SN, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(SU, 2)); g.setIndex(SI); const m = new THREE.Mesh(g, names()); m.receiveShadow = true; m.userData.noOcclude = true; m.userData.dynamic = true; group.add(m); }
  parkedCars(group, cars); addCrowd(group, people, { seed: 77, fans: 0.5 }); scene.add(group); return group;
}

/** Helicóptero de la televisión: { obj, spin(dt) }. */
export function tvHelicopter() {
  const k = new Kit(), body = PAINT(0.55, 0.02, 0.025, { r: 0.25 }), wh = PAINT(0.62, 0.61, 0.58, { r: 0.28 }), g = new THREE.Group(), mat = paintMaterial();
  hull(k, [[2.95, 0, -0.25, 0.02, 0.02], [2.75, 0, -0.2, 0.42, 0.4], [2.3, 0, -0.08, 0.78, 0.74], [1.6, 0, 0.05, 0.98, 0.98], [0.6, 0, 0.1, 1.05, 1.08], [-0.5, 0, 0.12, 1.02, 1.06], [-1.4, 0, 0.25, 0.8, 0.85], [-2.2, 0, 0.42, 0.48, 0.52], [-3.0, 0, 0.52, 0.27, 0.3], [-6.6, 0, 0.72, 0.13, 0.15]], 20, (j, a) => { const up = Math.sin(a); return j <= 4 && up > (j === 1 ? 0.5 : -0.12) && !(j === 4 && up > 0.85) ? GLASS : j === 5 && up > 0.05 && up < 0.72 ? GLASS : up < -0.45 || j > 7 ? wh : body; });
  k.box(0, 1.0, -0.5, 0.8, 0.45, 2.4, wh); k.box(0, 1.35, -0.4, 0.45, 0.3, 1.2, GREY); k.cyl(0, 1.5, -0.3, 0.09, 0.07, 0.62, 8, METAL);
  k.box(0, 0.7, -6.6, 0.07, 1.35, 0.75, body, 'nsewt'); k.box(0, 0.15, -6.75, 0.06, 0.6, 0.45, body, 'nsewtb'); k.box(0, 0.72, -5.7, 2.0, 0.06, 0.45, wh, 'nsewtb'); for (const e of [-1, 1]) k.box(e * 1.0, 0.55, -5.75, 0.05, 0.55, 0.5, body, 'nsewtb');
  for (const e of [-1, 1]) { k.beam([e * 1.05, -1.55, 2.0], [e * 1.05, -1.55, -1.7], 0.08, 0.08, METAL); k.beam([e * 1.05, -1.55, 2.0], [e * 1.05, -1.35, 2.35], 0.08, 0.08, METAL); for (const z of [1.0, -0.9]) k.beam([e * 0.45, -0.7, z], [e * 1.05, -1.52, z], 0.07, 0.07, METAL); }
  k.cyl(0, -1.35, 2.35, 0.2, 0.26, 0.3, 10, BLACK); k.cyl(0, -1.15, 2.35, 0.05, 0.05, 0.5, 6, METAL);   // bola de la cámara
  const m = k.mesh(mat); g.add(m); const kr = new Kit(); for (let q = 0; q < 4; q++) { kr.push(0, 0, 0, q * Math.PI / 2); kr.box(0, 0, 2.9, 0.26, 0.035, 4.6, GREY, 'nsewtb'); kr.pop(); } kr.cyl(0, -0.08, 0, 0.2, 0.16, 0.2, 8, METAL); const rot = kr.mesh(mat, { shadow: false }); rot.position.set(0, 2.1, -0.3); g.add(rot);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.2, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x20242a, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })); disc.position.copy(rot.position); g.add(disc);
  const kt = new Kit(); for (let q = 0; q < 2; q++) { kt.mul(new THREE.Matrix4().makeRotationX(q * Math.PI / 2)); kt.box(0, -0.75, 0, 0.03, 1.5, 0.11, GREY, 'nsewtb'); kt.pop(); } const tr = kt.mesh(mat, { shadow: false }); tr.position.set(0.16, 0.95, -6.55); g.add(tr); g.traverse((o) => { o.userData.dynamic = true; o.userData.noOcclude = true; });
  return { obj: g, spin(dt) { rot.rotation.y += dt * 38; tr.rotation.x += dt * 60; } };
}
