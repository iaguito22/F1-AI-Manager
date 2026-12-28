// Guante esculpido con un campo de distancias. Las falanges, el metacarpo y el puño se funden en una sola piel
// y la malla se corta por las costuras para que cada panel conserve un borde limpio.
import * as THREE from 'three';
import { clamp, mix, smooth, surface } from './surface.js';
import { panel } from './livery.js';
import { DARK, tube } from './kit.js';

// Mano izquierda (+x) cerrada sobre el puño del volante. +z se aleja del piloto.
const FINGERS = [[0.035, 0.0112], [0.0125, 0.0118], [-0.0105, 0.0114], [-0.032, 0.0102]];
export const WRIST = [0.143, -0.084, -0.122];
const bones = [], thumb = [
  [[0.129, -0.05, -0.083], [0.121, -0.012, -0.04], 0.0175, 0.0142],
  [[0.121, -0.012, -0.04], [0.114, 0.015, -0.0305], 0.0134, 0.0112],
  [[0.114, 0.015, -0.0305], [0.108, 0.038, -0.0275], 0.0114, 0.0092],
];
FINGERS.forEach(([y, r], i) => {
  const reach = [0, 0.004, 0.002, -0.004][i];
  const p = [[0.138, -0.043 - i * 0.008, -0.088], [0.159, y, -0.013 + reach], [0.153, y - 0.001, 0.021 + reach],
    [0.129, y - 0.002, 0.03 + reach], [0.109, y - 0.002, 0.022]];
  bones.push(p.slice(1).map((b, j) => [p[j], b, j ? r * (1.04 - j * 0.05) : 0.0172, r * (1.06 - j * 0.06)]));
});
const web = [[0.123, -0.01, -0.04], [0.154, 0.028, -0.02], 0.0098, 0.0092];
const cuff = [[0.137, -0.058, -0.088], [0.148, -0.097, -0.141], 0.0265, 0.036];
const axis = cuff[1].map((x, i) => x - cuff[0][i]), axisLength = Math.hypot(...axis);

function cone([x, y, z], [a, b, ra, rb]) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - t * bx, py - t * by, pz - t * bz) - mix(ra, rb, t);
}
function blend(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
// Distancia a lo largo del antebrazo. 0 en la muñeca, positiva hacia el codo.
const along = p => axis.reduce((s, a, i) => s + (p[i] - cuff[0][i]) * a, 0) / axisLength;

function field(p) {
  let palm = 1, digits = 1;
  for (const [meta, ...rest] of bones) {
    palm = blend(palm, cone(p, meta), 0.014);
    let f = 1;
    for (const b of rest) f = blend(f, cone(p, b), 0.004);
    digits = blend(digits, f, 0.0022);
  }
  let t = 1;
  for (const b of thumb) t = blend(t, cone(p, b), 0.005);
  let d = blend(palm, digits, 0.007);
  d = blend(d, blend(t, cone(p, web), 0.012), 0.009);
  const l = along(p);
  // Tela recogida en la muñeca y borde abierto del guante.
  const wrinkle = 0.0008 * Math.sin(l * 390 + 2.6 * Math.sin(p[0] * 95 + 1) + 40 * p[1]) * smooth(-0.022, 0.004, l) * (1 - smooth(0.02, 0.034, l));
  d = blend(d, cone(p, cuff), 0.012) + wrinkle;
  d += 0.0005 * Math.sin(p[1] * 310 + p[2] * 190) * smooth(-0.03, -0.07, p[2]);
  return Math.max(d, l - 0.061);
}
function gradient(p, e = 0.0007) {
  const g = [0, 1, 2].map(i => {
    const a = [...p], b = [...p]; a[i] += e; b[i] -= e;
    return field(a) - field(b);
  });
  const m = Math.hypot(...g) || 1;
  return g.map(x => x / m);
}
function settle(p, steps = 3) {
  for (let i = 0; i < steps; i++) {
    const n = gradient(p), d = field(p);
    p = p.map((x, k) => x - n[k] * d);
  }
  return p;
}

// Superficie por celdas: un vértice en cada celda que cruza el cero, apoyado después sobre el campo.
function polygonize(step) {
  const lo = [0.088, -0.142, -0.178], hi = [0.192, 0.058, 0.052];
  const n = lo.map((x, i) => Math.ceil((hi[i] - x) / step) + 1);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const D = new Float32Array(n[0] * n[1] * n[2]), cell = new Int32Array(D.length).fill(-1);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
    D[at(i, j, k)] = field([lo[0] + i * step, lo[1] + j * step, lo[2] + k * step]);
  const P = [], T = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let sum = [0, 0, 0], count = 0;
    const corner = c => [i + (c & 1), j + (c >> 1 & 1), k + (c >> 2)];
    for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) {
      if (c & bit) continue;
      const a = corner(c), b = corner(c | bit), da = D[at(...a)], db = D[at(...b)];
      if (da < 0 === db < 0) continue;
      const t = da / (da - db);
      sum = sum.map((s, q) => s + mix(a[q], b[q], t)); count++;
    }
    if (!count) continue;
    cell[at(i, j, k)] = P.length;
    P.push(settle(sum.map((s, q) => lo[q] + s / count * step), 2));
  }
  const offsets = [[0, 1, 0, 0, 0, 1], [0, 0, 1, 1, 0, 0], [1, 0, 0, 0, 1, 0]];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const inside = D[at(i, j, k)] < 0;
    for (let q = 0; q < 3; q++) {
      const e = [i, j, k]; e[q]++;
      if (inside === D[at(...e)] < 0) continue;
      const [ax, ay, az, bx, by, bz] = offsets[q];
      const a = cell[at(i, j, k)], b = cell[at(i - ax, j - ay, k - az)];
      const c = cell[at(i - ax - bx, j - ay - by, k - az - bz)], d = cell[at(i - bx, j - by, k - bz)];
      if (Math.min(a, b, c, d) < 0) continue;
      if (inside) T.push([a, b, c], [a, c, d]); else T.push([a, c, b], [a, d, c]);
    }
  }
  return { P, T };
}

