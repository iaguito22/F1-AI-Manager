// Circuito: geometría pura (sin three.js) para que la simulación corra también en node.
// Convención: s = metros a lo largo del eje, d = desplazamiento lateral (+ = izquierda del sentido de marcha).

export const HALF_W = 9;          // pista de 18 m: ancha, para adelantar
import { IDEAL_NODES } from './idealNodes.js';
import { NEON } from './tracks/neon.js';
export const CAR_HALF = 1.0;      // medio ancho del coche
export const PIT_D = -24;         // eje del pit lane (a la derecha de la recta)
export const PIT_WALL_D = -13;    // muro que separa pista y pit lane

// Trazado (x, z) en metros. Sentido de marcha: el del array.
const CONTROL = [
  [150, 0], [500, 0], [850, 0],
  [960, 8], [1012, 55], [1002, 112], [950, 142],          // T1 horquilla
  [860, 162], [760, 186],
  [700, 242], [712, 320], [662, 392], [652, 462],         // eses
  [702, 522], [800, 552],
  [1050, 566], [1300, 580],                               // recta de atrás
  [1384, 612], [1404, 664], [1384, 714], [1400, 764],     // chicane
  [1362, 802], [1262, 832],
  [1000, 838], [700, 832], [480, 822],                    // recta norte
  [332, 792], [242, 722],
  [232, 642], [152, 582], [132, 502],                     // chicane lenta
  [42, 442], [-120, 402], [-262, 322], [-342, 202],       // curvones rápidos
  [-352, 90], [-302, 22], [-200, 0],                      // última curva
];

export const CORNER_NAMES = [];

// Circuitos urbano y nocturno: polígono de vértices [x, z, radio]. La pista sale de (0,0) hacia +x (recta de meta),
// redondea cada vértice con su radio y vuelve por la última recta. El lado +z (derecha) es el interior: boxes y paddock.
// Urbano (Puerto Alba): frenada tras la recta del puerto, avenida rápida en curva a lo largo de la bahía, horquilla que rodea
// la Plaza del Faro, eses de subida entre las casas viejas con cresta, horquilla del castillo, bajada con una derecha
// ciega y un curvón final de 130° que devuelve a la recta. Elegido entre tres (tools/ciudad/trazados.json, docs/v2/ciudades.md)
const URBAN = [
  [700, 0, 32], [815, 175, 120], [1030, 215, 300], [1230, 560, 460], [1190, 930, 330], [925, 1262, 38], [868, 1240, 38],
  [930, 985, 60], [742, 872, 75], [600, 955, 75], [455, 870, 85], [235, 968, 170], [-20, 880, 130], [-345, 985, 30],
  [-262, 725, 75], [-478, 618, 150], [-552, 369, 120], [-736, 185, 150], [-660, 0, 150],
];
// altimetría: el agua a nivel del mar hasta la plaza, subida al casco viejo con cresta en la 9, castillo a 48 m y bajada
const URBAN_Y = [[0, 5.5], [600, 5.5], [950, 4.5], [1700, 4.5], [2150, 6], [2330, 7], [2560, 11], [2900, 20], [3040, 23], [3270, 40], [3480, 47], [3570, 44], [3800, 48.5], [3980, 43], [4290, 22], [4560, 12], [4760, 8], [5000, 5.8]];
const DESERT = [
  [980, 0, 70], [1320, 260, 95], [1380, 660, 24], [1260, 740, 24], [1020, 470, 60], [760, 540, 45],
  [620, 820, 85], [180, 930, 160], [-260, 820, 60], [-380, 560, 40], [-160, 410, 32], [-420, 250, 50],
  [-780, 260, 38], [-860, 0, 48],
];

// Montaña al atardecer: curvas enlazadas de radios variados, una horquilla y dos curvones rápidos; nada en L
const MOUNT = [
  [1200, 0, 50], [1330, 250, 220], [1150, 520, 90], [1320, 760, 140], [1100, 1000, 110], [700, 1080, 300], [320, 1240, 35],
  [420, 960, 110], [230, 820, 120], [20, 860, 70], [-120, 780, 90], [-300, 900, 65], [-620, 760, 200], [-420, 300, 70],
  [-700, 20, 90], [-420, -20, 200],
];

// Bosque en otoño, a la manera de Spa: horquilla al final de la recta, «Eau Rouge», Les Combes, Malmedy, la horquilla
// de Rivage y el pliegue de Pouhon (vuelve sobre sí mismo), Fagnes, Stavelot, Blanchimont y chicane final.
// Diseñado como tortuga (tramos y arcos), cerrado con dos tramos libres y escalado ×1,35; la recta de meta, con un curvón
// a fondo antes de la línea y una chicane a la izquierda pasada la salida de boxes (boxes más juntos: pitK).
const FOREST = [[600, 0, 35], [627, -27, 35], [672, -27, 35], [699, 0, 35], [1108, 0, 46], [1060, 269, 122], [1094, 358, 94], [1041, 443, 162], [1021, 722, 61], [888, 732, 61], [830, 1010, 94], [370, 1204, 40], [585, 967, 108], [651, 721, 148], [481, 562, 135], [147, 710, 74], [69, 675, 74], [-197, 741, 94], [-379, 967, 81], [-655, 952, 108], [-903, 1033, 61], [-1000, 813, 216], [-1187, 585, 297], [-996, 281, 47], [-911, 306, 47], [-705, -24, 473]];

// altimetría (s en m, altura en m), como Spa: meta en lo alto, bajada a la compresión de T2 y subida brusca hasta T4,
// Les Combes arriba, bajada por Malmedy y Rivage hasta el fondo del valle (Pouhon, Fagnes, Stavelot) y subida larga
// por Blanchimont de vuelta a la chicane y a meta
const FOREST_Y = [[0, 28], [945, 29], [1174, 25], [1350, 5], [1411, 5], [1580, 22], [1755, 30], [1971, 31], [2228, 25], [2565, 15], [2835, 10], [3308, 0], [3645, -5], [3983, -8], [4252, -8], [4590, 0], [4995, 10], [5400, 19], [5670, 24], [6210, 28]];

