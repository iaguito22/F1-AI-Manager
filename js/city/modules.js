// Módulos de fachada con relieve de verdad (metros; la pared está en z = 0 y la calle hacia +z).
// Cada uno ocupa un vano x una planta. blocks.js los instancia cerca de la cámara y los hornea a texturas para lo lejano.
import { Geo, M, rect, arch, inset } from './geo.js';

// materiales de uso común
const W = () => M('#ffffff', { s: 'wall', l: 'plaster', r: 0.9 }), T = () => M('#ffffff', { s: 'trim', l: 'ashlar', r: 0.75 }), A = () => M('#ffffff', { s: 'acc', r: 0.55 });
const WD = () => M('#d8d4cc', { s: 'wall', l: 'plaster', r: 0.95 });                         // muro en sombra (derrames)
const GL = () => M('#0a0c0e', { k: 'glass', r: 0.06 }), FR = (c = '#f1efe9') => M(c, { r: 0.45 }), IR = () => M('#17191b', { r: 0.45, m: 0.5 });
const ST = () => M('#cfcac0', { l: 'granite', r: 0.8 }), DK = () => M('#26282a', { r: 0.6 }), AL = () => M('#8d9297', { r: 0.35, m: 0.7 });

// ventana de carpintería dentro de un contorno: marco, montante, travesaño y cristal, hundida a z
function sash(g, h, z, { c = '#f1efe9', mull = 1, bars = [0.62], w = 0.07 } = {}) {
  let x0 = 9, x1 = -9, y0 = 99, y1 = -9; for (const [x, y] of h) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  g.use(GL()).face(h, z);
  g.use(FR(c)); const i = inset(h, w);
  for (let k = 0; k < h.length; k++) { const a = h[k], b = h[(k + 1) % h.length], d = i[(k + 1) % h.length], e = i[k]; g.quad([a[0], a[1], z + 0.05], [b[0], b[1], z + 0.05], [d[0], d[1], z + 0.05], [e[0], e[1], z + 0.05], [0, 0, 1]); g.quad([e[0], e[1], z + 0.05], [d[0], d[1], z + 0.05], [d[0], d[1], z], [e[0], e[1], z]); }
  for (let m = 1; m <= mull; m++) { const x = x0 + (x1 - x0) * m / (mull + 1); g.box(x - 0.035, y0 + w, z, x + 0.035, y1 - w * 0.6, z + 0.06, 'FLR'); }
  for (const b of bars) { const y = y0 + (y1 - y0) * b; g.box(x0 + w, y - 0.025, z, x1 - w, y + 0.025, z + 0.045, 'FUD'); }
}
// recercado: banda de grosor t alrededor del hueco, sobresaliendo e
function surround(g, h, t, e, m, skipFirst = true) {
  const o = inset(h, -t); g.use(m);
  for (let k = skipFirst ? 1 : 0; k < h.length; k++) {
    const a = h[k], b = h[(k + 1) % h.length], c = o[(k + 1) % h.length], d = o[k];
    g.quad([d[0], d[1], e], [c[0], c[1], e], [b[0], b[1], e], [a[0], a[1], e], [0, 0, 1]);
    g.quad([d[0], d[1], 0], [c[0], c[1], 0], [c[0], c[1], e], [d[0], d[1], e]); g.quad([a[0], a[1], e], [b[0], b[1], e], [b[0], b[1], 0], [a[0], a[1], 0]);
  }
}
// barandilla de hierro: barrotes, pasamanos y pletina, de x0 a x1 a la distancia z; con los lados hasta la pared
function rail(g, x0, x1, y0, z, { h = 1.0, step = 0.13, sides = true, belly = 0 } = {}) {
  g.use(IR()); g.box(x0, y0 + h - 0.04, z - 0.03, x1, y0 + h, z + 0.02); g.box(x0, y0 + 0.06, z - 0.02, x1, y0 + 0.09, z + 0.01, 'FU');
  const n = Math.max(1, Math.round((x1 - x0) / step));
  for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n; if (belly) { g.quad([x - 0.012, y0 + 0.08, z], [x + 0.012, y0 + 0.08, z], [x + 0.012, y0 + 0.35, z + belly], [x - 0.012, y0 + 0.35, z + belly]); g.quad([x - 0.012, y0 + 0.35, z + belly], [x + 0.012, y0 + 0.35, z + belly], [x + 0.012, y0 + h, z], [x - 0.012, y0 + h, z]); } else g.box(x - 0.011, y0 + 0.08, z - 0.011, x + 0.011, y0 + h - 0.03, z + 0.011, 'FLR'); }
  if (sides) for (const x of [x0, x1]) { g.box(x - 0.015, y0 + h - 0.04, 0, x + 0.015, y0 + h, z); const m = Math.max(2, Math.round(z / step)); for (let k = 1; k < m; k++) { const zz = z * k / m; g.box(x - 0.011, y0 + 0.02, zz - 0.011, x + 0.011, y0 + h - 0.03, zz + 0.011, 'LRF'); } }
}
function pot(g, x, y, z, s = 1, flower = '#c2255c') {
  g.use(M('#a9552f', { r: 0.9 })).box(x - 0.16 * s, y, z - 0.09, x + 0.16 * s, y + 0.16, z + 0.09, 'FLRU');
  for (let k = 0; k < 5; k++) { const a = Math.sin(k * 7.3 + x * 3) * 0.5; g.use(M(k % 2 ? '#3f6b2c' : flower, { r: 0.8 })); const px = x + (k - 2) * 0.075 * s, h = 0.12 + Math.abs(a) * 0.16; g.box(px - 0.06, y + 0.14, z - 0.08, px + 0.06, y + 0.16 + h, z + 0.08, 'FLRU'); }
}
function awning(g, x0, x1, y, out, drop, c1 = A()) {   // toldo: lona inclinada con faldón, a franjas del acento
  const n = Math.max(3, Math.round((x1 - x0) / 0.34)), d = drop;
  for (let k = 0; k < n; k++) {
    const a = x0 + (x1 - x0) * k / n, b = x0 + (x1 - x0) * (k + 1) / n; g.use(k % 2 ? c1 : M('#efe9dc', { r: 0.85 }));
    g.quad([a, y - d, out], [b, y - d, out], [b, y, 0.02], [a, y, 0.02]); g.quad([a, y, 0.0], [b, y, 0.0], [b, y - d - 0.02, out - 0.02], [a, y - d - 0.02, out - 0.02]);
    g.quad([a, y - d - 0.22, out], [b, y - d - 0.22, out], [b, y - d, out], [a, y - d, out], [0, 0, 1]);
  }
  g.use(IR()); for (const x of [x0 + 0.03, x1 - 0.03]) g.bar([x, y - d, out], [x, y - d - 0.35, 0.02], 0.015);
}
function goods(g, x0, x1, y0, z, seed) {               // escaparate: bultos y maniquíes tras el cristal
  const C = ['#b5372c', '#e0b23c', '#2f5d8a', '#d8d3c4', '#4b7a4c', '#8b3f6e', '#1f2226'];
  for (let x = x0 + 0.15, k = 0; x < x1 - 0.2; k++) { const r = Math.abs(Math.sin(seed * 3.7 + k * 2.3)), w = 0.14 + r * 0.2, h = 0.3 + Math.abs(Math.sin(seed + k * 5.1)) * 0.75; g.use(M(C[Math.floor(r * 6.99)], { r: 0.7 })).box(x, y0, z, x + w, y0 + h, z + 0.16, 'FLRU'); x += w + 0.08 + r * 0.16; }
}
const wallAll = (g, w, h) => g.use(W()).quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], [0, 0, 1]);

