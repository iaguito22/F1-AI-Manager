// Niebla baja a jirones: se pega al suelo, se remansa en las hondonadas y el viento la arrastra. En el bosque, siempre; con lluvia,
// en todos los circuitos. post.js la suma en el paso de luz volumétrica (1/4 de resolución).
//   bakeMist(world, bb)  -> mapa con la altura del suelo (R) y lo hondo que está cada sitio (G)
import * as THREE from 'three';

export const MIST = { tMh: { value: null }, tMn: { value: null }, uMb: { value: new THREE.Vector4(0, 0, 1, 1) }, uMk: { value: new THREE.Vector4(0, 5, 0, 0) } };   // x0, z0, 1/ancho, 1/fondo · densidad (1/m), espesor (m), deriva x, z
export function bakeMist(world, bb) {
  const N = 128, pad = 420, x0 = bb.x0 - pad, z0 = bb.z0 - pad, w = bb.x1 + pad - x0, h = bb.z1 + pad - z0, H = new Float32Array(N * N), G = world.meshY || world.groundY;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const y = G(x0 + (i + 0.5) / N * w, z0 + (j + 0.5) / N * h); H[j * N + i] = Number.isFinite(y) ? y : 0; }
  const box = (S, r) => { let A = S; for (let p = 0; p < 2; p++) for (const [a, b] of [[1, N], [N, 1]]) { const B = new Float32Array(N * N); for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) if (u + k >= 0 && u + k < N) { s += A[(u + k) * a + v * b]; n++; } B[u * a + v * b] = s / n; } A = B; } return A; };
  const S = box(H, 1), L = box(H, Math.max(2, Math.round(130 / (w / N)))), px = new Uint16Array(N * N * 2), f = THREE.DataUtils.toHalfFloat;
  for (let k = 0; k < N * N; k++) { px[k * 2] = f(S[k]); px[k * 2 + 1] = f(Math.min(1, Math.max(0, 0.5 + (L[k] - S[k]) / 14))); }
  const t = new THREE.DataTexture(px, N, N, THREE.RGFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  // ruido suave que se repite (tres octavas)
  const M = 128, q = new Uint8Array(M * M), R = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { let v = 0, a = 0.55; for (let o = 0, c = 6; o < 4; o++, c *= 2, a *= 0.5) { const X = x / M * c, Y = y / M * c, i = Math.floor(X), j = Math.floor(Y), u = X - i, z = Y - j, e = u * u * (3 - 2 * u), g = z * z * (3 - 2 * z), r = (p, k) => R((i + p) % c, (j + k) % c, o); v += a * ((r(0, 0) * (1 - e) + r(1, 0) * e) * (1 - g) + (r(0, 1) * (1 - e) + r(1, 1) * e) * g); } q[y * M + x] = Math.min(255, v * 247); }
  const n = new THREE.DataTexture(q, M, M, THREE.RedFormat); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.magFilter = THREE.LinearFilter; n.minFilter = THREE.LinearMipmapLinearFilter; n.generateMipmaps = true; n.needsUpdate = true;
  MIST.tMh.value = t; MIST.tMn.value = n; MIST.uMb.value.set(x0, z0, 1 / w, 1 / h);
}
// cuánta niebla hay hasta L metros (espesor óptico). o: cámara, d: dirección, j: tramado
export const MIST_GLSL = `uniform highp sampler2D tMh; uniform sampler2D tMn; uniform highp vec4 uMb; uniform vec4 uMk;
float mistTo( vec3 o, vec3 d, float L, float j ) { float s = 0.0, pt = 0.0;
  for ( int i = 0; i < 12; i ++ ) { float f1 = ( float( i ) + 1.0 ) / 12.0, f = ( float( i ) + j ) / 12.0, t1 = L * f1 * f1, t = L * f * f; vec3 p = o + d * t;
    vec2 g = textureLod( tMh, clamp( ( p.xz - uMb.xy ) * uMb.zw, 0.0, 1.0 ), 0.0 ).rg; float y = max( p.y - g.x, 0.0 ), n = textureLod( tMn, ( p.xz + uMk.zw + vec2( 0.0, p.y * 1.7 ) ) * 0.0021, 0.0 ).r * 0.62 + textureLod( tMn, ( p.zx - uMk.wz * 1.6 + p.y * 2.3 ) * 0.0083, 0.0 ).r * 0.38;
    s += ( t1 - pt ) * exp( - y / uMk.y ) * smoothstep( 0.5 - 0.22 * g.y, 0.74 - 0.22 * g.y, n ) * ( 0.35 + 1.3 * g.y ); pt = t1; }
  return s * uMk.x; }
`;