// Costa a mediodía (Punta Serena): recta de meta en lo alto del acantilado, bajada al puerto con una horquilla colgada
// sobre el mar, muelle, túnel en curva bajo el pueblo, chicane a la salida, subida por la costa sur con crestas ciegas,
// horquilla del faro, zona revirada por el interior y curva final larga. Diseñado como tortuga (tramos y arcos) y
// cerrado con la recta previa a la última curva.
const COAST = [[1010, 0, 60], [1010, 266.5, 95], [1253.8, 355.3, 24], [1240, 399.1, 24], [1024.3, 341.3, 55], [891.8, 705.2, 300], [749.2, 916.6, 230], [280.3, 867.3, 22], [248, 905, 22], [-11.9, 855.4, 160], [-201.9, 932.2, 75], [-395.3, 770, 130], [-726.8, 770, 26], [-730.2, 721.6, 26], [-545.6, 695.7, 55], [-521.1, 496.2, 70], [-255.2, 482.3, 140], [-89.3, 566.8, 30], [-61, 516.9, 30], [-277.5, 381.6, 120], [-346.5, 275.4, 55], [-633.9, 187.5, 110], [-605.9, 0, 110]];
// altimetría: meta arriba (40 m), cresta ciega antes de la 1, bajada al puerto (4 m), túnel casi llano, subida por la
// costa sur con otra cresta (T9), el faro a 30 m, lo más alto en el interior (46 m) y compresión en la 16
const COAST_Y = [[0, 40], [700, 41], [900, 44], [1031, 38], [1287, 28], [1519, 20], [1762, 8], [1850, 4], [2050, 4], [2450, 6], [2810, 8], [3093, 14], [3212, 22], [3291, 20], [3532, 26], [3897, 30], [4126, 33], [4253, 40], [4412, 46], [4567, 42], [4758, 36], [5006, 30], [5150, 33], [5493, 39]];
// línea de costa (x, z): el mar al norte de la recta, el puerto al este del muelle, la costa sur y el cabo del faro;
// por el oeste sigue la tierra firme. 'quay' = el borde del muelle, paralelo a la pista (meta.quay: s0, s1, metros desde el eje)
const COAST_LAND = [[-9000, -1300], [-2700, -420], [-1700, -250], [-900, -190], [-600, -150], [-200, -185], [200, -160], [600, -190], [950, -150], [1150, -120], [1290, 0], [1380, 170], [1395, 330], [1345, 430], [1220, 428], [1090, 424], 'quay', [990, 700], [1040, 745], [1130, 790], [1230, 860], [1180, 960], [900, 990], [500, 1000], [100, 975], [-250, 1040], [-560, 880], [-760, 860], [-900, 900], [-960, 760], [-890, 560], [-1050, 380], [-1600, 450], [-2700, 800], [-9000, 1700]];

// Cascade Valley: subida por las eses, cresta y bajada hacia el salto de agua al oeste.
const CASCADE = [
  [735, 0, 46], [850, 200, 105], [1090, 245, 180], [1270, 450, 90],
  [1080, 655, 96], [850, 565, 135], [675, 725, 115], [490, 640, 155],
  [260, 730, 80], [430, 940, 120], [280, 1160, 185], [-40, 1280, 440], [-396, 1280, 310],
  [-724, 1065, 58], [-505, 860, 165], [-230, 790, 106],
  [-345, 565, 115], [-530, 525, 100], [-650, 350, 80], [-805, 265, 150], [-645, 0, 105],
];
// Dunas junto al mar por la mañana (Duna Brava), el más corto: frenada fuerte al final de la recta, enlazada cuesta abajo
// y una horquilla en cuenco con dos trazadas; eses ciegas que suben y bajan entre dunas; una zona lenta y ratonera junto a
// las casetas de la playa, y un curvón peraltado a fondo que lanza a la recta. Diseñado como tortuga (tramos y arcos) y
// cerrado con la recta de atrás y la bajada a la playa.
const DUNA = [[581.4, 0, 29], [553.3, 199.8, 62], [1047.9, 462.8, 37], [359, 390.4, 86], [279.1, 609.9, 88], [48.8, 507.3, 80], [-42.6, 758.4, 108], [-345.3, 737.2, 25], [-208.5, 456.7, 23], [-377.5, 486.5, 26], [-364.1, 359.1, 46], [-896.5, 0, 142]];
// altimetría: la recta, a pie de duna; sube al cuenco, tres crestas ciegas en las eses (la más alta, 31 m) y baja hasta la playa
const DUNA_Y = [[0, 6], [470, 6], [600, 9], [760, 7], [970, 13], [1380, 13], [1640, 25], [1890, 18], [2045, 25], [2160, 20], [2310, 31], [2505, 21], [2690, 13], [2930, 8], [3120, 6], [3890, 6]];

