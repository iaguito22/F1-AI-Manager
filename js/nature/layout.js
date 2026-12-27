// Plano de cada mapa natural: ríos, viaductos, pueblos, bosques… en coordenadas del mundo (x, z) o de pista (s).
// Lo comparten el generador de terreno (node) y el decorado (navegador).
export const RIVERS = {
  // del glaciar al lago; cruza la pista en s ≈ 1870 (T4) y s ≈ 4850 (contrarrecta oeste)
  mount: {
    pts: [[1560, 1790], [1530, 1420], [1500, 1130], [1440, 900], [1330, 720], [1215, 640], [1060, 600], [860, 640], [640, 560], [400, 590], [160, 500], [-60, 540], [-260, 430], [-470, 410], [-700, 370], [-900, 180], [-1090, -40], [-1300, -330], [-1500, -640], [-1700, -900]],
    bed: [[0, 88], [0.1, 22], [0.18, -30], [0.27, -46], [0.6, -52], [0.7, -60], [0.8, -115], [0.92, -210], [1, -236]],
    wid: [[0, 16], [0.2, 9], [0.32, 7], [0.5, 9], [0.66, 7], [0.8, 10], [1, 40]],
  },
};