export const MODS = [];
export const MOD = {};
const def = (name, w, h, fn) => { MOD[name] = MODS.length; MODS.push({ name, w, h, build: () => { const g = new Geo(); fn(g, w, h); return g; } }); };

// ------------------------------------------------------------------ genérico
def('blank', 3.2, 3.2, (g, w, h) => wallAll(g, w, h));
def('blankpipe', 3.2, 3.2, (g, w, h) => { wallAll(g, w, h); g.use(M('#8b8f8c', { r: 0.6, m: 0.2 })); g.cyl(0.9, 0, 0.09, 0.055, h, 0.055, 6, false); g.box(0.82, 1.5, 0, 0.98, 1.58, 0.16, 'FUDLR'); });
def('blankac', 3.2, 3.2, (g, w, h) => {              // medianera con ventanuco y aparatos de aire
  const o = rect(-0.35, 1.3, 0.35, 2.2); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.18, WD()); sash(g, o, -0.18, { mull: 0, bars: [] });
  g.use(M('#d9dad6', { r: 0.6 })).box(0.7, 1.5, 0.08, 1.45, 2.05, 0.4); g.use(DK()); for (let k = 0; k < 5; k++) g.box(0.76, 1.56 + k * 0.09, 0.4, 1.2, 1.6 + k * 0.09, 0.41, 'F'); g.use(IR()).box(0.75, 1.42, 0, 0.8, 1.5, 0.38); g.box(1.35, 1.42, 0, 1.4, 1.5, 0.38);
});