export const CIRCUITS = {
  gp: { id: 'gp', name: 'Neural Park', place: 'Circuito permanente · de día', laps: 20 },
  urban: { id: 'urban', name: 'Puerto Alba', place: 'Ciudad entre la bahía y el castillo · de día', urban: true, poly: URBAN, yProf: URBAN_Y,
    narrow: [[2620, 3400, 7.8]],                            // eses del casco viejo: una calle
    runoff: [[1, 8], [3, 6], [10, 8]],                      // las tres frenadas fuertes
    // gradas: [s, largo, lado, filas, techo]
    stands: [[-300, 560, 1, 22, true], [556, 260, 1, 16, true], [2205, 230, 1, 16, true], [3840, 170, 1, 14, true], [4850, 250, 1, 14, false]] },
  night: { id: 'night', name: 'Al Noor', place: 'Desierto · carrera de noche', night: true, poly: DESERT, elev: 0.7 },
  mount: { id: 'mount', name: 'Monte Alto', place: 'Montaña · al atardecer', sunset: true, poly: MOUNT, elev: 2.4 },
  forest: { id: 'forest', name: "Val d'Ambre", place: 'Bosque en otoño · nublado', autumn: true, poly: FOREST, yProf: FOREST_Y, pitK: 0.72, cornerKerbs: true,
    narrow: [[1250, 1640, 6.2], [3480, 4040, 6.5]],    // estrecha en Eau Rouge-Les Combes y en Stavelot
    // donde más se salían y golpeaban (medido): más escapatoria (de grava: con asfalto llegaban más rápido al muro)
    runoff: [[4, 10], [6, 9], [8, 10], [13, 8], [16, 8], [17, 9], [18, 9], [20, 10], [22, 14]] },
  neon: NEON,                                               // js/tracks/neon.js
  coast: { id: 'coast', name: 'Punta Serena', place: 'Costa · a mediodía', coast: true, poly: COAST, yProf: COAST_Y, land: COAST_LAND, pitK: 0.8, cornerKerbs: true,
    tunnel: [2040, 2460],                                   // túnel bajo el pueblo (s)
    quay: [1795, 2040, 22],                                 // muelle: borde del agua a 22 m del borde de la pista
    narrow: [[1830, 2520, 7.6]],                            // muelle y túnel: más estrecho, como una calle
    // muros pegados (metros desde el borde: izquierda, derecha): muelle, túnel y su salida
    walls: [[1790, 2040, 3.2, 2.6], [2040, 2460, 1.3, 1.3], [2460, 2580, 2.6, 3]],
    // la 1 (frenada desde lo más rápido, cuesta abajo) es donde más se salían: más escapatoria, de grava (medido en 2
    // fines de semana: golpes contra el muro en la 1, 11 -> 3-4; con asfalto llegaban más rápido al muro)
    runoff: [[1, 14, 1], [6, 18, 1], [10, 8], [11, 6]] },
  cascade: { id: 'cascade', name: 'Cascade Valley', place: 'Japón · Sol entre los cedros', poly: CASCADE.map(p => p.map(v => v * 0.96565)), footbridge: 1080, pitK: 0.8, cornerKerbs: true,
    yProf: [[0, 29], [600, 29], [910, 18], [1200, 32], [1520, 54], [1870, 68], [2130, 62], [2530, 86], [2730, 92],
      [2910, 86], [3970, 8], [4180, 10], [4460, 27], [4750, 47], [5000, 52], [5260, 37], [5500, 29]],
    narrow: [[1520, 2400, 7.3], [2920, 3790, 7.2], [4580, 5100, 7.6]],
    runoff: [[1, 21, 1], [4, 12], [5, 10], [9, 14], [11, 8], [12, 24, 1], [14, 14], [17, 7], [19, 10]],
    stands: [[-310, 570, 1, 24, true], [470, 195, 1, 17, true], [1250, 145, 1, 12, false], [4230, 110, -1, 12, true]] },
  duna: { id: 'duna', name: 'Duna Brava', place: 'Dunas junto al mar · por la mañana', duna: true, poly: DUNA, yProf: DUNA_Y, pitK: 0.62, cornerKerbs: true, lapK: 1.4,
    narrow: [[640, 1000, 8], [1330, 2560, 7.2], [2560, 3270, 7.6]],
    // La 3: 18° por dentro y 15° por fuera. Al revés (más peralte arriba) por fuera se ganaba un segundo y dentro no iba
    // nadie; así las dos trazadas tardan lo mismo. La última, 14°: con eso va a fondo (tools/peralte.mjs)
    // En la horquilla se gira sobre el eje. En la rápida se conserva la cota
    // de la trazada interior hasta la recta, incluso al deshacer el peralte.
    banks: [[3, 18, 15, 175, 175], [12, 14, 14, 155, 190, 6.7]],
    runoff: [[1, 14, 1], [3, 6, 1], [8, 8, 1], [10, 7, 1], [11, 6]],
    // viento del mar: dirección (x, z), lo que llega a cualquier sitio y los tramos expuestos [s0, s1, cuánto] (sim/viento.js)
    viento: { dir: [0.84, -0.54], base: 0.1, zonas: [[1330, 2560, 1], [2850, 3260, 0.35], [3750, 4100, 0.22]] },
    // gradas: [s, largo, lado, filas, techo]: la recta, el cuenco de la 3 y la última peraltada
    stands: [[-330, 560, 1, 20, true], [1095, 170, 1, 20, false], [3440, 250, 1, 18, false]] },
};

// Vueltas de carrera: las que se eligen valen para un circuito normal; en uno corto son más para que dure parecido
export const lapsAt = (id, n) => Math.round(n * (CIRCUITS[id]?.lapK || 1));

// Polígono con esquinas redondeadas -> puntos de control densos (arcos cada ~8 m, rectas cada ~60 m)
function filletPath(poly) {
  const V = poly.map(([x, z]) => [x, z]), n = V.length, pts = [];
  const norm = (a) => { const l = Math.hypot(a[0], a[1]); return [a[0] / l, a[1] / l]; };
  const line = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / 60)); for (let q = 0; q < k; q++) pts.push([a[0] + (b[0] - a[0]) * q / k, a[1] + (b[1] - a[1]) * q / k]); };
  let cur = [0, 0];
  const all = [[0, 0], ...V];
  for (let k = 1; k <= n; k++) {
    const A = all[k - 1], P = all[k], B = k < n ? all[k + 1] : [0, 0], R = poly[k - 1][2];
    const u = norm([P[0] - A[0], P[1] - A[1]]), w = norm([B[0] - P[0], B[1] - P[1]]);
    const th = Math.acos(Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1])));
    const t = R * Math.tan(th / 2);
    const p0 = [P[0] - u[0] * t, P[1] - u[1] * t];
    line(cur, p0);
    const turn = Math.sign(u[0] * w[1] - u[1] * w[0]);
    const c = [p0[0] - u[1] * R * turn, p0[1] + u[0] * R * turn];   // centro del arco
    const a0 = Math.atan2(p0[1] - c[1], p0[0] - c[0]), m = Math.max(2, Math.ceil(R * th / 8));
    for (let q = 0; q < m; q++) { const a = a0 + turn * th * q / m; pts.push([c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R]); }
    cur = [P[0] + w[0] * t, P[1] + w[1] * t];
  }
  line(cur, [0, 0]);
  return pts;
}

function catmull(p0, p1, p2, p3, t) {
  // Catmull-Rom centrípeta
  const a = 0.5;
  const d01 = Math.pow(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), a) || 1e-4;
  const d12 = Math.pow(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), a) || 1e-4;
  const d23 = Math.pow(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]), a) || 1e-4;
  const t0 = 0, t1 = d01, t2 = t1 + d12, t3 = t2 + d23;
  const tt = t1 + (t2 - t1) * t;
  const out = [0, 0];
  for (let k = 0; k < 2; k++) {
    const A1 = (t1 - tt) / (t1 - t0) * p0[k] + (tt - t0) / (t1 - t0) * p1[k];
    const A2 = (t2 - tt) / (t2 - t1) * p1[k] + (tt - t1) / (t2 - t1) * p2[k];
    const A3 = (t3 - tt) / (t3 - t2) * p2[k] + (tt - t2) / (t3 - t2) * p3[k];
    const B1 = (t2 - tt) / (t2 - t0) * A1 + (tt - t0) / (t2 - t0) * A2;
    const B2 = (t3 - tt) / (t3 - t1) * A2 + (tt - t1) / (t3 - t1) * A3;
    out[k] = (t2 - tt) / (t2 - t1) * B1 + (tt - t1) / (t2 - t1) * B2;
  }
  return out;
}

