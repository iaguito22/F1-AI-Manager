// Al Noor: forma del terreno (laguna, lago del hotel, dunas, zoco) y mapa de luz de la noche. Vale en node: lo usa world.js.
import { cityPlane, polySD, sstep, fbm } from './plan.js';

export const AGUA = 1.2;                                   // la laguna y el lago del hotel están a la misma cota: un solo reflejo
export const HOTEL = [330, 392], QASR = [-640, 560], MEDINA = [-800, 610, 360], CAMPAMENTO = [430, 1130], OASIS = [1195, 470];
// orillas de la laguna y tramo del paseo
export const costaS = (x) => -138 + 13 * Math.sin(x * 0.0052) + 7 * Math.sin(x * 0.017 + 1), costaN = (x) => -640 - 34 * Math.sin(x * 0.0037 + 2) - 14 * Math.sin(x * 0.012);
export const PASEO = [-1080, 1260];
const RT = Math.PI * 2;
// duna de media luna: sube despacio a barlovento y cae de golpe a sotavento
const ridge = (a, k) => { const f = a / RT - Math.floor(a / RT); return f < k ? Math.pow(f / k, 1.5) : Math.pow(1 - (f - k) / (1 - k), 1.25); };
export function dune(x, z) {
  const u = 0.83 * x + 0.56 * z, v = -0.56 * x + 0.83 * z;
  const w = u * 0.0135 + 1.9 * Math.sin(v * 0.0043 + 0.6) + 0.8 * Math.sin(v * 0.0105 + u * 0.0017), A = 7 + 15 * (0.5 + 0.5 * Math.sin(v * 0.0067 + u * 0.0021 + 1));
  const w2 = u * 0.047 + 2.2 * Math.sin(v * 0.013 + 2) + 0.7 * Math.sin(v * 0.031);
  return A * ridge(w, 0.72) + 2.6 * ridge(w2, 0.7) * (0.4 + 0.6 * Math.sin(v * 0.009 + u * 0.004) ** 2);
}
export function noorTerrain(T) {
  const E = cityPlane(T, -2300, -1700, 2900, 2500), P = []; for (let s = 0; s < T.L; s += 45) { const p = T.pos(s, 0); P.push([p[0], p[2]]); } const inf = polySD(P);
  // + dentro del agua
  const laguna = (x, z) => Math.min(costaS(x) - z, z - costaN(x), (x + 1650 + 60 * Math.sin(z * 0.01)) * 0.8, (2150 + 80 * Math.sin(z * 0.012) - x) * 0.8);
  const elip = (x, z, cx, cz, a, b) => { const d = Math.hypot((x - cx) / a, (z - cz) / b); return (1 - d) * Math.min(a, b); };
  const lago = (x, z) => { const w = 9 * Math.sin(x * 0.021) + 6 * Math.sin(z * 0.034 + x * 0.01); return Math.min(elip(x, z, HOTEL[0], HOTEL[1], 232, 108) + w * 0.6, -elip(x, z, HOTEL[0], HOTEL[1], 84, 37)); };
  const agua = (x, z) => Math.max(laguna(x, z), lago(x, z));
  const G = (x, z) => {
    const n = T.nearest(x, z, 5), d = n.i >= 0 ? n.d : 400, ag = agua(x, z), r = Math.hypot(x - 270, z - 460);
    const norte = 1 - sstep(-2700, -2200, z) * (1 - sstep(-260, -40, z)) , med = 1 - sstep(MEDINA[2] * 0.72, MEDINA[2] * 1.1, Math.hypot(x - MEDINA[0], (z - MEDINA[1]) * 1.05)), dentro = z > -60 && z < 960 && x > -880 && x < 1420 && inf(x, z) > 0;
    let w = sstep(48, 190, d) * norte * (1 - med) * (dentro ? 0.3 * sstep(150, 60, Math.abs(ag) < 400 ? -Math.min(0, -ag) : 0) : 1); if (dentro) w *= sstep(20, 130, -ag);
    let y = E(x, z) - 0.9 + w * (dune(x, z) + Math.max(0, r - 1100) * 0.035 * (0.5 + fbm(x * 0.0011, z * 0.0011, 3))) + 13 * Math.exp(-((((x - QASR[0]) / 74) ** 2 + ((z - QASR[1]) / 66) ** 2) ** 2));
    if (d < 200) { const e = sstep(24, 120, d - (T.hw[n.i] || 7)); y = (T.y[n.i] - 0.47) * (1 - e) + y * e; }
    const rib = z > -330 && z < -60 ? 34 - 28 * sstep(PASEO[0] - 60, PASEO[0], x) * sstep(PASEO[1] + 60, PASEO[1], x) : z < -330 ? 9 : 34;            // junto al paseo, el muro hace de orilla
    if (z < -60 && x > PASEO[0] - 20 && x < PASEO[1] + 20) y -= 1.4 * sstep(57, 47, z - costaS(x));                // hueco para la losa del paseo
    if (ag > -rib) { const o = ag < 0 ? AGUA + 0.1 + Math.pow(-ag / rib, 0.8) * Math.max(0.4, y - AGUA) : AGUA - Math.min(5, ag * 0.22); y = ag < 0 ? Math.min(y, o) : o; }
    return y;
  };
  return { G, agua, laguna, lago, inf, E, SEA: AGUA };
}

// Mapa de luz: focos de la pista (r), farolas cálidas (g), luz fría o de color (b) y cota del suelo (a). Lo leen todos los materiales de la ciudad.
export class LightMap {
  constructor(box, N = 1024) { this.box = box; this.N = N; this.L = [0, 1, 2].map(() => new Float32Array(N * N)); this.sx = N / (box[2] - box[0]); this.sz = N / (box[3] - box[1]); }
  base(fn) { const { N, box, sx, sz } = this; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.L[0][j * N + i] = fn(box[0] + (i + 0.5) / sx, box[1] + (j + 0.5) / sz); }
  // charco de luz: canal, centro, radio e intensidad (se suma)
  add(ch, x, z, r, k) { const { N, box, sx, sz } = this, L = this.L[ch], cx = (x - box[0]) * sx - 0.5, cz = (z - box[1]) * sz - 0.5, rx = r * sx, rz = r * sz; for (let j = Math.max(0, Math.ceil(cz - rz)); j <= Math.min(N - 1, cz + rz); j++) for (let i = Math.max(0, Math.ceil(cx - rx)); i <= Math.min(N - 1, cx + rx); i++) { const d = ((i - cx) / rx) ** 2 + ((j - cz) / rz) ** 2; if (d < 1) L[j * N + i] += k * (1 - d) * (1 - d); } }
  bytes(G) { const { N, box, sx, sz, L } = this, d = new Uint8Array(N * N * 4), q = 4, M = N / q + 1, H = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) H[j * M + i] = G(box[0] + (i * q + 0.5) / sx, box[1] + (j * q + 0.5) / sz);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, u = i / q, v = j / q, a = u | 0, b = v | 0, f = u - a, g = v - b, m = b * M + a, h = (H[m] * (1 - f) + H[m + 1] * f) * (1 - g) + (H[m + M] * (1 - f) + H[m + M + 1] * f) * g; for (let c = 0; c < 3; c++) d[k * 4 + c] = Math.min(255, 255 * Math.sqrt(L[c][k] / 4)); d[k * 4 + 3] = Math.max(0, Math.min(255, (h + 4) * 4)); } return d; }
}
