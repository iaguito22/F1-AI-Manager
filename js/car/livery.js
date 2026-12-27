// Atlas compartido por los dos pilotos de cada equipo. Cada panel tiene su propia proyección.
// El lado derecho lleva el mismo dibujo reflejado, con las letras impresas en el sentido de lectura.
import * as THREE from 'three';
import { DRIVERS } from '../teams.js';
import { clamp, mix } from './surface.js';
import { noseRows, podRows } from './designs.js';
import { paintScheme } from './liveries.js';

// Medidas lógicas del atlas. El lienzo real se pinta a mayor densidad.
const W = 2048, H = 1024, DENSITY = 1.5;
const panels = {
  cam0: [1952, 896, 96, 48], cam1: [1952, 944, 96, 48],
  podL: [0, 0, 896, 384], podR: [0, 384, 896, 384],
  nose0: [896, 0, 896, 320], nose1: [896, 320, 896, 320],
  engineL: [0, 768, 896, 256], engineR: [896, 768, 896, 256],
  rear: [896, 640, 896, 128], tail0: [1792, 0, 256, 256], tail1: [1792, 256, 256, 256],
  plate: [1792, 512, 256, 256], halo: [1792, 768, 256, 128], label: [1792, 896, 160, 128],
};

export function panel(id, u, v) {
  const [x, y, w, h] = panels[id];
  return [(x + 4 + clamp(u) * (w - 8)) / W, 1 - (y + 4 + clamp(v) * (h - 8)) / H];
}

// En las piezas con dorsal y la cámara, la altura de cada panel es también
// el desplazamiento hasta el segundo piloto. Calculado en vértice, antes del filtrado.
export const driverUV = ['nose','tail','cam'].map(key=>{
  const [x,y,w,h] = panels[key+'0'];
  const dy = panels[key+'1'][1]-y;
  return 'if (atlas.x > '+x+'.0 && atlas.x < '+(x+w)+'.0 && atlas.y > '+y+'.0 && atlas.y < '+(y+h)+'.0) uvCar.y -= slot * '+dy+'.0 / '+H+'.0;';
}).join('\n');