function smoothArr(a, r, passes = 1) {
  const n = a.length;
  let src = Float64Array.from(a);
  for (let p = 0; p < passes; p++) {
    const dst = new Float64Array(n);
    let acc = 0;
    for (let j = -r; j <= r; j++) acc += src[(j + n) % n];
    for (let i = 0; i < n; i++) {
      dst[i] = acc / (2 * r + 1);
      acc += src[(i + r + 1) % n] - src[(i - r + n) % n];
    }
    src = dst;
  }
  return src;
}

export function buildTrack(id = 'gp') {
  const meta = CIRCUITS[id] || CIRCUITS.gp;
  const CP = meta.poly ? filletPath(meta.poly) : CONTROL;
  // 1) curva densa
  const dense = [];
  const n = CP.length;
  for (let i = 0; i < n; i++) {
    const p0 = CP[(i - 1 + n) % n], p1 = CP[i], p2 = CP[(i + 1) % n], p3 = CP[(i + 2) % n];
    const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(8, Math.ceil(seg / 0.5));
    for (let k = 0; k < steps; k++) dense.push(catmull(p0, p1, p2, p3, k / steps));
  }
  // 2) remuestreo cada 1 m
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const N = Math.round(total);
  const ds = total / N;
  let x = new Float64Array(N), z = new Float64Array(N);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const target = i * ds;
    while (cum[j + 1] < target) j++;
    const f = (target - cum[j]) / (cum[j + 1] - cum[j]);
    const a = dense[j], b = dense[(j + 1) % dense.length];
    x[i] = a[0] + (b[0] - a[0]) * f;
    z[i] = a[1] + (b[1] - a[1]) * f;
  }
  x = smoothArr(x, 2, 2); z = smoothArr(z, 2, 2);

  // 3) tangentes, normales izquierda y curvatura con signo (+ = gira a la izquierda)
  const tx = new Float64Array(N), tz = new Float64Array(N), lx = new Float64Array(N), lz = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N;
    let dx = x[b] - x[a], dz = z[b] - z[a];
    const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    tx[i] = dx; tz[i] = dz;
    // izquierda con y arriba: left = (fz, 0, -fx)
    lx[i] = dz; lz[i] = -dx;
  }
  let k = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i - 3 + N) % N, b = (i + 3) % N;
    const dtx = (tx[b] - tx[a]) / (6 * ds), dtz = (tz[b] - tz[a]) / (6 * ds);
    k[i] = dtx * lx[i] + dtz * lz[i];
  }
  k = smoothArr(k, 4, 2);

  // 4) altimetría suave (m)
  const y = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const u = (i / N) * Math.PI * 2;
    y[i] = (meta.elev ?? 1) * (3.2 * Math.sin(u + 2.4) + 2.2 * Math.sin(2 * u + 0.3) + 1.1 * Math.sin(5 * u + 1.9)) + 6;
  }
  if (meta.yProf) {   // perfil a mano: puntos (s, y) unidos con coseno y suavizados (s del trazado ya construido)
    const P = meta.yProf, L = N * ds;
    for (let i = 0; i < N; i++) {
      const s = i * ds; let j = P.length - 1; while (j > 0 && P[j][0] > s) j--;
      const a = P[j], b = j + 1 < P.length ? P[j + 1] : [L, P[0][1]];
      const f = (s - a[0]) / Math.max(1, b[0] - a[0]);
      y[i] = a[1] + (b[1] - a[1]) * (1 - Math.cos(Math.PI * f)) / 2;
    }
    y.set(smoothArr(y, 25, 2));
  }
  // tramo elevado (meta.over: [s0, s1]): `yb` es la altura del suelo de debajo, que es de donde sale el terreno y la ciudad
  // (en el resto del circuito, la de la pista)
  const yb = y.slice(), over = new Uint8Array(N);
  if (meta.over) {
    const [a, b] = meta.over.map((s) => Math.round(s / ds));
    for (let i = a; i <= b; i++) { over[i] = 1; yb[i] = y[a] + (y[b] - y[a]) * (i - a) / (b - a); }
  }
  // banking suave en curvas rápidas (radianes, positivo = inclina hacia el interior)
  const bank = new Float64Array(N);
  const bk = meta.urban ? 0.3 : 1; // en la ciudad las calles apenas tienen peralte
  for (let i = 0; i < N; i++) bank[i] = bk * Math.max(-0.05, Math.min(0.05, k[i] * 2.2));
  const bankS = smoothArr(bank, 20, 2);

  // semiancho de la pista en cada punto: HALF_W salvo en los tramos estrechos del circuito (meta.narrow: [s0, s1, semiancho],
  // con 60 m de transición a cada lado)
  const hw = new Float64Array(N).fill(HALF_W);
  for (const [a, b, w] of meta.narrow || []) {
    const L = N * ds, fwd = (p, q) => ((q - p) % L + L) % L, len = fwd(a, b);
    for (let i = 0; i < N; i++) {
      const s = i * ds;
      let f = fwd(a, s) <= len ? 1 : 1 - Math.min(1, Math.min(fwd(b, s), fwd(s, a)) / 60);
      f = f * f * (3 - 2 * f);
      hw[i] = Math.min(hw[i], HALF_W + (w - HALF_W) * f);
    }
  }
  const T = {
    N, L: N * ds, ds, x, z, y, yb, over, tx, tz, lx, lz, k, bank: bankS, hw,
    halfW: HALF_W, id: meta.id, meta,
  };
  T.hwAt = (s) => hw[T.idx(s)];
  T.wrap = (s) => ((s % T.L) + T.L) % T.L;
  T.idx = (s) => { const i = Math.floor(T.wrap(s) / ds); return i >= N ? 0 : i; };
  T.lerp = (arr, s) => {
    const u = T.wrap(s) / ds; const i = Math.floor(u) % N; const f = u - Math.floor(u);
    return arr[i] * (1 - f) + arr[(i + 1) % N] * f;
  };
  // posición mundo de (s,d)
  T.pos = (s, d, out = [0, 0, 0]) => {
    const u = T.wrap(s) / ds; const i = Math.floor(u) % N; const f = u - Math.floor(u); const i2 = (i + 1) % N;
    const cx = x[i] * (1 - f) + x[i2] * f, cz = z[i] * (1 - f) + z[i2] * f;
    const Lx = lx[i] * (1 - f) + lx[i2] * f, Lz = lz[i] * (1 - f) + lz[i2] * f;
    const b = bankS[i] * (1 - f) + bankS[i2] * f;
    out[0] = cx + Lx * d; out[2] = cz + Lz * d;
    if (T.banked) out[1] = y[i] * (1 - f) + y[i2] * f + T.lat(b, T.bank1[i] * (1 - f) + T.bank1[i2] * f, hw[i], d);
    else out[1] = y[i] * (1 - f) + y[i2] * f + (Math.abs(d) <= hw[i] + 0.5 ? -b * d : -b * Math.sign(d) * hw[i]);
    return out;
  };
  // inclinación lateral de lo que se apoye ahí (radianes, positivo = la izquierda más baja), para dibujar
  T.tilt = (s, d) => {
    if (!T.banked) return Math.abs(d) <= T.hwAt(s) + 0.5 ? T.lerp(bankS, s) : 0;
    const u = T.wrap(s) / ds, i = Math.floor(u) % N, f = u - Math.floor(u); return Math.atan(T.slope(i, d) * (1 - f) + T.slope((i + 1) % N, d) * f);
  };
  // diferencia de s hacia delante (b delante de a)
  T.ahead = (a, b) => { let dd = b - a; dd -= Math.floor(dd / T.L) * T.L; return dd; };
  T.rel = (a, b) => { let dd = T.ahead(a, b); if (dd > T.L / 2) dd -= T.L; return dd; };

  detectCorners(T);
  if (meta.banks) buildBanks(T);
  buildZones(T);
  buildPit(T);
  buildDRS(T);
  buildRunoff(T);
  T.ideal = storedIdeal(T) || idealLine(T);
  T.sectors = meta.sectors || [0, Math.round(T.L * 0.34), Math.round(T.L * 0.68)];
  T.speedTraps = Math.round(T.pit.boxes[0].s + 200);
  return T;
}

