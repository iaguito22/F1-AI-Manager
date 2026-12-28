// Focos del circuito (de noche): los 8 que mandan en lo que mira la cámara, como uniformes para lluvia, humo, espuma y aire.
//   import { FLOODS, FLOOD_GLSL, setFloods } from './render/floods.js'
//   uniforms: { ...FLOODS, … }  y en el shader  ${FLOOD_GLSL}  ->  vec3 floodAt( vec3 puntoDelMundo ) · vec3 floodRain( punto, haciaElPunto )
import * as THREE from 'three';
import { NIGHT } from './chunks.js';

const N = 8, P = Array.from({ length: N }, () => new THREE.Vector4()), D = Array.from({ length: N }, () => new THREE.Vector4(0, -1, 0, 0));
export const FLOODS = { uFlP: { value: P }, uFlD: { value: D }, uFlC: { value: new THREE.Color(1, 1, 1) } };
export const FLOOD_GLSL = `
uniform vec4 uFlP[ ${N} ], uFlD[ ${N} ]; uniform vec3 uFlC;   // posición e intensidad; hacia dónde apunta
// luz de los focos que llega a un punto (irradiancia, sin orientación)
vec3 floodAt( vec3 p ) { float s = 0.0; for ( int i = 0; i < ${N}; i ++ ) { if ( uFlP[ i ].w <= 0.0 ) continue; vec3 l = p - uFlP[ i ].xyz; float d2 = dot( l, l ), c = dot( l, uFlD[ i ].xyz ) / sqrt( d2 ); s += uFlP[ i ].w * smoothstep( -0.05, 0.6, c ) / ( d2 + 30.0 ); } return uFlC * s; }
// lo mismo para gotas y niebla: a contraluz brillan mucho más (v: de la cámara al punto, normalizado)
vec3 floodRain( vec3 p, vec3 v ) { float s = 0.0; for ( int i = 0; i < ${N}; i ++ ) { if ( uFlP[ i ].w <= 0.0 ) continue; vec3 l = p - uFlP[ i ].xyz; float d2 = dot( l, l ), d = sqrt( d2 ), c = dot( l, uFlD[ i ].xyz ) / d, f = max( 0.0, - dot( v, l ) / d ); s += uFlP[ i ].w * smoothstep( -0.05, 0.6, c ) * ( 0.35 + 3.0 * f * f * f * f ) / ( d2 + 30.0 ); } return uFlC * s; }
`;
let list = [];
/** list: [{ x, y, z, dx, dy, dz, k }] (k: intensidad, ~1000 un foco de torre) */
export function setFloods(l) { list = l || []; }
export const floodList = () => list;

/**
 * Mapa de luz de la noche: cuánta luz de los focos llega a cada sitio (rojo: directa, 0.5 = lo normal en la pista; verde: altura de
 * los focos; azul: ambiente, la directa difuminada). bb: { x0, x1, z0, z1 }. glows: [{ x, z, r, e }] otras luces (gradas, hotel, boxes).
 */
