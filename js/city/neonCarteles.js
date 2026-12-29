// Carteles de neón de Bahía Neón: palabras corrientes (ninguna marca) dibujadas en un solo atlas y pegadas a las fachadas en
// una malla por zona. Brillan por su color, no son luces: lo que cae al suelo va en el mapa de neonSuelo.js.
import * as THREE from 'three';
import { REFL } from './water.js';

// Los tendederos alcanzan 1,15 m. Los miradores se miden por fachada.
export function vueloFachada(l, e) {
  const detalles = l.s != null || ['bloque', 'bloque2', 'viejo2'].includes(l.style);
  return Math.max(l.nota?.vuelos?.[e] || 0, detalles ? 1.2 : 0.45);
}

const S = 2048, F = '"Archivo", "Yu Gothic UI", "Yu Gothic", "Microsoft YaHei", "Hiragino Sans", "Noto Sans CJK JP", "PingFang SC", sans-serif';
const COL = ['#ff2f8e', '#27d8ff', '#ffb02e', '#ff4030', '#36ff9c', '#a866ff', '#ffe25a', '#4a8cff'];
// [texto vertical en caracteres, versión latina, dibujo]
const V = [['夜市', 'MERCADO', 0], ['茶馆', 'TÉ', 1], ['旅馆', 'HOTEL', 2], ['酒吧', 'BAR', 3], ['药房', 'FARMACIA', 4], ['海鲜', 'MARISCO', 5], ['电器', 'RADIO', 6], ['钟表', 'RELOJES', 7], ['食堂', 'COMIDAS', 0], ['点心', 'BOLLOS', 1], ['照相', 'FOTOS', 6], ['书店', 'LIBROS', 2], ['兑换', 'CAMBIO', 7], ['火锅', 'CALDOS', 0], ['理发', 'BARBERO', 4], ['面馆', 'FIDEOS', 1],
  ['酒店', 'HOTEL', 2], ['', 'KARAOKE', 6], ['影院', 'CINE', 7], ['拉面', 'NOODLES', 0], ['', 'FIDEOS', 1], ['台球', 'BILLAR', 3], ['', 'SAUNA', 5], ['便利店', 'OPEN 24H', 7], ['唱片', 'DISCOS', 6], ['客栈', 'PENSIÓN', 2], ['夜总会', 'CLUB', 3], ['停车场', 'PARKING', 4], ['小酒馆', 'TABERNA', 3], ['水族馆', 'ACUARIO', 5], ['汤面', 'SOPAS', 0], ['花店', 'FLORES', 4]];
const H = ['NIGHT MARKET', 'CASA DE TÉ', 'ABIERTO 24 H', 'SEAFOOD · 海鲜', 'FIDEOS AL WOK', 'ARCADE', 'HOTEL BAHÍA', 'LIVE MUSIC', 'FARMACIA', 'DIM SUM · 点心', 'KARAOKE', 'BAR DEL PUERTO', 'NOODLE HOUSE', 'MERCADO NOCTURNO', 'CINE LUNA', 'HERBOLARIO · 药', 'RELOJES', 'TEA ROOM', 'ELECTRÓNICA · 电器', 'PESCADO FRESCO', 'BILLARES', 'ZUMOS', 'RAMEN · 拉面', 'LAVANDERÍA', 'SASTRE EN 24 H', 'JAZZ CLUB', 'POSTRES · 甘味', 'FOTO RÁPIDA', 'OPEN LATE', 'BAÑOS PÚBLICOS', 'DISCOS Y CINTAS', 'BUENA SUERTE · 福'];