// ------------------------------------------------------------------ centro histórico portugués (revoco o azulejo, piedra y hierro)
const pw = 2.9, ph = 3.4;
const oldFrame = (g, h, y0, w, hh) => {
  g.use(W()).wall(-w / 2, 0, w / 2, hh, [h], 0.26, T()); surround(g, h, 0.17, 0.06, T(), y0 < 0.1);
  const y1 = Math.max(...h.map((p) => p[1])); g.use(T()).profile([[0.05, y1 + 0.17], [0.13, y1 + 0.22], [0.13, y1 + 0.29], [0, y1 + 0.33]], -0.82, 0.82, true);
};
def('p_win', pw, ph, (g, w, h) => { const o = rect(-0.55, 0.85, 0.55, 2.7); oldFrame(g, o, 0.8, w, h); g.use(T()).box(-0.8, 0.64, 0, 0.8, 0.78, 0.14); sash(g, o, -0.2, { bars: [0.33, 0.68] }); });
def('p_winflow', pw, ph, (g, w, h) => { const o = rect(-0.55, 0.85, 0.55, 2.7); oldFrame(g, o, 0.8, w, h); g.use(T()).box(-0.8, 0.64, 0, 0.8, 0.78, 0.2); sash(g, o, -0.2, { bars: [0.33, 0.68] }); pot(g, -0.3, 0.78, 0.1); pot(g, 0.25, 0.78, 0.1, 1.1, '#e8590c'); g.use(FR('#e9e2d0')).box(-0.48, 1.6, -0.19, 0.48, 2.63, -0.17, 'FD'); });
const persiana = (g, x0, x1, y0, y1, z) => { g.use(A()).box(x0, y0, z, x1, y1, z + 0.045); const n = Math.round((y1 - y0) / 0.11); for (let k = 1; k < n; k++) { const y = y0 + (y1 - y0) * k / n; g.quad([x0 + 0.06, y - 0.05, z + 0.06], [x1 - 0.06, y - 0.05, z + 0.06], [x1 - 0.06, y + 0.03, z + 0.045], [x0 + 0.06, y + 0.03, z + 0.045]); } };
def('p_shut', pw, ph, (g, w, h) => { const o = rect(-0.55, 0.85, 0.55, 2.7); oldFrame(g, o, 0.8, w, h); g.use(T()).box(-0.8, 0.64, 0, 0.8, 0.78, 0.14); persiana(g, -0.53, -0.01, 0.87, 2.68, -0.08); persiana(g, 0.01, 0.53, 0.87, 2.68, -0.08); });
const balconPiedra = (g, x, d) => { g.use(T()).box(-x, -0.02, 0, x, 0.1, d); g.profile([[d - 0.12, -0.12], [d - 0.03, -0.02]], -x + 0.05, x - 0.05); for (const k of [-0.7, 0.7]) g.poly([[k * x - 0.07, -0.36, 0], [k * x + 0.07, -0.36, 0], [k * x + 0.07, -0.02, d * 0.75], [k * x - 0.07, -0.02, d * 0.75]]); };
def('p_balc', pw, ph, (g, w, h) => { const o = rect(-0.6, 0.1, 0.6, 2.75); oldFrame(g, o, 0, w, h); sash(g, o, -0.2, { bars: [0.28, 0.74] }); balconPiedra(g, 1.05, 0.62); rail(g, -1.0, 1.0, 0.1, 0.57, { belly: 0.07 }); });
def('p_balcopen', pw, ph, (g, w, h) => {
  const o = rect(-0.6, 0.1, 0.6, 2.75); oldFrame(g, o, 0, w, h); sash(g, o, -0.24, { bars: [0.74] }); balconPiedra(g, 1.05, 0.62); rail(g, -1.0, 1.0, 0.1, 0.57, { belly: 0.07 });
  for (const s of [-1, 1]) { g.at(s * 0.6, 0, 0.02, s * 1.2); persiana(g, s > 0 ? 0 : -0.56, s > 0 ? 0.56 : 0, 0.12, 2.7, 0); g.reset(); } pot(g, -0.6, 0.1, 0.42, 1.2); pot(g, 0.62, 0.1, 0.42, 1.3, '#d6336c');
  g.use(M('#c92a2a', { r: 0.9 })).quad([-0.35, 0.3, 0.66], [0.3, 0.3, 0.66], [0.3, 1.1, 0.6], [-0.35, 1.1, 0.6]); g.use(M('#2b8a3e', { r: 0.9 })).quad([-0.35, 0.3, 0.665], [-0.1, 0.3, 0.665], [-0.1, 1.1, 0.605], [-0.35, 1.1, 0.605]);
});
def('p_att', pw, 2.7, (g, w, h) => { const o = rect(-0.5, 0.75, 0.5, 1.75); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.24, T()); surround(g, o, 0.15, 0.05, T(), false); sash(g, o, -0.18, { bars: [] }); });
const gh = 4.2;
const stoneBase = (g, w, h, holes, d = 0.35) => { g.use(T()).wall(-w / 2, 0, w / 2, h, holes, d, M('#e8e4da', { s: 'trim', l: 'ashlar', r: 0.85 })); g.profile([[0, h - 0.32], [0.1, h - 0.24], [0.16, h - 0.1], [0.16, h], [0, h]], -w / 2, w / 2); g.box(-w / 2, 0, 0, w / 2, 0.5, 0.05, 'FU'); };
def('p_arch', pw, gh, (g, w, h) => { const o = arch(-0.95, 0.02, 0.95, 3.35, 1, 10); stoneBase(g, w, h, [o]); surround(g, o, 0.2, 0.05, T()); g.use(A()); sash(g, o, -0.32, { c: '#1f3b2d', mull: 1, bars: [0.72] }); goods(g, -0.85, 0.85, 0.05, -0.31, 1); g.use(FR('#1f3b2d')).box(-0.9, 0.02, -0.3, 0.9, 0.5, -0.26, 'FU'); });
def('p_shop', pw, gh, (g, w, h) => {                // comercio con frente de madera y toldo
  const o = rect(-1.25, 0.02, 1.25, 3.2); stoneBase(g, w, h, [o], 0.3); g.use(A()); g.box(-1.25, 0.02, -0.3, 1.25, 0.55, -0.12, 'FU'); g.box(-1.25, 2.72, -0.3, 1.25, 3.2, -0.06, 'FD'); for (const x of [-1.25, 0.25, 1.17]) g.box(x, 0.5, -0.3, x + 0.08, 2.75, -0.1, 'FLR');
  goods(g, -1.15, 0.2, 0.55, -0.27, 2); g.use(GL()).quad([-1.2, 0.55, -0.16], [0.3, 0.55, -0.16], [0.3, 2.72, -0.16], [-1.2, 2.72, -0.16], [0, 0, 1]); g.quad([0.33, 0.1, -0.25], [1.17, 0.1, -0.25], [1.17, 2.72, -0.25], [0.33, 2.72, -0.25], [0, 0, 1]);
  g.use(M('#f3e2b0', { k: 'glow' })).box(-0.95, 2.86, -0.06, 0.95, 3.08, -0.03, 'F'); awning(g, -1.32, 1.32, 3.3, 1.25, 0.55);
});
def('p_cafe', pw, gh, (g, w, h) => {                 // café: puertas abiertas, rótulo y farol
  const o = arch(-1.05, 0.02, 1.05, 3.1, 0.35, 8); stoneBase(g, w, h, [o]); surround(g, o, 0.18, 0.05, T()); g.use(M('#2a1d14', { r: 0.9 })).face(o, -1.6); g.use(M('#6b4a2e', { r: 0.7 })).box(-0.9, 0.02, -1.2, 0.5, 1.05, -0.9); g.use(M('#ffcf8a', { k: 'glow' })).box(-0.8, 1.9, -1.5, 0.6, 2.05, -1.45, 'F'); goods(g, -0.8, 0.5, 1.4, -1.55, 5);
  g.use(M('#7a7468', { r: 0.9 })); g.quad([-1.05, 0.02, -1.6], [-1.05, 0.02, -0.3], [-1.05, 3, -0.3], [-1.05, 3, -1.6]); g.quad([1.05, 0.02, -0.3], [1.05, 0.02, -1.6], [1.05, 3, -1.6], [1.05, 3, -0.3]); g.quad([-1.05, 0.02, -0.3], [1.05, 0.02, -0.3], [1.05, 0.02, -1.6], [-1.05, 0.02, -1.6]);
  g.use(A()).box(-0.9, 3.36, 0.02, 0.9, 3.72, 0.1); g.use(IR()).bar([1.28, 3.0, 0], [1.28, 3.1, 0.45], 0.02); g.use(M('#ffdf9e', { k: 'glow' })).box(1.18, 2.55, 0.35, 1.38, 2.95, 0.55);
});
def('p_door', pw, gh, (g, w, h) => { const o = arch(-0.75, 0.02, 0.75, 3.2, 1, 8); stoneBase(g, w, h, [o]); surround(g, o, 0.24, 0.09, T()); g.use(A()).face(rect(-0.75, 0.02, 0.75, 2.42), -0.3); for (const x of [-0.37, 0.37]) for (const [a, b] of [[0.2, 0.9], [1.05, 2.2]]) g.box(x - 0.24, a, -0.3, x + 0.24, b, -0.26, 'FLRUD'); g.box(-0.02, 0.02, -0.3, 0.02, 2.42, -0.24, 'FLR'); g.use(GL()).face(arch(-0.68, 2.48, 0.68, 3.14, 0.94, 8), -0.3); g.use(IR()); for (let k = 1; k < 6; k++) { const a = k / 6 * Math.PI; g.bar([0, 2.5, -0.27], [Math.cos(a) * 0.66, 2.5 + Math.sin(a) * 0.62, -0.27], 0.014); } g.use(ST()).box(-1, 0, 0, 1, 0.12, 0.3, 'FLRU'); });

