// Material común de la ciudad: superficies en capas (assets/city/surf_*.webp), paletas por edificio, cristal con interior
// fingido por paralaje y oclusión horneada. Sirve para módulos instanciados, fachadas planas lejanas y piezas fijas.
import * as THREE from 'three';
import { SURF } from './surfInfo.js';
import { LAYER } from './geo.js';
import * as CHUNKS from '../render/chunks.js';

SURF.forEach((s, k) => { LAYER[s.n] = k; });
const S = 512, NL = SURF.length;
// metros por repetición en uso (algunas capas se agrandan para que no se note el dibujo)
const SCALE = { plaster: 3, smooth: 3.5, ashlar: 2.4, brick: 3, concrete: 4, tile: 2.2, gravel: 3, bitumen: 14, pavers: 2.2, cobble: 2.4, granite: 2.4, corrugated: 1.6, rustic: 2, wood: 2, cliff: 9, rock: 6, ripples: 24, azulejo: 0.84, calcada: 3.2 };
// cuánto pesa el dibujo del material sobre el color pintado
const DETAIL = { plaster: 0.75, smooth: 0.7, concrete: 0.8, corrugated: 0.55, gravel: 0.8 };

function arrTex(srgb) {
  const t = new THREE.DataArrayTexture(new Uint8Array(S * S * NL * 4).fill(srgb ? 188 : 128), S, S, NL);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
const blanco = () => { const t = new THREE.DataTexture(new Uint8Array([128, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; };
export function setLightMap(m, G) { const t = new THREE.DataTexture(m.bytes(G), m.N, m.N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; const U = surfaces().u; U.uLit.value = t; U.uLitB.value.set(m.box[0], m.box[1], 1 / (m.box[2] - m.box[0]), 1 / (m.box[3] - m.box[1])); }
let shared = null;
export function surfaces() {
  if (shared) return shared;
  const A = arrTex(true), B = arrTex(false);
  const load = async (t, url) => {
    const bmp = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none' });
    const c = document.createElement('canvas'); c.width = S; c.height = S * NL; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0); bmp.close();
    for (let k = 0; k < NL; k++) t.image.data.set(g.getImageData(0, k * S, S, S).data, k * S * S * 4);
    t.needsUpdate = true;
  };
  const base = new URL('../../assets/city/', import.meta.url).href;
  const ready = Promise.all([load(A, base + 'surf_a.webp'), load(B, base + 'surf_b.webp')]).catch((e) => console.error('superficies de la ciudad', e));
  shared = {
    ready,
    u: {
      uSA: { value: A }, uSB: { value: B },
      uSI: { value: SURF.map((s) => new THREE.Vector4(1 / Math.max(0.02, s.avg[0]), 1 / Math.max(0.02, s.avg[1]), 1 / Math.max(0.02, s.avg[2]), 1 / (SCALE[s.n] || s.m))) },
      uSK: { value: SURF.map((s) => DETAIL[s.n] ?? 1) },
      uPal: { value: null }, uM0: { value: null }, uM1: { value: null }, uM2: { value: null }, uRule: { value: null }, uFlag: { value: null }, uEye: { value: new THREE.Vector4(0, 0, 0, 1) }, uEyeK: { value: 1 },
      uLit: { value: blanco() }, uLitB: { value: new THREE.Vector4(0, 0, 0, 0) }, uLitF: { value: 'NIGHT' in CHUNKS ? 1 : 0 },   // mapa de luz de la noche (city/noor.js)
      uUrbe: { value: 0 }, uVano: { value: 1 }, uNight: { value: 0 }, uIn: { value: 0.35 }, uTime: { value: 0 }, uDist: { value: new THREE.Vector2(1e6, 1e6) },
    },
  };
  return shared;
}

// ---------------------------------------------------------------- paletas: una fila por acabado [muro, capa, recercado, acento]
const palRows = [], palKey = new Map();
let palTex = null;
export function palette(wall, layer, trim, acc, layerTrim = 'ashlar') {
  const key = [wall, layer, trim, acc, layerTrim].join(); let k = palKey.get(key); if (k != null) return k;
  k = palRows.length; palRows.push([wall, layer, trim, acc, layerTrim]); palKey.set(key, k); if (palTex) writePal(); return k;
}
export const palWall = (row) => palRows[row][0];
function writePal() {
  const d = palTex.image.data, c = new THREE.Color();
  palRows.forEach(([w, l, t, a, lt], k) => {
    [[w, LAYER[l] ?? 255], [t, LAYER[lt] ?? 255], [a, 255]].forEach(([h, ly], j) => { c.set(h); const o = (k * 4 + j) * 4; d[o] = Math.sqrt(c.r) * 255; d[o + 1] = Math.sqrt(c.g) * 255; d[o + 2] = Math.sqrt(c.b) * 255; d[o + 3] = ly; });
  });
  palTex.needsUpdate = true;
}
export function paletteTexture() {
  if (!palTex) { palTex = new THREE.DataTexture(new Uint8Array(4 * 256 * 4), 4, 256, THREE.RGBAFormat, THREE.UnsignedByteType); palTex.magFilter = palTex.minFilter = THREE.NearestFilter; writePal(); }
  return palTex;
}

// ---------------------------------------------------------------- hojas recortadas: 4×2 dibujos (ver LEAF)
export const LEAF = { ancha: 0, palma: 1, flor: 2, pino: 3, olivo: 4, seto: 5, buganvilla: 6, cipres: 7 };
let leafTex = null;
export function leafTexture() {
  if (leafTex) return leafTex; const T = 512, cv = document.createElement('canvas'); cv.width = T * 4; cv.height = T * 2; const g = cv.getContext('2d', { willReadFrequently: true }); let a = 5; const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  const leaf = (x, y, an, l, w, v) => { g.save(); g.translate(x, y); g.rotate(an); const q = Math.round(v * 255); g.fillStyle = `rgb(${q},${q},${q})`; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w, -l * 0.45, 0, -l); g.quadraticCurveTo(-w, -l * 0.45, 0, 0); g.fill(); g.strokeStyle = `rgba(255,255,255,${0.12 + 0.15 * r()})`; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l * 0.9); g.stroke(); g.restore(); };
  const clip = (k, fn) => { g.save(); g.translate((k % 4) * T, (k >> 2) * T); g.beginPath(); g.rect(2, 2, T - 4, T - 4); g.clip(); fn(); g.restore(); };
  const blob = (n, l, w, R = 0.40) => { for (let k = 0; k < n; k++) { const an = r() * 6.28, d = Math.sqrt(r()) * T * R * (0.8 + 0.2 * Math.sin(an * 3)); leaf(T / 2 + Math.cos(an) * d, T / 2 + Math.sin(an) * d, an + 1.57 + (r() - 0.5) * 1.6, l * (0.7 + 0.6 * r()), w * (0.7 + 0.6 * r()), 0.45 + 0.55 * (k / n) * (0.7 + 0.3 * r())); } };
  // ramillete: tallos que salen del centro con hojas alternas, más claras hacia la punta; el borde queda suelto y con huecos
  const rama = (n, l, w, lar = 0.42, paso = 0.62, caida = 0) => { const L = []; for (let k = 0; k < n; k++) { let an = k * 2.39996 + r() * 0.7, d0 = T * 0.16 * r(), x = T / 2 + Math.cos(an) * d0, y = T / 2 + Math.sin(an) * d0; const m = T * lar * (0.55 + 0.5 * r()), cv2 = (r() - 0.5) * 0.02; for (let d = 0; d < m; d += l * paso) { x += Math.cos(an) * l * paso; y += Math.sin(an) * l * paso + caida; an += cv2 * l * 0.3; const q = Math.hypot(x - T / 2, y - T / 2) / (T / 2); if (q > 0.93) break; for (const s of [-1, 1]) L.push([x, y, an + 1.57 + s * (0.6 + 0.5 * r()), l * (0.7 + 0.5 * r()), w * (0.7 + 0.5 * r()), Math.min(1, 0.3 + 0.5 * q + 0.3 * r()), q + r() * 0.35]); } } L.sort((a, b) => a[6] - b[6]); for (const e of L) leaf(...e); };
  clip(0, () => rama(46, 30, 12)); clip(2, () => { for (let k = 0; k < 74; k++) { const an = k * 2.39996, d = Math.sqrt(k / 74) * T * 0.36 * (0.85 + 0.25 * r()), cx = T / 2 + Math.cos(an) * d, cy = T / 2 + Math.sin(an) * d, v = 0.35 + 0.5 * r(); for (let j = 0; j < 34; j++) { const b = r() * 6.28, e = Math.sqrt(r()) * 34; leaf(cx + Math.cos(b) * e, cy + Math.sin(b) * e * 1.2, r() * 6.28, 13, 6.5, v * (0.7 + 0.5 * r())); } } }); clip(4, () => rama(52, 28, 4.6, 0.44, 0.5)); clip(5, () => blob(1500, 17, 8, 0.5)); clip(6, () => blob(900, 20, 14));
  clip(1, () => { g.strokeStyle = '#bbb'; g.lineWidth = 7; g.beginPath(); g.moveTo(T / 2, T - 3); g.lineTo(T / 2, 12); g.stroke(); for (let k = 0; k < 58; k++) { const y = T - 16 - k * 8.4, l = (240 - Math.abs(k - 20) * 2.9) * (0.88 + 0.2 * r()); for (const s of [-1, 1]) leaf(T / 2, y, s * (1.16 - k * 0.0125 + (r() - 0.5) * 0.14), l, 6.2, 0.4 + 0.55 * r()); } });
  clip(3, () => { for (let k = 0; k < 4200; k++) { const an = r() * 6.28, d = Math.sqrt(r()) * T * 0.42; g.strokeStyle = `rgba(${120 + r() * 135 | 0},${120 + r() * 135 | 0},${120 + r() * 100 | 0},1)`; g.lineWidth = 2.1; const x = T / 2 + Math.cos(an) * d, y = T / 2 + Math.sin(an) * d * 0.72, b = an + (r() - 0.5) * 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * 30, y + Math.sin(b) * 30); g.stroke(); } });
  clip(7, () => { for (let k = 0; k < 2600; k++) { const y = r(), w = 0.34 * (1 - Math.pow(Math.abs(y - 0.4) / 0.62, 2.2)); leaf(T * (0.5 + (r() - 0.5) * 2 * w), T * (0.06 + 0.92 * y), (r() - 0.5) * 0.7, 28, 6, 0.4 + 0.6 * r()); } });
  // alfa con margen de color para que los mipmaps no saquen halo
  const d = g.getImageData(0, 0, T * 4, T * 2), D = d.data; for (let k = 0; k < D.length; k += 4) if (D[k + 3] < 40) { D[k] = D[k + 1] = D[k + 2] = 150; }
  leafTex = new THREE.DataTexture(new Uint8Array(D.buffer.slice(0)), T * 4, T * 2, THREE.RGBAFormat); leafTex.magFilter = THREE.LinearFilter; leafTex.minFilter = THREE.LinearMipmapLinearFilter; leafTex.generateMipmaps = true; leafTex.anisotropy = 4; leafTex.needsUpdate = true; return leafTex;
}
const LEAF_V = 'vLeaf = aMat.xw / 255.0; vTile = aMat.z;';
const LEAF_F = `vec4 leafAt(vec2 q, float t){ q = clamp(q, 0.02, 0.98); vec2 o = vec2(mod(t, 4.0), floor(t / 4.0)); vec4 c = texture2D(uLeaf, (o + vec2(q.x, 1.0 - q.y)) / vec2(4.0, 2.0)); vec2 px = fwidth(q) * 512.0; c.a *= 1.0 + 0.35 * clamp(log2(max(px.x, px.y) + 1e-4), 0.0, 5.0); return c; }`;
export function leafDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLeaf = { value: leafTexture() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aMat; varying vec2 vLeaf; flat varying float vTile; flat varying int vKd;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vKd = int(aMat.y) >> 3; ${LEAF_V}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n uniform sampler2D uLeaf; varying vec2 vLeaf; flat varying float vTile; flat varying int vKd; ${LEAF_F}`).replace('#include <map_fragment>', 'if (vKd == 3 && leafAt(vLeaf, vTile).a < 0.5) discard;');
  };
  return m;
}

// ---------------------------------------------------------------- trozos de GLSL
// luz de la noche: cuánto llega de los focos (factor del color) y lo que añaden las farolas (irradiancia por el color)
export const LIT_F = /* glsl */`
  uniform sampler2D uLit; uniform vec4 uLitB; uniform float uLitF, uUrbe;
  float litAt(vec3 p, float ny, out vec3 add){ vec4 m = texture2D(uLit, (p.xz - uLitB.xy) * uLitB.zw); m.rgb *= m.rgb * 4.0; float h = max(0.0, p.y - (m.a * 63.75 - 4.0)), f = exp(-h / 7.5) * (0.62 + 0.38 * ny); add = ((uUrbe > 0.0 ? vec3(0.92, 0.68, 0.44) : vec3(1.0, 0.56, 0.23)) * m.g + vec3(0.16, 0.62, 1.0) * m.b) * f; if (uUrbe > 0.0) { float a = max(0.0, p.y - 4.0); add += uUrbe * (vec3(0.95, 0.73, 0.5) * 0.2 * exp(-a / 15.0) + vec3(0.95, 0.8, 0.66) * 0.07 * exp(-a / 95.0) + vec3(0.42, 0.56, 0.9) * 0.022); } return mix(m.r * exp(-h / 90.0), 1.0, uLitF) * (uUrbe > 0.0 ? 0.06 + 0.72 * exp(-max(0.0, h - 2.0) / 7.5) : 1.0); }
  // tira de LED: 0 fija · 1 ola de color en altura · 2 celosía · 3 luces que corren · 9 foco
  vec3 ledPal(float t){ return max(vec3(0.0), vec3(0.42, 0.34, 0.5) + vec3(0.5, 0.36, 0.5) * cos(6.2832 * (t * vec3(1.0, 1.0, 1.0) + vec3(0.0, 0.42, 0.62)))); }
  vec3 ledAt(int p, vec3 c, vec3 w, vec2 uv, float seed, float T){
    if (p == 9) return c * 45.0;
    if (p == 0) return c * (6.5 + 1.0 * sin(T * 0.7 + seed));
    float s = w.x * 0.0028 + w.z * 0.0019 + w.y * 0.0052;
    if (p == 1) return mix(c, ledPal(s - T * 0.05), 0.8) * (2.4 + 3.2 * pow(0.5 + 0.5 * sin(w.y * 0.055 - T * 1.1 + w.x * 0.012), 4.0));
    if (p == 2) { vec2 q = vec2(uv.x + uv.y, uv.x - uv.y) / 5.2, f = abs(fract(q) - 0.5), a = fwidth(q); float px = max(a.x, a.y), g = max(smoothstep(0.40 - px, 0.47, f.x), smoothstep(0.40 - px, 0.47, f.y)); g = mix(g, 0.2, smoothstep(0.3, 0.9, px));
      float ola = 0.35 + 1.5 * pow(0.5 + 0.5 * sin(uv.y * 0.045 + uv.x * 0.02 - T * 0.8), 3.0) + 1.4 * smoothstep(0.72, 0.9, sin(uv.x * 0.031 + T * 0.21) * sin(uv.y * 0.027 - T * 0.33)); return mix(c, ledPal(s * 1.6 - T * 0.035), 0.85) * (0.03 + g * ola * 4.2); }
    return c * (0.6 + 9.0 * pow(0.5 + 0.5 * sin(dot(uv, vec2(0.55)) - T * 3.0 + seed), 8.0));
  }`;
// Relevos de detalle sin saltos: cada píxel de una trama fija decide según lo que falta para cambiar, así nada aparece de golpe.
// uEye: cámara que elige el detalle (también en el espejo del agua) y zoom; uEyeK: alcance de las fachadas (calidad baja, la mitad).
const FADE_F = 'float cTrama(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
export const FADE = { fachada: 0.78, pieza: 0.8, tejado: [205, 260] };
// alcance de una pieza instanciada, guardado con su tercer dato: d < hasta (0: siempre) y, si es el modelo ligero de otra, d > desde
export const packLod = (hasta, desde = 0) => Math.round(hasta) + 4096 * Math.round(desde);
const COMMON_F = /* glsl */`
  precision highp sampler2DArray;
  uniform sampler2DArray uSA, uSB, uM1; uniform vec4 uSI[${NL}]; uniform float uSK[${NL}]; uniform float uNight, uIn, uTime, uVano;
  ${LIT_F}
  varying vec3 vWP; varying vec3 vWN; flat varying vec4 vInst; flat varying vec3 vFN;
  float ch(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float cn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ch(i), ch(i + vec2(1, 0)), f.x), mix(ch(i + vec2(0, 1)), ch(i + vec2(1, 1)), f.x), f.y); }
  // proyección por la cara dominante: u a lo largo de la pared, v en altura (o planta en lo horizontal)
  void frameOf(vec3 N, out vec3 Tg, out vec3 Bt, out vec2 uv){
    if (abs(N.y) > 0.72) { Tg = vec3(1, 0, 0); Bt = vec3(0, 0, -sign(N.y)); uv = vec2(vWP.x, -vWP.z); }
    else { Tg = normalize(vec3(N.z, 0, -N.x)); Bt = normalize(cross(N, Tg)); uv = vec2(dot(vWP, Tg), dot(vWP, Bt)); }
  }
  // interior fingido: rayo contra la caja de la habitación (cel: identificador del hueco, q: posición 0..1, V: vista local hacia la cámara)
  vec3 room(vec2 cel, vec2 q, vec3 V, vec2 size, float seed, out float lamp){
    float h1 = ch(cel + seed * 7.13), h2 = ch(cel * 1.7 + seed * 3.1 + 4.0), h3 = ch(cel * 2.3 + seed + 9.0);
    vec3 d = -V / max(abs(V.z), 0.08); float dep = 3.2 + h3 * 2.0;
    vec2 p = q * size; float t = dep;                                  // pared del fondo
    float tx = d.x > 0.0 ? (size.x - p.x) / max(d.x, 1e-3) : p.x / max(-d.x, 1e-3);
    float ty = d.y > 0.0 ? (size.y - p.y) / max(d.y, 1e-3) : p.y / max(-d.y, 1e-3);
    vec3 wallC = mix(vec3(0.62, 0.55, 0.44), vec3(0.5, 0.56, 0.6), h2) * (0.6 + 0.5 * h1), c;
    if (tx < t && tx < ty) { c = wallC * 0.75; t = tx; }
    else if (ty < t) { t = ty; if (d.y > 0.0) c = vec3(0.8); else c = mix(vec3(0.26, 0.16, 0.09), vec3(0.3), step(0.6, h2)); }
    else {
      c = wallC; vec2 b = p + d.xy * dep;                              // muebles y cuadros en la pared del fondo
      float f = step(b.y, 0.9 + h1 * 1.2) * step(abs(b.x - size.x * (0.25 + 0.5 * h2)), 0.55 + 0.5 * h3); c = mix(c, vec3(0.2, 0.12, 0.08) * (0.6 + h1), f);
      float cu = step(abs(b.y - size.y * 0.58), 0.35) * step(abs(b.x - size.x * (0.7 - 0.4 * h2)), 0.4); c = mix(c, vec3(h1, h2, h3) * 0.6, cu * step(0.4, h3));
    }
    float light = mix(1.0, 0.28, clamp(t / dep, 0.0, 1.0));            // de día la luz entra por la ventana
    lamp = 0.65 + 0.35 * clamp(t / dep, 0.0, 1.0);                     // de noche, la lámpara del techo
    // visillos y cortinas en el plano del cristal
    float cw = h2 < 0.45 ? 0.5 * h1 : h2 > 0.88 ? 0.52 : 0.0, e = min(q.x, 1.0 - q.x);
    float cur = smoothstep(cw + 0.01, cw - 0.01, e) * step(0.02, cw);
    vec3 cc = mix(vec3(0.85, 0.82, 0.75), vec3(0.5, 0.2 + h1 * 0.4, 0.2), step(0.8, h3)) * (0.72 + 0.28 * sin(q.x * 90.0 + h1 * 6.0));
    lamp = mix(lamp, 0.8, cur); return mix(c * light, cc, cur * 0.9);
  }`;
// cristal: deja en diffuseColor / roughnessFactor / totalEmissiveRadiance lo que toca
const GLASS_F = /* glsl */`
  void glassAt(vec2 cel, vec2 q, vec2 size, float seed, float lit, inout vec3 dif, inout float rough, inout vec3 emi){
    seed = mod(seed, 9973.0) * 0.0137;                                  // (con semillas de millones se perdían los decimales y se encendía el edificio entero)
    float lamp = 0.75; vec3 r; vec2 fw = fwidth(vWP.xz); float px = max(fw.x + fw.y, fwidth(vWP.y));
    vec3 lisa = mix(vec3(0.42, 0.38, 0.32), vec3(0.36, 0.40, 0.44), ch(cel * 1.7 + seed * 3.1 + 4.0)) * (0.65 + 0.45 * ch(cel + seed * 7.13)); r = lisa;   // ventana de pocos píxeles: tono medio de la habitación
    if (px < 0.12) { vec3 V = normalize(cameraPosition - vWP); vec3 Tg = normalize(vec3(vFN.z, 0.0, -vFN.x)); vec3 L = vec3(dot(V, Tg), V.y, dot(V, vFN)); r = room(cel, clamp(q, 0.0, 1.0), L, size, seed, lamp); float kl = smoothstep(0.07, 0.12, px); r = mix(r, lisa, kl); lamp = mix(lamp, 0.75, kl); }
    float on = step(1.0 - lit, ch(cel * 3.7 + seed * 1.9)); float w = ch(cel * 5.1 + seed);
    vec3 lampC = mix(vec3(1.0, 0.62, 0.28), mix(vec3(1.0, 0.82, 0.6), vec3(0.75, 0.87, 1.0), step(0.8, w)), smoothstep(0.35, 0.8, w));
    if (uNight > 0.0) { float bt = ch(vec2(seed, 3.7)); lampC = mix(lampC, mix(vec3(0.66, 0.84, 1.0), vec3(1.0, 0.93, 0.82), step(0.62, bt)), 0.85 * step(0.3, bt)); }
    dif = vec3(0.01); rough = 0.06;
    emi += r * uIn + r * lampC * lamp * on * (0.05 + uNight * uVano * (1.4 + 1.6 * w));
  }`;
const FAR_F = /* glsl */`
  // de noche y de lejos, cuando varias ventanas caen en un píxel: grupos de vanos con su media, para que no centelleen
  vec3 lejos(vec2 fu, float seed, float lit, vec3 near){
    seed = mod(seed, 9973.0) * 0.0137;
    vec2 g = fwidth(fu); float px = max(g.x, g.y), k = smoothstep(0.3, 0.75, px); if (k <= 0.0) return near;
    float n = max(0.0, log2(px * 2.2)), a = exp2(floor(n)); vec3 r = vec3(0.0); float m = fract(n);
    for (int i = 0; i < 2; i++) { vec2 c = floor(fu / a) + seed; float h = ch(c * 1.31 + a), w = ch(c * 2.7 + 5.0), v = mix(step(1.0 - lit, h) / max(lit, 0.05), 1.0, min(0.75, log2(a + 1.0) * 0.22)); r += (i == 0 ? 1.0 - m : m) * v * mix(vec3(1.0, 0.66, 0.34), vec3(0.8, 0.9, 1.0), step(0.7, w)); a *= 2.0; }
    float bt = ch(vec2(seed, 3.7)); r *= mix(vec3(1.0), mix(vec3(0.62, 1.05, 1.9), vec3(1.0, 1.2, 1.7), step(0.62, bt)), 0.85 * step(0.3, bt)) * (0.7 + 0.9 * ch(vec2(seed * 1.7, 8.1)));
    return mix(near, r * lit * uNight * uVano * 0.75, k);
  }`;
const SURFACE_F = /* glsl */`
  // detalle del material de la capa: modula el color, devuelve la normal en el mundo y la rugosidad
  void surfaceAt(float layer, vec3 N, inout vec3 col, inout vec3 Nw, inout float rough){
    vec3 Tg, Bt; vec2 uv; frameOf(N, Tg, Bt, uv);
    // mugre y variación grande (rompe la repetición; más oscuro cerca del suelo lo ponen los edificios)
    float mac = textureLod(tCloud, uv * 0.014 + vInst.y * 0.125, 0.0).r;
    col *= 0.88 + 0.24 * mac;
    float far = fwidth(vWP.y) + fwidth(vWP.x) + fwidth(vWP.z); if (layer > 250.0 || far > 0.35) return; float kf = 1.0 - smoothstep(0.18, 0.35, far);   // (el dibujo se funde con su media: sin una raya que avance por la pared)
    int l = int(layer + 0.5); vec4 I = uSI[l]; vec2 q = uv * I.w;
    vec3 a = texture(uSA, vec3(q, layer)).rgb, b = texture(uSB, vec3(q, layer)).rgb;
    vec3 k = clamp(a * I.rgb, 0.0, 2.4); col *= mix(vec3(1.0), mix(vec3(dot(k, vec3(0.33))), k, 0.75), uSK[l] * kf);
    vec2 n = b.xy * 2.0 - 1.0; Nw = normalize(N + (Tg * n.x + Bt * n.y) * 0.9 * kf);
    rough = clamp(rough * mix(1.0, 0.62 + 0.55 * b.z, kf), 0.04, 1.0);
  }`;

// mat: MeshStandardMaterial; mode: 'inst' (módulos y objetos instanciados), 'flat' (fachadas planas), 'static' (geometría fija)
function patch(mat, mode, opt = {}) {
  const U = surfaces().u; paletteTexture(); U.uPal.value = palTex;
  mat.defines = { ...(mat.defines || {}), ['C_' + mode.toUpperCase()]: 1, ...(opt.leaf ? { C_LEAF: 1 } : {}), ...(opt.module ? { C_MODULE: 1 } : {}), ...(opt.det ? { C_DET: 1 } : {}) };
  mat.customProgramCacheKey = () => 'city-' + mode + (opt.leaf ? 'L' : '') + (opt.module ? 'M' : '') + (opt.det ? 'D' : '');
  mat.userData.city = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); if (opt.leaf) sh.uniforms.uLeaf = { value: leafTexture() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      #ifdef C_LEAF
      varying vec2 vLeaf; flat varying float vTile;
      #endif
      attribute vec4 aCol, aMat, aInst; uniform sampler2D uPal, uFlag; uniform float uTime; uniform vec4 uEye; flat varying vec2 vLod;
      #ifdef C_FLAT
      attribute vec4 aFac; varying vec2 vFU; flat varying vec4 vFac; flat varying vec4 vWall; flat varying vec4 vTrim; flat varying vec3 vAcc;
      #endif
      varying vec3 vWP; varying vec3 vWN; varying vec4 vCol; flat varying vec4 vMat; flat varying vec4 vInst; flat varying vec3 vFN; varying vec3 vLoc; flat varying vec2 vSz;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef C_LEAF
      ${LEAF_V}
      { vec3 o0 = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float hh = max(position.y - 2.0, 0.0);
        transformed.x += sin(uTime * 1.3 + o0.x * 0.13 + position.y * 0.3) * 0.012 * hh + sin(uTime * 4.1 + position.x * 2.0 + o0.z) * 0.02 * step(2.0, position.y);
        transformed.z += cos(uTime * 1.1 + o0.z * 0.11 + position.y * 0.2) * 0.01 * hh; }
      #endif
      #ifdef C_FLAT
      // x: 1 si el edificio tiene sus módulos puestos; y: su alcance. Con la fachada entera ya en detalle, el plano no se dibuja
      vec2 fl = texelFetch(uFlag, ivec2(int(aInst.z) & 127, int(aInst.z) >> 7), 0).rg * 255.0; vLod = vec2(fl.x > 50.0 ? 1.0 : 0.0, fl.y); if (fl.x > 200.0) transformed = vec3(0.0, -5000.0, 0.0);
      #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal; vLoc = position; vSz = vec2(1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp; mat3 im = mat3(instanceMatrix); vSz = vec2(length(im[0]), length(im[1])); vFN = normalize(im[2]); wn = im * (wn / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
        #endif
        wp = modelMatrix * wp; vWP = wp.xyz; vWN = normalize(mat3(modelMatrix) * wn); vInst = aInst; vMat = aMat;
        #ifndef C_FLAT
        vLod = vec2(1.0, 0.0);
        #endif
        #ifdef USE_INSTANCING
        { float hasta = mod(aInst.z, 4096.0); vInst.z = floor(aInst.z / 4096.0);
          #ifdef C_MODULE
          vLod.y = hasta;
          #else
          if (hasta > 0.0) { vec3 o = instanceMatrix[3].xyz; float d = distance(o, uEye.xyz) * uEye.w, h = 0.86 + 0.14 * fract(sin(dot(o.xz, vec2(12.9898, 78.233))) * 43758.5453), e = hasta * h; vLod.x = clamp((e - d) / (e * ${(1 - FADE.pieza).toFixed(2)}), 0.0, 1.0);
            if (vInst.z > 0.0) { e = vInst.z * h; vLod.y = clamp((e - d) / (e * ${(1 - FADE.pieza).toFixed(2)}), 0.0, 1.0); } }
          #endif
        }
        #endif
        #ifndef USE_INSTANCING
          vFN = normalize(vec3(vWN.x, 0.0, vWN.z) + vec3(1e-5));
        #endif
        int slot = int(aMat.y) & 7; vCol = vec4(aCol.rgb * aCol.rgb, aCol.a);
        if (slot > 0) { vec4 pl = texelFetch(uPal, ivec2(slot - 1, int(aInst.x)), 0); vCol.rgb *= pl.rgb * pl.rgb; if (slot < 3 && int(aMat.y) >> 3 != 4) vMat.x = floor(pl.a * 255.0 + 0.5); }
        #ifdef C_FLAT
          vFU = uv; vFac = aFac; int r = int(aInst.x);
          vWall = texelFetch(uPal, ivec2(0, r), 0); vWall.rgb *= vWall.rgb; vWall.a = floor(vWall.a * 255.0 + 0.5);
          vTrim = texelFetch(uPal, ivec2(1, r), 0); vTrim.rgb *= vTrim.rgb; vTrim.a = floor(vTrim.a * 255.0 + 0.5);
          vAcc = texelFetch(uPal, ivec2(2, r), 0).rgb; vAcc *= vAcc;
        #endif
        #if defined(USE_INSTANCING) && !defined(C_MODULE)
        if (vLod.x <= 0.0 || vLod.y >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // no se ve: fuera de la pantalla
        #endif
      }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${COMMON_F} ${GLASS_F} ${FAR_F} ${SURFACE_F}
      #ifdef C_LEAF
      uniform sampler2D uLeaf; varying vec2 vLeaf; flat varying float vTile; float cLeaf; ${LEAF_F}
      #endif
      ${FADE_F} uniform vec4 uEye; uniform float uEyeK; flat varying vec2 vLod;
      varying vec4 vCol; flat varying vec4 vMat; varying vec3 vLoc; flat varying vec2 vSz; vec3 cNw; float cRough, cMetal, cAO; vec3 cEmi;
      #ifdef C_FLAT
      precision highp usampler2D; uniform sampler2DArray uM0, uM2; uniform usampler2D uRule; varying vec2 vFU; flat varying vec4 vFac; flat varying vec4 vWall; flat varying vec4 vTrim; flat varying vec3 vAcc;
      uint hu(int a, int b, int c){ uint h = uint(a) * 73856093u ^ uint(b) * 19349663u ^ uint(c) * 83492791u; h = (h ^ (h >> 13u)) * 1274126177u; return h ^ (h >> 16u); }
      #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        // la fachada plana y sus módulos se reparten los píxeles: mismo corte, uno por cada lado
        #if defined(C_FLAT) || defined(C_MODULE)
        if (vLod.y > 0.0) { float e = vLod.y * uEyeK, t = (e - distance(vWP, uEye.xyz) * uEye.w) / (e * ${(1 - FADE.fachada).toFixed(2)}), g = cTrama(gl_FragCoord.xy);
          #ifdef C_FLAT
          if (vLod.x > 0.5 && g < t) discard;
          #else
          if (g >= t) discard;
          #endif
        }
        #elif defined(C_DET)
        { float t = (${FADE.tejado[1].toFixed(1)} * uEyeK - distance(vWP, uEye.xyz) * uEye.w) / (${(FADE.tejado[1] - FADE.tejado[0]).toFixed(1)} * uEyeK); if (t < 1.0 && cTrama(gl_FragCoord.xy) >= t) discard; }
        #elif defined(C_INST)
        if (vLod.x < 1.0 || vLod.y > 0.0) { float g = cTrama(gl_FragCoord.xy); if (g >= vLod.x || g < vLod.y) discard; }
        #endif
        vec3 N = normalize(vWN); cNw = N; cRough = vMat.z / 255.0; cMetal = vMat.w / 255.0; cAO = vCol.a; cEmi = vec3(0.0);
        #ifdef DOUBLE_SIDED
          if (!gl_FrontFacing) { N = -N; cNw = N; }
        #endif
        #ifdef C_FLAT
          // qué módulo toca en este vano y planta (misma regla que blocks.js), y sus texturas horneadas
          vec2 cel = floor(vFU), q = fract(vFU); int b = int(cel.x), f = int(cel.y), sd = int(vInst.y), st = int(vFac.z), nF = int(vFac.y + 0.5);
          int col = f == 0 ? int(hu(b, 0, sd) & 3u) : f == nF - 1 ? 12 + int(hu(b, 5, sd) & 3u) : 4 + int((hu(b, 1, sd) & 3u) * 2u + (hu(b, f, sd) & 1u));
          float lay = float(texelFetch(uRule, ivec2(col, st), 0).r); vec2 gx = dFdx(vFU), gy = dFdy(vFU);
          vec4 m0 = textureGrad(uM0, vec3(q, lay), gx, gy), m1 = textureGrad(uM1, vec3(q, lay), gx, gy), m2 = textureGrad(uM2, vec3(q, lay), gx, gy);
          vec3 c = m0.rgb * m0.rgb * (m2.r * vWall.rgb + m2.g * vTrim.rgb + m2.b * vAcc + max(0.0, 1.0 - m2.r - m2.g - m2.b));
          vec3 Tg = normalize(vec3(N.z, 0.0, -N.x)); vec2 nn = m1.xy * 2.0 - 1.0; vec3 Nm = normalize(Tg * nn.x + vec3(0, 1, 0) * nn.y + N * sqrt(max(0.05, 1.0 - dot(nn, nn))));
          cRough = m1.z; cMetal = m2.a; cAO = m1.w; cNw = Nm;
          vec3 dn = N; float lyr = m2.r > 0.5 ? vWall.a : m2.g > 0.5 ? vTrim.a : 255.0; surfaceAt(lyr, N, c, dn, cRough); cNw = normalize(Nm + (dn - N) * 0.8);
          vec3 gd = vec3(0.0), ge = vec3(0.0); float gr = 0.06; if (m0.a > 0.02) glassAt(cel, q, vec2(3.2, 3.2), vInst.y, vInst.w, gd, gr, ge);
          if (uNight > 0.0) ge = lejos(vFU, vInst.y, vInst.w, ge);
          c = mix(c, gd, m0.a); cRough = mix(cRough, gr, m0.a); cEmi += ge * m0.a; cNw = normalize(mix(cNw, N, m0.a)); cMetal *= 1.0 - m0.a;
          diffuseColor.rgb = c;
        #else
          int kind = int(vMat.y) >> 3; vec3 c = vCol.rgb;
          #ifdef C_MODULE
            { vec2 q = vec2(vLoc.x + 0.5, vLoc.y); vec2 mq = clamp(q, 0.01, 0.99); cAO *= mix(1.0, texture(uM1, vec3(mq, vInst.z)).a, 0.9);
              if (kind == 1) glassAt(vec2(mod(floor(vInst.w), 128.0), floor(floor(vInst.w) / 128.0)), q, vSz, vInst.y, fract(vInst.w), c, cRough, cEmi); }
          #else
            if (kind == 1) { vec3 Tg = normalize(vec3(vFN.z, 0.0, -vFN.x)); vec2 fu = vec2(dot(vWP, Tg) / 3.2, vWP.y / 3.4); glassAt(floor(fu), fract(fu), vec2(3.2, 3.4), vInst.y, vInst.w, c, cRough, cEmi); if (uNight > 0.0) cEmi = lejos(fu, vInst.y, vInst.w, cEmi); }
            if (kind == 4) { vec3 T1, B1; vec2 uv; frameOf(N, T1, B1, uv); cEmi += ledAt(int(vMat.x + 0.5), c, vWP, uv, vInst.y, uTime); c = vec3(0.03); cRough = 0.25; }
          #endif
          if (kind == 0) surfaceAt(vMat.x, N, c, cNw, cRough);
          if (kind == 2) { cEmi += c * (0.25 + uNight * 5.0); }
          #ifdef C_LEAF
            cLeaf = 0.0; if (kind == 3) { vec4 lf = leafAt(vLeaf, vTile); if (lf.a < 0.5) discard; c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.8) * (0.2 + 0.85 * lf.r) * (0.7 + 0.35 * cn(vWP.xz * 0.35 + vWP.y * 0.3)) * vec3(0.95, 0.86, 0.85); cRough = 0.72; cMetal = 0.0; cLeaf = 1.0; cNw = normalize(vWN + (lf.r - 0.6) * vec3(0.3, 0.5, 0.2)); }
          #endif
          diffuseColor.rgb = c;
        #endif
        if (uNight > 0.0) { vec3 ad; float li = litAt(vWP, max(N.y, 0.0), ad); cEmi += diffuseColor.rgb * ad * cAO; diffuseColor.rgb *= li; }
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(cNw, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += cEmi;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        if (cRough < 0.075) material.specularColor = vec3(0.13);`)
      .replace('#include <aomap_fragment>', `
        #ifdef C_LEAF
        #if NUM_DIR_LIGHTS > 0
        if (cLeaf > 0.5) { vec3 vd = normalize(vViewPosition); float bk = pow(clamp(dot(-vd, directionalLights[0].direction) * 0.5 + 0.5, 0.0, 1.0), 2.0) * 0.55 + 0.12; reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.05, 0.5) * directionalLights[0].color * bk * 0.11 * cAO; }
        #endif
        #endif
        reflectedLight.indirectDiffuse *= cAO; reflectedLight.directDiffuse *= mix(1.0, cAO, 0.35); reflectedLight.indirectSpecular *= mix(cAO, 1.0, cRough < 0.1 ? 0.8 : 0.2);`);
    opt.extra?.(sh);
  };
  return mat;
}
// las fachadas planas dan sombra siempre, también las que están en detalle: solo cuenta su cara de atrás
export const cityMaterial = (mode, opt = {}) => patch(new THREE.MeshStandardMaterial({ side: opt.side ?? THREE.FrontSide, ...(opt.std || {}) }), mode, opt);
