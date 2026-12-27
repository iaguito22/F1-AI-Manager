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

// Bandas vistas desde arriba. Cada tramo se estrecha en los extremos.
// Coordenadas del atlas en media cubierta, desde el eje hacia el hombro.
function deckPaint(g, d, pod) {
  const band = (color, start, end, a, b, c, width) => {
    const mid = (start + end) / 2;
    g.beginPath();
    g.moveTo(start, a);
    g.quadraticCurveTo(mid, b - width, end, c);
    g.quadraticCurveTo(mid, b + width, start, a);
    g.fillStyle = color;
    g.fill();
  };
  if (pod) {
    switch (d.id) {
      case 'aur':
        band(d.b, -120, 460, 8, 24, 110, 37);
        band(d.c, -120, 460, 8, 72, 110, 6); break;
      case 'ros':
        band('#780813', -80, 410, 4, 8, 94, 40);
        band('#fff5df', -80, 410, 4, 54, 94, 7); break;
      case 'ste':
        band('#17252c', -140, 470, 0, 6, 90, 46);
        band(d.c, -140, 470, 0, 62, 90, 12); break;
      case 'tan':
        poly(g, '#1b1f27', 0, 0, 390, 0, 360, 88, 110, 31, 0, 24);
        line(g, d.c, 4, 0, 24, 110, 31, 360, 88); break;
      case 'eme':
        band(d.c, -55, 500, 15, 5, 96, 12);
        band('#d3e9c9', -55, 500, 15, 28, 96, 3); break;
      case 'ble':
        band(d.b, -150, 490, 0, 26, 108, 42);
        band('#101e45', -150, 490, 0, 80, 108, 10); break;
      case 'oxf':
        for (let i = 0; i < 4; i++) band(d.b, -60 + i * 36, 370 + i * 24, 2, 6 + i * 24, 56 + i * 18, 19 - i * 3);
        break;
      case 'stl':
        poly(g, d.b, 0, 0, 90, 0, 355, 95, 55, 32, 0, 32); break;
      case 'nov':
        band(d.b, -110, 510, 0, 32, 70, 37); break;
      case 'kin':
        for (const [i, w] of [[0, 5], [1, 15], [2, 4]]) band(d.b, -50, 440, 2, 8 + i * 22, 68 + i * 14, w);
        break;
      case 'lib':
        band(d.b, -130, 520, 0, 0, 96, 62);
        band(d.c, -130, 520, 0, 74, 96, 7); break;
    }
    return;
  }
  switch (d.id) {
    case 'aur':
      band(d.b, 140, 798, 77, 50, 88, 32);
      band(d.c, 140, 798, 77, 10, 88, 5); break;
    case 'ros':
      band('#810714', 180, 740, 83, 54, 82, 29);
      band(d.c, 310, 708, 72, 32, 82, 4); break;
    case 'ste':
      band('#233038', 70, 790, 79, 74, 72, 38);
      band(d.c, 70, 790, 79, 26, 72, 8); break;
    case 'tan':
      band('#1b1f27', 195, 750, 86, 60, 75, 38);
      band(d.c, 195, 750, 86, 15, 75, 4); break;
    case 'eme': band(d.c, 98, 775, 80, 34, 86, 6); break;
    case 'ble':
      band('#0a1734', 100, 750, 89, 61, 75, 40);
      band(d.b, 100, 750, 89, 12, 75, 9); break;
    case 'oxf':
      for (let i = 0; i < 3; i++) band(d.b, 120 + i * 84, 748, 86, 10 + i * 32, 85, 7 + i * 5);
      break;
    case 'stl': band(d.b, 250, 660, 96, 6, 88, 17); break;
    case 'nov': band('#14286c', 170, 735, 82, 21, 86, 9); break;
    case 'kin':
      for (const [i, w] of [[0, 3], [1, 8], [2, 3]]) band(d.b, 80, 790, 74, 12 + i * 24, 82, w);
      break;
    case 'lib':
      band(d.b, 0, 820, 88, 62, 86, 38);
      band(d.c, 0, 820, 88, 15, 86, 5); break;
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
  print(g, d.partner, { ...deck(0.86), h: 40, max: 330, turn: back, ink, face: 'sans', track: 0.05 });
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
    if (right) { g.translate(w, 0); g.scale(-1, 1); }
    if (id.startsWith('pod')) { paintScheme(brush(g, P.pod), d, 'pod'); deckPaint(g, d, true); podPrint(g, d, P.pod, right); }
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
        deckPaint(g, d, false);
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