// ------------------------------------------------------------------ bloques de los 60-70 (terrazas corridas, toldos, persianas)
const mw = 3.6, mh = 3.0;
const loggia = (g, w, h, d = 1.3) => {
  g.use(M('#e6e3dc', { s: 'wall', l: 'smooth', r: 0.9 })); g.quad([-w / 2, 0, -d], [w / 2, 0, -d], [w / 2, h, -d], [-w / 2, h, -d], [0, 0, 1]);
  g.use(W()).box(-w / 2, 0, -d, -w / 2 + 0.12, h, 0, 'FR'); g.use(M('#b9b4aa', { l: 'pavers', r: 0.9 })).quad([-w / 2, 0.12, 0], [w / 2, 0.12, 0], [w / 2, 0.12, -d], [-w / 2, 0.12, -d], [0, 1, 0]); g.use(M('#f2f0ea', { r: 0.9 })).quad([-w / 2, h - 0.02, -d], [w / 2, h - 0.02, -d], [w / 2, h - 0.02, 0], [-w / 2, h - 0.02, 0], [0, -1, 0]);
  g.use(T()).box(-w / 2, -0.06, -0.05, w / 2, 0.14, 0.1, 'FUD'); const o = rect(-1.35, 0.14, 0.95, 2.4); g.at(0, 0, -d + 0.02); sash(g, o, 0.01, { c: '#dcdcd8', mull: 2, bars: [] }); g.reset();
};
def('m_loggia', mw, mh, (g, w, h) => { loggia(g, w, h); g.use(W()).box(-w / 2, 0.1, -0.02, w / 2, 1.05, 0.1); g.use(IR()).box(-w / 2, 1.08, 0.02, w / 2, 1.13, 0.07); g.use(M('#e9e4da', { r: 0.8 })).box(0.9, 0.14, -0.9, 1.5, 0.6, -0.5); g.use(M('#3f6b2c', { r: 0.9 })).box(1.0, 0.6, -0.8, 1.35, 1.35, -0.55); });
def('m_loggiaaw', mw, mh, (g, w, h) => { loggia(g, w, h); g.use(M('#9fb7bd', { k: 'glass', r: 0.05 })).box(-w / 2, 0.2, 0.0, w / 2, 1.02, 0.03, 'FB'); g.use(AL()).box(-w / 2, 1.02, -0.02, w / 2, 1.08, 0.06); for (const x of [-1.2, 0, 1.2]) g.box(x - 0.02, 0.1, 0, x + 0.02, 1.02, 0.04); awning(g, -1.65, 1.65, 2.85, 0.75, 0.95); g.use(M('#8a6b4b', { r: 0.8 })).box(-0.9, 0.14, -0.9, -0.2, 0.85, -0.3); });
def('m_loggiaclosed', mw, mh, (g, w, h) => { g.use(W()).wall(-w / 2, 0, w / 2, h, [rect(-1.6, 1.05, 1.6, 2.7)], 0.12, WD()); g.use(T()).box(-w / 2, -0.06, 0, w / 2, 0.14, 0.1, 'FUD'); sash(g, rect(-1.6, 1.05, 1.6, 2.7), -0.1, { c: '#c9cdd0', mull: 4, bars: [] }); g.use(M('#e4e6e4', { r: 0.6 })).box(0.85, 0.25, 0.02, 1.55, 0.78, 0.34); });
def('m_win', mw, mh, (g, w, h) => { const o = rect(-1.0, 0.95, 1.0, 2.45); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.2, WD()); g.use(T()).box(-1.08, 0.86, 0, 1.08, 0.95, 0.09); sash(g, o, -0.18, { c: '#e3e3df', mull: 1, bars: [] }); g.use(M('#e8e2d2', { r: 0.7 })).box(-1.0, 1.85, -0.12, 1.0, 2.45, -0.07, 'FD'); g.use(M('#b8b2a4', { r: 0.8 })); for (let k = 0; k < 7; k++) g.box(-1, 1.9 + k * 0.08, -0.07, 1, 1.915 + k * 0.08, -0.065, 'F'); });
def('m_winopen', mw, mh, (g, w, h) => { const o = rect(-1.0, 0.95, 1.0, 2.45); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.2, WD()); g.use(T()).box(-1.08, 0.86, 0, 1.08, 0.95, 0.09); sash(g, o, -0.18, { c: '#e3e3df', mull: 1, bars: [] }); g.use(M('#dcdeda', { r: 0.6 })).box(1.12, 0.5, 0.05, 1.7, 0.95, 0.35); g.use(DK()).box(1.18, 0.56, 0.35, 1.52, 0.9, 0.355, 'F'); });
def('m_shop', mw, 4.0, (g, w, h) => { const o = rect(-1.6, 0.02, 1.6, 2.95); g.use(ST()).wall(-w / 2, 0, w / 2, h, [o], 0.3); goods(g, -1.5, 0.5, 0.12, -0.55, 3); g.use(M('#d8d4c8', { r: 0.9 })).box(-1.6, 0.02, -1.4, 1.6, 3, -1.35, 'F'); g.use(GL()).quad([-1.6, 0.02, -0.28], [1.6, 0.02, -0.28], [1.6, 2.95, -0.28], [-1.6, 2.95, -0.28], [0, 0, 1]); g.use(AL()); for (const x of [-1.6, 0.55, 1.52]) g.box(x, 0.02, -0.28, x + 0.08, 2.95, -0.2, 'FLR'); g.use(A()).box(-1.7, 3.05, 0, 1.7, 3.7, 0.16); g.use(M('#fff4dc', { k: 'glow' })).box(-1.1, 3.22, 0.16, 0.7, 3.54, 0.18, 'F'); });
def('m_shutter', mw, 4.0, (g, w, h) => { const o = rect(-1.5, 0.02, 1.5, 2.9); g.use(ST()).wall(-w / 2, 0, w / 2, h, [o], 0.2); g.use(M('#a9adb0', { l: 'corrugated', r: 0.5, m: 0.4 })); for (let k = 0; k < 18; k++) { const y = 0.02 + k * 0.16; g.quad([-1.5, y, -0.12], [1.5, y, -0.12], [1.5, y + 0.12, -0.17], [-1.5, y + 0.12, -0.17]); g.quad([-1.5, y + 0.12, -0.17], [1.5, y + 0.12, -0.17], [1.5, y + 0.16, -0.12], [-1.5, y + 0.16, -0.12]); } g.use(A()).box(-1.55, 3.05, 0, 1.55, 3.55, 0.12); });