// Curvas peraltadas de verdad (meta.banks: [curva, grados en el borde de dentro, grados en el de fuera, m de rampa antes, m
// después, pivote hacia el interior en metros]). T.bank es la pendiente lateral en el eje y T.bank1
// lo que cambia por metro hacia fuera (más peralte cuanto más arriba, como un cuenco). Solo existen en los circuitos que las
// piden: T.banked es lo que mira la física para usar las cuentas exactas en vez de las de siempre.
const SHOULDER = 2.5;   // fuera del asfalto la pendiente se apaga en estos metros
function buildBanks(T) {
  const tan = (g) => Math.tan(g * Math.PI / 180), ease = (f) => { f = Math.min(1, Math.max(0, f)); return f * f * f * (f * (6 * f - 15) + 10); };
  T.bank1 = new Float64Array(T.N); T.banked = new Uint8Array(T.N);
  for (const [cn, gIn, gOut, before, after, pivot = 0] of T.meta.banks) {
    const c = T.corners[cn - 1], a = T.wrap(c.sIn - before * 0.8), len = T.ahead(a, c.sOut) + after * 0.8;
    const mid = c.dir * (tan(gIn) + tan(gOut)) / 2, dif = -(tan(gOut) - tan(gIn)) / (2 * HALF_W);
    for (let i = 0; i < T.N; i++) {
      const u = T.ahead(a, i * T.ds); if (u > len) continue;
      const f = Math.min(ease(u / before), ease((len - u) / after));
      T.bank[i] += (mid - T.bank[i]) * f; T.bank1[i] += dif * f; T.banked[i] = 1;
      if (pivot) {
        // Compensar la altura lateral en el pivote, también en el terreno.
        const d = c.dir * pivot;
        T.y[i] += (mid + dif * d * 0.5) * d * f;
        if (!T.over[i]) T.yb[i] = T.y[i];
      }
    }
  }
  // altura respecto al eje con esa pendiente
  T.lat = (b, b1, w, d) => {
    const E = w + 0.5, a = Math.abs(d); if (a <= E) return -(b + b1 * d * 0.5) * d;
    const e = d < 0 ? -E : E, u = Math.min(a - E, SHOULDER);
    return -(b + b1 * e * 0.5) * e - Math.sign(d) * (b + b1 * e) * (u - u * u / (2 * SHOULDER));
  };
  // pendiente lateral (tangente) en la muestra i a d metros del eje
  T.slope = (i, d) => {
    const E = T.hw[i] + 0.5, a = Math.abs(d); if (a <= E) return T.bank[i] + T.bank1[i] * d;
    return a > E + SHOULDER ? 0 : (T.bank[i] + T.bank1[i] * (d < 0 ? -E : E)) * (1 - (a - E) / SHOULDER);
  };
}

function detectCorners(T) {
  const { N, k } = T;
  const TH = 1 / 260;
  const corners = [];
  let i = 0;
  // arrancar en una recta
  let start = 0; while (Math.abs(k[start]) > TH) start++;
  for (let c = 0; c < N; c++) {
    const idx = (start + c) % N;
    if (Math.abs(k[idx]) > TH) {
      let e = c;
      while (e < N && Math.abs(k[(start + e) % N]) > TH) e++;
      let apex = idx, best = 0, area = 0;
      for (let q = c; q < e; q++) { const ii = (start + q) % N; area += k[ii]; if (Math.abs(k[ii]) > best) { best = Math.abs(k[ii]); apex = ii; } }
      const len = e - c;
      if (Math.abs(area) * T.ds > 0.18 || best > 1 / 60) {
        const prev = corners[corners.length - 1];
        const sIn = idx * T.ds, sOut = ((start + e) % N) * T.ds;
        // fusionar con la anterior si el hueco es mínimo y mismo sentido
        if (prev && T.ahead(prev.sOut, sIn) < 25 && Math.sign(prev.dir) === Math.sign(area)) {
          prev.sOut = sOut; prev.len += len; if (best > prev.kmax) { prev.kmax = best; prev.apex = apex * T.ds; }
          prev.angle += area * T.ds;
        } else {
          corners.push({ sIn, sOut, apex: apex * T.ds, kmax: best, dir: Math.sign(area), len, angle: area * T.ds });
        }
      }
      c = e;
    }
  }
  corners.sort((a, b) => a.sIn - b.sIn);
  corners.forEach((c, n) => { c.id = n; c.name = 'T' + (n + 1); c.radius = 1 / c.kmax; });
  T.corners = corners;
}

