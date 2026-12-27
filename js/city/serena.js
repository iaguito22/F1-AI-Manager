// Punta Serena: plano del sitio. Lo usan el generador del relieve (tools/nature/designs.mjs, en node) y el juego; sin three.js.
// El mar rodea la pista por el norte, el este y el sur; por el oeste, una lengua de tierra sube hasta los montes.
import { clamp, sstep, lerp, noise2, fbm } from '../nature/noise.js';

export const MAR = 1;                                   // cota del agua
export const PUEBLO = [742, 610], PICO = 80, TEMPLO = [330, 420, 26], FARO = [-925, 848], CABO = [955, 775], CALA = [170, 950], CALA2 = [-1085, 560];
export const FARALLONES = [[-60, 1165, 30, 62], [22, 1212, 38, 88], [-138, 1240, 22, 40], [92, 1290, 16, 22]];   // x, z, radio, altura
export const ISLAS = [[4300, -3300, 1500, 430, 1.5], [6900, -1500, 900, 210, 1.2], [3300, 4300, 700, 160, 1.7]];   // x, z, radio, altura, alargue
const GAL = [2292, 2476];                               // tramo del túnel abierto al mar con arcos (s)
export const GALERIA = GAL;

const NORTE = [[-12000, -3400], [-7000, -2600], [-4200, -1500], [-2900, -760], [-2100, -560], [-1500, -330], [-1180, -210], [-900, -235], [-720, -150], [-560, -118], [-380, -150], [-200, -112], [0, -128], [180, -104], [330, -140], [520, -112], [700, -128], [860, -104], [1010, -120], [1120, -95], [1185, -10], [1190, 70], [1152, 150], [1195, 235], [1300, 258], [1392, 330], [1402, 420], [1345, 472], [1250, 458], [1160, 452], [1090, 436]];
const CABOP = [[985, 664], [1034, 698], [1052, 752], [1026, 806], [966, 842], [905, 860], [850, 868]];
const SUR = [[575, 919], [540, 934], [480, 945], [420, 952], [330, 970], [240, 985], [120, 984], [10, 968], [-60, 962], [-110, 985], [-170, 1012], [-235, 1004], [-290, 960], [-360, 905], [-430, 868], [-520, 852], [-620, 842], [-700, 852], [-770, 874], [-850, 908], [-930, 912], [-986, 872], [-992, 800], [-952, 740], [-932, 660], [-985, 580], [-1090, 540], [-1240, 600], [-1420, 720], [-1700, 830], [-2100, 960], [-2700, 1350], [-3600, 1700], [-5200, 2600], [-8000, 3400], [-12000, 4200]];

// playas: arena donde esto vale 1
export function playa(x, z) {
  const e = (a, b, rx, rz) => Math.exp(-((((x - a) / rx) ** 4) + (((z - b) / rz) ** 4)));
  return Math.max(e(210, 965, 270, 90), e(-1110, 560, 150, 95), 0.9 * e(-1330, 660, 130, 80));
}