// ------------------------------------------------------------------ oficinas y torres de cristal
const ow = 3.0, oh = 3.8;
const curtain = (g, w, h, sp, blind) => {
  g.use(GL()).quad([-w / 2, sp, 0.02], [w / 2, sp, 0.02], [w / 2, h, 0.02], [-w / 2, h, 0.02], [0, 0, 1]); g.use(M('#ffffff', { s: 'wall', r: 0.25, m: 0.55 })).quad([-w / 2, 0, 0.03], [w / 2, 0, 0.03], [w / 2, sp, 0.03], [-w / 2, sp, 0.03], [0, 0, 1]);
  if (blind) g.use(M('#d9dbd8', { r: 0.8 })).quad([-w / 2 + 0.06, h - blind, 0.028], [w / 2, h - blind, 0.028], [w / 2, h, 0.028], [-w / 2 + 0.06, h, 0.028], [0, 0, 1]);
  g.use(AL()); for (const x of [-w / 2, 0]) g.box(x - 0.035, 0, 0, x + 0.035, h, 0.17, 'FLR'); g.box(-w / 2, sp - 0.04, 0, w / 2, sp + 0.03, 0.09, 'FUD'); g.box(-w / 2, 0, 0, w / 2, 0.05, 0.09, 'FUD');
};
def('o_glass', ow, oh, (g, w, h) => curtain(g, w, h, 0.95, 0));
def('o_glassb', ow, oh, (g, w, h) => curtain(g, w, h, 0.95, 1.1));
def('o_fin', ow, oh, (g, w, h) => { curtain(g, w, h, 0.7, 0); g.use(T()); for (const x of [-w / 2, 0]) g.box(x - 0.07, 0, 0, x + 0.07, h, 0.6, 'FLR'); });
def('o_brise', ow, oh, (g, w, h) => { curtain(g, w, h, 0.7, 0); g.use(T()); for (const y of [1.2, 1.9, 2.6, 3.3]) g.box(-w / 2, y, 0.25, w / 2, y + 0.05, 0.7, 'FUD'); g.use(AL()); g.box(-w / 2 - 0.03, 0, 0, -w / 2 + 0.03, h, 0.45, 'FLR'); });
def('o_lobby', ow, 5.2, (g, w, h) => { g.use(M('#cdbfa6', { l: 'granite', r: 0.4 })).box(-w / 2, 0, -3, w / 2, 4.6, -2.95, 'F'); g.use(M('#ffe9c4', { k: 'glow' })).box(-1.1, 4.3, -2.6, 1.1, 4.36, -0.8, 'FD'); g.use(M('#5a4a3a', { r: 0.6 })).box(-0.8, 0, -2.4, 0.9, 1.1, -1.8); g.use(GL()).quad([-w / 2, 0, -0.7], [w / 2, 0, -0.7], [w / 2, 4.6, -0.7], [-w / 2, 4.6, -0.7], [0, 0, 1]); g.use(AL()); for (const x of [-w / 2, 0]) g.box(x - 0.04, 0, -0.7, x + 0.04, 4.6, -0.55, 'FLR'); g.use(T()).box(-w / 2, 4.6, -3, w / 2, h, 0.05, 'FD'); g.box(-0.22, 0, -0.45, 0.22, 4.6, 0, 'FLR'); });
def('t_balc', 3.4, 3.4, (g, w, h) => {               // torre residencial: balcón corrido de vidrio con canto blanco
  g.use(M('#eceae4', { s: 'wall', l: 'smooth', r: 0.6 })).quad([-w / 2, 0, -1.5], [w / 2, 0, -1.5], [w / 2, h, -1.5], [-w / 2, h, -1.5], [0, 0, 1]); sash(g, rect(-1.6, 0.1, 1.2, 2.9), -1.46, { c: '#4b4f52', mull: 2, bars: [] });
  g.use(M('#c9c3b6', { r: 0.9 })).quad([-w / 2, 0.1, 0], [w / 2, 0.1, 0], [w / 2, 0.1, -1.5], [-w / 2, 0.1, -1.5], [0, 1, 0]); g.use(M('#f4f3ef', { r: 0.8 })).quad([-w / 2, h - 0.12, -1.5], [w / 2, h - 0.12, -1.5], [w / 2, h - 0.12, 0], [-w / 2, h - 0.12, 0], [0, -1, 0]);
  g.use(M('#ffffff', { s: 'wall', l: 'smooth', r: 0.5 })).box(-w / 2, h - 0.13, -0.1, w / 2, h, 0.12, 'FUD'); g.box(-w / 2, 0, -0.1, w / 2, 0.13, 0.12, 'FUD'); g.use(M('#a9c2c8', { k: 'glass', r: 0.05 })).quad([-w / 2, 0.13, 0.05], [w / 2, 0.13, 0.05], [w / 2, 1.1, 0.05], [-w / 2, 1.1, 0.05], [0, 0, 1]); g.use(AL()).box(-w / 2, 1.1, 0.02, w / 2, 1.15, 0.08); g.use(W()).box(-w / 2, 0, -1.5, -w / 2 + 0.1, h, 0, 'FLR');
  g.use(M('#e8ded0', { r: 0.8 })).box(0.4, 0.12, -1.1, 1.0, 0.5, -0.4);
});

// ------------------------------------------------------------------ neoclásico / gran hotel
const nw = 3.3, nh = 4.0;
def('n_win', nw, nh, (g, w, h) => { const o = rect(-0.65, 0.95, 0.65, 3.1); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.32, T()); surround(g, o, 0.2, 0.08, T(), false); g.use(T()); g.box(-1.0, 0.5, 0, 1.0, 0.75, 0.22); g.poly([[-1.05, 3.38, 0.24], [1.05, 3.38, 0.24], [0, 3.85, 0.24]], [0, 0, 1]); g.quad([-1.05, 3.38, 0], [-1.05, 3.38, 0.24], [0, 3.85, 0.24], [0, 3.85, 0]); g.quad([1.05, 3.38, 0.24], [1.05, 3.38, 0], [0, 3.85, 0], [0, 3.85, 0.24]); g.quad([-1.05, 3.38, 0], [1.05, 3.38, 0], [1.05, 3.38, 0.24], [-1.05, 3.38, 0.24]); sash(g, o, -0.26, { bars: [0.7] }); g.use(T()).box(-w / 2, 0, 0, -w / 2 + 0.26, h, 0.12, 'FLR'); });
def('n_arch', nw, nh, (g, w, h) => { const o = arch(-0.7, 0.15, 0.7, 3.3, 1, 10); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.35, T()); surround(g, o, 0.2, 0.08, T()); sash(g, o, -0.28, { bars: [0.72] }); g.use(T()).box(-w / 2, 0, 0, -w / 2 + 0.26, h, 0.12, 'FLR'); g.box(-1.15, 0, 0, 1.15, 0.15, 0.6); g.box(-1.12, 0.95, 0.42, 1.12, 1.07, 0.6); for (let k = 0; k < 8; k++) g.lathe(-0.98 + k * 0.28, 0.51, [[0.05, 0.15], [0.085, 0.4], [0.04, 0.7], [0.06, 0.95]], 6); g.box(-0.12, 3.2, 0, 0.12, 3.6, 0.16); });
def('n_base', nw, 4.8, (g, w, h) => { const o = arch(-0.95, 0.02, 0.95, 3.9, 1, 10); g.use(T()).wall(-w / 2, 0, w / 2, h, [o], 0.5); for (let k = 0; k < 9; k++) { const y = 0.1 + k * 0.5; const hx = y > 2.9 ? 0.95 - Math.max(0, (y + 0.2 - 2.95)) * 0.4 : 0.95; g.box(-w / 2 + 0.03, y, 0, -hx - 0.08, y + 0.44, 0.09, 'FLRUD'); g.box(hx + 0.08, y, 0, w / 2 - 0.03, y + 0.44, 0.09, 'FLRUD'); } sash(g, o, -0.45, { c: '#3a2c20', bars: [0.72] }); g.profile([[0, h - 0.3], [0.2, h - 0.12], [0.2, h], [0, h]], -w / 2, w / 2); });
def('n_top', nw, 2.8, (g, w, h) => { const o = rect(-0.55, 0.6, 0.55, 1.9); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.28, T()); surround(g, o, 0.16, 0.06, T(), false); sash(g, o, -0.22, { bars: [] }); g.use(T()).box(-w / 2, 0, 0, -w / 2 + 0.26, h, 0.12, 'FLR'); });