// Zonas de aprendizaje: cada curva desde 160 m antes hasta 120 m después
function buildZones(T) {
  const zones = [];
  const cs = T.corners;
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    const prev = cs[(i - 1 + cs.length) % cs.length];
    const next = cs[(i + 1) % cs.length];
    let a = T.wrap(c.sIn - 150);
    const gapPrev = T.ahead(prev.sOut, c.sIn);
    if (gapPrev < 300) a = T.wrap(prev.sOut + gapPrev * 0.5);
    let b = T.wrap(c.sOut + 120);
    const gapNext = T.ahead(c.sOut, next.sIn);
    if (gapNext < 300) b = T.wrap(c.sOut + gapNext * 0.5);
    zones.push({ id: i, a, b, corner: c, len: T.ahead(a, b) });
  }
  T.zones = zones;
  // zona de cada muestra (-1 = recta)
  T.zoneOf = new Int16Array(T.N).fill(-1);
  for (const z of zones) for (let q = 0; q < z.len; q++) T.zoneOf[T.idx(z.a + q)] = z.id;
  // siguiente curva desde cada muestra (para decidir adelantamientos)
  T.nextCorner = new Int16Array(T.N);
  for (let i = 0; i < T.N; i++) {
    const s = i * T.ds; let best = 0, bd = 1e9;
    for (const c of cs) { const dd = T.ahead(s, c.sIn); if (dd < bd) { bd = dd; best = c.id; } }
    T.nextCorner[i] = best;
  }
}

// Trazada ideal optimizada por tiempo de vuelta (tools/ideal.mjs), si corresponde a este trazado
function storedIdeal(T) {
  const st = T.meta.ideal || IDEAL_NODES[T.id];
  if (!st || Math.abs(st.L - T.L) > 0.5) return null;
  const P = st.nodes, n = P.length, step = T.L / n, out = new Float64Array(T.N);
  for (let i = 0; i < T.N; i++) {   // Catmull-Rom uniforme, igual que las trazadas de los pilotos
    const u = (i * T.ds) / step, j = Math.floor(u), t = u - j;
    const p0 = P[(j - 1 + n) % n], p1 = P[j % n], p2 = P[(j + 1) % n], p3 = P[(j + 2) % n], t2 = t * t, t3 = t2 * t;
    out[i] = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    const limL = T.lineLim(i * T.ds, 1, T.meta.kerbLine ? 0 : 0.3), limR = T.lineLim(i * T.ds, -1, T.meta.kerbLine ? 0 : 0.3);
    out[i] = Math.max(-limR, Math.min(limL, out[i]));   // (dentro también donde se estrecha y respetando muros)
  }
  return out;
}

// Trazada de mínima curvatura (si no hay una optimizada guardada) (conocimiento "de libro" que los pilotos refinan practicando)
export function idealLine(T, margin = CAR_HALF + 0.3) {
  const { N, x, z, lx, lz } = T;
  // margin: margen al borde (el borde cambia donde la pista se estrecha)
  const d = new Float64Array(N);
  for (const h of [40, 24, 14, 8, 5]) {
    for (let it = 0; it < 220; it++) {
      for (let i = 0; i < N; i++) {
        const a = (i - h + N) % N, b = (i + h) % N;
        const pax = x[a] + lx[a] * d[a], paz = z[a] + lz[a] * d[a];
        const pbx = x[b] + lx[b] * d[b], pbz = z[b] + lz[b] * d[b];
        const mx = (pax + pbx) / 2, mz = (paz + pbz) / 2;
        const px = x[i] + lx[i] * d[i], pz = z[i] + lz[i] * d[i];
        let nd = d[i] + ((mx - px) * lx[i] + (mz - pz) * lz[i]) * 0.5;
        const lim = T.hw[i] - margin;
        d[i] = Math.max(-lim, Math.min(lim, nd));
      }
    }
  }
  return smoothArr(d, 3, 2);
}

function buildPit(T) {
  // la recta principal es s ∈ [L-~350, ~850]; el pit lane va a la derecha
  const L = T.L, K = T.meta.pitK || 1;          // K < 1: boxes más juntos (deja sitio a una chicane en la recta)
  const pit = {
    entryA: T.wrap(-560 * K), entryB: T.wrap(-380 * K), // rampa de entrada (d: línea -> PIT_D)
    limitA: T.wrap(-330 * K), limitB: 420 * K,          // zona de 80 km/h
    exitA: 470 * K, exitB: 700 * K,                     // rampa de salida
    d: PIT_D, wallD: PIT_WALL_D, speed: 80 / 3.6,
    boxes: [],
  };
  // 11 boxes, uno por equipo, del primero (cerca de la entrada) al último
  for (let i = 0; i < 11; i++) pit.boxes.push({ s: T.wrap((-250 + i * 55) * K), d: PIT_D - 3.5 });
  pit.fastD = PIT_D + 2.5;
  pit.edgeD = -HALF_W + 1.9;                    // centro del carril cuando aún va pegado al borde de la pista
  // desde aquí el coche que entra se pega a la derecha: todo lo que dé la recta (120-250 m), para que no cruce la pista de golpe
  let back = 120;
  while (back < 250 && Math.abs(T.k[T.idx(pit.entryA - back - 10)]) < 0.004) back += 10;
  pit.decide = T.wrap(pit.entryA - back);
  pit.halfW = 3.3;                              // medio ancho del carril (entrada, rápido y salida)
  // eje del carril de boxes: sale del borde derecho, corre paralelo a la recta y vuelve a él
  const sm = (f) => { f = Math.min(1, Math.max(0, f)); return f * f * (3 - 2 * f); };
  pit.laneD = (s) => {
    if (between(T, s, pit.entryA, pit.entryB)) return pit.edgeD + (pit.fastD - pit.edgeD) * sm(T.ahead(pit.entryA, s) / T.ahead(pit.entryA, pit.entryB));
    if (between(T, s, pit.exitA, pit.exitB)) return pit.fastD + (pit.edgeD - pit.fastD) * sm(T.ahead(pit.exitA, s) / T.ahead(pit.exitA, pit.exitB));
    return pit.fastD;
  };
  T.pit = pit;
  // parrilla: P1 en s = -12, cada 8 m, alterna lados
  T.grid = [];
  for (let p = 0; p < 22; p++) T.grid.push({ s: T.wrap(-14 - p * 8.5), d: p % 2 === 0 ? 3.2 : -3.2 });
}

