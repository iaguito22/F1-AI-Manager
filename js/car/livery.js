// Atlas compartido por los dos pilotos de cada equipo. Cada panel tiene su propia proyección.
// El lado derecho lleva el mismo dibujo reflejado, con las letras impresas en el sentido de lectura.
import * as THREE from 'three';
import { DRIVERS } from '../teams.js';
import { clamp } from './surface.js';

const W = 2048, H = 1024;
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

function number(g, d, n, x, y, w, h) {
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
    case 'aur':
      poly(g, b, 0, 4, 896, 75, 896, 246, 672, 206, 536, 121, 112, 62, 0, 80);
      poly(g, c, 0, 73, 132, 59, 528, 116, 804, 259, 552, 140, 123, 69, 0, 83);
      poly(g, b, 0, 309, 640, 243, 896, 264, 896, 384, 0, 384);
      for (let i = 0; i < 6; i++) line(g, '#ffffff30', 3, 489 + i * 25, 70, 650 + i * 25, 187);
      break;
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
      g.bezierCurveTo(795, 118, 450, 82, 0, 114); g.fill();
      g.beginPath(); g.moveTo(0, 120); g.bezierCurveTo(444, 89, 734, 126, 603, 384);
      g.strokeStyle = c; g.lineWidth = 25; g.stroke();
      break;
    case 'oxf':
      poly(g, b, 0, 0, 896, 0, 896, 315, 467, 78, 0, 109);
      line(g, c, 19, 0, 109, 467, 79, 896, 317);
      line(g, b, 22, 0, 306, 675, 251, 896, 326);
      break;
    case 'stl':
      poly(g, b, 0, 0, 896, 0, 896, 384, 778, 384, 467, 98, 0, 147);
      poly(g, c, 475, 0, 682, 0, 896, 251, 896, 384, 846, 384);
      poly(g, c, 0, 312, 388, 292, 790, 384, 0, 384);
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
      poly(g, b, 0, 0, 896, 0, 896, 137, 518, 45, 237, 135, 0, 93);
      poly(g, b, 0, 317, 529, 253, 470, 328, 896, 156, 896, 384, 0, 384);
      for (let j = 0; j < 8; j++) line(g, '#93f69266', 3, 472 + j * 41, 133, 619 + j * 41, 90);
      break;
    case 'lib':
      poly(g, b, 0, 0, 896, 0, 896, 66, 0, 66);
      poly(g, b, 0, 285, 754, 266, 896, 208, 896, 384, 0, 384);
      for (const y of [81, 93, 262, 274]) line(g, c, y % 2 ? 4 : 7, 0, y, 896, y - (y > 200 ? 18 : 0));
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
  lettering(288, 68, () => {
    const fg = ['stl', 'ble', 'kin', 'oxf', 'nov'].includes(d.id) ? '#111520' : '#f5f7ff';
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
  const center = ['ros', 'lib', 'ste', 'eme'].includes(d.id);
  for (const side of [-1, 1]) {
    g.save(); g.translate(0, 160); g.scale(1, side);
    const y = d.id === 'kin' ? 45 : d.id === 'ble' ? 65 : 84;
    if (center) {
      poly(g, b, 0, 0, 0, 13, 406, 7, 780, 16, 896, 6, 896, 0);
      line(g, c, 4, 0, 20, 406, 13, 855, 21);
      poly(g, d.id === 'lib' ? b : '#151822', 0, 119, 570, 101, 896, 45, 896, 161, 0, 161);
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
  axial(188, () => number(g, d, num, 0, 0, 94, 80));
  axial(301, () => word(g, d.sponsor, ink, 0, 0, 117, 24, 0.1, '#10132750'));
  axial(363, () => word(g, d.partner, ink, 0, 0, 94, 16, 0.07, '#10132750'));
  axial(566, () => {
    g.rotate(Math.PI);
    word(g, d.name, ink, 0, 0, 88, 17, 0.1, '#1013274d');
  });
  axial(762,()=>{
    g.rotate(Math.PI);
    word(g,d.partner,ink,0,0,104,19,.05,'#0b0c1655');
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
  const { a, b, c, ink } = d;
  if (right) { g.translate(896, 0); g.scale(-1, 1); }
  g.fillStyle = a; g.fillRect(0, 0, 896, 256);
  const h = ['lib', 'ste', 'eme'].includes(d.id) ? 96 : d.id === 'ros' ? 118 : 142;
  poly(g, b, 0, 0, 896, 191, 896, 256, 677, 256, 381, h, 0, 55);
  line(g, c, 6, 0, 56, 382, h + 1, 803, 246);
  poly(g, '#090c114a', 0, 203, 852, 180, 896, 256, 0, 256);
  for (let i = 0; i < 6; i++) line(g, '#ffffff1d', 2, 124 + i * 10, 14, 260 + i * 46, 115);
  const textInk = ['lib', 'tan', 'stl'].includes(d.id) ? '#ffffff' : ['ste', 'eme', 'nov', 'kin', 'ble', 'ros'].includes(d.id) ? '#121620' : ink;
  g.save(); g.translate(259, 86); g.rotate(0.18); if (right) g.scale(-1, 1);
  word(g, d.name, textInk, 0, 0, 233, 34, 0.09, '#0f142034');
  g.restore();
  line(g, '#090a1590', 2, 131, 0, 103, 48, 109, 127, 124, 166);
}

const liveryCache = new Map();
export function livery(d) {
  if (liveryCache.has(d.id)) return liveryCache.get(d.id);
  const g = paintCanvas(W, H);
  const drivers = DRIVERS.filter(driver => driver.team === d.id);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  for (const [id, [x, y, w, h]] of Object.entries(panels)) {
    g.save();
    g.translate(x, y);
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.fillStyle = d.a; g.fillRect(0, 0, w, h);
    const num = drivers[+id.endsWith('1')]?.num ?? 1;
    if (id.startsWith('cam')) {
      g.fillStyle = id === 'cam1' ? '#ffde14' : '#262930';
      g.fillRect(0, 0, w, h);
    }
    if (id.startsWith('pod')) pod(g, d, id.endsWith('R'));
    if (id.startsWith('engine')) cover(g, d, id.endsWith('R'));
    if (id.startsWith('nose')) nose(g, d, num);
    if (id.startsWith('tail')) {
      poly(g, d.b, 0, 218, 256, 92, 256, 256, 0, 256);
      number(g, d, num, 128, 132, 162, 124);
    }
    if (id === 'rear') {
      g.fillStyle = d.id === 'ros' || d.id === 'kin' ? d.a : d.b;
      g.fillRect(0, 0, w, h);
      const ink = ['ste','ble','eme','nov','oxf'].includes(d.id) ? '#101421' : '#ffffff';
      word(g, d.name, ink, 448, 63, 668, 76, 0.12);
      for (const x of [34, 844]) line(g, d.c, 10, x, h, x + 22, 0);
    }
    if (id === 'plate') {
      poly(g, d.b, 0, 180, 256, 130, 256, 256, 0, 256);
      line(g, d.c, 9, 0, 186, 256, 136);
      emblem(g, d, 127, 99, 104, d.ink);
    }
    if (id === 'halo') {
      g.fillStyle = '#1b1f26'; g.fillRect(0, 0, w, h);
      word(g, d.partner, '#f4f6fb', 128, 64, 224, 63, 0.06);
    }
    if (id === 'label') {
      g.fillStyle = '#0c1118'; g.fillRect(0, 0, w, h);
      word(g, d.name, '#f8faff', 80, 41, 135, 30, 0.1);
      word(g, 'GP', d.b, 80, 89, 60, 29, 0.14);
    }
    g.restore();
  }
  const map = texture(g, 8);
  map.name = 'Librea ' + d.name;
  liveryCache.set(d.id, map);
  return map;
}