// Corte exacto por el cero de cada costura.
function cut(P, tris, f) {
  const value = P.map(f), edges = new Map(), inside = [], outside = [];
  const point = (a, b) => {
    const key = a < b ? a + '/' + b : b + '/' + a;
    if (!edges.has(key)) {
      const t = value[a] / (value[a] - value[b]);
      edges.set(key, P.push(P[a].map((x, i) => mix(x, P[b][i], t))) - 1);
    }
    return edges.get(key);
  };
  for (const tri of tris) for (const [sign, out] of [[-1, inside], [1, outside]]) {
    const poly = [];
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3];
      if (value[a] * sign >= 0) poly.push(a);
      if (value[a] * value[b] < 0) poly.push(point(a, b));
    }
    for (let i = 2; i < poly.length; i++) out.push([poly[0], poly[i - 1], poly[i]]);
  }
  return [inside, outside];
}

// Dorso protegido, banda del puño y silicona de las yemas del pulgar.
const back = p => {
  const t = (p[2] + 0.088) / 0.075;
  const outer = 0.86 * (p[0] - mix(0.139, 0.158, t)) + 0.5 * (p[1] - mix(-0.055, 0.002, t));
  return Math.max(Math.abs(t - 0.36) - 0.56, (0.003 - outer) / 0.05, (p[1] - 0.041) / 0.05);
};
const band = p => Math.abs(along(p) - 0.0415) - 0.0115;
const hem = p => 0.0565 - along(p);
const pad = p => Math.hypot((p[0] - 0.108) / 0.0085, (p[1] - 0.03) / 0.0165, (p[2] + 0.04) / 0.012) - 1;

let sculpt;
function glove() {
  if (sculpt) return sculpt;
  const { P, T } = polygonize(0.0039);
  let rest = T;
  const parts = [];
  for (const f of [hem, band, back, pad]) {
    const [a, b] = cut(P, rest, f);
    parts.push(a); rest = b;
  }
  parts.push(rest);
  const N = P.map(p => gradient(p));
  const grip = [[0.13, -0.052, 0], [0.13, 0.045, 0], 0.015, 0.015];
  const shade = P.map((p, i) => {
    let light = 1;
    for (const h of [0.004, 0.012, 0.026]) {
      const q = p.map((x, k) => x + N[i][k] * h);
      light -= 0.36 * clamp(1 - Math.min(field(q), cone(q, grip)) / h);
    }
    return clamp(light, 0.16);
  });
  return sculpt = { P, N, shade, parts };
}

function piece({ P, N, shade }, tris, s) {
  const map = new Map(), pos = [], normal = [], light = [], index = [];
  for (const tri of tris) for (const i of s > 0 ? tri : [tri[0], tri[2], tri[1]]) {
    if (!map.has(i)) {
      map.set(i, map.size);
      pos.push(s * P[i][0], P[i][1], P[i][2]);
      normal.push(s * N[i][0], N[i][1], N[i][2]);
      light.push(shade[i]);
    }
    index.push(map.get(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(map.size * 2), 2));
  g.setIndex(index);
  return [g, light];
}

// Busca la piel desde fuera siguiendo una dirección.
function drape(origin, dir, offset) {
  let p = origin;
  for (let i = 0; i < 40; i++) {
    const d = field(p) - offset;
    if (Math.abs(d) < 0.0001) break;
    p = p.map((x, k) => x + dir[k] * d * 0.8);
  }
  return p;
}

export function gauntlet(b, s, d) {
  const hand = glove(), side = p => [s * p[0], p[1], p[2]];
  const tone = [d.b, d.a, d.b, 0x34373e, 0x191b20];
  hand.parts.forEach((tris, i) => {
    if (!tris.length) return;
    const [geo, light] = piece(hand, tris, s);
    b.add(geo, tone[i], i === 3 ? 'rubber' : 'cloth', false, (x, y, z, k) => light[k]);
  });
  // Costuras sobre los nudillos y ribete del dorso, pegados a la piel.
  const seam = (points, r, color) => b.add(tube(points.map(p => side(settle(p))), r, points.length * 3, 5), color, 'cloth');
  for (const [y] of FINGERS) seam([-0.012, -0.004, 0.006, 0.014].map(z => [0.172, y, z]), 0.0009, d.b);
  seam([[0.121, -0.03, -0.075], [0.112, -0.012, -0.057], [0.107, 0.008, -0.045], [0.103, 0.024, -0.038]], 0.0009, d.b);
  // Parche del equipo en la parte del puño que mira al piloto.
  const dir = [0, -0.72, 0.69];
  b.add(surface(12, 5, (i, j) => {
    const w = (i - 0.5) * 0.047, t = 0.0415 + (j - 0.5) * 0.019;
    const c = cuff[0].map((x, k) => x + axis[k] / axisLength * t - dir[k] * 0.06);
    c[0] += s * w;
    return side(drape(c, dir, 0.0009));
  }, { flip: s < 0, uv: (_, i, j) => panel('label', 1 - i, j) }), 0xffffff, 'cloth', true);
}