export function serena(T) {
  const q0 = T.meta.quay[0], q1 = T.meta.quay[1], P = [0, 0, 0], fino = [], tipo = [];
  const at = (s, d) => { T.pos(T.wrap(s), d, P); return [P[0], P[2]]; };
  // línea de costa cada 3-4 m: curva por los puntos de paso y entrantes con ruido; muelle y galería, exactos
  const suave = (pts, k0, k1) => {
    const out = []; for (let i = k0; i < k1; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)], L = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.ceil(L / (Math.abs(b[0]) > 3000 ? 60 : 3.5));
      for (let j = 0; j < n; j++) { const t = j / n, f = (u) => 0.5 * (2 * b[u] + (c[u] - a[u]) * t + (2 * a[u] - 5 * b[u] + 4 * c[u] - d[u]) * t * t + (3 * b[u] - a[u] - 3 * c[u] + d[u]) * t * t * t); out.push([f(0), f(1)]); }
    } return out;
  };
  const muelle = []; for (let s = q0; s <= q1; s += 5) muelle.push(at(s, T.hwAt(s) + 22));
  const gal = []; for (let s = GAL[0]; s <= GAL[1]; s += 5) gal.push(at(s, T.hwAt(s) + 4.4));
  const meter = (l, t, rug) => { for (let i = 0; i < l.length; i++) {
    let [x, z] = l[i]; const e = rug ? sstep(0, 14, Math.min(i, l.length - 1 - i)) : 0, w = e * (1 - 0.8 * playa(x, z)); 
    if (w) { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], m = Math.hypot(dx, dz) || 1, big = Math.abs(x) > 2600 ? 60 : 1, o = w * (17 * fbm(x / 95 / Math.sqrt(big), z / 95 / Math.sqrt(big), 3, 71) * Math.sqrt(big) + 6 * noise2(x / 21, z / 21, 72) + 2.2 * noise2(x / 7, z / 7, 73)); x += -dz / m * o; z += dx / m * o; }
    fino.push([x, z]); tipo.push(t);
  } };
  meter(suave(NORTE, 0, NORTE.length - 1), 'roca', true);
  meter(muelle, 'muelle', false); meter(suave([muelle[muelle.length - 1], ...CABOP, gal[0]], 0, CABOP.length + 1), 'roca', true); meter(gal, 'galeria', false);
  meter(suave([gal[gal.length - 1], ...SUR], 0, SUR.length), 'roca', true); fino.push(SUR[SUR.length - 1]); tipo.push('roca');
  // distancia con signo (dentro > 0): rejilla de 8 m con valor exacto junto a la orilla
  const n = fino.length, C = 32, cub = new Map(), seg = (i, x, z) => { const a = fino[i], b = fino[(i + 1) % n], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)); return (x - a[0] - ex * t) ** 2 + (z - a[1] - ez * t) ** 2; };
  for (let i = 0; i < n; i++) { const a = fino[i], b = fino[(i + 1) % n]; if (Math.max(Math.abs(a[0]), Math.abs(b[0])) > 3400) continue; const m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 16); for (let j = 0; j <= m; j++) { const k = Math.floor((a[0] + (b[0] - a[0]) * j / m) / C) * 100003 + Math.floor((a[1] + (b[1] - a[1]) * j / m) / C); let l = cub.get(k); if (!l) cub.set(k, l = []); if (l[l.length - 1] !== i) l.push(i); } }
  // (fuera de la rejilla se pregunta 200.000 veces: tramos por franjas de z, y los puntos en grupos de 24 con su caja. Mismo resultado)
  const FZ = 64, z0 = Math.min(...fino.map((p) => p[1])), franja = [], cajas = [];
  for (let i = 0, j = n - 1; i < n; j = i++) { const a = Math.floor((Math.min(fino[i][1], fino[j][1]) - z0) / FZ), b = Math.floor((Math.max(fino[i][1], fino[j][1]) - z0) / FZ); for (let k = a; k <= b; k++) (franja[k] ||= []).push(i); }
  for (let i = 0; i < n; i += 24) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; const m = Math.min(n, i + 24); for (let k = i; k < m; k++) { const [x, z] = fino[k]; a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } cajas.push([a, b, c, d, i, m]); }
  const dentro = (x, z) => { let c = false; for (const i of franja[Math.floor((z - z0) / FZ)] || []) { const a = fino[i], b = fino[i ? i - 1 : n - 1]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const bruto = (x, z, st = 1) => { let m = 1e18; if (st === 1) {
    let c0 = null, m0 = 1e18; const caja = (c) => { const u = Math.max(c[0] - x, 0, x - c[2]), w = Math.max(c[1] - z, 0, z - c[3]); return u * u + w * w; }, mira = (c) => { for (let i = c[4]; i < c[5]; i++) { const a = fino[i], d = (a[0] - x) ** 2 + (a[1] - z) ** 2; if (d < m) m = d; } };
    for (const c of cajas) { const d = caja(c); if (d < m0) { m0 = d; c0 = c; } } mira(c0); for (const c of cajas) if (c !== c0 && caja(c) < m) mira(c); return m; }
    for (let i = 0; i < n; i += st) { const a = fino[i], d = (a[0] - x) ** 2 + (a[1] - z) ** 2; if (d < m) m = d; } return m; };
  const X0 = -2900, Z0 = -2300, G = 8, NX = 840, NZ = 720, D = new Float32Array(NX * NZ), K = 8, nx = NX / K + 2, nz = NZ / K + 2, B = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) B[j * nx + i] = Math.sqrt(bruto(X0 + i * G * K, Z0 + j * G * K, 4));
  const exacto = (x, z, R = 3) => { const cx = Math.floor(x / C), cz = Math.floor(z / C); let m = 1e18; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const l = cub.get((cx + a) * 100003 + cz + b); if (l) for (const i of l) { const d = seg(i, x, z); if (d < m) m = d; } } return Math.sqrt(m); };
  for (let j = 0; j < NZ; j++) {
    const z = Z0 + j * G, cr = []; for (let i = 0, k = n - 1; i < n; k = i++) { const a = fino[i], b = fino[k]; if ((a[1] > z) !== (b[1] > z)) cr.push((b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]); } cr.sort((a, b) => a - b); let c = 0;
    for (let i = 0; i < NX; i++) { const x = X0 + i * G; while (c < cr.length && cr[c] <= x) c++; const u = i / K, w = j / K, a = u | 0, b = w | 0, fu = u - a, fw = w - b, q = b * nx + a; let d = (B[q] * (1 - fu) + B[q + 1] * fu) * (1 - fw) + (B[q + nx] * (1 - fu) + B[q + nx + 1] * fu) * fw; if (d < 90) d = Math.min(200, exacto(x, z, 4)); D[j * NX + i] = c & 1 ? d : -d; }
  }
  const sd = (x, z) => {
    const u = (x - X0) / G, w = (z - Z0) / G; if (u < 0 || w < 0 || u >= NX - 1 || w >= NZ - 1) return Math.sqrt(bruto(x, z)) * (dentro(x, z) ? 1 : -1);
    const i = u | 0, j = w | 0, a = u - i, b = w - j, k = j * NX + i, d = (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + NX] * (1 - a) + D[k + NX + 1] * a) * b;
    if (Math.abs(d) > 13) return d; const e = exacto(x, z, 1); if (Math.abs(d) > 6) return d > 0 ? e : -e;
    const cx = Math.floor(x / C), cz = Math.floor(z / C); let m = 1e18, s = 1; for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const t of cub.get((cx + p) * 100003 + cz + q) || []) { const f = seg(t, x, z); if (f < m) { const A = fino[t], E = fino[(t + 1) % n]; m = f; s = (E[0] - A[0]) * (z - A[1]) - (E[1] - A[1]) * (x - A[0]); } } return (s >= 0 ? 1 : -1) * Math.sqrt(m);
  };
  const enMuelle = (x, z) => x > 890 && x < 1130 && z > 395 && z < 680;
  // fondo del mar a la distancia -s de la orilla
  const fondo = (x, z, s) => { const p = playa(x, z), h = MAR - lerp(4.5 * sstep(0, 9, -s) + 0.055 * -s, 0.034 * -s + 0.0004 * s * s, p) - (x > 930 && x < 1390 && z > 420 && z < 780 ? 3 : 0); return Math.max(MAR - 42, h) + 0.9 * noise2(x / 17, z / 17, 81) * sstep(4, 30, -s); };
  // peñascos en el agua (farallones): altura que añaden
  const farallon = (x, z) => { let h = -1e9; for (const [a, b, R, H] of FARALLONES) { const an = Math.atan2(z - b, x - a), d = Math.hypot(x - a, z - b) / (R * (1 + 0.28 * noise2(Math.cos(an) * 1.7 + a, Math.sin(an) * 1.7, 91))); if (d < 1.9) h = Math.max(h, d < 1 ? MAR + H * Math.pow(1 - Math.pow(d, 3.2), 0.55) * (0.82 + 0.3 * noise2(x / 11, z / 11, 92)) : MAR - (d - 1) * 26); } return h; };
  // aquí la pared la pone la malla de roca (costaMalla.js) y el relieve se queda por debajo
  const ref = []; for (let s = 0; s < T.L; s += 90) { T.pos(s, 0, P); ref.push([P[0], P[2]]); }
  const cinta = (x, z) => { if (playa(x, z) > 0.55 || Math.abs(x) > 3200) return false; for (const [a, b] of ref) if ((a - x) ** 2 + (b - z) ** 2 < 1150 * 1150) return true; return false; };
  // 1 si desde la pista (muestra i) hacia aquí se va hacia la orilla
  const hacia = (x, z, i) => { const e = 34, gx = sd(x + e, z) - sd(x - e, z), gz = sd(x, z + e) - sd(x, z - e), dx = x - T.x[i], dz = z - T.z[i]; return sstep(70, 150, Math.min(Math.hypot(x - FARO[0], z - FARO[1]), Math.hypot(x - CABO[0], z - CABO[1]))) * sstep(0.15, 0.6, -(gx * dx + gz * dz) / ((Math.hypot(gx, gz) || 1) * (Math.hypot(dx, dz) || 1))); };
  return { sd, linea: fino, tipo, fondo, farallon, enMuelle, dentro, cinta, hacia };
}
