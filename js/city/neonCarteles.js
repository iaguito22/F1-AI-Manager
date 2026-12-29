// Rótulos de Bahía Neón: palabras corrientes (ninguna marca) dibujadas en un solo atlas y pegadas a las fachadas en una malla
// por zona. La mayoría son cajas de luz pintadas; uno de cada cuatro, tubo de neón. Brillan por su color, no son luces: lo que cae al suelo va en el mapa de neonSuelo.js.
import * as THREE from 'three';
import { REFL } from './water.js';

const S = 2048, F = '"Archivo", "Yu Gothic UI", "Yu Gothic", "Microsoft YaHei", "Hiragino Sans", "Noto Sans CJK JP", "PingFang SC", sans-serif';
// cajas de luz: [fondo, letra, filete]; y tubos de neón sobre tabla oscura
const CAJA = [['#efe4c8', '#a3181c', '#1d2a4a'], ['#f0ede4', '#23262b', '#b0261f'], ['#a31a1a', '#f6ead0', '#e8b84a'], ['#efe4c8', '#1d3f2e', '#a3181c'], ['#14503a', '#f1ead2', '#e0b84a'], ['#e8b63c', '#3a1410', '#8a1a14'], ['#e6e9ea', '#1d3f7a', '#1d3f7a'], ['#1f3c70', '#f3f1ea', '#e0b84a'], ['#8a2018', '#f2d58a', '#f2d58a'], ['#f0ede4', '#8a2018', '#23262b']], TUBO = ['#ff5a3a', '#ffcf8a', '#ff8a3a', '#8fd8cc', '#ffe9c8'];
// [texto vertical en caracteres, versión latina, dibujo]
const V = [['夜市', 'MERCADO', 0], ['茶室', 'TÉ', 1], ['旅館', 'HOTEL', 2], ['酒場', 'BAR', 3], ['薬局', 'FARMACIA', 4], ['海鮮', 'MARISCO', 5], ['電器', 'RADIO', 6], ['時計', 'RELOJES', 7], ['食堂', 'COMIDAS', 0], ['点心', 'BOLLOS', 1], ['写真', 'FOTOS', 6], ['書店', 'LIBROS', 2], ['両替', 'CAMBIO', 7], ['火鍋', 'CALDOS', 0], ['理髪', 'BARBERO', 4], ['麺', 'FIDEOS', 1],
  ['', 'HOTEL', 2], ['', 'KARAOKE', 6], ['', 'CINE', 7], ['', 'NOODLES', 0], ['', 'FIDEOS', 1], ['', 'BILLAR', 3], ['', 'SAUNA', 5], ['', 'OPEN 24H', 7], ['', 'DISCOS', 6], ['', 'PENSIÓN', 2], ['夜総会', 'CLUB', 3], ['駐車場', 'PARKING', 4], ['居酒屋', 'TABERNA', 3], ['水族館', 'ACUARIO', 5], ['拉麺', 'SOPAS', 0], ['花屋', 'FLORES', 4]];
const H = ['NIGHT MARKET', 'CASA DE TÉ', 'ABIERTO 24 H', 'SEAFOOD · 海鮮', 'FIDEOS AL WOK', 'ARCADE', 'HOTEL BAHÍA', 'LIVE MUSIC', 'FARMACIA', 'DIM SUM · 点心', 'KARAOKE', 'BAR DEL PUERTO', 'NOODLE HOUSE', 'MERCADO NOCTURNO', 'CINE LUNA', 'HERBOLARIO · 薬', 'RELOJES', 'TEA ROOM', 'ELECTRÓNICA · 電器', 'PESCADO FRESCO', 'BILLARES', 'ZUMOS', 'RAMEN · 拉麺', 'LAVANDERÍA', 'SASTRE EN 24 H', 'JAZZ CLUB', 'POSTRES · 甘味', 'FOTO RÁPIDA', 'OPEN LATE', 'BAÑOS PÚBLICOS', 'DISCOS Y CINTAS', 'BUENA SUERTE · 福'];