export function bakeNight(lamps, glows, bb, on, N = 1024) {
  const pad = 260, x0 = bb.x0 - pad, z0 = bb.z0 - pad, w = bb.x1 + pad - x0, h = bb.z1 + pad - z0, cx = w / N, cz = h / N, E = new Float32Array(N * N), Y = new Float32Array(N * N), W = new Float32Array(N * N), R = 190;
  for (const L of lamps) {
    const i0 = Math.max(0, Math.floor((L.x - R - x0) / cx)), i1 = Math.min(N - 1, Math.ceil((L.x + R - x0) / cx)), j0 = Math.max(0, Math.floor((L.z - R - z0) / cz)), j1 = Math.min(N - 1, Math.ceil((L.z + R - z0) / cz)), H = Math.min(26, L.y - (L.gy ?? L.y - 26));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * cx - L.x, dz = z0 + (j + 0.5) * cz - L.z, r2 = dx * dx + dz * dz; if (r2 > R * R) continue;
      const d2 = r2 + H * H, d = Math.sqrt(d2), c = (dx * L.dx - H * L.dy + dz * L.dz) / d, b = Math.min(1, Math.max(0, (c - 0.02) / 0.75)), e = L.k * b * b * (3 - 2 * b) * (0.35 + 0.65 * H / d) / (d2 + 500) * (1 - r2 / (R * R)) ** 2;
      const k = j * N + i; E[k] += e; const q = e + 1e-4 * Math.exp(-r2 / 3000); Y[k] += q * L.y; W[k] += q;
    }
  }
  // en la pista, de media, 1; y con los contrastes comprimidos: la televisión pide una luz pareja
  let m = 0, n = 0; for (const [x, z] of on) { const v = E[Math.floor((z - z0) / cz) * N + Math.floor((x - x0) / cx)]; if (v > 0) { m += v; n++; } } m /= n || 1;
  for (let k = 0; k < E.length; k++) { const v = E[k] / m, t = Math.min(1, v / 0.4); E[k] = 1.4 * v / (v + 0.4) * t * t * (3 - 2 * t); }
  for (const G of glows) {
    const r = G.r * 2.2, i0 = Math.max(0, Math.floor((G.x - r - x0) / cx)), i1 = Math.min(N - 1, Math.ceil((G.x + r - x0) / cx)), j0 = Math.max(0, Math.floor((G.z - r - z0) / cz)), j1 = Math.min(N - 1, Math.ceil((G.z + r - z0) / cz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * cx - G.x, dz = z0 + (j + 0.5) * cz - G.z, e = G.e * Math.exp(-(dx * dx + dz * dz) / (G.r * G.r)), k = j * N + i; if (e < 0.004) continue;
      E[k] = Math.max(E[k], e); if (!W[k] || G.y) { Y[k] = (G.y ?? 0) * 1; W[k] = 1; }
    }
  }
  // difuminado para el ambiente (dos pasadas de caja) y para que ninguna altura caiga de golpe
  const S = Float32Array.from(E), T2 = new Float32Array(N * N), rad = Math.max(2, Math.round(22 / cx));
  for (let p = 0; p < 2; p++) {
    for (let j = 0; j < N; j++) { let a = 0; for (let i = -rad; i < N; i++) { if (i + rad < N) a += S[j * N + i + rad]; if (i - rad - 1 >= 0) a -= S[j * N + i - rad - 1]; if (i >= 0) T2[j * N + i] = a / (2 * rad + 1); } }
    for (let i = 0; i < N; i++) { let a = 0; for (let j = -rad; j < N; j++) { if (j + rad < N) a += T2[(j + rad) * N + i]; if (j - rad - 1 >= 0) a -= T2[(j - rad - 1) * N + i]; if (j >= 0) S[j * N + i] = a / (2 * rad + 1); } }
  }
  let y0 = 1e9, y1 = -1e9; for (let k = 0; k < E.length; k++) if (W[k]) { const y = Y[k] /= W[k]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const px = new Uint8Array(N * N * 4), sy = 1 / Math.max(1, y1 - y0);
  for (let k = 0; k < E.length; k++) { px[k * 4] = Math.min(255, E[k] * 127.5); px[k * 4 + 1] = W[k] ? (Y[k] - y0) * sy * 255 : 0; px[k * 4 + 2] = Math.min(255, S[k] * 127.5); px[k * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; t.clone = () => t;   // (three clona los uniformes de cada material: que todos usen la misma)
  NIGHT.tNl.value = t; NIGHT.uNl.value.set([x0, z0, 1 / w, 1 / h, y0, sy, 0.13, 0]);
}
const f = new THREE.Vector3(), near = [];
export function updateFloods(camera) {
  if (!list.length) return;
  camera.getWorldDirection(f); const x = camera.position.x + f.x * 45, y = camera.position.y, z = camera.position.z + f.z * 45;
  near.length = 0; for (const L of list) { const d = (L.x - x) ** 2 + (L.z - z) ** 2 + ((L.y - y) * 0.3) ** 2; if (d < 90000) near.push([Math.sqrt(d), L]); }
  near.sort((a, b) => a[0] - b[0]); const R = near[N] ? near[N][0] : 300;
  for (let i = 0; i < N; i++) { const q = near[i]; if (!q) { P[i].w = 0; continue; } const L = q[1], w = Math.min(1, Math.max(0, (R - q[0]) / (R * 0.25)));   // (el que sale de la lista se va apagando)
    P[i].set(L.x, L.y, L.z, L.k * w); D[i].set(L.dx, L.dy, L.dz, 0); }
}
