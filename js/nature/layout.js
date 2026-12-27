// Plano de cada mapa natural: ríos, viaductos, pueblos, bosques… en coordenadas del mundo (x, z) o de pista (s).
// Lo comparten el generador de terreno (node) y el decorado (navegador).
const byPoint = (pts, v) => { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return v.map((y, i) => [L[i] / L[L.length - 1], y]); };
const AMBRE = [[2420, -760], [2050, -420], [1740, -110], [1400, 110], [1210, 220], [1064, 256], [900, 300], [700, 325], [500, 415], [345, 520], [222, 610], [152, 698], [96, 820], [10, 980], [-100, 1170], [-240, 1400], [-430, 1670], [-700, 2010], [-1010, 2420]];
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