// ------------------------------------------------------------------ naves y almacenes de ladrillo del puerto
def('b_win', 4.0, 4.2, (g, w, h) => { const o = arch(-1.35, 0.9, 1.35, 3.5, 0.3, 8); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.4); surround(g, o, 0.24, 0.05, M('#d9d3c8', { s: 'wall', l: 'brick', r: 0.9 }), false); g.use(T()).box(-1.6, 0.72, 0, 1.6, 0.9, 0.14); sash(g, o, -0.34, { c: '#2c3a36', mull: 5, bars: [0.25, 0.5, 0.75], w: 0.05 }); g.use(W()).box(-w / 2, 0, 0, -w / 2 + 0.45, h, 0.16, 'FLR'); });
def('b_gate', 4.0, 4.8, (g, w, h) => { const o = arch(-1.45, 0.02, 1.45, 3.9, 0.3, 8); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.4); surround(g, o, 0.26, 0.06, T()); g.use(A()).face(o, -0.35); g.box(-0.03, 0.02, -0.35, 0.03, 3.6, -0.28, 'FLR'); for (const x of [-0.75, 0.75]) { g.box(x - 0.55, 0.3, -0.35, x + 0.55, 0.42, -0.29, 'FUD'); g.box(x - 0.55, 2.7, -0.35, x + 0.55, 2.82, -0.29, 'FUD'); g.bar([x - 0.5, 0.42, -0.31], [x + 0.5, 2.7, -0.31], 0.05); } g.use(IR()).bar([0, 4.3, 0], [0, 4.45, 0.7], 0.025); g.use(M('#ffe2a6', { k: 'glow' })).cyl(0, 4.2, 0.7, 0.16, 4.4, 0.05, 8); });

// ------------------------------------------------------------------ pueblo de costa (encalado, contraventanas, hierro)
const vw = 3.4, vh = 3.0;
def('v_win', vw, vh, (g, w, h) => { const o = rect(-0.45, 1.0, 0.45, 2.3); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.28, W()); sash(g, o, -0.24, { bars: [0.5] }); for (const s of [-1, 1]) { g.at(s * 0.47, 0, 0.03, s * -0.12); persiana(g, s > 0 ? 0 : -0.45, s > 0 ? 0.45 : 0, 1.0, 2.3, 0); g.reset(); } g.use(T()).box(-0.58, 0.9, 0, 0.58, 0.99, 0.1); });
def('v_shut', vw, vh, (g, w, h) => { const o = rect(-0.45, 1.0, 0.45, 2.3); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.28, W()); persiana(g, -0.44, -0.01, 1.0, 2.29, -0.14); persiana(g, 0.01, 0.44, 1.0, 2.29, -0.14); g.use(T()).box(-0.58, 0.9, 0, 0.58, 0.99, 0.1); });
def('v_small', vw, vh, (g, w, h) => { const o = rect(-0.3, 1.45, 0.3, 2.15); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.3, W()); sash(g, o, -0.24, { mull: 0, bars: [] }); g.use(IR()); for (let k = 0; k < 4; k++) g.box(-0.2 + k * 0.13, 1.45, -0.04, -0.18 + k * 0.13, 2.15, -0.02, 'FLR'); });
def('v_flow', vw, vh, (g, w, h) => { const o = rect(-0.45, 1.0, 0.45, 2.3); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.28, W()); sash(g, o, -0.24, { bars: [0.5] }); for (const s of [-1, 1]) { g.at(s * 0.47, 0, 0.03, s * -0.3); persiana(g, s > 0 ? 0 : -0.45, s > 0 ? 0.45 : 0, 1.0, 2.3, 0); g.reset(); } g.use(T()).box(-0.6, 0.88, 0, 0.6, 0.97, 0.24); pot(g, -0.3, 0.97, 0.13); pot(g, 0.02, 0.97, 0.13, 1, '#e64980'); pot(g, 0.33, 0.97, 0.13, 1, '#f03e3e'); });
def('v_balc', vw, vh, (g, w, h) => { const o = rect(-0.5, 0.12, 0.5, 2.35); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.28, W()); sash(g, o, -0.24, { bars: [0.3, 0.72] }); for (const s of [-1, 1]) { g.at(s * 0.52, 0, 0.03, s * -0.2); persiana(g, s > 0 ? 0 : -0.5, s > 0 ? 0.5 : 0, 0.14, 2.35, 0); g.reset(); } g.use(W()).box(-1.0, 0, 0, 1.0, 0.12, 0.75); rail(g, -0.96, 0.96, 0.12, 0.7); pot(g, 0.6, 0.12, 0.5, 1.4, '#d6336c'); });
def('v_door', vw, 3.3, (g, w, h) => { const o = arch(-0.55, 0.02, 0.55, 2.5, 0.5, 8); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.3, W()); surround(g, o, 0.13, 0.04, T()); g.use(A()).face(o, -0.22); g.box(-0.015, 0.02, -0.22, 0.015, 2.4, -0.18, 'FLR'); for (const y of [0.25, 1.15]) for (const x of [-0.28, 0.28]) g.box(x - 0.18, y, -0.22, x + 0.18, y + 0.75, -0.19, 'FLRUD'); g.use(M('#d8d2c4', { l: 'pavers', r: 0.9 })).box(-0.8, 0, 0, 0.8, 0.14, 0.4, 'FLRU'); g.use(M('#b86a42', { r: 0.9 })).cyl(1.0, 0, 0.25, 0.14, 0.4, 0.2, 8); g.use(M('#4a7a35', { r: 0.9 })).cyl(1.0, 0.4, 0.25, 0.26, 1.05, 0.1, 6); });
def('v_shop', vw, 3.3, (g, w, h) => { const o = arch(-1.15, 0.02, 1.15, 2.65, 0.45, 8); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.35, W()); g.use(M('#2a2018', { r: 0.9 })).face(o, -0.33); goods(g, -1.0, 1.0, 0.5, -0.32, 7); g.use(A()).box(-1.1, 0.02, -0.3, 1.1, 0.5, -0.12, 'FU'); awning(g, -1.35, 1.35, 2.85, 1.4, 0.6); });