export function paintCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { willReadFrequently: true });
}
export function texture(g, anisotropy = 4) {
  const t = new THREE.CanvasTexture(g.canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

function poly(g, c, ...points) {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
  g.fill();
}

function line(g, c, width, ...points) {
  g.strokeStyle = c;
  g.lineWidth = width;
  g.beginPath();
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.stroke();
}

export function word(g, str, color, x, y, w, h, italic = 0, outline = null) {
  g.save();
  g.translate(x, y);
  g.transform(1, 0, -italic, 1, 0, 0);
  g.font = '900 100px "Arial Black", "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const m = g.measureText(str);
  const ascent = m.actualBoundingBoxAscent || 72, descent = m.actualBoundingBoxDescent || 1;
  g.scale(w / Math.max(1, m.width), h / (ascent + descent));
  const baseline = (ascent - descent) / 2;
  if (outline) {
    g.lineJoin = 'round';
    g.strokeStyle = outline;
    g.lineWidth = 9;
    g.strokeText(str, 0, baseline);
  }
  g.fillStyle = color;
  g.fillText(str, 0, baseline);
  g.restore();
}

// Emblemas propios compuestos de trazos y planos. La misma firma aparece en el morro y las derivas.
export function emblem(g, d, x, y, size, ink) {
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  switch (d.badge) {
    case 'flare':
      poly(g, ink, -50, 37, 6, -45, 50, 37, 11, 15, 3, -6, -15, 24);
      poly(g, ink, -16, 42, 0, 24, 29, 42);
      break;
    case 'orbit':
      for (const a of [-0.75, 0.75]) {
        g.beginPath(); g.ellipse(0, 0, 52, 18, a, 0, 2 * Math.PI);
        g.strokeStyle = ink; g.lineWidth = 10; g.stroke();
      }
      break;
    case 'crest':
      poly(g, ink, 0, 48, -49, -10, -26, -40, 0, 10, 26, -40, 49, -10);
      poly(g, ink, 0, -7, -15, -44, 15, -44);
      break;
    case 'wave':
      for (let j = 0; j < 3; j++) {
        const a = j * 23;
        g.beginPath(); g.moveTo(-50, a - 12); g.bezierCurveTo(-20, a + 12, 14, a - 66, 50, a - 37);
        g.strokeStyle = ink; g.lineWidth = 13; g.stroke();
      }
      break;
    case 'star':
      poly(g, ink, 0, -51, 10, -12, 48, -32, 22, 0, 45, 19, 9, 15, -12, 50, -9, 9, -49, 12, -16, -8, -31, -38);
      break;
    case 'pulse':
      line(g, ink, 14, -48, 0, -22, 0, -9, -31, 7, 29, 22, 0, 47, 0);
      break;
    case 'pin':
      poly(g, ink, -48, -41, 0, -20, 48, -41, 0, 44);
      poly(g, d.c, -20, -45, 0, -34, 20, -45, 0, -6);
      break;
    case 'cut':
      poly(g, ink, -52, -6, 51, -38, 17, 40, 14, 6, -31, 15, 11, -10);
      break;
    case 'split':
      poly(g, ink, -46, 36, -21, -41, 33, -41, -21, 36);
      poly(g, ink, -6, 36, 44, -30, 20, 36);
      break;
    case 'rail':
      for (let i = -1; i < 2; i++) line(g, ink, 13, -39, 20 * i + 13, 0, 20 * i - 11, 39, 20 * i + 13);
      break;
    default:
      for (let i = 0; i < 3; i++) {
        const k = i * 27;
        poly(g, ink, -52 + k, 34, -22 + k, -38, -1 + k, -38, -31 + k, 34);
      }
  }
  g.restore();
}

// Reparto del atlas entre las caras. El flanco visible recibe más píxeles que los bajos.
export const NOSE_END = -0.5;
const POD_Z = 2.78, POD_FRONT = 0.95;
const table = (knots, x) => {
  let i = 1;
  while (i < knots.length - 1 && (x - knots[i][0]) * (knots.at(-1)[0] - knots[0][0]) > 0) i++;
  const [a, b] = [knots[i - 1], knots[i]];
  return mix(a[1], b[1], clamp((x - a[0]) / ((b[0] - a[0]) || 1e-6)));
};
const NOSE_V = [[0,0],[0.2,0.17],[0.4,0.24],[0.5,0.275],[0.8,0.48],[1,0.5]];
const POD_V = [[0,0],[2/14,0.135],[5/14,0.3],[9/14,0.8],[11/14,0.92],[1,1]];
export const noseV = u => table(NOSE_V, u);
export const podV = u => table(POD_V, u);

function rowAt(rows, z) {
  let i = 1;
  while (i < rows.length - 1 && z < rows[i][0]) i++;
  const a = rows[i - 1], b = rows[i], t = clamp((z - a[0]) / (b[0] - a[0]));
  return a.map((x, k) => mix(x, b[k] ?? 0, t));
}

// Cada proyección traduce el perfil del coche (z adelante, y arriba, en metros) a píxeles de su panel.
// `heights(z)` devuelve la altura desarrollada para una serie de v: en los techos sigue creciendo hacia el centro.
function projections(d) {
  const nose = noseRows(d), pod = podRows(d), span = d.reach - NOSE_END;
  return {
    nose: {
      w: 896, h: 320, sx: 888 / span, from: d.reach, to: NOSE_END,
      x: z => 4 + 888 * (d.reach - z) / span,
      heights(z) {
        const [, w, y, t] = rowAt(nose, z), h = t - y;
        return [[0.5, y - 0.05], [0.48, y], [noseV(0.7), y + 0.28 * h], [noseV(0.6), y + 0.74 * h],
          [0.275, y + 0.93 * h], [0.24, t - 0.01], [0.17, t + w * 0.1], [0, t + w * 0.9]];
      },
      v: q => q,
    },
    pod: {
      w: 896, h: 384, sx: 888 / POD_Z, from: POD_FRONT, to: POD_FRONT - POD_Z,
      x: z => 4 + 888 * (POD_FRONT - z) / POD_Z,
      heights(z) {
        const [, w, y, t] = rowAt(pod, z), h = t - y;
        return [[1, y - 0.3], [0.8, y + 0.03 * h], [podV(8 / 14), y + 0.25 * h], [podV(0.5), y + 0.56 * h],
          [podV(6 / 14), y + 0.82 * h], [0.3, y + 0.97 * h], [podV(3 / 14), t + w * 0.28], [0, t + w * 0.75]];
      },
      v: q => q,
    },
    engine: {
      w: 896, h: 256, sx: 888 / 2.3, from: 0, to: -2.3,
      x: z => 4 - 888 * z / 2.3,
      heights: () => [[1, 0.22], [0, 1.04]],
      v: q => q,
    },
  };
}

const FACES = {
  sans: ['700', '"Bahnschrift","DIN Alternate","Roboto","Segoe UI",Arial,sans-serif'],
  bold: ['800', '"Segoe UI","Helvetica Neue",Arial,sans-serif'],
  light: ['400', '"Bahnschrift","Segoe UI","Helvetica Neue",Arial,sans-serif'],
  serif: ['700', 'Georgia,"Times New Roman",serif'],
};
// Rotulación sin deformar. Altura de mayúscula, ancho máximo y espaciado en milímetros.
export function print(g, str, { x, y, sx, sy, h, max = 1e4, ink, face = 'sans', track = 0, slant = 0, turn = 0, flip = false, align = 'center' }) {
  g.save();
  g.translate(x, y);
  g.scale((flip ? -1 : 1) * sx / 1000, sy / 1000);
  g.rotate(turn);
  g.transform(1, 0, -slant, 1, 0, 0);
  const [weight, family] = FACES[face], size = h / 0.7;
  g.font = `${weight} ${size}px ${family}`;
  g.letterSpacing = track * size + 'px';
  g.textAlign = align; g.textBaseline = 'alphabetic';
  const width = g.measureText(str).width;
  if (width > max) g.scale(max / width, max / width);
  g.fillStyle = ink;
  g.fillText(str, align === 'center' ? track * size / 2 : 0, h / 2);
  g.restore();
}


// Pinceles en coordenadas del coche. El mismo trazo cruza morro, pontón y tapa motor sin escalones.
function brush(g, proj) {
  const { x, heights, h, from, to } = proj;
  const vAt = (z, y) => 4 + (h - 8) * table(heights(z).map(([v, k]) => [k, v]), y);
  const stations = Array.from({ length: 161 }, (_, i) => mix(from + 0.02, to - 0.02, i / 160));
  const fill = (points, color) => {
    g.fillStyle = color; g.beginPath();
    for (const p of points) g.lineTo(...p);
    g.closePath(); g.fill();
  };
  const slanted = (z0, lean) => {
    // Diagonal en alzado que continúa por encima del hombro.
    const out = [];
    for (let i = 0; i <= 40; i++) {
      const v = i / 40 * 1.02 - 0.01;
      let z = z0;
      for (let k = 0; k < 6; k++) z = mix(z, z0 - lean * table([...heights(clamp(z, to, from))].reverse(), v), 0.7);
      out.push([x(z), 4 + (h - 8) * v]);
    }
    return out;
  };
  const api = {
    base(color) { g.fillStyle = color; g.fillRect(-9, -9, 920, h + 18); },
    below(y, color) { fill([...stations.map(z => [x(z), vAt(z, y(z))]), [x(to) + 9, h + 9], [x(from) - 9, h + 9]], color); },
    above(y, color) { fill([...stations.map(z => [x(z), vAt(z, y(z))]), [x(to) + 9, -9], [x(from) - 9, -9]], color); },
    ribbon(lo, hi, color) { fill([...stations.map(z => [x(z), vAt(z, hi(z))]), ...stations.map(z => [x(z), vAt(z, lo(z))]).reverse()], color); },
    pin(y, width, color) { api.ribbon(z => y(z) - width / 2, z => y(z) + width / 2, color); },
    aft(z0, lean, color) { const e = slanted(z0, lean); fill([...e, [999, h + 9], [999, -9]], color); },
    fore(z0, lean, color) { const e = slanted(z0, lean); fill([...e, [-9, h + 9], [-9, -9]], color); },
    slash(z0, z1, lean, color) { fill([...slanted(z0, lean), ...slanted(z1, lean).reverse()], color); },
    // Transición por lamas: cada una más ancha que la anterior hasta cerrar el color.
    slats(z0, z1, lean, n, color) {
      const step = (z0 - z1) / n;
      for (let i = 0; i < n; i++) { const a = z0 - i * step; api.slash(a, a - step * (i + 1) / (n + 1), lean, color); }
      api.aft(z1, lean, color);
    },
  };
  return api;
}

const isDark = c => { const n = new THREE.Color(c); return n.r * 0.3 + n.g * 0.59 + n.b * 0.11 < 0.19; };
const DARK_INK = '#101318', LIGHT_INK = '#f3f4f5';
const inkOn = c => isDark(c) ? LIGHT_INK : DARK_INK;

function mark(g, d, x, y, sx, sy, size, ink, turn = 0, flip = false) {
  g.save(); g.translate(x, y); g.scale((flip ? -1 : 1) * sx / 1000, sy / 1000); g.rotate(turn);
  emblem(g, d, 0, 0, size, ink); g.restore();
}
const number = (g, d, n, o) => print(g, String(n), { face: 'sans', slant: d.slant, ink: d.number, ...o });

function podPrint(g, d, P, right) {
  const rows = podRows(d);
  const place = (z, n) => {
    const [, , y, t] = rowAt(rows, z), k = 0.94 * (t - y);
    return { x: P.x(z), y: 4 + 376 * mix(0.8, 0.3, n), sx: P.sx, sy: 376 * 0.5 / k, flip: right };
  };
  const c = d.podInk;
  print(g, d.sponsor, { ...place(0.04, 0.6), h: d.type.h ?? 105, max: 760, ink: c, ...d.type });
  if (d.tailInk !== null) print(g, d.small[0], { ...place(-0.66, 0.58), h: 34, max: 250, ink: d.tailInk ?? c, face: 'light', track: 0.08 });
  // Techo del pontón, legible desde la cámara de a bordo.
  print(g, d.small[1], { x: P.x(0.18), y: 4 + 376 * 0.264, sx: P.sx, sy: right ? -330 : 330, turn: -Math.PI / 2, h: 37, max: 158, ink: c, track: 0.04 });
  // Línea técnica del panel desmontable y sus cierres.
  line(g, '#00000059', 1.1, P.x(0.6), 20, P.x(0.585), 150, P.x(0.53), 300);
  for (let i = 0; i < 6; i++) { g.fillStyle = '#00000059'; g.beginPath(); g.arc(P.x(0.615), 26 + i * 40, 1.3, 0, 7); g.fill(); }
}

// El color se apoya en el borde del monocasco. La anchura se expresa en
// píxeles de la media cubierta y deja libre el centro para la rotulación.
function shoulder(g, d) {
  const edge = (color, front, waist, rear, seam) => {
    g.beginPath();
    g.moveTo(0, front);
    g.bezierCurveTo(235, front, 370, waist, 525, waist);
    g.bezierCurveTo(630, waist, 690, rear, 896, rear);
    if (seam) {
      g.strokeStyle = seam; g.lineWidth = 3; g.stroke();
    }
    g.lineTo(896, 96); g.lineTo(0, 96); g.closePath();
    g.fillStyle = color; g.fill();
  };
  switch (d.id) {
    case 'aur':
      edge('#1d324b', 60, 53, 42, d.c);
      poly(g, d.b, 315, 61, 511, 57, 693, 51, 553, 65, 404, 67); break;
    case 'oxf': edge('#264664', 84, 42, 66); break;
    case 'stl': edge('#282c30', 88, 70, 54); break;
    case 'lib': edge(d.b, 52, 65, 56, d.c); break;
  }
}

// Paneles superiores independientes del flanco. El límite exterior queda
// por encima del rótulo lateral y el interior sigue la entrada de aire.
function podDeck(g, d) {
  const inset = (color, lip, bend, end, seam) => {
    g.beginPath(); g.moveTo(0, lip);
    g.bezierCurveTo(112, lip, end * 0.57, bend, end, 0);
    if (seam) { g.strokeStyle = seam; g.lineWidth = 4; g.stroke(); }
    g.lineTo(0, 0); g.closePath(); g.fillStyle = color; g.fill();
  };
  switch (d.id) {
    case 'aur':
      inset('#1d324b', 78, 54, 405, d.c);
      poly(g, d.b, 0, 0, 0, 34, 112, 27, 205, 0); break;
    case 'oxf':
      poly(g, '#264664', 0, 0, 0, 86, 307, 0);
      poly(g, '#548da9', 0, 0, 0, 32, 215, 0); break;
    case 'stl':
      poly(g, '#282c30', 0, 0, 0, 50, 258, 0);
      poly(g, d.b, 0, 56, 0, 65, 275, 0, 258, 0); break;
    case 'lib': inset(d.b, 74, 38, 374, d.c); break;
  }
}

function nosePrint(g, d, P, num) {
  const rows = noseRows(d);
  const deck = z => ({ x: P.x(z), y: 160, sx: P.sx, sy: 67 / rowAt(rows, z)[1] });
  const front = Math.PI / 2, back = -front, ink = d.noseInk;
  const m = deck(2.72); mark(g, d, m.x, m.y, m.sx, m.sy, 70, ink, front);
  number(g, d, num, { ...deck(2.42), h: 150, max: 185, turn: front, ink });
  print(g, d.small[1], { ...deck(2.13), h: 26, max: 170, turn: front, ink, face: 'light', track: 0.06 });
  print(g, d.sponsor, { ...deck(1.93), max: 215, turn: front, ink, ...d.type, h: 36 });
  print(g, d.name, { ...deck(1.36), h: 34, max: 260, turn: back, ink, track: 0.16 });
  // El soporte central del halo divide el campo visual del piloto.
  const badge = deck(0.89);
  for (const side of [-1, 1]) {
    mark(g, d, badge.x, badge.y + side * badge.sy * 0.116, badge.sx, badge.sy, 65, ink, back);
  }
  for (const s of [-1, 1]) {
    // Flanco del monocasco, bajo el borde del habitáculo.
    const z = 1.22, [, , y, t] = rowAt(rows, z), sy = 312 * 0.13 / (0.46 * (t - y));
    print(g, d.small[2], { x: P.x(z), y: 160 + s * 312 * 0.38, sx: P.sx, sy, turn: s > 0 ? 0 : Math.PI, h: 48, max: 330, ink: d.sideInk ?? ink, face: 'sans', track: 0.04 });
    line(g, '#00000059', 1.1, P.x(1.62), 160 + s * 6, P.x(1.62), 160 + s * 90);
    for (const q of [1.6, 1.64]) for (const k of [16, 32, 48]) {
      g.fillStyle = '#00000066'; g.beginPath(); g.arc(P.x(q), 160 + s * k, 1.2, 0, 7); g.fill();
    }
  }
}

function classicNumber(g, d, n, x, y, w, h) {
  const ink = d.light ? '#101520' : '#f7f8fc';
  const size = String(n).length === 1 ? w * 0.58 : w;
  word(g, String(n), ink, x + 3, y + 3, size, h, 0.15, d.b);
  word(g, String(n), ink, x, y, size, h, 0.15, d.light ? '#f3f5f7' : '#101520');
}

function pod(g, d, right) {
  const { a, b, c, ink } = d;
  const dark = '#111520';
  g.fillStyle = a; g.fillRect(0, 0, 896, 384);
  if (right) { g.translate(896, 0); g.scale(-1, 1); }
  // Las líneas continúan por el hombro y salen hacia la cintura del fondo.
  switch (d.id) {
    case 'ros':
      poly(g, dark, 0, 300, 460, 276, 825, 147, 896, 149, 896, 384, 0, 384);
      line(g, c, 23, 280, 0, 543, 95, 896, 108);
      line(g, b, 6, 330, 0, 544, 82, 896, 95);
      line(g, '#fff0d9', 7, 0, 300, 460, 274, 896, 123);
      break;
    case 'ste':
      poly(g, c, 0, 0, 896, 0, 896, 195, 687, 118, 0, 39);
      poly(g, c, 0, 294, 402, 272, 896, 194, 896, 384, 0, 384);
      line(g, b, 16, 0, 293, 402, 271, 896, 193);
      for (let i = 0; i < 9; i++) line(g, '#38d6bd66', 4, 528 + i * 33, 2, 728 + i * 24, 170);
      break;
    case 'tan':
      poly(g, b, 0, 0, 230, 0, 896, 284, 896, 384, 734, 384, 514, 136, 0, 40);
      poly(g, b, 0, 254, 134, 310, 708, 268, 896, 325, 896, 384, 0, 384);
      poly(g, c, 3, 258, 143, 302, 703, 267, 140, 318);
      break;
    case 'eme':
      g.beginPath(); g.moveTo(0, 36); g.bezierCurveTo(295, 148, 666, 20, 896, 274);
      g.strokeStyle = b; g.lineWidth = 13; g.stroke();
      g.beginPath(); g.moveTo(0, 17); g.bezierCurveTo(290, 129, 664, 1, 896, 246);
      g.strokeStyle = '#ede0a4'; g.lineWidth = 4; g.stroke();
      poly(g, dark, 0, 304, 896, 231, 896, 384, 0, 384);
      line(g, b, 5, 0, 304, 896, 231);
      break;
    case 'ble':
      g.fillStyle = b; g.beginPath(); g.moveTo(0, 0); g.lineTo(896, 0); g.lineTo(896, 384); g.lineTo(635, 384);
      g.bezierCurveTo(795, 105, 450, 68, 0, 85); g.fill();
      g.beginPath(); g.moveTo(0, 91); g.bezierCurveTo(444, 75, 734, 113, 603, 384);
      g.strokeStyle = c; g.lineWidth = 25; g.stroke();
      break;
    case 'nov':
      poly(g, b, 0, 0, 896, 0, 896, 196, 625, 74, 0, 133);
      poly(g, c, 0, 301, 537, 261, 811, 106, 896, 153, 896, 384, 0, 384);
      for (let j = 0; j < 20; j++) {
        const x = 440 + j * 19;
        poly(g, '#eaf2ff88', x, 146, x + 37, 102, x + 53, 96, x + 11, 144);
      }
      break;
    case 'kin':
      poly(g, b, 0, 0, 896, 0, 896, 112, 518, 30, 237, 77, 132, 45, 0, 21);
      poly(g, b, 0, 317, 529, 253, 470, 328, 896, 156, 896, 384, 0, 384);
      for (let j = 0; j < 8; j++) line(g, '#93f69266', 3, 472 + j * 41, 133, 619 + j * 41, 90);
      break;
  }
  // Impresión en los dos sentidos, con el mismo origen físico sobre la jaula de control.
  function lettering(x, y, paint) {
    g.save(); g.translate(x, y); if (right) g.scale(-1, 1); paint(); g.restore();
  }
  lettering(290, 202, () => {
    emblem(g, d, -156, 0, 56, ink);
    word(g, d.sponsor, ink, 28, 0, 286, 49, 0.11);
  });
  lettering(288, d.id === 'kin' ? 45 : 68, () => {
    const fg = ['ble', 'kin', 'nov'].includes(d.id) ? '#111520' : '#f5f7ff';
    word(g, d.partner, fg, 0, 0, 157, 21, 0.05, '#00000040');
  });
  const grad = g.createLinearGradient(0, 218, 0, 364);
  grad.addColorStop(0, '#00000000'); grad.addColorStop(0.55, '#080d1845'); grad.addColorStop(1, '#080b12ba');
  g.fillStyle = grad; g.fillRect(0, 218, 896, 166);
  line(g, '#090e1f87', 1.6, 66, 0, 70, 87, 62, 165, 103, 302);
  for (let i = 0; i < 6; i++) {
    g.fillStyle = '#00000070'; g.beginPath(); g.arc(70 + 7 * Math.max(0, i - 3), 24 + i * 45, 1.7, 0, 7); g.fill();
  }
}

function nose(g, d, num) {
  const { a, b, c, ink } = d;
  g.fillStyle = a; g.fillRect(0, 0, 896, 320);
  const center = ['ros', 'ste', 'eme'].includes(d.id);
  for (const side of [-1, 1]) {
    g.save(); g.translate(0, 160); g.scale(1, side);
    const y = d.id === 'kin' ? 75 : d.id === 'ble' ? 70 : 84;
    if (center) {
      poly(g, b, 0, 0, 0, 13, 406, 7, 780, 16, 896, 6, 896, 0);
      line(g, c, 4, 0, 20, 406, 13, 855, 21);
      poly(g, '#151822', 0, 119, 570, 101, 896, 45, 896, 161, 0, 161);
    } else {
      poly(g, b, 0, y * 0.48, 424, y, 635, y * 0.63, 896, 50, 896, 150, 557, 109, 0, 160);
      line(g, c, 6, 0, y * 0.47, 425, y, 630, y * 0.63, 896, 50);
    }
    line(g, '#12151a99', 1.6, 434, 0, 434, 75, 455, 131, 470, 160);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#0a0c13aa'; g.beginPath(); g.arc(443, 24 + i * 19, 2, 0, 7); g.fill();
    }
    g.restore();
  }
  function axial(x, fn) { g.save(); g.translate(x, 160); g.rotate(Math.PI / 2); fn(); g.restore(); }
  axial(73, () => emblem(g, d, 0, 0, 53, ink));
  axial(188, () => classicNumber(g, d, num, 0, 0, 94, 80));
  axial(301, () => word(g, d.sponsor, ink, 0, 0, 117, 24, 0.1, '#10132750'));
  axial(363, () => word(g, d.partner, ink, 0, 0, 94, 16, 0.07, '#10132750'));
  axial(566, () => {
    g.rotate(Math.PI);
    word(g, d.name, ink, 0, 0, 88, 17, 0.1, '#1013274d');
  });
  axial(762,()=>{
    g.rotate(Math.PI);
    word(g,d.partner,ink,0,0,84,17,.05,'#0b0c1655');
  });
  for(const side of [-1,1]){
    g.save();g.translate(0,160);g.scale(1,side);
    line(g,'#0f111877',1.3,592,42,726,49,783,69,892,74);
    line(g,c,2,606,38,729,45,787,65,892,70);
    for(const x of [607,675,741,824]){
      g.fillStyle='#1a1d23';g.beginPath();g.arc(x,x<740?35:54,1.9,0,7);g.fill();
    }
    g.restore();
  }
  for (const x of [248, 694]) {
    g.strokeStyle = '#090c185e'; g.lineWidth = 2; g.beginPath();
    g.roundRect(x, 125, 29, 70, 7); g.stroke();
  }
}

function cover(g, d, right) {
  const { a, b, c } = d;
  if (right) { g.translate(896, 0); g.scale(-1, 1); }
  g.fillStyle = a; g.fillRect(0, 0, 896, 256);
  const h = ['ste', 'eme'].includes(d.id) ? 96 : d.id === 'ros' ? 118 : 142;
  poly(g, b, 0, 0, 896, 191, 896, 256, 677, 256, 381, h, 0, 55);
  line(g, c, 6, 0, 56, 382, h + 1, 803, 246);
  poly(g, '#090c114a', 0, 203, 852, 180, 896, 256, 0, 256);
  for (let i = 0; i < 6; i++) line(g, '#ffffff1d', 2, 124 + i * 10, 14, 260 + i * 46, 115);
  const textInk = d.id === 'tan' ? '#ffffff' : '#121620';
  g.save(); g.translate(259, 86); g.rotate(0.18); if (right) g.scale(-1, 1);
  word(g, d.name, textInk, 0, 0, 233, 34, 0.09, '#0f142034');
  g.restore();
  line(g, '#090a1590', 2, 131, 0, 103, 48, 109, 127, 124, 166);
}

function classicPanel(g, d, id, num, w, h) {
  if (id.startsWith('pod')) pod(g, d, id.endsWith('R'));
  if (id.startsWith('engine')) cover(g, d, id.endsWith('R'));
  if (id.startsWith('nose')) nose(g, d, num);
  if (id === 'rear') {
    g.fillStyle = d.id === 'ros' || d.id === 'kin' ? d.a : d.b;
    g.fillRect(0, 0, w, h);
    const ink = ['ste','ble','eme','nov'].includes(d.id) ? '#101421' : '#ffffff';
    word(g, d.name, ink, 448, 63, 668, 76, 0.12);
    for (const x of [34, 844]) line(g, d.c, 10, x, h, x + 22, 0);
  }
  if (id === 'plate') {
    poly(g, d.b, 0, 180, 256, 130, 256, 256, 0, 256);
    line(g, d.c, 9, 0, 186, 256, 136);
    emblem(g, d, 127, 99, 104, d.ink);
  }
  if (id === 'halo') {
    g.fillStyle = '#262930'; g.fillRect(0, 0, w, h);
    word(g, d.partner, '#f4f6fb', 128, 64, 224, 63, 0.06);
  }
  if (id === 'label') {
    g.fillStyle = '#0c1118'; g.fillRect(0, 0, w, h);
    word(g, d.name, '#f8faff', 80, 41, 135, 30, 0.1);
    word(g, 'GP', d.b, 80, 89, 60, 29, 0.14);
  }
}

const liveryCache = new Map();
export function livery(d) {
  if (liveryCache.has(d.id)) return liveryCache.get(d.id);
  const g = paintCanvas(W * DENSITY, H * DENSITY);
  g.scale(DENSITY, DENSITY);
  const drivers = DRIVERS.filter(driver => driver.team === d.id), P = projections(d);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  for (const [id, [x, y, w, h]] of Object.entries(panels)) {
    g.save();
    g.translate(x, y);
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.fillStyle = d.a; g.fillRect(0, 0, w, h);
    const num = drivers[+id.endsWith('1')]?.num ?? 1, right = id.endsWith('R');
    if (id.startsWith('cam')) {
      g.fillStyle = id === 'cam1' ? '#ffde14' : '#262930';
      g.fillRect(0, 0, w, h);
    }
    if (d.classic && !id.startsWith('tail')) {
      classicPanel(g, d, id, num, w, h);
      g.restore();
      continue;
    }
    if (right) { g.translate(w, 0); g.scale(-1, 1); }
    if (id.startsWith('pod')) { paintScheme(brush(g, P.pod), d, 'pod'); podDeck(g, d); podPrint(g, d, P.pod, right); }
    if (id.startsWith('engine')) {
      paintScheme(brush(g, P.engine), d, 'engine');
      print(g, d.name, { x: P.engine.x(-0.66), y: 4 + 248 * (1.04 - 0.853) / 0.82, sx: P.engine.sx, sy: 302, flip: right,
        turn: right ? -0.1 : 0.1, h: 76, max: 440, ink: d.coverInk, track: 0.06, slant: d.slant });
      line(g, '#00000059', 1.1, P.engine.x(-0.33), 0, P.engine.x(-0.36), 125);
    }
    if (id.startsWith('nose')) {
      for (const s of [1, -1]) {
        g.save(); g.beginPath(); g.rect(0, s > 0 ? 160 : 0, w, 160); g.clip();
        // Media sección por lado. v = 0 cae en el eje del coche.
        g.translate(0, 160); g.scale(1, s);
        const half = { ...P.nose, h: 320, heights: P.nose.heights };
        g.translate(0, -4);
        paintScheme(brush(g, half), d, 'nose');
        shoulder(g, d);
        g.restore();
      }
      nosePrint(g, d, P.nose, num);
    }
    if (id.startsWith('tail')) {
      g.fillStyle = d.fin; g.fillRect(0, 0, w, h);
      number(g, d, num, { x: 128, y: 122, sx: 248 / 0.38, sy: 248 / 0.17, h: 128, max: 320, ink: d.finInk ?? inkOn(d.fin) });
    }
    if (id === 'rear') {
      g.fillStyle = d.wing; g.fillRect(0, 0, w, h);
      print(g, d.sponsor, { x: 448, y: 62, sx: 888 / 1.03, sy: 120 / 0.239, max: 780, ink: d.wingInk ?? inkOn(d.wing), ...d.type, h: 112 });
    }
    if (id === 'plate') {
      g.fillStyle = d.plate; g.fillRect(0, 0, w, h);
      g.fillStyle = d.b; g.fillRect(0, 226, 256, 9);
      emblem(g, d, 128, 92, 74, d.plateInk ?? inkOn(d.plate));
      print(g, d.small[1], { x: 128, y: 178, sx: 440, sy: 600, h: 26, max: 330, ink: d.plateInk ?? inkOn(d.plate), face: 'light', track: 0.06 });
    }
    if (id === 'halo') {
      g.fillStyle = '#262930'; g.fillRect(0, 0, w, h);
      print(g, d.partner, { x: 128, y: 64, sx: 800, sy: 1500, h: 34, max: 290, ink: LIGHT_INK, track: 0.08 });
    }
    if (id === 'label') {
      g.fillStyle = '#0c1118'; g.fillRect(0, 0, w, h);
      print(g, d.name, { x: 80, y: 46, sx: 1000, sy: 1700, h: 20, max: 140, ink: LIGHT_INK, track: 0.05 });
      g.fillStyle = d.b; g.fillRect(20, 92, 120, 7);
    }
    g.restore();
  }
  const map = texture(g, 8);
  map.name = 'Librea ' + d.name;
  liveryCache.set(d.id, map);
  return map;
}
