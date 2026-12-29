// Plano de cada mapa natural: ríos, viaductos, pueblos, bosques… en coordenadas del mundo (x, z) o de pista (s).
// Lo comparten el generador de terreno (node) y el decorado (navegador).
const byPoint = (pts, v) => { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return v.map((y, i) => [L[i] / L[L.length - 1], y]); };
const AMBRE = [[2420, -760], [2050, -420], [1740, -110], [1400, 110], [1210, 220], [1064, 256], [900, 300], [700, 325], [500, 415], [345, 520], [222, 610], [152, 698], [96, 820], [10, 980], [-100, 1170], [-240, 1400], [-430, 1670], [-700, 2010], [-1010, 2420]];
// Centro y transición del cono volcánico a las sierras, en metros.
export const FUJI = [7300, -540, 2550, 3430];
// El eje u apunta corriente abajo. El eje v cruza la garganta.
export const FALL = { x: -535, z: 1290, cos: .8, sin: .6, lip: 112, pool: 3 };
export const streamV = u => 8 * Math.sin(u / 36) * Math.sin(u / 54);
export const streamY = u => FALL.lip + Math.max(0, -u - 20) * .155;
export const RIVERS = {
  // el Ambre: sale de una garganta de pizarra al este, cruza la pista en s ≈ 1350 y s ≈ 3585 y se va por el valle hacia el sur
  forest: { pts: AMBRE, bank: 1.1,
    bed: byPoint(AMBRE, [58, 38, 22, 7, 0, -4, -6, -7.2, -8.6, -10, -11.4, -12.6, -13.4, -14.2, -15, -16, -17.5, -19, -21]),
    wid: byPoint(AMBRE, [6, 7, 8, 9, 10, 9, 11, 12, 12, 11, 12, 10, 13, 14, 14, 15, 16, 17, 18]) },
  // del glaciar al lago; cruza la pista en s ≈ 1870 (T4) y s ≈ 4850 (contrarrecta oeste)
  mount: {
    pts: [[1560, 1790], [1530, 1420], [1500, 1130], [1440, 900], [1330, 720], [1215, 640], [1060, 600], [860, 640], [640, 560], [400, 590], [160, 500], [-60, 540], [-260, 430], [-470, 410], [-700, 370], [-900, 180], [-1090, -40], [-1300, -330], [-1500, -640], [-1700, -900]],
    bed: [[0, 88], [0.1, 22], [0.18, -30], [0.27, -46], [0.6, -52], [0.7, -60], [0.8, -115], [0.92, -210], [1, -236]],
    wid: [[0, 16], [0.2, 9], [0.32, 7], [0.5, 9], [0.66, 7], [0.8, 10], [1, 40]],
  },
};
// Neural Park: el lago del interior (discos [x, z, radio] fundidos), su isla, la meseta del campus y las lomas con nombre
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const PARK = {
  level: -5, lake: [[196, 338, 58], [300, 392, 84], [420, 440, 96], [540, 424, 96], [452, 566, 92], [334, 548, 70], [500, 664, 66]], isle: [408, 492, 25],
  campus: [1190, 348, 235, 150], turbines: [1330, 1420, 560, 105], dishes: [-930, 760, 330, 88], town: [-1050, -620, 260],
  // distancia con signo a la orilla (negativa: agua), con la isla
  shore(x, z) { let s = 0; for (const [a, b, r] of this.lake) s += Math.exp(-(Math.hypot(x - a, z - b) - r) / 16); const d = -16 * Math.log(Math.max(1e-9, s)), i = this.isle, q = i[2] - Math.hypot(x - i[0], z - i[1]); return Math.max(d, q); },
  // 1 en la meseta del campus, 0 fuera
  flat(x, z) { const [a, b, u, v] = this.campus; return S(1.35, 1.0, Math.hypot((x - a) / u, (z - b) / v)); },
};
// parcelas de cultivo: rejilla torcida con hileras desplazadas. Devuelve la distancia a la linde (m). La misma cuenta está en
// el sombreador del terreno (terrainMat.js, FIELD): si cambias una, cambia la otra
export function fieldEdge(x, z) {
  const a = x + 38 * Math.sin(z / 173) + 14 * Math.sin(z / 61 + 1.3), b = z + 34 * Math.sin(x / 191 + 0.7) + 12 * Math.sin(x / 73), f = (v) => v - Math.floor(v), v = (-0.39 * a + 0.92 * b) / 128, u = (0.92 * a + 0.39 * b) / 182 + f(Math.floor(v) * 0.618034), p = f(u), q = f(v);
  return Math.min(Math.min(p, 1 - p) * 182, Math.min(q, 1 - q) * 128);
}