// ------------------------------------------------------------------ Al Noor: piedra clara, celosías y arcos apuntados
def('a_win', 3.2, 3.6, (g, w, h) => { const o = arch(-0.55, 0.7, 0.55, 2.9, 1.2, 10, 1); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.4, W()); surround(g, o, 0.14, 0.05, T(), false); g.use(M('#ffdca0', { k: 'glass' })).face(o, -0.34); g.use(A()); for (let k = -3; k <= 3; k++) g.box(k * 0.15 - 0.018, 0.72, -0.24, k * 0.15 + 0.018, 2.88 - Math.abs(k) * 0.3, -0.2, 'FLR'); for (let k = 0; k < 13; k++) { const y = 0.8 + k * 0.15, hw = y < 1.6 ? 0.53 : 0.53 * Math.max(0.1, 1 - (y - 1.6) / 1.4); g.box(-hw, y, -0.23, hw, y + 0.035, -0.19, 'FUD'); } });
def('a_mash', 3.2, 3.6, (g, w, h) => {                // mirador de celosía de madera
  wallAll(g, w, h); g.use(A()).box(-0.85, 0.55, 0, 0.85, 0.7, 0.72); g.box(-0.9, 2.75, 0, 0.9, 2.92, 0.8); g.use(M('#ffcf87', { k: 'glow' })).box(-0.72, 0.8, 0.1, 0.72, 2.7, 0.5, 'FLR'); g.use(A());
  for (let k = 0; k <= 9; k++) { const x = -0.8 + k * 0.1778; g.box(x - 0.022, 0.7, 0.6, x + 0.022, 2.75, 0.66, 'FLR'); } for (let k = 0; k < 11; k++) g.box(-0.8, 0.82 + k * 0.18, 0.61, 0.8, 0.86 + k * 0.18, 0.65, 'FUD'); for (const s of [-0.8, 0.8]) for (let k = 1; k < 4; k++) g.box(s - 0.02, 0.7, k * 0.16, s + 0.02, 2.75, k * 0.16 + 0.04); for (const x of [-0.7, 0.7]) g.poly([[x - 0.06, 0.05, 0], [x + 0.06, 0.05, 0], [x + 0.06, 0.55, 0.6], [x - 0.06, 0.55, 0.6]]);
});
def('a_arcade', 3.2, 4.8, (g, w, h) => { const o = arch(-1.2, 0.02, 1.2, 4.0, 1.1, 12, 1); g.use(W()).wall(-w / 2, 0, w / 2, h, [o], 0.55, W()); surround(g, o, 0.16, 0.06, T()); g.use(M('#c9ab7c', { l: 'smooth', r: 0.9 })).box(-w / 2, 0, -2.6, w / 2, 4.4, -2.55, 'F'); g.use(M('#ffc777', { k: 'glow' })).box(-0.14, 3.0, -1.2, 0.14, 3.4, -0.95); g.use(M('#3a2616', { r: 0.7 })).box(-0.6, 0.02, -2.55, 0.6, 2.5, -2.5, 'FLRU'); g.use(M('#8d7450', { r: 0.9 })).quad([-w / 2, 0.02, -0.55], [w / 2, 0.02, -0.55], [w / 2, 0.02, -2.6], [-w / 2, 0.02, -2.6], [0, 1, 0]); g.use(T()).profile([[0, h - 0.3], [0.14, h - 0.15], [0.14, h], [0, h]], -w / 2, w / 2); });

// ------------------------------------------------------------------ estilos: qué módulos salen en planta baja (4), en medio (8: 4 columnas x 2 variantes) y arriba (4)
// ------------------------------------------------------------------ galerías: miradores corridos de madera blanca y cristal, la seña de Puerto Alba
const jw = 3.0, jh = 3.4, gz = 0.85;
const galeria = (g, w, h, { open = false, arco = false } = {}) => {
  const P = () => M('#ffffff', { s: 'trim', l: 'smooth', r: 0.5 }), a = 0.82, b = h - 0.42; g.use(P());
  g.quad([-w / 2, 0, gz], [w / 2, 0, gz], [w / 2, a, gz], [-w / 2, a, gz], [0, 0, 1]); g.quad([-w / 2, b, gz], [w / 2, b, gz], [w / 2, h, gz], [-w / 2, h, gz], [0, 0, 1]); for (const s of [-1, 1]) g.quad(...(s < 0 ? [[-w / 2, 0, 0], [-w / 2, 0, gz], [-w / 2, h, gz], [-w / 2, h, 0]] : [[w / 2, 0, gz], [w / 2, 0, 0], [w / 2, h, 0], [w / 2, h, gz]])); g.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 0, gz], [-w / 2, 0, gz], [0, -1, 0]);
  g.profile([[gz, h - 0.34], [gz + 0.07, h - 0.3], [gz + 0.1, h - 0.18], [gz + 0.1, h - 0.1], [gz, h - 0.06]], -w / 2, w / 2); g.profile([[gz, 0.0], [gz + 0.06, 0.03], [gz + 0.06, 0.12], [gz, 0.16]], -w / 2, w / 2); g.box(-w / 2, a - 0.05, gz, w / 2, a + 0.03, gz + 0.09, 'FUD');
  for (let k = 0; k < 4; k++) { const x = -w / 2 + w * (k + 0.5) / 4; g.use(M('#eceae4', { s: 'trim', l: 'smooth', r: 0.6 })).box(x - 0.27, 0.24, gz, x + 0.27, 0.7, gz + 0.03); }
  g.use(GL()).quad([-w / 2, a, gz - 0.05], [w / 2, a, gz - 0.05], [w / 2, b, gz - 0.05], [-w / 2, b, gz - 0.05], [0, 0, 1]); g.use(P());
  for (let k = 0; k <= 4; k++) { const x = -w / 2 + w * k / 4, t = k % 4 === 0 ? 0.075 : k === 2 ? 0.05 : 0.035; g.box(Math.max(-w / 2, x - t), a, gz - 0.05, Math.min(w / 2, x + t), b, gz + (k % 4 === 0 ? 0.07 : 0.03), 'FLR'); }
  for (const y of [0.36, 0.72]) g.box(-w / 2, a + (b - a) * y - 0.022, gz - 0.05, w / 2, a + (b - a) * y + 0.022, gz + 0.015, 'FUD'); for (let k = 0; k < 4; k++) { const x = -w / 2 + w * (k + 0.5) / 4; g.box(x - 0.012, a, gz - 0.05, x + 0.012, b, gz + 0.005, 'FLR'); }
  if (arco) for (let k = 0; k < 4; k++) { const x0 = -w / 2 + w * k / 4, r = w / 8, c = x0 + r; for (let j = 0; j < 4; j++) { const p = j * 0.785, q = p + 0.785; g.quad([c + Math.cos(q) * r, b - r + Math.sin(q) * r, gz + 0.012], [c + Math.cos(p) * r, b - r + Math.sin(p) * r, gz + 0.012], [c + Math.cos(p) * r, b, gz + 0.012], [c + Math.cos(q) * r, b, gz + 0.012], [0, 0, 1]); } }
  if (open) { const y0 = a + 0.05, y1 = a + (b - a) * 0.7; for (const s of [-1, 1]) { g.at(s * w / 8 * 1.0 + w / 8, 0, gz, s * -1.0); g.use(P()).box(s > 0 ? 0 : -0.6, y0, 0, s > 0 ? 0.6 : 0, y0 + 0.07, 0.04).box(s > 0 ? 0 : -0.6, y1 - 0.07, 0, s > 0 ? 0.6 : 0, y1, 0.04); g.box(s > 0 ? 0.53 : -0.6, y0, 0, s > 0 ? 0.6 : -0.53, y1, 0.04); g.reset(); } }
};
def('g_gal', jw, jh, (g, w, h) => galeria(g, w, h));
def('g_arco', jw, jh, (g, w, h) => galeria(g, w, h, { arco: true }));
def('g_open', jw, jh, (g, w, h) => galeria(g, w, h, { open: true }));
def('g_soportal', jw, 4.4, (g, w, h) => {              // soportal de piedra: arco, pilar con zócalo y comercio al fondo
  const o = arch(-1.12, 0.02, 1.12, 3.7, 0.9, 12); g.use(T()).wall(-w / 2, 0, w / 2, h, [o], 0.6, T(), 0.3); surround(g, o, 0.16, 0.36, M('#f2eee4', { s: 'trim', l: 'ashlar', r: 0.75 })); g.use(ST()).box(-w / 2, 0, 0.3, -1.12, 0.6, 0.42).box(1.12, 0, 0.3, w / 2, 0.6, 0.42);
  g.use(M('#3a3026', { r: 0.9 })).quad([-w / 2, 0, -2.4], [w / 2, 0, -2.4], [w / 2, h, -2.4], [-w / 2, h, -2.4], [0, 0, 1]); goods(g, -1.1, 1.0, 0.5, -2.2, 5); g.use(GL()).quad([-1.2, 0.4, -1.95], [1.2, 0.4, -1.95], [1.2, 3, -1.95], [-1.2, 3, -1.95], [0, 0, 1]); g.use(M('#ffe2b0', { k: 'glow' })).lathe(0, -0.9, [[0.02, 3.1], [0.17, 3.2], [0.14, 3.5], [0.02, 3.56]], 6); g.use(IR()).bar([0, 3.56, -0.9], [0, 4.2, -0.9], 0.012);
  g.use(T()).profile([[0.3, h - 0.42], [0.42, h - 0.34], [0.5, h - 0.16], [0.5, h - 0.04], [0.3, h]], -w / 2, w / 2);
});
def('g_atico', jw, 3.0, (g, w, h) => { const o = rect(-0.5, 0.6, 0.5, 2.2); oldFrame(g, o, 0.6, w, h); sash(g, o, -0.2, { bars: [0.5] }); g.use(T()).box(-0.7, 0.46, 0, 0.7, 0.58, 0.12); });