const tubo = (g, c, lw, fn) => { for (const [w, a, k] of [[4.6, 0.13, c], [2.6, 0.28, c], [1, 1, c], [0.36, 0.85, '#ffffff']]) { g.lineWidth = lw * w; g.globalAlpha = a; g.strokeStyle = k; fn(); } g.globalAlpha = 1; };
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
  const texto = (t, x, y, px_, max, c1, peso = 800) => { g.font = `${peso} ${px_}px ${F}`; let e = Math.min(1, max / g.measureText(t).width); g.save(); g.translate(x, y); g.scale(e, 1); g.shadowColor = c1; g.shadowBlur = px_ * 0.32; g.fillStyle = c1; g.fillText(t, 0, 0); g.fillText(t, 0, 0); g.shadowBlur = 0; g.globalAlpha = 0.62; g.fillStyle = '#fff'; g.fillText(t, 0, 0); g.globalAlpha = 1; g.lineWidth = px_ * 0.05; g.strokeStyle = c1; g.strokeText(t, 0, 0); g.restore(); };
  V.forEach(([o, l, d], k) => {
    const x = (k % 16) * 128, y = (k >> 4) * 512, c1 = COL[(k * 3 + (k >> 3)) % 8], c2 = COL[(k * 5 + 3) % 8], lleno = k % 5 === 2; g.save(); g.beginPath(); g.rect(x, y, 128, 512); g.clip(); g.fillStyle = lleno ? c2 : '#0a0a12'; g.globalAlpha = lleno ? 0.42 : 1; g.fillRect(x + 2, y + 2, 124, 508); g.globalAlpha = 1;
    tubo(g, c2, 4, () => marco(g, x + 11, y + 11, 106, 490, 16)); g.translate(x + 26, y + 22); g.save(); g.scale(0.76, 0.76); tubo(g, c1, 5, () => DIB[d](g)); g.restore(); g.translate(-x - 26, -y - 22);
    const L = o && cjk ? [...o] : null; if (L) { const p = Math.min(118, 330 / L.length), y0 = y + 118 + (380 - p * L.length) / 2 - (o.length < 3 ? 20 : 0); L.forEach((q, i) => texto(q, x + 64, y0 + p * (i + 0.5), Math.min(92, p * 0.88), 96, c1)); if (o.length < 3) texto(l, x + 64, y + 468, 24, 92, c2, 700); }
    else { const p = Math.min(82, 376 / l.length); [...l].forEach((q, i) => { if (q !== ' ') texto(q, x + 64, y + 112 + (378 - p * l.length) / 2 + p * (i + 0.5), Math.min(84, p * 1.02), 86, c1); }); }
    g.restore(); T.v.push({ u: [x / S, 1 - (y + 512) / S, 128 / S, 512 / S], c: c1 });
  });
  H.forEach((t, k) => {
    const x = (k % 4) * 512, y = 1024 + (k >> 2) * 128, c1 = COL[(k * 5 + 1) % 8], c2 = COL[(k * 3 + 4) % 8], lleno = k % 4 === 1; if (!cjk) t = t.split(' · ')[0]; g.save(); g.beginPath(); g.rect(x, y, 512, 128); g.clip(); g.fillStyle = lleno ? c2 : '#0a0a12'; g.globalAlpha = lleno ? 0.36 : 1; g.fillRect(x + 2, y + 2, 508, 124); g.globalAlpha = 1; tubo(g, c2, 4, () => marco(g, x + 10, y + 10, 492, 108, 18));
    const ic = k % 3 !== 2; if (ic) { g.save(); g.translate(x + 24, y + 24); g.scale(0.8, 0.8); tubo(g, c2, 5, () => DIB[k % 8](g)); g.restore(); } texto(t, x + (ic ? 304 : 256), y + 67, 62, ic ? 362 : 452, c1); g.restore(); T.h.push({ u: [x / S, 1 - (y + 128) / S, 512 / S, 128 / S], c: c1 });
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return { t, T };
}

export class Carteles {
  constructor(scene, r) { this.scene = scene; this.r = r; const A = atlas(); this.T = A.T; this.z = new Map(); this.n = 0; this.u = { uT: { value: 0 } };
    this.mat = new THREE.MeshBasicMaterial({ map: A.t }); this.mat.onBeforeCompile = (sh) => { sh.uniforms.uT = this.u.uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS; flat varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS;');
      // casi todos fijos; unos pocos laten, dos o tres por calle parpadean como un tubo gastado y alguno barre de arriba abajo
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; flat varying vec2 vS;').replace('#include <map_fragment>', `#include <map_fragment>
        { float h = vS.x, k = 1.0, t = uT + h * 37.0; if ( h > 0.95 ) { float q = fract( sin( floor( t * 11.0 ) * 12.9898 ) * 43758.5453 ); k = fract( t * 0.13 ) < 0.32 ? 0.12 + step( 0.45, q ) : 1.0; } else if ( h > 0.86 ) k = 0.35 + 0.65 * smoothstep( -0.2, 0.2, sin( t * 3.2 ) ); else if ( h > 0.72 ) k = 0.72 + 0.28 * sin( t * 1.7 ); diffuseColor.rgb *= vS.y * k; }`); }; this.mat.customProgramCacheKey = () => 'cartel'; }
  // cara: centro, ancho, alto, normal en planta; q: dibujo
  cara(x, y, z, w, h, nx, nz, q, br = 5.5, seed = this.r()) {
    const k = Math.floor(x / 420) * 1009 + Math.floor(z / 420); let g = this.z.get(k); if (!g) this.z.set(k, g = { p: [], u: [], s: [], i: [], v: 0 }); const tx = nz, tz = -nx, [u, v, a, b] = q.u, o = g.v;
    for (const [e, f] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { g.p.push(x + tx * e * w / 2, y - h / 2 + f * h, z + tz * e * w / 2); g.u.push(u + (e > 0 ? a : 0), v + f * b); g.s.push(seed, br); g.v++; } g.i.push(o, o + 1, o + 2, o, o + 2, o + 3); this.n++;
  }
  finish() { for (const g of this.z.values()) { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); G.setAttribute('aS', new THREE.Float32BufferAttribute(g.s, 2)); G.setIndex(g.i); const m = new THREE.Mesh(G, this.mat); m.layers.enable(REFL); m.raycast = () => {}; m.matrixAutoUpdate = false; m.userData.dynamic = m.userData.noOcclude = true; this.scene.add(m); } this.z.clear(); }
}

// ¿se cruzan en planta dos cuadriláteros convexos? (eje separador)
export function cruzan(A, B) {
  for (const P of [A, B]) for (let k = 0; k < P.length; k++) {
    const a = P[k], b = P[(k + 1) % P.length], nx = b[1] - a[1], nz = a[0] - b[0];
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const [x, z] of A) { const q = x * nx + z * nz; a0 = Math.min(a0, q); a1 = Math.max(a1, q); }
    for (const [x, z] of B) { const q = x * nx + z * nz; b0 = Math.min(b0, q); b1 = Math.max(b1, q); }
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}

/** Cuelga los carteles de los edificios. luz(x, z, r, color, k, nx, nz): dónde deja su color en el suelo. Devuelve el armazón (Geo) */
export function cuelga(C, K, G, { reservas, paneles, M, luz, luzB, trk }) {
  const { lots, r } = C, T = K.T, pick = (l) => l[Math.floor(r() * l.length)], caja = M('#15161c', { r: 0.5, m: 0.4 }), hierro = M('#24262c', { r: 0.6, m: 0.5 });
  K.banderas = [];
  // Hueco de cada cartel, con aire por delante: ni dentro del edificio de al lado ni encima de otro cartel
  const huecos = K.huecos = [], cabe = (x, z, nx, nz, d0, d1, ancho, y0, y1, lote) => {
    const e = ancho / 2, Q = [[-e, d0], [e, d0], [e, d1], [-e, d1]].map(([t, d]) => [x + nz * t + nx * d, z - nx * t + nz * d]);
    if (reservas.some((h) => h.y0 < y1 && h.y1 > y0 && cruzan(Q, h.Q))) return false;
    if (lots.some((o) => o !== lote && o.y < y1 && o.top + 0.2 > y0 && Math.hypot(o.x - x, o.z - z) < (o.w + o.dp) / 2 + ancho + d1 && cruzan(Q, o.P))) return false;
    if (huecos.some((h) => h.y0 < y1 && h.y1 > y0 && Math.hypot(h.x - x, h.z - z) < 30 && cruzan(Q, h.Q))) return false;
    huecos.push({ x, z, y0, y1, Q }); return true;
  };
  const frio = (c) => /^#(2|3|4|a)/.test(c), mancha = (x, z, R, q, k, nx, nz) => { luz(x + nx * R * 0.35, z + nz * R * 0.35, R, q.c, k, nx, nz); luzB(frio(q.c) ? 2 : 1, x + nx * 2, z + nz * 2, R * 0.9, k * 0.45); };
  // cajón plano en la pared o en bandera (perpendicular), con sus dos caras
  const plano = (lote, x, y, z, w, h, nx, nz, q, br, vuelo = 0) => {
    const fondo = Math.max(0.24, vuelo + 0.08);
    if (!cabe(x, z, nx, nz, 0.05, fondo + 1.3, w + 0.2, y - h / 2 - 0.1, y + h / 2 + 0.1, lote)) { r(); return false; }
    G.at(x, y - h / 2, z, Math.atan2(nx, nz)); G.use(caja).box(-w / 2 - 0.06, -0.06, 0, w / 2 + 0.06, h + 0.06, fondo, 'FLRUD'); G.reset();
    K.cara(x + nx * (fondo + 0.02), y, z + nz * (fondo + 0.02), w, h, nx, nz, q, br); return true;
  };
  const pendientes = [];
  const bandera = (lote, x, y, z, w, h, nx, nz, q, sep, e) => {
    // En las calles con balcones y tendidos, reservar 1,25 m delante de cada cara.
    const ancho = lote.s != null ? 2.9 : 1.6;
    if (!cabe(x, z, nx, nz, 0.05, sep + w + 0.3, ancho, y - h / 2 - 0.1, y + h / 2 + 0.1, lote)) return false;
    K.banderas.push({ x, z, nx, nz, top: y + h / 2, reach: sep + w }); const cx = x + nx * (sep + w / 2), cz = z + nz * (sep + w / 2), tx = nz, tz = -nx;
    G.at(cx, y - h / 2, cz, Math.atan2(nx, nz) + Math.PI / 2); G.use(caja).box(-w / 2 - 0.05, -0.05, -0.17, w / 2 + 0.05, h + 0.05, 0.17); G.use(hierro); for (const f of [0.14, 0.86]) G.bar([-w / 2 - sep, h * f, 0], [w / 2, h * f, 0], 0.04, 4); G.reset(); K.cara(cx + tx * 0.19, y, cz + tz * 0.19, w, h, tx, tz, q, undefined, e); K.cara(cx - tx * 0.19, y, cz - tz * 0.19, w, h, -tx, -tz, q, undefined, e); return true; };
  // Sortear la animación en el orden original para no desplazar el resto de la ciudad.
  // En el barrio viejo elegir después entre los candidatos verticales y horizontales.
  const rotulo = (lote, viejo, x, y, z, w, h, nx, nz, q, sep) => {
    const seed = r();
    const colocar = () => {
      if (!bandera(lote, x, y, z, w, h, nx, nz, q, sep, seed)) return false;
      if (w > h) mancha(x + nx * 3, z + nz * 3, 10, q, 0.45, nx, nz);
      else mancha(x, z, 8 + h * 0.6, q, 0.5, nx, nz);
      return true;
    };
    if (viejo) pendientes.push({ x, z, prioridad: (seed * 997) % 1, colocar });
    else colocar();
  };
  for (const l of lots) {
    if (l.dist > 270) continue; const { P, y, h } = l, cx = (P[0][0] + P[2][0]) / 2, cz = (P[0][1] + P[2][1]) / 2, calle = l.s != null, viejo = calle && l.s > 930 && l.s < 2570;
    for (let e = 0; e < (calle ? 1 : 4); e++) {
      const a = P[e], b = P[(e + 1) % 4], w = Math.hypot(b[0] - a[0], b[1] - a[1]); if (w < 5) continue; let nx = -(b[1] - a[1]) / w, nz = (b[0] - a[0]) / w; if (((a[0] + b[0]) / 2 - cx) * nx + ((a[1] + b[1]) / 2 - cz) * nz < 0) { nx = -nx; nz = -nz; } const at = (t, d = 0) => [a[0] + (b[0] - a[0]) * t + nx * d, a[1] + (b[1] - a[1]) * t + nz * d], m = at(0.5);
      if (!calle && (trk.at(...at(0.5, 2)) || r() < 0.12)) continue; const cerca = calle || l.dist < 120;
      // Los locales de planta baja caben bajo la pantalla. Reservar los pisos
      // superiores y consumir las mismas semillas aunque se descarte el dibujo.
      const panel = paneles.get(l)?.e === e;
      if (r() < (calle ? 0.75 : 0.4)) {
        const W = Math.min(w * 0.78, 4.4 + r() * 3), q = pick(T.h);
        // En bloques y viviendas la cornisa de la tienda sobresale 1,3 m.
        if (plano(l, m[0], y + 4 + W / 8, m[1], W, W / 4, nx, nz, q, undefined, l.tipo === 'bloque' || l.tipo === 'viviendas' ? 1.3 : vueloFachada(l, e))) mancha(m[0], m[1], 9, q, 0.55, nx, nz);
      }
      // Reservar altura para la bandera horizontal sin quitar letreros ni cambiar el sorteo.
      const vuelo = vueloFachada(l, e);
      let borde = y;
      if (h > 9 && cerca) for (let k = 0, n = viejo ? 2 + (r() < 0.4 ? 1 : 0) : r() < 0.8 ? 1 + (r() < 0.35 ? 1 : 0) : 0; k < n; k++) {
        const t = n > 1 ? [0.12, 0.88, 0.5][k] : 0.12 + 0.76 * r();
        const H_ = Math.min(h - (viejo && h > 12 ? 7.6 : 6.2), 4.2 + r() * 5), W = Math.max(1, H_ / 4);
        const p = at(t), q = pick(T.v), yy = y + 5.6 + H_ / 2 + r() * Math.max(0, h - (viejo ? 7.6 : 7) - H_) * 0.6;
        if (panel) { r(); continue; }
        borde = Math.max(borde, yy + H_ / 2);
        rotulo(l, viejo, p[0], yy, p[1], W, H_, nx, nz, q, 0.35 + vuelo);
      }
      if (viejo && h > 12 && r() < 0.6) {
        const q = pick(T.h), p = at(0.3 + r() * 0.4), W = 4.4;
        const alto = Math.min(y + h - 0.8, Math.max(borde + 1.15, y + 9.3 + r() * 2.5));
        if (panel) { r(); continue; }
        rotulo(l, viejo, p[0], alto, p[1], W, W / 4, nx, nz, q, 0.4 + vuelo);
      }
      // Los dos formatos planos ocupan la misma franja superior.
      const horizontal = !viejo && h > 22 && r() < 0.5;
      if (horizontal) {
        const W = Math.min(w * 0.8, 15), q = pick(T.h);
        if (panel) r();
        else {
          if (plano(l, m[0], y + h - W / 8 - 1.4, m[1], W, W / 4, nx, nz, q, 6.5, vuelo)) mancha(m[0], m[1], 20, q, 0.4, nx, nz);
        }
      }
      if (h > 16 && r() < (viejo ? 0.16 : 0.42) && w > 7) {
        const H_ = Math.min(h * 0.55, 16), q = pick(T.v), p = at(0.3 + r() * 0.4);
        if (panel || horizontal) { r(); continue; }
        if (plano(l, p[0], y + h - H_ / 2 - 1.5, p[1], H_ / 4, H_, nx, nz, q, 6, vuelo)) mancha(p[0], p[1], 14, q, 0.4, nx, nz);
      }
    }
    // Sin vallas ni rótulos neón en tejados/azoteas de casas (petición del usuario).
  }
  // Dejar aire entre las banderas, también cuando pertenecen a edificios contiguos.
  const elegidos = [];
  for (const p of pendientes.sort((a, b) => a.prioridad - b.prioridad)) {
    if (elegidos.some(o => Math.hypot(p.x - o.x, p.z - o.z) < 9)) continue;
    if (p.colocar()) elegidos.push(p);
  }
}