const marco = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); };
const DIB = [                                             // iconos en una caja de 100
  (g) => { g.beginPath(); g.arc(50, 48, 36, 0.05, Math.PI - 0.05); g.closePath(); g.stroke(); g.beginPath(); for (const x of [36, 50, 64]) { g.moveTo(x, 40); g.quadraticCurveTo(x + 8, 28, x, 18); } g.stroke(); },
  (g) => { g.beginPath(); g.moveTo(20, 34); g.lineTo(72, 34); g.lineTo(66, 74); g.lineTo(28, 74); g.closePath(); g.moveTo(71, 42); g.quadraticCurveTo(94, 46, 68, 62); g.stroke(); },
  (g) => { g.beginPath(); g.arc(50, 50, 34, 0.7, 5.2); g.arc(64, 42, 25, 4.9, 1.1, true); g.stroke(); },
  (g) => { g.beginPath(); g.moveTo(18, 20); g.lineTo(82, 20); g.lineTo(50, 54); g.closePath(); g.moveTo(50, 54); g.lineTo(50, 84); g.moveTo(32, 84); g.lineTo(68, 84); g.stroke(); },
  (g) => { g.beginPath(); g.moveTo(50, 16); g.lineTo(50, 84); g.moveTo(16, 50); g.lineTo(84, 50); g.stroke(); },
  (g) => { g.beginPath(); g.moveTo(12, 50); g.quadraticCurveTo(44, 16, 74, 50); g.quadraticCurveTo(44, 84, 12, 50); g.moveTo(74, 50); g.lineTo(92, 32); g.lineTo(92, 68); g.closePath(); g.stroke(); g.beginPath(); g.arc(30, 46, 3, 0, 7); g.stroke(); },
  (g) => { g.beginPath(); g.arc(32, 74, 11, 0, 7); g.moveTo(43, 74); g.lineTo(43, 20); g.lineTo(80, 14); g.lineTo(80, 64); g.stroke(); g.beginPath(); g.arc(69, 66, 11, 0, 7); g.stroke(); },
  (g) => { g.beginPath(); for (let k = 0; k <= 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 16 : 38; g[k ? 'lineTo' : 'moveTo'](50 + Math.cos(a) * r, 52 + Math.sin(a) * r); } g.stroke(); },
];
function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.lineJoin = g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  // ¿hay letra oriental en este equipo? (si no, dos caracteres distintos salen con el mismo recuadro)
  const px = (t) => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.font = `700 48px ${F}`; g.fillText(t, 32, 32); return g.getImageData(0, 0, 64, 64).data.join(); }, cjk = px('夜') !== px('茶'); const T = { v: [], h: [] };
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const letra = (t, x, y, px_, max, c1, neon, peso = 800) => { g.font = `${neon ? 500 : peso} ${px_}px ${F}`; const e = Math.min(1, max / g.measureText(t).width); g.save(); g.translate(x, y); g.scale(e, 1); if (neon) { g.shadowColor = c1; g.shadowBlur = px_ * 0.22; g.lineWidth = px_ * 0.055; g.strokeStyle = c1; g.strokeText(t, 0, 0); g.shadowBlur = 0; g.lineWidth = px_ * 0.022; g.strokeStyle = '#fff3e0'; g.strokeText(t, 0, 0); } else { g.fillStyle = c1; g.fillText(t, 0, 0); } g.restore(); };
  let sem = 5; const az = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
  // fondo del rótulo: metacrilato alumbrado por fluorescentes (franjas suaves), con polvo, chorretones y el marco de chapa
  const fondo = (x, y, w, h, c0, neon) => { g.fillStyle = neon ? '#17130f' : c0; g.fillRect(x, y, w, h); if (!neon) { const n = Math.max(1, Math.round(Math.min(w, h) / 64)), v = h > w; for (let k = 0; k < n; k++) { const G = v ? g.createLinearGradient(x + w * k / n, 0, x + w * (k + 1) / n, 0) : g.createLinearGradient(0, y + h * k / n, 0, y + h * (k + 1) / n); G.addColorStop(0, 'rgba(0,0,0,.3)'); G.addColorStop(0.5, 'rgba(0,0,0,0)'); G.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = G; if (v) g.fillRect(x + w * k / n, y, w / n, h); else g.fillRect(x, y + h * k / n, w, h / n); } }
    for (let k = 0; k < 14; k++) { g.globalAlpha = 0.05 + 0.1 * az(); g.fillStyle = '#1a120a'; const a = x + az() * w; g.fillRect(a, y, 1 + az() * 5, h * (0.2 + 0.8 * az())); } g.globalAlpha = 1; };
  const filo = (x, y, w, h) => { g.strokeStyle = '#0c0b0a'; g.lineWidth = 7; g.strokeRect(x + 3, y + 3, w - 6, h - 6); };
  const linea = (c1, lw, fn) => { g.strokeStyle = c1; g.lineWidth = lw; fn(); };
  V.forEach(([o, l, d], k) => {
    const x = (k % 16) * 128, y = (k >> 4) * 512, neon = k % 4 === 3, [c0, cl, cf] = CAJA[(k * 3 + (k >> 3)) % CAJA.length], c1 = neon ? TUBO[(k >> 2) % 5] : cl, c2 = neon ? TUBO[((k >> 2) + 2) % 5] : cf; g.save(); g.beginPath(); g.rect(x, y, 128, 512); g.clip(); fondo(x, y, 128, 512, c0, neon);
    if (neon || k % 3 === 0) linea(c2, neon ? 3 : 4, () => marco(g, x + 13, y + 13, 102, 486, neon ? 12 : 2)); g.save(); g.translate(x + 30, y + 24); g.scale(0.68, 0.68); linea(c2, neon ? 5 : 8, () => DIB[d](g)); g.restore();
    const L = o && cjk ? [...o] : null; if (L) { const p = Math.min(118, 330 / L.length), y0 = y + 112 + (380 - p * L.length) / 2 - (o.length < 3 ? 20 : 0); L.forEach((q, i) => letra(q, x + 64, y0 + p * (i + 0.5), Math.min(90, p * 0.86), 92, c1, neon)); if (o.length < 3) letra(l, x + 64, y + 466, 22, 88, c2, false, 700); }
    else { const p = Math.min(80, 370 / l.length); [...l].forEach((q, i) => { if (q !== ' ') letra(q, x + 64, y + 110 + (378 - p * l.length) / 2 + p * (i + 0.5), Math.min(80, p * 1.0), 82, c1, neon); }); }
    filo(x, y, 128, 512); g.restore(); T.v.push({ u: [x / S, 1 - (y + 512) / S, 128 / S, 512 / S], c: neon ? c1 : c0, br: neon ? 2.6 : 1.15 });
  });
  H.forEach((t, k) => {
    const x = (k % 4) * 512, y = 1024 + (k >> 2) * 128, neon = k % 5 === 4, [c0, cl, cf] = CAJA[(k * 7 + 2) % CAJA.length], c1 = neon ? TUBO[k % 5 ? (k >> 1) % 5 : 0] : cl, c2 = neon ? TUBO[(k + 1) % 5] : cf; if (!cjk) t = t.split(' · ')[0]; g.save(); g.beginPath(); g.rect(x, y, 512, 128); g.clip(); fondo(x, y, 512, 128, c0, neon);
    const ic = k % 3 !== 2; if (ic) { g.save(); g.translate(x + 26, y + 26); g.scale(0.76, 0.76); linea(c2, neon ? 5 : 8, () => DIB[k % 8](g)); g.restore(); } letra(t, x + (ic ? 304 : 256), y + (neon ? 66 : 68), 58, ic ? 362 : 452, c1, neon); if (!neon && k % 2) { g.fillStyle = c2; g.fillRect(x + 12, y + 108, 488, 5); } filo(x, y, 512, 128); g.restore(); T.h.push({ u: [x / S, 1 - (y + 128) / S, 512 / S, 128 / S], c: neon ? c1 : c0, br: neon ? 2.6 : 1.15 });
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return { t, T };
}

export class Carteles {
  constructor(scene, r) { this.scene = scene; this.r = r; const A = atlas(); this.T = A.T; this.z = new Map(); this.n = 0; this.u = { uT: { value: 0 } };
    this.mat = new THREE.MeshBasicMaterial({ map: A.t }); this.mat.onBeforeCompile = (sh) => { sh.uniforms.uT = this.u.uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS; flat varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS;');
      // fijos; solo algún tubo de neón gastado parpadea
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; flat varying vec2 vS;').replace('#include <map_fragment>', `#include <map_fragment>
        { float h = vS.x, k = 1.0, t = uT + h * 37.0; if ( h > 0.93 && vS.y > 2.0 ) { float q = fract( sin( floor( t * 11.0 ) * 12.9898 ) * 43758.5453 ); k = fract( t * 0.13 ) < 0.32 ? 0.12 + step( 0.45, q ) : 1.0; } diffuseColor.rgb *= vS.y * k; }`); }; this.mat.customProgramCacheKey = () => 'cartel'; }
  // cara: centro, ancho, alto, normal en planta; q: dibujo
  cara(x, y, z, w, h, nx, nz, q, br = q.br, seed = this.r()) {
    const k = Math.floor(x / 420) * 1009 + Math.floor(z / 420); let g = this.z.get(k); if (!g) this.z.set(k, g = { p: [], u: [], s: [], i: [], v: 0 }); const tx = nz, tz = -nx, [u, v, a, b] = q.u, o = g.v;
    for (const [e, f] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { g.p.push(x + tx * e * w / 2, y - h / 2 + f * h, z + tz * e * w / 2); g.u.push(u + (e > 0 ? a : 0), v + f * b); g.s.push(seed, br); g.v++; } g.i.push(o, o + 1, o + 2, o, o + 2, o + 3); this.n++;
  }
  finish() { for (const g of this.z.values()) { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); G.setAttribute('aS', new THREE.Float32BufferAttribute(g.s, 2)); G.setIndex(g.i); const m = new THREE.Mesh(G, this.mat); m.layers.enable(REFL); m.raycast = () => {}; m.matrixAutoUpdate = false; m.userData.dynamic = m.userData.noOcclude = true; this.scene.add(m); } this.z.clear(); }
}

/** Cuelga los carteles de los edificios. luz(x, z, r, color, k, nx, nz): dónde deja su color en el suelo. Devuelve el armazón (Geo) */
export function cuelga(C, K, G, { M, luz, luzB, trk }) {
  const { lots, r } = C, T = K.T, pick = (l) => l[Math.floor(r() * l.length)], caja = M('#15161c', { r: 0.5, m: 0.4 }), hierro = M('#24262c', { r: 0.6, m: 0.5 });
  K.banderas = [];
  const mancha = (x, z, R, q, k, nx, nz) => { luz(x + nx * R * 0.35, z + nz * R * 0.35, R, q.c, k, nx, nz); luzB(1, x + nx * 2, z + nz * 2, R * 0.9, k * 0.45); };
  // cajón plano en la pared o en bandera (perpendicular), con sus dos caras
  const plano = (x, y, z, w, h, nx, nz, q, br) => { G.at(x, y - h / 2, z, Math.atan2(nx, nz)); G.use(caja).box(-w / 2 - 0.06, -0.06, 0, w / 2 + 0.06, h + 0.06, 0.24, 'FLRUD'); G.reset(); K.cara(x + nx * 0.26, y, z + nz * 0.26, w, h, nx, nz, q, br); };
  const bandera = (x, y, z, w, h, nx, nz, q, sep, br) => {
    K.banderas.push({ x, z, top: y + h / 2, reach: sep + w });
    const cx = x + nx * (sep + w / 2), cz = z + nz * (sep + w / 2), tx = nz, tz = -nx, e = r(); G.at(cx, y - h / 2, cz, Math.atan2(nx, nz) + Math.PI / 2); G.use(caja).box(-w / 2 - 0.05, -0.05, -0.17, w / 2 + 0.05, h + 0.05, 0.17); G.use(hierro); for (const f of [0.14, 0.86]) G.bar([-w / 2 - sep, h * f, 0], [w / 2, h * f, 0], 0.04, 4); G.reset(); K.cara(cx + tx * 0.19, y, cz + tz * 0.19, w, h, tx, tz, q, br, e); K.cara(cx - tx * 0.19, y, cz - tz * 0.19, w, h, -tx, -tz, q, br, e); };
  for (const l of lots) {
    if (l.dist > 220 || (l.s == null && !l.nota?.recta)) continue; const { P, y, h } = l, cx = (P[0][0] + P[2][0]) / 2, cz = (P[0][1] + P[2][1]) / 2, calle = l.s != null, viejo = calle && l.s > 930 && l.s < 2570;
    for (let e = 0; e < (calle ? 1 : 4); e++) {
      const a = P[e], b = P[(e + 1) % 4], w = Math.hypot(b[0] - a[0], b[1] - a[1]); if (w < 5) continue; let nx = -(b[1] - a[1]) / w, nz = (b[0] - a[0]) / w; if (((a[0] + b[0]) / 2 - cx) * nx + ((a[1] + b[1]) / 2 - cz) * nz < 0) { nx = -nx; nz = -nz; } const at = (t, d = 0) => [a[0] + (b[0] - a[0]) * t + nx * d, a[1] + (b[1] - a[1]) * t + nz * d], m = at(0.5);
      if (!calle && trk.at(...at(0.5, 2))) continue;
      if (calle && r() < 0.62) { const W = Math.min(w * 0.72, 3.6 + r() * 2.4), q = pick(T.h); plano(m[0], y + 4.35 + W / 8 - 0.35, m[1], W, W / 4, nx, nz, q); mancha(m[0], m[1], 8, q, 0.4, nx, nz); }
      if (h > 9) for (let k = 0, n = viejo ? (r() < 0.75 ? 1 : 0) + (r() < 0.3 ? 1 : 0) : r() < (calle ? 0.5 : 0.35) ? 1 : 0; k < n; k++) { const t = n > 1 ? [0.14, 0.86][k] : 0.12 + 0.76 * r(), H_ = Math.min(h - 6.2, 2.6 + r() * 3), W = Math.max(0.75, H_ / 4), p = at(t), q = pick(T.v), yy = y + 5.4 + H_ / 2 + r() * Math.min(4, Math.max(0, h - 7 - H_)); bandera(p[0], yy, p[1], W, H_, nx, nz, q, 0.35); mancha(p[0], p[1], 6 + H_ * 0.6, q, 0.35, nx, nz); }
    }
    // valla en la azotea
    if (h > 14 && h < 60 && l.dist < 140 && r() < 0.06) { const [a, b] = P, w = Math.hypot(b[0] - a[0], b[1] - a[1]), W = Math.min(w * 0.9, 16), q = pick(T.h), Y = y + h + 2 + W / 8; let nx = -(b[1] - a[1]) / w, nz = (b[0] - a[0]) / w; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; } const x = mx - nx * 1.2, z = mz - nz * 1.2; plano(x, Y, z, W, W / 4, nx, nz, q); G.at(x, y + h, z, Math.atan2(nx, nz)); G.use(hierro); for (let u = -W / 2 + 0.4; u <= W / 2; u += W / 4 - 0.2) G.bar([u, 0, 0.1], [u, 2.4 + W / 4, 0.1], 0.07, 4).bar([u, 0, -2.2], [u, 2 + W / 6, 0], 0.05, 4); G.reset(); }
  }
}