const id = (l) => l.split(/ +/).map((n) => { if (MOD[n] == null) throw new Error('módulo ' + n); return MOD[n]; });
export const STYLES = {
  viejo: { bay: 2.9, fl: 3.3, g: 4.1, rule: id('p_shop p_door p_arch p_cafe  p_balc p_balcopen p_win p_shut p_balc p_balc p_win p_winflow  p_win p_att p_win p_win'), cornice: 1 },
  viejo2: { bay: 2.7, fl: 3.1, g: 3.9, rule: id('p_arch p_shop p_arch p_door  p_win p_winflow p_win p_shut p_balc p_balcopen p_win p_win  p_att p_att p_att p_att'), cornice: 1 },
  bloque: { bay: 3.5, fl: 3.0, g: 3.9, rule: id('m_shop m_shutter m_shop o_lobby  m_loggia m_loggiaaw m_win m_winopen m_loggia m_loggiaclosed m_loggiaaw m_loggia  m_loggia m_loggiaaw m_win m_loggia'), cornice: 0 },
  bloque2: { bay: 3.3, fl: 3.0, g: 3.9, rule: id('m_shop m_shop m_shutter m_shutter  m_win m_winopen m_win m_win m_loggiaclosed m_win m_win m_loggiaaw  m_win m_win m_win m_winopen'), cornice: 0 },
  oficina: { bay: 3.0, fl: 3.8, g: 5.2, rule: id('o_lobby o_lobby o_lobby o_lobby  o_glass o_glassb o_glass o_glass o_glass o_glassb o_glassb o_glass  o_glass o_glass o_glass o_glass'), cornice: 0 },
  aletas: { bay: 2.8, fl: 3.7, g: 5.0, rule: id('o_lobby o_lobby o_lobby o_lobby  o_fin o_fin o_fin o_fin o_fin o_fin o_fin o_fin  o_fin o_fin o_fin o_fin'), cornice: 0 },
  lamas: { bay: 3.2, fl: 3.7, g: 5.0, rule: id('o_lobby m_shop o_lobby m_shop  o_brise o_brise o_brise o_brise o_brise o_brise o_brise o_brise  o_glass o_glass o_glass o_glass'), cornice: 0 },
  torre: { bay: 3.4, fl: 3.4, g: 5.0, rule: id('o_lobby o_lobby o_lobby o_lobby  t_balc t_balc t_balc t_balc t_balc t_balc t_balc t_balc  t_balc t_balc t_balc t_balc'), cornice: 0 },
  hotel: { bay: 3.3, fl: 3.9, g: 4.8, rule: id('n_base n_base n_base n_base  n_arch n_win n_win n_win n_arch n_arch n_win n_win  n_top n_top n_top n_top'), cornice: 2 },
  nave: { bay: 4.0, fl: 4.2, g: 4.8, rule: id('b_gate b_win b_gate b_win  b_win b_win b_win b_win b_win b_win b_win b_win  b_win b_win b_win b_win'), cornice: 1 },
  pueblo: { bay: 3.3, fl: 2.9, g: 3.2, rule: id('v_door v_shop v_win v_door  v_win v_flow v_shut v_win v_balc v_balc v_win v_shut  v_small v_win v_win v_shut'), cornice: 0 },
  medina: { bay: 3.2, fl: 3.5, g: 4.6, rule: id('a_arcade a_arcade a_arcade a_arcade  a_win a_win a_mash a_win a_win a_win a_mash a_mash  a_win a_win a_win a_win'), cornice: 1 },
  galeria: { bay: 3.0, fl: 3.4, g: 4.6, rule: id('g_soportal g_soportal g_soportal g_soportal  g_gal g_gal g_gal g_open g_arco g_arco g_gal g_gal  g_atico g_atico g_atico g_atico'), cornice: 1 },
  ciega: { bay: 3.4, fl: 3.1, g: 3.6, rule: id('blank blank blankpipe blank  blank blank blankac blankac blank blankpipe blank blank  blank blankpipe blank blank'), cornice: 0 },
};
Object.values(STYLES).forEach((s, k) => { s.id = k; if (s.rule.length !== 16) throw new Error('regla ' + k); });
