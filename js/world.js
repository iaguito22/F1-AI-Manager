// Circuito 3D y alrededores: asfalto con goma, pianos, escapatorias, muros con publicidad, vallas,
// pit lane con garajes por equipo, semáforo de salida, gradas con público, pantallas, árboles, colinas.
import * as THREE from 'three';
import * as TX from './textures.js';
import { HALF_W, between } from './track.js';
import { TEAMS } from './teams.js';
import { albaTerrain } from './city/alba.js';
import { noorTerrain } from './city/noor.js';
import { neonTerrain } from './city/neonMap.js';
import { surface, surf, SURF } from './render/materials.js';
import { bakeStatic } from './render/static.js';
import { setFloods, bakeNight } from './render/floods.js';
import { bakeMist } from './render/mist.js';
import { roadMaterial, RoadBatch, paceProfile, spread, ROAD } from './world/road.js';
import { mountainRoad } from './nature/byways.js';
import { buildBarriers } from './world/barriers.js';
import { buildStand, standMaterials, flushStandPool } from './world/stands.js';
import { buildPit } from './world/pit.js';
import { pitLane } from './car/crew.js';
import { buildBlades } from './world/blades.js';
import { buildFurniture, drawScreen } from './world/furniture.js';

const HW = HALF_W;

// ---------------------------------------------------------------- ayudantes de geometría
class Ribbon {
  constructor() { this.pos = []; this.uv = []; this.idx = []; this.n = 0; }
  // columnas: lista de [x,y,z,u,v] con la misma cantidad por estación
  strip(rows) {
    // rows: array de estaciones; cada estación = array de vértices [x,y,z,u,v]
    const cols = rows[0].length;
    const base = this.n;
    for (const r of rows) for (const v of r) { this.pos.push(v[0], v[1], v[2]); this.uv.push(v[3], v[4]); this.n++; }
    for (let i = 0; i < rows.length - 1; i++) for (let c = 0; c < cols - 1; c++) {
      const a = base + i * cols + c, b = a + cols;
      this.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  quad(p0, p1, p2, p3, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const b = this.n;
    for (const [p, t] of [[p0, uv[0]], [p1, uv[1]], [p2, uv[2]], [p3, uv[3]]]) { this.pos.push(...p); this.uv.push(...t); this.n++; }
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx); g.computeVertexNormals();
    return g;
  }
}

function smooth(a, r, loops = 2) {
  const n = a.length; let src = Float32Array.from(a);
  for (let p = 0; p < loops; p++) {
    const dst = new Float32Array(n);
    for (let i = 0; i < n; i++) { let acc = 0; for (let j = -r; j <= r; j++) acc += src[(i + j + n) % n]; dst[i] = acc / (2 * r + 1); }
    src = dst;
  }
  return src;
}

const POW22 = new Float32Array(4097);
for (let i = 0; i <= 4096; i++) POW22[i] = Math.pow(i / 2048, 2.2);
const pow22 = (x) => (x <= 0 ? 0 : x >= 2 ? Math.pow(x, 2.2) : POW22[(x * 2048 + 0.5) | 0]);

function hash(x) { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); }