function buildDRS(T) {
  // las dos rectas más largas
  const cs = T.corners; const straights = [];
  for (let i = 0; i < cs.length; i++) {
    const a = cs[i].sOut, b = cs[(i + 1) % cs.length].sIn;
    straights.push({ a, b, len: T.ahead(a, b) });
  }
  straights.sort((p, q) => q.len - p.len);
  T.drs = straights.slice(0, 2).filter((st, n) => n === 0 || st.len > 250).map((st) => ({
    detect: T.wrap(st.a - 90), a: T.wrap(st.a + 60), b: T.wrap(st.b - 60),
  }));
  T.inDRS = new Uint8Array(T.N);
  T.drs.forEach((z, n) => { for (let q = 0; q < T.ahead(z.a, z.b); q++) T.inDRS[T.idx(z.a + q)] = n + 1; });
}

// ¿s está entre a y b yendo hacia delante?
// Escapatorias: anchura hasta la barrera a cada lado y tipo de superficie (0 hierba, 1 grava, 2 asfalto pintado, 3 boxes)
function buildRunoff(T) {
  const STEP = 2, M = Math.floor(T.L / STEP), P = [0, 0, 0];
  const smooth = (a, r, loops) => { let src = Float32Array.from(a); const n = a.length; for (let p = 0; p < loops; p++) { const dst = new Float32Array(n); for (let i = 0; i < n; i++) { let acc = 0; for (let j = -r; j <= r; j++) acc += src[(i + j + n) % n]; dst[i] = acc / (2 * r + 1); } src = dst; } return src; };
  const kAbs = new Float32Array(M), kSgn = new Float32Array(M);
  for (let i = 0; i < M; i++) { const k = T.k[T.idx(i * STEP)]; kAbs[i] = Math.abs(k); kSgn[i] = k; }
  const kS = smooth(kSgn, 25, 2);
  const BL = new Float32Array(M), BR = new Float32Array(M), typeL = new Uint8Array(M), typeR = new Uint8Array(M);
  // tipos: 0 hierba, 1 grava, 2 asfalto pintado, 3 zona de boxes, 4 muro de calle (sin escapatoria)
  for (let i = 0; i < M; i++) {
    const s = i * STEP;
    const k = kS[i];
    const outside = k > 0 ? -1 : 1;              // gira a la izquierda -> fuera = derecha (d<0)
    const big = Math.min(30, Math.abs(k) * 2600);
    let wOut = 9 + big, wIn = 7 + big * 0.25;
    const slow = Math.abs(k) > 1 / 70;
    let tOut = big > 8 ? (slow ? 2 : 1) : 0, tIn = 0;
    if (T.meta.urban) {
      // calles: el muro se acerca y se aleja (avenidas, plazas, bocacalles); por fuera de las curvas lentas y medias,
      // escapatoria asfaltada; en las rectas rápidas, muro cerca
      const street = 0.5 + 0.5 * Math.sin(s / 173 + 1.1) * Math.sin(s / 61 + 0.4);
      const open = 0.35 + 0.65 * Math.max(0, Math.sin(s / 410 + 2.0));
      wOut = 3 + 6 * street * open + (Math.abs(k) > 1 / 220 ? Math.min(20, big * 0.85) : 0);
      wIn = 2.4 + 4 * (1 - street) * open;
      tOut = 2; tIn = 2;
    } else if (T.meta.night) {
      // desierto: escapatorias de asfalto pintado y arena (tipo 0) más allá
      tOut = big > 8 ? 2 : 0;
    }
    const W = T.hwAt(s);
    BL[i] = W + (outside === 1 ? wOut : wIn);
    BR[i] = W + (outside === -1 ? wOut : wIn);
    typeL[i] = outside === 1 ? tOut : tIn; typeR[i] = outside === -1 ? tOut : tIn;
  }
  // escapatorias más grandes por fuera de algunas curvas (meta.runoff: [curva, metros de más, tipo]): desde un poco antes de
  // la entrada hasta ~170 m después de la salida, que es donde se abren los que se pasan (tipo 2: asfalto, no se atascan)
  for (const [cn, extra, ty] of T.meta.runoff || []) {
    const c = T.corners[cn - 1]; if (!c) continue;
    const arr = c.dir > 0 ? BR : BL, types = c.dir > 0 ? typeR : typeL;
    const a = T.wrap(c.sIn - 40), span = T.ahead(a, c.sOut) + 170;
    for (let i = 0; i < M; i++) {
      const u = T.ahead(a, i * STEP); if (u > span) continue;
      const w = Math.min(1, u / 40, (span - u) / 60);
      arr[i] += extra * w; if (ty != null && w > 0.3) types[i] = ty;
    }
  }
  // sitio por dentro de las curvas lentas para comerse el piano sin dar en el muro (meta.inner: metros desde el borde)
  if (T.meta.inner) for (const c of T.corners) if (c.radius < 40) {
    const arr = c.dir > 0 ? BL : BR, a = T.wrap(c.sIn - 30), span = T.ahead(a, c.sOut) + 25;
    for (let i = 0; i < M; i++) if (T.ahead(a, i * STEP) < span) arr[i] = Math.max(arr[i], T.hwAt(i * STEP) + T.meta.inner);
  }
  // muros pegados a la pista (meta.walls: [s0, s1, izquierda, derecha], metros desde el borde), con 30 m de transición;
  // tipo 4 = muro de calle (sin escapatoria ni tecpro)
  for (const [a, b, wl, wr] of T.meta.walls || []) {
    const len = T.ahead(a, b);
    for (let i = 0; i < M; i++) {
      const s = i * STEP, u = T.ahead(T.wrap(a - 30), s); if (u > len + 60) continue;
      const f = Math.min(1, u / 30, (len + 60 - u) / 30), W = T.hwAt(s);
      BL[i] = BL[i] * (1 - f) + Math.min(BL[i], W + wl) * f; BR[i] = BR[i] * (1 - f) + Math.min(BR[i], W + wr) * f;
      if (f > 0.5) { typeL[i] = 4; typeR[i] = 4; }
    }
  }
  const tun = T.meta.tunnel;
  T.inTunnel = (s) => !!tun && between(T, s, tun[0], tun[1]);
  // no invadir otras partes del circuito: limitar por distancia a muestras lejanas
  const cell = 40, grid = new Map();
  const key = (x, z) => Math.floor(x / cell) * 100003 + Math.floor(z / cell);
  for (let i = 0; i < T.N; i += 4) { const k = key(T.x[i], T.z[i]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); }
  const scan = (x, z, maxR, skip) => {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    let best = 1e9, bi = -1;
    for (let r = 0; r <= maxR; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
        const lst = grid.get((cx + a) * 100003 + cz + b); if (!lst) continue;
        for (const i of lst) { if (skip === T.over[i]) continue; const dd = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (dd < best) { best = dd; bi = i; } }
      }
      if (bi >= 0 && Math.sqrt(best) < (r - 1) * cell) break;
    }
    return { i: bi, d: Math.sqrt(best) };
  };
  // con dos niveles: si se da la altura `y`, el tramo de encima solo cuenta para lo que está a su altura (y dentro de su
  // ancho), y el de debajo para lo demás; sin `y`, el más cercano en planta
  const nearest = (x, z, maxR = 6, y) => {
    if (y === undefined || !T.meta.over) return scan(x, z, maxR);
    const up = scan(x, z, Math.min(maxR, 2), 0);
    if (up.i >= 0 && y > T.y[up.i] - 1.5 && up.d < T.hw[up.i] + 7) return up;
    const low = scan(x, z, maxR, 1);
    return low.i >= 0 && (y < T.y[up.i] - 1.5 || low.d < up.d || up.i < 0) ? low : up;
  };
  T.nearest = nearest;
  for (let i = 0; i < M; i++) {
    const s = i * STEP;
    for (const side of [1, -1]) {
      const arr = side === 1 ? BL : BR;
      const W = T.hwAt(s);
      for (let d = Math.min(W + 4, arr[i]); d < arr[i] + 8; d += 3) {
        T.pos(s, side * d, P);
        const n = nearest(P[0], P[2], 2);
        if (n.i >= 0 && Math.abs(T.rel(s, n.i * T.ds)) > 120 && T.over[n.i] === T.over[T.idx(s)] && n.d < T.hw[n.i] + 10 + (d - W) * 0.3) { arr[i] = Math.max(Math.min(arr[i], W + 4), (d - W) * 0.5 + W); break; }
      }
    }
  }
  // boxes: lado derecho de la recta principal
  const pit = T.pit;
  for (let i = 0; i < M; i++) {
    const s = i * STEP;
    if (between(T, s, T.wrap(pit.entryA - 20), T.wrap(pit.exitB + 30))) { BR[i] = 34; typeR[i] = 3; }
  }
  const BLs = smooth(BL, 6, 2), BRs = smooth(BR, 6, 2);
  for (let i = 0; i < M; i++) { if (typeR[i] === 3) BRs[i] = 34; }
  T.runoff = { kS, BL: BLs, BR: BRs, typeL, typeR, STEP, M };
  // (interpolada como se dibuja: antes iba a escalones de STEP y el coche chocaba en el aire o se metía en el muro)
  T.barrier = (s, side) => { const u = T.wrap(s) / STEP, i = Math.floor(u) % M, f = u - Math.floor(u), A = side > 0 ? BLs : BRs; return A[i] * (1 - f) + A[(i + 1) % M] * f; };
  // ¿hay tecpro delante del muro? (escapatorias de grava o asfalto; se dibuja 1 m por delante de la barrera)
  T.soft = (s, side) => { const t = (side > 0 ? typeL : typeR)[Math.floor(T.wrap(s) / STEP) % M]; return t === 1 || t === 2; };
  T.surface = (s, side) => { const i = Math.floor(T.wrap(s) / STEP) % M; return side > 0 ? typeL[i] : typeR[i]; };
  // muro contra el que choca un coche (en la recta de boxes, el muro del pit; en las rampas, la valla del fondo)
  const wA = T.wrap(pit.entryB + 20), wB = T.wrap(pit.exitA - 20);
  T.wall = (s, side) => (side < 0 && between(T, s, wA, wB) ? -PIT_WALL_D - 0.4 : T.barrier(s, side));
  // lo primero que toca el coche: el muro del pit, la cara del tecpro o el muro
  T.wallIn = (s, side) => (side < 0 && between(T, s, wA, wB) ? -PIT_WALL_D - 0.4 : T.barrier(s, side) - (T.soft(s, side) ? 1.0 : 0));
  // pianos (mismo criterio que physics/wheels.js: |kS| > 1/160 y cornerKerbs)
  const kerbMask = new Uint8Array(M);
  const markK = (s0, len, mask) => { const idx = Math.floor(T.wrap(s0) / STEP) % M; for (let j = 0; j * STEP < len; j++) kerbMask[(idx + j) % M] |= mask; };
  for (let j = 0; j < M; j++) if (Math.abs(kS[j]) > 1 / 160) markK(j * STEP - 12, 24 + STEP, 3);
  if (T.meta.cornerKerbs) for (const c of T.corners) {
    markK(c.sIn - 8, T.ahead(c.sIn, c.sOut) + 20, c.dir > 0 ? 1 : 2);
    markK(c.apex - 20, T.ahead(c.apex, c.sOut) + 46, c.dir > 0 ? 2 : 1);
  }
  // tope lateral seguro de trazada y dirección: dentro del asfalto salvo donde el circuito habilita pianos (kerbLine,
  // hasta +0.98 m, legal < +1.05 m), y siempre dejando holgura respecto al muro
  T.lineLim = (s, side, pad = 0.25) => {
    const w = T.hwAt(s), hasK = T.meta.kerbLine && (kerbMask[Math.floor(T.wrap(s) / STEP) % M] & (side > 0 ? 1 : 2)) !== 0;
    const byTrack = hasK ? w + 0.98 : w - CAR_HALF - pad;
    return T.meta.kerbLine ? Math.min(byTrack, T.wallIn(s, side) - 1.25) : byTrack;
  };
}

export function between(T, s, a, b) { return T.ahead(a, s) <= T.ahead(a, b); }