export function buildWorld(T, scene, renderer, quality = 'high', render = null, nature = null) {
  const world = { update: () => {}, screens: [], lights: [], marshal: [], crews: [], overheads: [] };
  world.T = T; world.scene = scene; world.render = render; world.sunDir = render.sunDir; world.renderer = renderer; world.nature = nature;   // (nature: mapas naturales con terreno y hierba propios, js/nature)
  const meta = T.meta || {}, night = !!meta.night, urban = !!meta.urban, sunset = !!meta.sunset, autumn = !!meta.autumn, coast = !!meta.coast;
  world.neon = !!meta.neon; world.night = night; world.urban = urban; world.sunset = sunset; world.autumn = autumn; world.coast = coast;
  const first = scene.children.length;
  const STEP = 2;
  const M = Math.floor(T.L / STEP);
  const P = [0, 0, 0];
  const pos = (s, d, dy = 0) => { T.pos(s, d, P); return [P[0], P[1] + dy, P[2]]; };

  // ---------- anchura de escapatoria a cada lado
  // escapatorias y barreras: las calcula track.js (la simulación también las usa para los trompos)
  const { kS, BL: BLs, BR: BRs, typeL, typeR } = T.runoff;
  const nearest = T.nearest; world.nearest = nearest;
  world.barrier = T.barrier;

  // ---------- materiales
  // (terreno: el color de verdad va en los vértices; la foto solo pone el detalle)
  const terrainMat = (n) => { const m = surface(n, { macro: 0.18, rough: 1.1, size: SURF[n].size * 2, vertexColors: true }), k = SURF[n].mean, f = night ? 0.8 : 0.5; m.color.setRGB(f / k[0], f / k[1], f / k[2]); m.userData.suelo = true; return m; };
  const mat = {
    asphalt: roadMaterial('track', T.id, render.Q),
    tarmac: surface('asfalto', { color: 0x6a6a6c, rough: 1.5 }),   // asfalto corriente, para lo que no es la pista
    pit: roadMaterial('pit', T.id, render.Q, { offset: 2 }),   // (por encima de la escapatoria que pasa por debajo)
    white: roadMaterial('line', T.id, render.Q, { a: 0xd9d9d4, offset: 3 }),
    kerb: roadMaterial('kerb', T.id, render.Q, { a: T.id === 'cascade' ? 0x008668 : 0xb3201c, b: 0xd6d4cc, offset: 2 }),
    kerbY: roadMaterial('kerb', T.id, render.Q, urban ? { a: 0x1f4fa0, b: 0xd6d4cc, offset: 2 } : { a: 0xd9a800, b: 0x23221f, offset: 2 }),
    verge: roadMaterial('verge', T.id, render.Q, { offset: 1 }),
    paint: roadMaterial('painted', T.id, render.Q, T.id === 'cascade' ? { a: 0x006051, b: 0x8bcf9d } : night ? { a: 0x1c5a86, b: 0xcfa070 } : { a: 0x2a549a, b: 0xa8322e }),
    grass: roadMaterial('grass', T.id, render.Q),
    gravel: roadMaterial('gravel', T.id, render.Q),
    post: new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.7, roughness: 0.4 }),
    terrain: terrainMat(night ? 'arena' : 'hierba'),
    check: new THREE.MeshStandardMaterial({ map: checkTex(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3 }),
  };
  // ---------- pista
  const pace = paceProfile(T), batch = () => new RoadBatch(T, pace);
  batch().add(0, T.L, spread((s) => -T.lerp(T.hw, s), (s) => T.lerp(T.hw, s), 2.3), STEP).mesh(mat.asphalt, scene);
  // ribbon genérico a lo largo de s
  function along(s0, len, dA, dB, dy, material, uScale = 1, vScale = 4, shadow = true, stepM = STEP) {
    const r = new Ribbon(); const n = Math.max(1, Math.ceil(len / stepM));
    const rows = [];
    for (let k = 0; k <= n; k++) {
      const s = s0 + (len * k) / n;
      const a = typeof dA === 'function' ? dA(s) : dA, b = typeof dB === 'function' ? dB(s) : dB;
      const ya = typeof dy === 'function' ? dy(s, 0) : dy, yb = typeof dy === 'function' ? dy(s, 1) : dy;
      if (Math.abs(b - a) < 0.01) {
        // pared vertical: u a lo largo (legible desde la pista), v en altura
        const u = (a < 0 ? -s : s) / vScale;
        rows.push([[...pos(s, a, ya), u, ya < yb ? 0 : 1], [...pos(s, b, yb), u, ya < yb ? 1 : 0]]);
      } else rows.push([[...pos(s, a, ya), 0, s / vScale], [...pos(s, b, yb), Math.abs(b - a) / uScale, s / vScale]]);
    }
    r.strip(rows);
    const m = new THREE.Mesh(r.geo(), material); m.receiveShadow = shadow; scene.add(m); return m;
  }
  // carril de boxes: eje (también antes de la entrada y después de la salida, pegado al borde) y tramos donde pisa la pista
  const pit = T.pit, PH = pit.halfW;
  const laneC = (s) => (between(T, s, T.wrap(pit.entryA - 90), pit.entryA) || between(T, s, pit.exitB, T.wrap(pit.exitB + 90)) ? pit.edgeD : pit.laneD(s));
  const sepAt = (a, len, dir) => { for (let q = 0; q <= len; q++) { const s = dir > 0 ? a + q : a + len - q; if (pit.laneD(s) + PH < -HW - 0.1) return T.wrap(s); } return T.wrap(a + len); };
  const sepIn = sepAt(pit.entryA, T.ahead(pit.entryA, pit.entryB), 1);   // el carril de entrada deja la pista
  const sepOut = sepAt(pit.exitA, T.ahead(pit.exitA, pit.exitB), -1);    // el de salida vuelve a ella
  const dashIn = [T.wrap(pit.entryA - 90), sepIn], dashOut = [sepOut, T.wrap(pit.exitB + 90)];
  const pitRamp = (s) => between(T, s, T.wrap(pit.entryA - 20), T.wrap(pit.exitB + 30));
  // líneas blancas de borde (la derecha, discontinua donde se entra y se sale de boxes)
  const paint = batch(), strip = (s0, len, dA, dB, dy, step = STEP) => paint.add(s0, len, spread(dA, dB, 3, dy), step);
  strip(0, T.L, (s) => T.hwAt(s) - 0.45, (s) => T.hwAt(s) - 0.2, 0.01);
  const stripe = (s0, len, dFn, w, dash = 0, gap = 0) => {
    const pieces = dash ? [] : [[s0, len]];
    if (dash) for (let q = 0; q < len; q += dash + gap) pieces.push([s0 + q, Math.min(dash, len - q)]);
    for (const [a, l] of pieces) {
      paint.add(a, l, (ss) => { const d = dFn(ss); return [[d - w / 2, 0.012], [d + w / 2, 0.012]]; }, 1.5);
    }
  };
  {
    const edge = (s) => -T.hwAt(s) + 0.325;
    stripe(dashIn[1], T.ahead(dashIn[1], dashOut[0]), edge, 0.25);
    stripe(dashOut[1], T.ahead(dashOut[1], dashIn[0]), edge, 0.25);
    stripe(dashIn[0], T.ahead(dashIn[0], dashIn[1]), edge, 0.25, 3, 3);
    stripe(dashOut[0], T.ahead(dashOut[0], dashOut[1]), edge, 0.25, 3, 3);
  }
  // línea de meta y parrilla
  {
    along(-1, 2, -HW, HW, 0.013, mat.check, 1, 1, true, 1);
    for (const gs of T.grid) {
      const d = gs.d;
      // casilla a la medida del coche (su origen va entre ejes: el morro llega a +3,1 m); antes el morro pisaba la raya
      strip(gs.s + 3.25, 0.25, d - 1.4, d + 1.4, 0.013, 1);
      strip(gs.s - 2.2, 5.45, d - 1.5, d - 1.35, 0.013, 1); strip(gs.s - 2.2, 5.45, d + 1.35, d + 1.5, 0.013, 1);
    }
  }
  // pianos en curvas: suben desde la pista hasta 6 cm con dientes y bajan por detrás; los extremos, en rampa
  {
    const KP = [[-0.18, 0.002], [0.02, 0.016], [0.5, 0.036], [1.1, 0.056], [1.36, 0.054], [1.52, -0.02]], kerbs = [batch(), batch()];
    for (const side of [1, -1]) {
      let run = null;
      const flush = (a, b) => {
        if (b - a < 10) return;
        kerbs[(a * 7) % 3 < 1 ? 1 : 0].add(a, b - a, (s) => {
          const W = T.hwAt(s), f = Math.min(1, (s - a) / 3, (b - s) / 3), row = KP.map(([o, h]) => [side * (W + o), h * f - 0.004 * (1 - f), (o + 0.18) / 1.7]); return side > 0 ? row : row.reverse();
        }, 1);
      };
      // con cornerKerbs, además, en cada curva detectada: por dentro de la entrada a la salida y por fuera del vértice a la
      // salida (la curvatura suavizada no llega al umbral en las chicanes, que se compensan, ni en las curvas rápidas o cortas)
      const byCorner = new Uint8Array(M);
      if (T.meta.cornerKerbs) for (const c of T.corners) {
        const inside = Math.sign(c.dir) || 1;
        const [a, b] = side === inside ? [c.sIn + 4, c.sOut] : [c.apex - 8, c.sOut + 14];
        for (let s = a; s <= b; s += STEP) byCorner[Math.floor(T.wrap(s) / STEP) % M] = 1;
      }
      for (let i = 0; i < M; i++) {
        const need = !(T.id === 'cascade' && mountainRoad(i * STEP)) && (Math.abs(kS[i]) > 1 / 160 || byCorner[i]) && !(side < 0 && pitRamp(i * STEP));
        if (need && run == null) run = i * STEP;
        if (!need && run != null) { flush(run - 12, i * STEP + 12); run = null; }
      }
    }
    kerbs[0].mesh(mat.kerb, scene); if (kerbs[1].n) kerbs[1].mesh(mat.kerbY, scene);
  }
  // escapatorias por tipo
  const runoffB = [];
  const byType = (side, type) => {
    const B = side > 0 ? BLs : BRs, tp = side > 0 ? typeL : typeR;
    let run = null;
    for (let i = 0; i <= M; i++) {
      const on = i < M && tp[i] === type;
      if (on && run == null) run = i;
      if (!on && run != null) {
        const s0 = run * STEP, len = (i - run) * STEP;
        const inner = (s) => side * (T.hwAt(s) + (T.id === 'cascade' && mountainRoad(s) ? .45 : 1.5)), outer = (s) => side * (B[Math.floor(T.wrap(s) / STEP) % M] - 0.4);
        const [a, b] = side > 0 ? [inner, outer] : [outer, inner];
        (runoffB[type] ||= batch()).add(s0, len, spread(a, b, 4, -0.02));   // (justo hasta el siguiente tipo: si se solapan, pelean)
        run = null;
      }
    }
  };
  for (const side of [1, -1]) for (const t of [0, 1, 2, 3]) byType(side, t);
  runoffB.forEach((b, t) => b.mesh([mat.grass, mat.gravel, mat.paint, mat.verge][t], scene));
  // arcén asfaltado junto a la pista (encima de la escapatoria); el borde de fuera, mordido por la hierba o la grava
  {
    const vergeW = (s, side) => Math.min(T.hwAt(s) + (T.id === 'cascade' && mountainRoad(s) ? .94 : 3), world.barrier(s, side) - 0.45), v = batch();
    for (const side of [1, -1]) v.add(0, T.L, (s) => {
      const W = T.hwAt(s), o = side < 0 && pitRamp(s) ? W + 0.1 : vergeW(s, side), soft = (side > 0 ? typeL : typeR)[Math.floor(T.wrap(s) / STEP) % M] < 2 ? 1 : 0, w = o - W;
      const row = [0, 0.5, 0.85, 1].map((f) => [side * (W - 0.02 + (w + 0.02) * f), -0.005, soft, (1 - f) * w]); return side > 0 ? row : row.reverse();
    });
    v.mesh(mat.verge, scene);
  }

  // ---------- muros, tecpro y vallas (y sus segmentos en planta, para saber si tapan un plano)
  const WC = 16, wallGrid = new Map();
  const addWall = (ax, az, ay, bx, bz, by, top, low = -1e9) => {   // low: por debajo de esto no tapa (pretil de un viaducto)
    const seg = { ax, az, ay, bx, bz, by, top, low };
    for (let cx = Math.floor(Math.min(ax, bx) / WC); cx <= Math.floor(Math.max(ax, bx) / WC); cx++) for (let cz = Math.floor(Math.min(az, bz) / WC); cz <= Math.floor(Math.max(az, bz) / WC); cz++) {
      const k = cx * 100003 + cz; let l = wallGrid.get(k); if (!l) wallGrid.set(k, l = []); l.push(seg);
    }
  };
  const BAR = buildBarriers({ T, id: T.id, scene, pos, STEP, M, BL: BLs, BR: BRs, typeL, typeR, addWall, dust: ROAD[T.id]?.dust, quality });
  mat.wall = BAR.board[0]; mat.concrete = BAR.concrete; mat.fence = BAR.fence;

  // ---------- terreno
  const bb = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
  for (let i = 0; i < T.N; i += 10) { bb.x0 = Math.min(bb.x0, T.x[i]); bb.x1 = Math.max(bb.x1, T.x[i]); bb.z0 = Math.min(bb.z0, T.z[i]); bb.z1 = Math.max(bb.z1, T.z[i]); }
  const EXT = 1400;
  const ccx = (bb.x0 + bb.x1) / 2, ccz = (bb.z0 + bb.z1) / 2;
  const hills = (x, z) => {
    const r = Math.hypot(x - ccx, z - ccz);
    if (urban) {
      // la dársena del puerto, al sur de la recta de meta: el suelo baja bajo el agua
      const wz = bb.z0 - 230, sea = Math.min(1, Math.max(0, (wz + 10 - z) / 30));
      return 1.5 * Math.sin(x * 0.004 + z * 0.003) + Math.max(0, r - 1500) * 0.08 * (0.6 + 0.4 * Math.sin(Math.atan2(z - ccz, x - ccx) * 3)) * (1 - sea) - 14 * sea;
    }
    if (night) {
      // dunas: crestas largas y rizos
      const u = x * 0.8 + z * 0.6;
      return 9 * Math.pow(0.5 + 0.5 * Math.sin(u * 0.006 + Math.sin(z * 0.002) * 2), 2) + 4 * Math.sin(x * 0.011 - z * 0.007) + 1.2 * Math.sin(u * 0.05)
        + Math.max(0, r - 1300) * 0.05;
    }
    if (autumn) {
      // Ardenas: lomas redondeadas cubiertas de bosque, valles largos y cerros más altos al fondo
      // (cerca de la pista, a alturas parecidas a las suyas: -6..25 m; con más relieve quedaba encajada entre paredes)
      return 22 * (0.5 + 0.5 * Math.sin(x * 0.0021 + 0.7) * Math.cos(z * 0.0026 + 1.9)) + 9 * Math.sin(x * 0.0052 - z * 0.0038)
        + 4 * Math.sin(x * 0.013 + z * 0.011) + 1.5 * Math.sin(x * 0.041 - z * 0.033) - 4
        + Math.max(0, r - 1100) * 0.12 * (0.7 + 0.3 * Math.sin(Math.atan2(z - ccz, x - ccx) * 6));
    }
    if (sunset) {
      // montaña: relieve alpino que asciende en laderas y macizos
      return 46 * (0.5 + 0.5 * Math.sin(x * 0.0028 + 1.1) * Math.cos(z * 0.0022 - 0.4))
        + 22 * Math.sin(x * 0.0065 + z * 0.0045) + 10 * Math.sin(x * 0.016 - z * 0.013)
        + Math.max(0, r - 850) * 0.16 * (0.7 + 0.3 * Math.sin(Math.atan2(z - ccz, x - ccx) * 4));
    }
    return 30 * (0.5 + 0.5 * Math.sin(x * 0.0024 + 1.3) * Math.cos(z * 0.0019 - 0.4)) + 16 * Math.sin(x * 0.0061 + z * 0.0043) + 5 * Math.sin(x * 0.019 - z * 0.014)
      + Math.max(0, r - 1250) * 0.11 * (0.7 + 0.3 * Math.sin(Math.atan2(z - ccz, x - ccx) * 5));
  };
  world.hills = hills;
  const PT = world.alba = world.neon ? neonTerrain(T) : urban ? albaTerrain(T) : night ? noorTerrain(T) : null;   // Puerto Alba (city/alba.js) y Al Noor (city/noor.js)
  const groundY = (x, z) => {
    if (PT) return PT.G(x, z);
    const n = nearest(x, z, 6);
    const ty = n.i >= 0 ? T.y[n.i] : 6;
    const t = Math.min(1, Math.max(0, (n.d - 60) / 360));
    const e = t * t * (3 - 2 * t);
    return (ty - 0.45) * (1 - e) + (hills(x, z) * e + 2 * e);
  };
  // rejilla gruesa bilineal de 40 m para distancia a la pista: O(1) antes de llamar a nearest(x,z,6) (169 Map.get!)
  let _tdGrid = null, _tdX0 = 0, _tdZ0 = 0, _tdNx = 0, _tdNz = 0;
  const TD_C = 40;
  const initTdGrid = () => {
    _tdX0 = bb.x0 - 1600; _tdZ0 = bb.z0 - 1600;
    _tdNx = Math.ceil((bb.x1 - bb.x0 + 3200) / TD_C) + 1;
    _tdNz = Math.ceil((bb.z1 - bb.z0 + 3200) / TD_C) + 1;
    _tdGrid = new Float32Array(_tdNx * _tdNz);
    const sx = [], sz = [];
    for (let i = 0; i < T.N; i += 8) { sx.push(T.x[i]); sz.push(T.z[i]); }
    const sn = sx.length;
    for (let j = 0; j < _tdNz; j++) {
      const z = _tdZ0 + j * TD_C, row = j * _tdNx;
      for (let i = 0; i < _tdNx; i++) {
        const x = _tdX0 + i * TD_C;
        let b = 1e18;
        for (let k = 0; k < sn; k++) { const dx = sx[k] - x, dz = sz[k] - z, dd = dx * dx + dz * dz; if (dd < b) b = dd; }
        _tdGrid[row + i] = Math.sqrt(b);
      }
    }
  };
  const coarseDist = (x, z) => {
    if (!_tdGrid) initTdGrid();
    const u = (x - _tdX0) / TD_C, v = (z - _tdZ0) / TD_C;
    if (u >= 0 && v >= 0 && u < _tdNx - 1 && v < _tdNz - 1) {
      const ix = u | 0, iz = v | 0, fu = u - ix, fv = v - iz, k = iz * _tdNx + ix;
      return (_tdGrid[k] * (1 - fu) + _tdGrid[k + 1] * fu) * (1 - fv) + (_tdGrid[k + _tdNx] * (1 - fu) + _tdGrid[k + _tdNx + 1] * fu) * fv;
    }
    return -1;
  };
  world.trackDist = (x, z) => {
    const cd = coarseDist(x, z);
    if (cd > 210) return cd;
    const n = nearest(x, z, 6); if (n.i >= 0) return n.d;
    if (cd >= 0) return cd;
    let b = 1e18; for (let i = 0; i < T.N; i += 8) { const dx = T.x[i] - x, dz = T.z[i] - z, dd = dx * dx + dz * dz; if (dd < b) b = dd; }
    return Math.sqrt(b);
  };
  world.groundY = groundY;
  if (!nature) {
    const cs = quality === 'low' ? 16 : 10;
    const x0 = bb.x0 - EXT, x1 = bb.x1 + EXT, z0 = bb.z0 - EXT, z1 = bb.z1 + EXT;
    const nx = Math.ceil((x1 - x0) / cs), nz = Math.ceil((z1 - z0) / cs);
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
    geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = geo.attributes.position, uv = geo.attributes.uv;
    const col = new Float32Array(p.count * 3);
    const LUSH = [0.385, 0.45, 0.25];
    const FIELDS = [[0.42, 0.56, 0.22], [0.66, 0.6, 0.3], [0.36, 0.48, 0.18], [0.52, 0.42, 0.28], [0.5, 0.6, 0.26], [0.72, 0.66, 0.36], [0.3, 0.44, 0.17]];
    const URB_PARK = [0.36, 0.48, 0.24], URB_CONC = [0.55, 0.55, 0.53], SAND_C = [0.78, 0.62, 0.42];
    const AUT_G = [0.36, 0.42, 0.2], AUT_L1 = [0.5, 0.3, 0.14], AUT_L2 = [0.58, 0.42, 0.18], AUT_M = [0.46, 0.48, 0.24];
    const ALP = [0.25, 0.36, 0.18], ROCK = [0.46, 0.41, 0.36], HROCK = [0.54, 0.49, 0.44];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      let y, dT;
      if (PT) { y = PT.G(x, z); dT = nearest(x, z, 5).d; }
      else {
        const nr = nearest(x, z, 6);
        const ty = nr.i >= 0 ? T.y[nr.i] : 6;
        const t = Math.min(1, Math.max(0, (nr.d - 60) / 360));
        const e = t * t * (3 - 2 * t);
        y = (ty - 0.45) * (1 - e) + (hills(x, z) * e + 2 * e);
        dT = nr.d;
      }
      p.setY(i, y); uv.setXY(i, x / 40, z / 40);
      // cerca: césped; lejos: mosaico de campos de cultivo
      const fx = Math.floor((x + 40 * Math.sin(z / 230)) / 150), fz = Math.floor((z + 40 * Math.sin(x / 260)) / 110);
      const jit = 0.92 + 0.12 * hash(Math.floor(x / 23) * 3.1 + Math.floor(z / 23) * 7.7);
      if (urban) {
        // ciudad: aceras y plazas grises con parches; lejos, tejados y parques
        const park = hash(Math.floor(x / 180) * 5.3 + Math.floor(z / 180) * 9.1) < 0.12 && dT > 200;
        const base = park ? URB_PARK : URB_CONC;
        for (let k = 0; k < 3; k++) col[i * 3 + k] = pow22(base[k] * jit) * 1.45;
      } else if (night) {
        // arena; iluminada cerca de la pista, a oscuras lejos: lo dice el mapa de luz (render/floods.js)
        const sMul = jit * (0.9 + 0.1 * Math.sin(x * 0.05));
        for (let k = 0; k < 3; k++) col[i * 3 + k] = pow22(SAND_C[k] * sMul) * 1.45;
      } else if (autumn) {
        // otoño: hierba apagada junto a la pista; bajo el bosque, hojarasca rojiza y ocre a manchas; algún prado
        const n1 = hash(Math.floor(x / 31) * 7.3 + Math.floor(z / 29) * 3.9), n2 = 0.5 + 0.5 * Math.sin(x * 0.021 + z * 0.017) * Math.sin(x * 0.007 - z * 0.012);
        const wf = Math.min(1, Math.max(0, (dT - 45) / 70));
        const fl = n2 > 0.55 ? AUT_L2 : AUT_L1, open = hash(fx * 3.1 + fz * 5.7) < 0.14 ? AUT_M : fl;
        const m1 = jit * (0.9 + 0.2 * n1);
        for (let k = 0; k < 3; k++) col[i * 3 + k] = pow22((AUT_G[k] * (1 - wf) + open[k] * wf) * m1) * 1.4;
      } else if (sunset) {
        // montaña al atardecer: verde alpino en cotas bajas, transición a roca parda y canchales
        const alt = Math.min(1, Math.max(0, (y - 18) / 55));
        const rCol = alt > 0.65 ? HROCK : ROCK;
        for (let k = 0; k < 3; k++) col[i * 3 + k] = pow22((ALP[k] * (1 - alt) + rCol[k] * alt) * jit) * 1.35;
      } else {
        const h = hash(fx * 17.3 + fz * 31.7);
        const f = FIELDS[Math.floor(h * FIELDS.length)];
        const w = Math.min(1, Math.max(0, (dT - 380) / 300));
        const edge = (Math.abs(((x + 40 * Math.sin(z / 230)) / 150) % 1) < 0.03 || Math.abs(((z + 40 * Math.sin(x / 260)) / 110) % 1) < 0.04) ? 0.82 : 1;
        const ym = jit * (y > 60 ? 0.9 : 1), wEdge = w * (w > 0.5 ? edge : 1);
        for (let k = 0; k < 3; k++) col[i * 3 + k] = pow22((LUSH[k] * (1 - w) + f[k] * wEdge) * ym) * 1.45;
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    world.terrainGeo = geo; world.terrainGrid = { x0, z0, x1, z1, nx, nz };
    // altura exacta de la malla tal como se dibuja (triángulos de cs m): con la función analítica, en las laderas
    // empinadas lo apoyado en el suelo quedaba flotando o enterrado (vale mientras nadie rehaga la malla: fitTerrain)
    world.meshY = (x, z) => {
      const u = (x - x0) / cs, w = (z - z0) / cs, ix = Math.floor(u), iy = Math.floor(w);   // (fila iy: z crece)
      if (ix < 0 || iy < 0 || ix >= nx || iy >= nz) return groundY(x, z);
      const fu = u - ix, fv = w - iy, W = nx + 1, Yv = (i, j) => p.getY(j * W + i);
      return fu + fv <= 1 ? Yv(ix, iy) + (Yv(ix + 1, iy) - Yv(ix, iy)) * fu + (Yv(ix, iy + 1) - Yv(ix, iy)) * fv
        : Yv(ix + 1, iy + 1) + (Yv(ix, iy + 1) - Yv(ix + 1, iy + 1)) * (1 - fu) + (Yv(ix + 1, iy) - Yv(ix + 1, iy + 1)) * (1 - fv);
    };
    geo.computeVertexNormals();
    const m = world.terrain = new THREE.Mesh(geo, mat.terrain); m.receiveShadow = true; scene.add(m);
  }

  // ---------- pit lane, muro, garajes
  {
    const A = T.wrap(pit.entryA - 20), len = T.ahead(A, T.wrap(pit.exitB + 30));
    // asfalto del pit: en las rampas solo el carril (con su arcén); entre medias, hasta los garajes
    const sm = (f) => { f = Math.min(1, Math.max(0, f)); return f * f * (3 - 2 * f); };
    const garW = (s) => sm(Math.min(T.ahead(pit.entryB, s) / 45, T.ahead(s, pit.exitA) / 45) * (between(T, s, pit.entryB, pit.exitA) ? 1 : 0));
    const outer = (s) => { const l = Math.max(-34, laneC(s) - PH - 1.4); return l + (-34 - l) * garW(s); };
    batch().add(A, len, spread(outer, -HW - 0.1, 3, -0.004)).mesh(mat.pit, scene);
    // fuera del carril en las rampas: hierba/arena (en la ciudad, acera)
    batch().add(A, len, spread(-33.6, (s) => Math.min(-HW - 0.2, outer(s) + 0.3), 4, -0.05)).mesh(urban ? mat.verge : mat.grass, scene);
    // líneas del carril: continuas fuera de la pista, discontinuas donde se incorpora o sale de ella
    const inner = (s) => laneC(s) + PH;
    const outerL = (s) => laneC(s) - PH;
    stripe(dashIn[0], T.ahead(dashIn[0], sepIn), inner, 0.25, 3, 3);
    stripe(sepIn, T.ahead(sepIn, sepOut), inner, 0.3);
    stripe(sepOut, T.ahead(sepOut, dashOut[1]), inner, 0.25, 3, 3);
    stripe(T.wrap(pit.entryA - 30), T.ahead(T.wrap(pit.entryA - 30), T.wrap(pit.exitB + 30)), outerL, 0.3);
    // líneas transversales del límite de velocidad y del final del carril
    for (const ls of [pit.limitA, pit.limitB]) {
      strip(ls - 0.3, 0.6, laneC(ls) - PH - 4, laneC(ls) + PH, 0.013, 1);
    }
    // zona cebreada entre la pista y el carril hasta el morro del muro
    const hatchM = new THREE.MeshStandardMaterial({ map: TX.hatch(), transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
    const wA0 = T.wrap(pit.entryB + 20), wB0 = T.wrap(pit.exitA - 20);
    along(sepIn, T.ahead(sepIn, wA0), (s) => Math.min(-HW - 0.2, inner(s) + 0.2), -HW - 0.1, 0.008, hatchM, 3, 3, false, 1);
    along(wB0, T.ahead(wB0, sepOut), (s) => Math.min(-HW - 0.2, inner(s) + 0.2), -HW - 0.1, 0.008, hatchM, 3, 3, false, 1);
    // textos en el suelo
    const word = (s, d, text, w, l) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshStandardMaterial({ map: TX.roadText(text), transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3 }));
      m.geometry.rotateX(-Math.PI / 2);
      const i = T.idx(s); m.position.set(...pos(s, d, 0.014)); m.rotation.y = Math.atan2(-T.tx[i], -T.tz[i]); scene.add(m);
    };
    word(T.wrap(pit.entryA - 60), pit.edgeD, 'PIT', 4.6, 9);
    word(T.wrap(pit.limitA + 12), pit.fastD, '80', 4.6, 9);
    word(T.wrap(pit.limitB - 12), pit.fastD, 'END', 4.6, 9);
    word(T.wrap(pit.exitB - 40), pit.laneD(T.wrap(pit.exitB - 40)), 'EXIT', 4.6, 9);
    // atenuadores amarillos y negros en los morros del muro
    const chevM = new THREE.MeshStandardMaterial({ map: TX.chevrons(), roughness: 0.6 });
    for (const [ws, dir] of [[wA0, 1], [wB0, -1]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 5), chevM);
      const i = T.idx(ws - dir * 2.5); b.position.set(...pos(ws - dir * 2.5, pit.wallD, 0.55)); b.rotation.y = Math.atan2(T.tx[i], T.tz[i]);
      b.castShadow = true; scene.add(b);
    }
    // semáforo de salida del pit (verde)
    {
      const ls = T.wrap(pit.limitB + 6), d = laneC(ls) - PH - 1.2;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 0.2), mat.post); post.position.set(...pos(ls, d, 1.6)); scene.add(post);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.4, 0.5), new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.5 }));
      head.position.set(...pos(ls, d, 3.4)); head.rotation.y = Math.atan2(T.tx[T.idx(ls)], T.tz[T.idx(ls)]); scene.add(head);
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), new THREE.MeshBasicMaterial({ color: 0x3dff6a }));
      lamp.position.set(...pos(ls - 0.26, d, 3.1)); lamp.rotation.y = Math.atan2(-T.tx[T.idx(ls)], -T.tz[T.idx(ls)]); scene.add(lamp);
    }
    // muro del pit (con huecos en las rampas)
    const wA = T.wrap(pit.entryB + 20), wLen = T.ahead(wA, pit.exitA - 20);
    along(wA, wLen, pit.wallD - 0.4, pit.wallD - 0.4, (s, e) => (e ? 1.2 : -0.2), mat.concrete, 1, 8);
    along(wA, wLen, pit.wallD + 0.4, pit.wallD + 0.4, (s, e) => (e ? -0.3 : 1.2), mat.wall, 1, 48);
    along(wA, wLen, pit.wallD - 0.4, pit.wallD + 0.4, 1.2, mat.concrete, 1, 8);
    BAR.pitFence(wA, wLen, pit.wallD, -1);
    for (let q = 0; q < wLen; q += 2) { const a = pos(wA + q, pit.wallD, -0.2), b = pos(wA + q + 2, pit.wallD, -0.2); addWall(a[0], a[2], a[1], b[0], b[2], b[1], 4.8); }
    // edificio, garajes, muros de equipo, podio y torre (Luz) + mecánicos sincronizados (Coches)
    for (const c of buildPit({ T, scene, world, pos, quality, night, sunset }).crews) c.grp.visible = false;
  }
  const updateCrew = pitLane(scene, T);

  // ---------- gradas
  const stands = [];
  const standM = standMaterials(T.id, night);
  const standPool = { ps: [], st: [], fins: [], tw: [], lamps: [], fl: [] };
  const grandstand = (s0, len, side, rows = 18, roof = true, seed = 1) => stands.push(buildStand({ T, scene, pos, barrier: (s) => world.barrier(s, side), mats: standM, quality, pool: standPool }, { s0, len, side, rows, roof, seed }));
  const own = T.meta.stands;                               // gradas propias del circuito [s, largo, lado, filas, techo]
  if (own) own.forEach(([s, len, side, rows, roof], k) => grandstand(T.wrap(s), len, side, rows, roof, k + 1));
  else grandstand(T.wrap(-300), 560, 1, 22, true, 1);           // tribuna principal frente a boxes
  const cT = (i) => T.corners[i % T.corners.length];
  if (!own) grandstand(T.wrap(cT(0).sIn - 120), 260, -Math.sign(cT(0).dir) || 1, 16, true, 2);
  // (en el bosque, el público de las curvas está en los taludes, estilo rally: ver buildForest en decor.js)
  if (coast) {
    // costa: en la horquilla sobre el mar, en la chicane del túnel, en la horquilla del faro, en la 15 y en la última
    grandstand(T.wrap(cT(2).sIn - 70), 150, -Math.sign(cT(2).dir) || 1, 14, true, 3);
    grandstand(T.wrap(cT(5).sIn - 140), 190, -Math.sign(cT(5).dir) || 1, 16, true, 4);
    grandstand(T.wrap(cT(10).sIn - 90), 170, -Math.sign(cT(10).dir) || 1, 14, false, 5);
    grandstand(T.wrap(cT(14).sIn - 70), 140, -Math.sign(cT(14).dir) || 1, 12, true, 6);
    grandstand(T.wrap(cT(17).sIn - 20), 200, -Math.sign(cT(17).dir) || 1, 16, true, 2);
  } else if (!autumn && !own) {
    grandstand(T.wrap(cT(4).sIn - 80), 200, -Math.sign(cT(4).dir) || 1, 14, true, 3);
    grandstand(T.wrap(cT(7).sIn - 150), 240, -Math.sign(cT(7).dir) || 1, 16, false, 4);
    grandstand(T.wrap(cT(11).sIn - 60), 260, -Math.sign(cT(11).dir) || 1, 16, true, 5);
    grandstand(T.wrap(cT(1).sIn - 60), 140, -Math.sign(cT(1).dir) || 1, 12, false, 6);
  }
  flushStandPool(scene, T, standM, standPool);

  // línea de detección del DRS
  for (const z of T.drs) strip(T.wrap(z.detect), 0.4, (s) => -T.hwAt(s), (s) => T.hwAt(s), 0.013, 1);

  paint.mesh(mat.white, scene);   // todas las líneas pintadas, en una malla

  // ---------- pórtico, puente, comisarios, pantallas, carteles, torres de cámara y máquinas de rescate
  const furniture = buildFurniture({ T, scene, world, pos, quality, night, HW, stands, groundY: (x, z) => groundY(x, z) });

  const blades = buildBlades({ T, scene, world, quality, night, urban, nearest });
  render.onBefore.push(blades.update);

  // (cielo, sol, niebla y entorno: js/render; main.js los deja en world.sunDir y world.render)
  const shadowGeo = new THREE.PlaneGeometry(2.4, 6.2);
  shadowGeo.rotateX(-Math.PI / 2);
  shadowGeo.translate(0, 0.014, 0.1);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: TX.carContactShadow(),
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // ---------- actualización por frame
  let scrT = 0;
  // ¿se ve el punto b desde la cámara a? (terreno, muros+vallas, gradas, edificio de boxes, muro del pit)
  // muro/valla: cruce exacto del rayo con los segmentos en planta, comparando alturas
  const seen = new Set();
  const wallBlocks = (a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), n = Math.ceil(L / 4);
    seen.clear();
    for (let k = 0; k <= n; k++) {
      const x = a.x + dx * k / n, z = a.z + dz * k / n;
      const lst = wallGrid.get(Math.floor(x / WC) * 100003 + Math.floor(z / WC)); if (!lst) continue;
      for (const sg of lst) {
        if (seen.has(sg)) continue; seen.add(sg);
        const ex = sg.bx - sg.ax, ez = sg.bz - sg.az, den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((sg.ax - a.x) * ez - (sg.az - a.z) * ex) / den, u = ((sg.ax - a.x) * dz - (sg.az - a.z) * dx) / den;
        if (t <= 0 || t >= 1 || u < 0 || u > 1 || (1 - t) * L < 2.5) continue;
        const y = a.y + (b.y - a.y) * t, base = sg.ay + (sg.by - sg.ay) * u;
        if (y < base + sg.top && y > base + sg.low) return true;
      }
    }
    return false;
  };
  // cajas que tapan (edificios, copas de árboles): rejilla y prueba de rayo contra caja orientada
  const boxGrid = new Map();
  world.addOccluder = (x, z, hw, hd, yaw, y0, y1) => {
    const bx = { x, z, hw, hd, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1 }, R = Math.hypot(hw, hd);
    for (let cx = Math.floor((x - R) / WC); cx <= Math.floor((x + R) / WC); cx++) for (let cz = Math.floor((z - R) / WC); cz <= Math.floor((z + R) / WC); cz++) {
      const k = cx * 100003 + cz; let l = boxGrid.get(k); if (!l) boxGrid.set(k, l = []); l.push(bx);
    }
  };
  for (const o of furniture) world.addOccluder(...o);
  // tejados y media grada alta, a tramos: el cálculo por la distancia al eje falla donde la pista vuelve sobre sí misma
  for (const st of stands) for (let u = 6; u < st.len + 6; u += 12) {
    const s = T.wrap(st.s0 + Math.min(u, st.len - 6)), B = world.barrier(s, st.side) + 6, i = T.idx(s), D = st.depth - 1, yaw = Math.atan2(-T.tz[i], T.tx[i]);
    if (st.roof) { const p = pos(s, st.side * (B + (D - 3) / 2), st.roof); world.addOccluder(p[0], p[2], 6.4, (D + 5.4) / 2, yaw, p[1] + 0.3, p[1] + 1.5); }
    const q = pos(s, st.side * (B + D * 0.75), 0), top = (st.roof || st.h) - (st.roof ? 5.2 : 0); world.addOccluder(q[0], q[2], 6.4, D / 4, yaw, q[1], q[1] + top);
  }
  // todo lo alto y estrecho que haya en la escena cerca de la pista (postes, palmeras, torres, mástiles…) tapa también:
  // así ninguna pieza de decorado queda fuera por olvido (una cámara de pista enfocaba un poste)
  world.autoOccluders = (root) => {
    const bb = new THREE.Box3(), m = new THREE.Matrix4(), bw = new THREE.Box3();
    let n = 0;
    const take = (box) => {
      const w = box.max.x - box.min.x, d = box.max.z - box.min.z, h = box.max.y - box.min.y;
      if (w > 14 || d > 14 || w <= 0 || d <= 0) return;
      const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
      const nr = nearest(cx, cz, 4); if (nr.i < 0 || nr.d > 130) return;   // lejos de la pista: no hace falta
      const gy = world.groundY(cx, cz);
      if (!(h >= 2.5 || box.min.y - gy > 2.2) || box.max.y < gy + 1) return;
      world.addOccluder(cx, cz, w / 2, d / 2, 0, box.min.y, box.max.y); n++;
    };
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || !o.visible || o.userData.noOcclude || !o.geometry) return;
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      if (o.isInstancedMesh) {
        const mw = o.matrixWorld.elements, ia = o.instanceMatrix.array;
        const isId = mw[0] === 1 && mw[5] === 1 && mw[10] === 1 && mw[12] === 0 && mw[13] === 0 && mw[14] === 0 && mw[1] === 0 && mw[2] === 0 && mw[4] === 0 && mw[6] === 0 && mw[8] === 0 && mw[9] === 0;
        const gbx = (g.boundingBox.min.x + g.boundingBox.max.x) * 0.5, gbz = (g.boundingBox.min.z + g.boundingBox.max.z) * 0.5;
        for (let k = 0; k < o.count; k++) {
          // descarte O(1) con la rejilla gruesa antes de llamar a nearest (81 Map.get) o transformar el Box3
          const off = k * 16;
          let cx = ia[off + 12] + gbx, cz = ia[off + 14] + gbz;
          if (!isId) { const lx = ia[off + 12], ly = ia[off + 13], lz = ia[off + 14]; cx = mw[0] * lx + mw[4] * ly + mw[8] * lz + mw[12]; cz = mw[2] * lx + mw[6] * ly + mw[10] * lz + mw[14]; }
          if (cx < bb.x0 - 155 || cx > bb.x1 + 155 || cz < bb.z0 - 155 || cz > bb.z1 + 155) continue;
          const cd = coarseDist(cx, cz);
          if (cd > 175) continue;
          o.getMatrixAt(k, m); if (!isId) m.premultiply(o.matrixWorld);
          take(bw.copy(g.boundingBox).applyMatrix4(m));
        }
      } else take(bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld));
    });
    return n;
  };
  const boxBlocks = (a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), n = Math.ceil(L / 4), tEnd = 1 - 2.5 / Math.max(L, 3);
    seen.clear();
    for (let k = 0; k <= n; k++) {
      const lst = boxGrid.get(Math.floor((a.x + dx * k / n) / WC) * 100003 + Math.floor((a.z + dz * k / n) / WC)); if (!lst) continue;
      for (const bx of lst) {
        if (seen.has(bx)) continue; seen.add(bx);
        // rayo en coordenadas de la caja
        const ox = a.x - bx.x, oz = a.z - bx.z;
        const px = ox * bx.c - oz * bx.s, pz = ox * bx.s + oz * bx.c, vx = dx * bx.c - dz * bx.s, vz = dx * bx.s + dz * bx.c;
        let t0 = 0, t1 = tEnd;
        for (const [p, v, h] of [[px, vx, bx.hw], [pz, vz, bx.hd]]) {
          if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h) { t0 = 2; break; } continue; }
          let ta = (-h - p) / v, tb = (h - p) / v; if (ta > tb) [ta, tb] = [tb, ta];
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        }
        if (t0 >= t1) continue;
        const ya = a.y + (b.y - a.y) * t0, yb = a.y + (b.y - a.y) * t1;
        if (Math.min(ya, yb) < bx.y1 && Math.max(ya, yb) > bx.y0) return true;
      }
    }
    return false;
  };
  world.losBlocked = (a, b) => {
    if (wallBlocks(a, b) || boxBlocks(a, b)) return true;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz); const n = Math.ceil(len / 2.5);
    for (let k = 1; k < n; k++) {
      const f = k / n; const x = a.x + dx * f, y = a.y + dy * f, z = a.z + dz * f;
      if (Math.hypot(x - b.x, z - b.z) < 3) break;               // el propio coche
      const nr = nearest(x, z, 2, y); if (nr.i < 0) continue;
      const i = nr.i, s = i * T.ds;
      const d = (x - T.x[i]) * T.lx[i] + (z - T.z[i]) * T.lz[i];
      const gy = T.over[i] && (y < T.y[i] - 1.9 || Math.abs(d) > world.barrier(s, d) + 1) ? T.yb[i] : T.y[i];   // (bajo un tramo elevado, el suelo es el de la calle)
      const h = y - gy;
      if (Math.abs(d) > T.hw[i] + 1) {
        const side = d > 0 ? 1 : -1, B = world.barrier(s, side), ad = Math.abs(d);
        const pitZone = side < 0 && B >= 33.9;
        if (pitZone && d < -33 && d > -52.6 && h < 16.2) return true;                 // edificio de boxes
        for (const st of stands) if (st.side === side && between(T, s, st.s0, T.wrap(st.s0 + st.len)) && ad < B + 7 + st.depth && h < st.h && (ad > B + 5 || st.roof && ad > B + 1.8 && h > st.roof)) return true;      // (el tejado vuela 4 m hacia la pista)
      }
      for (const o of world.overheads) if (Math.abs(T.rel(o.s, s)) < o.len + 1.3 && Math.abs(d) < o.w && h > o.h0 && h < o.h1) return true; // puente y pórtico
      if (nr.d > 60 && y < world.groundY(x, z) + 0.5) return true;    // colinas
      if (world.solidAt && world.solidAt(x, y, z, nr, d, h)) return true;   // túnel y colina encima (city/tunelMar.js)
      if (nr.d <= 60 && h < 0.15) return true;                         // cresta de la propia pista o terraplén
    }
    return false;
  };

  const carShadowInst = new THREE.InstancedMesh(shadowGeo, shadowMat, 32);
  carShadowInst.castShadow = false; carShadowInst.receiveShadow = false;
  carShadowInst.renderOrder = 2; carShadowInst.frustumCulled = false;
  carShadowInst.count = 0; carShadowInst.visible = false;
  carShadowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  carShadowInst.userData.dynamic = true;
  scene.add(carShadowInst);
  let carRoots = null;

  world.update = (dt, sim, focus, camPos) => {
    // sombra de contacto instanciada (1 draw call para los 22 coches en vez de 22 mallas transparentes)
    if (!carRoots && scene.children.length > 0) {
      const found = [];
      for (const obj of scene.children) {
        if (obj.isGroup && obj.children.length === 1 && obj.children[0]?.children?.[0]?.children?.length === 2) found.push(obj);
      }
      if (found.length >= 20) carRoots = found;
    }
    if (carRoots) {
      let n = 0;
      for (let i = 0; i < carRoots.length; i++) {
        const r = carRoots[i];
        if (!r.visible) continue;
        r.updateMatrix();
        carShadowInst.setMatrixAt(n++, r.matrix);
      }
      carShadowInst.count = n;
      carShadowInst.visible = n > 0;
      if (n > 0) carShadowInst.instanceMatrix.needsUpdate = true;
    }
    if (world.ferris) world.ferris.rotation.z += dt * 0.03;
    // semáforo (solo actualiza materiales cuando cambia el número de luces encendidas)
    const lit = sim.session?.id === 'RACE' && sim.session.phase === 'lights' ? sim.lights : 0;
    if (lit !== world._lastLit) {
      world._lastLit = lit;
      world.lights.forEach((lamps, k) => lamps.forEach((m, j) => { const on = k < lit && j >= 2; m.emissive.setHex(on ? 0xff0000 : 0x000000); m.emissiveIntensity = on ? 4 : 0; }));
    }
    // paneles de comisarios
    const flag = sim.flag;
    for (const m of world.marshal) {
      let col = 0x000000, it = 0;
      if (flag !== 'GREEN') { col = 0xffc400; it = (Math.floor(performance.now() / 400) % 2) ? 2.2 : 0.4; }
      else {
        for (const car of sim.cars) if ((car.mistake || (car.retired && !car.parked)) && !car.out && Math.abs(T.rel(m.s, car.s)) < 350 && T.rel(m.s, car.s) > -60) { col = 0xffc400; it = 2.2; }
      }
      m.mat.emissive.setHex(col); m.mat.emissiveIntensity = it;
    }
    // mecánicos sincronizados (Coches)
    updateCrew(sim);
    // pantallas: clasificación en directo
    scrT -= dt;
    if (scrT <= 0) {
      scrT = 1.5;
      for (const scr of world.screens) drawScreen(scr, sim);
    }
  };
  // incluye el decorado estático que otros módulos añaden antes de world.bake() (respeta userData.dynamic)
  world.bake = () => {
    setFloods(world.floods); if (quality !== 'low' || render.profile.canopyLight) bakeMist(world, bb);
    if (night) {   // noche: mapa de la luz que dan esos focos; gradas y boxes tienen la suya
      const on = [], glows = [...(world.glows || [])]; for (let s = 0; s < T.L; s += 12) { const p = pos(s, 0); on.push([p[0], p[2]]); }
      for (const st of stands) for (let s = st.s0; s < st.s0 + st.len; s += 12) { const p = pos(T.wrap(s), st.side * (world.barrier(T.wrap(s), st.side) + 5 + st.depth * 0.5)); glows.push({ x: p[0], z: p[2], r: st.depth * 0.75 + 6, e: 0.8, y: p[1] + st.h + 4 }); }
      for (const b of T.pit.boxes) { const p = pos(b.s, -52); glows.push({ x: p[0], z: p[2], r: 30, e: 0.75, y: p[1] + 24 }); }
      bakeNight(world.floods || [], glows, bb, on, quality === 'low' ? 512 : 1024);
    }
    return bakeStatic(scene, scene.children.slice(first)); };
  world.stands = stands; world.along = along; world.pos = pos; world.bb = bb; world.mat = mat;
  return world;
}

// trasera de una grada (24 m por repetición): pilares de acero, paneles de hormigón, escaleras de evacuación y una lona
// de patrocinador arriba (antes era una pared lisa de 500 m que desde lejos parecía un muro blanco)

function checkTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d');
  for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 8, y * 8, 8, 8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
