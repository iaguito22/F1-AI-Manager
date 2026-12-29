// Bahía Neón: focos, farolas, farolillos, puestos, gente, tráfico, tren y barcos.
import * as THREE from 'three';
import { between } from '../track.js';
import { Geo, M } from './geo.js';
import { palette, cityMaterial } from './surf.js';
import { DynSet, Scatter, Movers } from './blocks.js';
import { catalog, carPal, hull } from './props.js';
import { REFL } from './water.js';
import { rng } from './plan.js';
import { MAR, PASEO, orilla } from './neonMap.js';
import { vagon } from './neonTren.js';
import { VIEJO, LED } from './buildNeon.js';
import { sobrePista } from './neonVia.js';
import * as LN from './landNoor.js';
import { Fuegos, Haces, puntos, resplandor } from './luces.js';
import { NeonMap } from './neonSuelo.js';
import { Carteles, cuelga, cruzan } from './neonCarteles.js';
import { vapor } from './neonVapor.js';
import * as PZ from './neonPiezas.js';
import { detalle, fachadasLed, PUERTAS } from './neonDetalle.js';
import { Gente, despeja } from './gente.js';

const led = LN.led, C3 = (h, k = 1) => { const c = new THREE.Color(h); return [c.r * k, c.g * k, c.b * k]; }, ROJO = M('#ff4a24', { k: 'glow' }), CAL = M('#ffb868', { k: 'glow' });
// farolillo redondo de papel, con borla
const SOMBRA = new Map([[ROJO, led('#5a1206', 0)], [CAL, led('#523414', 0)]]);
export const farolillo = (G, x, y, z, s = 1, m = ROJO) => { const n = s > 0.8 ? 14 : 9; G.use(m).lathe(x, z, [[0.35 * s, y - 0.44 * s], [0.4 * s, y - 0.28 * s], [0.35 * s, y - 0.12 * s]], n); G.use(SOMBRA.get(m) || m).lathe(x, z, [[.02 * s, y - .63 * s], [0.14 * s, y - 0.6 * s], [0.27 * s, y - 0.54 * s], [0.35 * s, y - 0.44 * s]], n).lathe(x, z, [[0.35 * s, y - 0.12 * s], [0.27 * s, y - 0.03 * s], [0.14 * s, y + 0.02 * s], [.02 * s, y + .03 * s]], n); G.use(M('#c89a3c', { r: 0.4, m: 0.5 })).cbox(x, y - 0.95 * s, z, 0.06 * s, 0.37 * s, 0.06 * s, 'FBLR'); };
// junco: casco alto de popa y tres velas con sables, alumbradas desde la cubierta
function junco() {
  const G = new Geo(), L = 24; hull(G, L, 6, 1.6, { m: M('#5a2a1c', { l: 'wood', r: 0.7 }), boot: M('#1c1a1a', { r: 0.7 }), sheer: 1.9, stern: 0.8, n: 14, dr: -0.4, rake: 0.18, flare: 1.2 }); const wd = M('#6a3a22', { l: 'wood', r: 0.8 }); G.use(wd).box(-L * 0.47, 1.6, -2.3, -L * 0.2, 4.2, 2.3).box(-L * 0.5, 4.2, -2.7, -L * 0.17, 4.4, 2.7);
  const vela = (x, h, w, b, inc) => { G.use(wd).bar([x, 1.2, 0], [x + 0.6, h + 3, 0], 0.18, 6, 0.1); const n = 7, q = (k, u) => [x - w * 0.32 + u * w + inc * k / n * 0.5, b + h * k / n + u * h * 0.09 * (k / n), 0.35 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, k / n + 0.1)) + 0.12]; for (let k = 0; k < n; k++) { G.use(M('#ffffff', { s: 'trim', r: 0.95 })); for (let u = 0; u < 3; u++) { const a = q(k, u / 3), c = q(k, (u + 1) / 3), d = q(k + 1, (u + 1) / 3), e = q(k + 1, u / 3); G.quad(a, c, d, e).quad(c, a, e, d); } G.use(wd).bar(q(k, 0), q(k, 1), 0.06, 4); } G.use(led('#ffb35a', 0)).bar(q(n, 0), q(n, 1), 0.07, 3); };
  vela(-L * 0.3, 8, 6, 5.6, 0.6); vela(0, 13, 9.5, 3.4, 1); vela(L * 0.32, 8.5, 6, 3.6, 1.4);
  for (let k = 0; k < 9; k++) {
    const x = -L * .44 + k * L * .1, z = k % 2 ? 2.3 : -2.3, y = k < 3 ? 5.7 : 3.3;
    G.use(wd).bar([x, 1.3, z * .68], [x, y, z * .68], .055).bar([x, y, z * .68], [x, y, z], .055);
    farolillo(G, x, y, z, 1.1, k % 3 ? ROJO : CAL);
  }
  G.use(CAL); for (const z of [-2.33, 2.33]) for (let k = 0; k < 4; k++) G.cbox(-L * 0.44 + k * 1.5, 2.4, z, 0.8, 0.9, 0.06); return G;
}
// transbordador de dos cubiertas con las ventanas encendidas y ribete de luz
function ferry() {
  const G = new Geo(), L = 38; hull(G, L, 9, 1.5, { m: M('#1f5a4c', { r: 0.45 }), boot: M('#7a221c', { r: 0.6 }), sheer: 0.8, stern: 0.9, n: 14, dr: -0.4, rake: 0.16, flare: 1.15 }); const bl = M('#e9e6dc', { r: 0.5 }); G.use(bl).box(-L * 0.44, 1.5, -4, L * 0.34, 4.2, 4).box(-L * 0.4, 4.2, -3.7, L * 0.28, 6.9, 3.7).box(L * 0.12, 6.9, -2.2, L * 0.24, 9.1, 2.2).cyl(-L * 0.16, 6.9, 0, 0.9, 10.2, 0.8, 10); G.use(CAL); for (const s of [-1, 1]) for (const [y, z, x0, x1] of [[2.4, 4.03, -L * 0.42, L * 0.32], [5.0, 3.73, -L * 0.38, L * 0.26]]) for (let x = x0; x < x1 - 1; x += 1.9) { const q = [[x, y, s * z], [x + 1.4, y, s * z], [x + 1.4, y + 1.1, s * z], [x, y + 1.1, s * z]]; G.quad(...(s > 0 ? q : q.reverse())); }
  G.use(led('#6a5238', 0)); for (const s of [-1, 1]) G.bar([-L * 0.45, 4.3, s * 4.05], [L * 0.35, 4.3, s * 4.05], 0.07, 3).bar([-L * 0.41, 7, s * 3.75], [L * 0.29, 7, s * 3.75], 0.07, 3); return G;
}
// carrito de comida: chapa, toldo de rayas, plancha encendida y farolillo; humo en neonVapor.js
function carrito() { const G = new Geo(), t = M('#ffffff', { s: 'wall', r: 0.9 }), t2 = M('#ffffff', { s: 'trim', r: 0.9 }), ch = M('#a9afb3', { r: 0.35, m: 0.7 }); G.use(t).box(-1.5, 0.35, -0.6, 1.5, 1.05, 0.6, 'FBLR'); G.use(ch).box(-1.55, 1.05, -0.65, 1.55, 1.12, 0.65); for (const x of [-1.4, 1.4]) for (const z of [-0.55, 0.55]) G.bar([x, 0, z], [x, 2.35, z], 0.035, 4); for (let k = 0; k < 7; k++) { const a = -1.75 + k * 0.5, b = a + 0.5; G.use(k % 2 ? t : t2).quad([a, 2.2, 1.15], [b, 2.2, 1.15], [b, 2.6, -0.8], [a, 2.6, -0.8]).quad([b, 2.19, 1.15], [a, 2.19, 1.15], [a, 2.59, -0.8], [b, 2.59, -0.8]); } G.use(CAL).box(-1.3, 2.12, 0.3, 1.3, 2.17, 0.42); G.use(M('#ff5a1c', { k: 'glow' })).box(-0.9, 1.12, -0.35, -0.2, 1.15, 0.25, 'U'); G.use(M('#2a2c30', { r: 0.5, m: 0.5 })).cyl(0.45, 1.12, 0, 0.3, 1.5, 0.32, 9).cyl(1.05, 1.12, 0, 0.22, 1.42, 0.24, 9); farolillo(G, 1.75, 2.2, 1.1, 0.7); return G; }

export function dressNeon(ctx, C, V) {
  const { T, world, scene } = ctx, { L, trk, occ, low, luz, tp, r } = C, cat = LN.piezasNoor(catalog()), id = cat.id, CP = carPal(), pick = (l) => l[Math.floor(r() * l.length)], big = low ? 0.6 : 1, ty = cat.types[id.bench];
  const alta = (n, g) => { if (id[n] == null) { id[n] = cat.types.length; cat.types.push({ geo: g.build(), mat: ty.mat, name: n }); } }; alta('junco', junco()); alta('ferry', ferry()); alta('carrito', carrito()); alta('vagonA', vagon(true)); alta('vagonB', vagon(false)); for (const n of ['moto', 'expende', 'mesa', 'cajas', 'bici']) alta(n, PZ[n]());
  const near = new DynSet(scene, cat.types, { near: 140, far: false }), far = new DynSet(scene, cat.types, { near: 900, layer: REFL });
  const S = new Scatter(near, id, { cell: 40, near: 120 * big }), PE = new Scatter(near, id, { cell: 40, near: 140 * big }), VI = new Scatter(far, id, { cell: 90, near: 1300 }), CARS = new Scatter(near, id, { cell: 60, near: 200 * big }), LU = new Scatter(far, id, { cell: 110, near: low ? 300 : 520 }), FO = new Scatter(far, id, { cell: 160, near: 2600 });
  const TOL = [['#c2281e', '#f3e6c8'], ['#1f6f6a', '#f3e6c8'], ['#d88a1e', '#f6efdc'], ['#5a2a7a', '#e8c8f0']].map(([a, b]) => palette(a, null, b, a, null)), VEL = ['#b8452c', '#d8a25a', '#8a2a22'].map((c) => palette('#ffffff', null, c, c, null));
  const suelo = (x, z) => world.meshY(x, z), libre = (x, z, m = 0) => !trk.at(x, z) && (!m || [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => !trk.at(x + a * m, z + b * m)));
  const gen = new Gente(scene, PE, r, low), man = (...a) => gen.add(...a), lamp = (x, y, z, k = 1, R = 11) => { LU.add('farol', x, y, z, r() * 6, .84); luz(1, x, z, R, 1.1 * k); }, chispas = [];
  const stat = cityMaterial('static'), put = (G, o = {}) => { if (!G.v) return; const m = new THREE.Mesh(G.build(), stat); m.castShadow = !!o.sombra; m.receiveShadow = true; m.layers.enable(REFL); m.userData.noOcclude = m.userData.dynamic = true; m.raycast = () => {}; m.matrixAutoUpdate = false; scene.add(m); };

  const movers = new Movers(scene, cat), NM = new NeonMap([-760, -140, 1180, 880], low ? 512 : 1024), tinte = (x, z, R, c, k, nx, nz) => NM.add(x, z, R, c, k, nx, nz);
  // ------------------------------------------------------------ carteles de las fachadas, y el color que dejan en la calle
  const paneles = fachadasLed(T, C.lots, low);
  // Reservar el volumen de las puertas antes de colgar los neones.
  const reservas = [...C.zocalos];
  const reservar = ([x, y, z], yaw, ancho, fondo, alto) => {
    const a = Math.sin(yaw), b = Math.cos(yaw);
    const Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) =>
      [x + a * u * fondo + b * v * ancho, z + b * u * fondo - a * v * ancho]);
    reservas.push({ Q, y0: y - 1, y1: y + alto });
  };
  for (const s of PUERTAS) {
    const i = T.idx(s), w = Math.max(world.barrier(s, 1), world.barrier(s, -1)) + 0.9;
    reservar(T.pos(s, 0), Math.atan2(T.tx[i], T.tz[i]), w + 4.7, 2.2, 20);
  }
  const K = new Carteles(scene, r); { const G = new Geo().pal(0, 1); cuelga(C, K, G, { reservas, paneles, M, luz: tinte, luzB: luz, trk }); put(G); K.finish(); }

  // ni la copa de un árbol ni un poste pueden atravesar un cartel
  const conCartel = (x, z, e) => K.huecos.some((h) => Math.hypot(h.x - x, h.z - z) < 14 && cruzan([[x - e, z - e], [x + e, z - e], [x + e, z + e], [x - e, z + e]], h.Q));

  // La torre queda 1,25 m por detrás de la cámara. Elegir el sitio antes de calcular la cobertura.
  world.sitioCamara = (s, side, off) => {
    const p = T.pos(s, side * (world.barrier(s, side) + off + 1.25));
    return !conCartel(p[0], p[2], 1.5);
  };

  // ------------------------------------------------------------ focos de la pista: torres detrás del muro; en el viaducto, báculos en el canto
  const F = world.floods = [], over = (s) => T.over[T.idx(s)] && T.y[T.idx(s)] - T.yb[T.idx(s)] > 3, vueltos = [];
  { const cx = 177, cz = 463; let k = 0;
    for (let s0 = 10; s0 < T.L; s0 += 52, k++) {
      // Buscar en el lado real del poste. Si ambos lados están ocupados, no volver al punto inicial.
      let sitio;
      for (const delta of [0, 3, -3, 6, -6, 9, -9, 12, -12]) {
        const s = T.wrap(s0 + delta), arr = over(s), preferido = k % 2 ? 1 : -1;
        for (const side of [preferido, -preferido]) {
          if (side < 0 && between(T, s, T.wrap(T.pit.entryA - 20), T.wrap(T.pit.exitB + 20))) continue;
          const B = world.barrier(s, side), p = T.pos(s, side * (B + (arr ? 0.55 : 2.6)));
          if (Math.hypot(p[0] - cx, p[2] - cz) <= 26 || conCartel(p[0], p[2], 1.1)) continue;
          if (!arr && (sobrePista(T, p[0], p[2], 1) || (s >= 700 && s <= 4400 && trk.at(...tp(s, side * (B + 5)))))) continue;
          sitio = { p, side, arr, i: T.idx(s) };
          break;
        }
        if (sitio) break;
      }
      if (!sitio) continue;
      const { p, side, arr, i } = sitio, yaw = Math.atan2(-side * T.lx[i], -side * T.lz[i]), H = arr ? 15 : 24;
      const y = arr ? p[1] : Math.max(p[1] - 0.3, L.G(p[0], p[2])); vueltos.push([p[0], y, p[2], yaw, H]); F.push({ gy: y, x: p[0] + Math.sin(yaw) * 2.6, y: y + H + 0.6, z: p[2] + Math.cos(yaw) * 2.6, dx: Math.sin(yaw) * 0.55, dy: -0.83, dz: Math.cos(yaw) * 0.55, k: arr ? 520 : 850 }); if (!arr) world.addOccluder(p[0], p[2], 0.4, 0.4, 0, y - 1, y + H);
    }
    // báculo: poste fino con brazo sobre la calle y cinco pantallas
    const G = new Geo().pal(0, 1), po = M('#3a3f48', { r: 0.4, m: 0.6 }), luzb = M('#f2f6ff', { k: 'led', p: 9 }); vueltos.forEach(([x, y, z, yaw, H]) => { G.at(x, y, z, yaw).use(po).lathe(0, 0, [[0.34, -0.6], [0.3, 0.9], [0.16, H]], 8).bar([0, H - 0.6, 0], [0, H + 0.7, 3.2], 0.13, 6, 0.1); for (let u = -2; u <= 2; u++) { const X = u * 0.95; G.use(po).cbox(X, H + 0.55, 3, 0.85, 0.28, 0.9); G.use(luzb).quad([X - 0.34, H + 0.53, 2.65], [X + 0.34, H + 0.53, 2.65], [X + 0.34, H + 0.53, 3.35], [X - 0.34, H + 0.53, 3.35]); } G.use(po).bar([-2.4, H + 0.7, 3], [2.4, H + 0.7, 3], 0.08, 4); }); G.reset(); put(G);
  }

  // ------------------------------------------------------------ barrio viejo: farolillos de fachada a fachada, puestos, bicis y paseantes
  const Gu = new Geo().pal(0, 1), cable = M('#14110f', { r: 0.9 }), puestos = [];
  const tira = (a, b, f, n, s = 1) => { const q = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - f * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; for (let k = 0; k < n; k++) { const u = q(k / n), v = q((k + 1) / n); Gu.use(cable).bar(u, v, 0.045, 5); if (k) farolillo(Gu, u[0], u[1], u[2], s, k % 4 === 2 ? CAL : ROJO); } };
  world.techoDron = (x, z, y) => { const n = world.nearest(x, z, 4, y), s = n.i * T.ds; return n.i >= 0 && n.d < 24 && s > VIEJO[0] - 20 && s < VIEJO[1] + 20 ? T.y[n.i] + 8.1 : 1e9; };
  const fach = C.lots.filter((l) => l.s != null), frente = (s, side) => fach.find((l) => l.side === side && Math.abs(l.s - s) < l.w / 2 + 0.5);
  // La ocupación de una manzana incluye patios y parcelas que ha cortado
  // la pista. Anclar a la arista construida, dejando libres las esquinas.
  const anclaje = (l, p, y, edge = 0) => {
    if (y > l.top - .65) return null;
    const a = l.P[edge], b = l.P[(edge + 1) % 4], dx = b[0] - a[0], dz = b[1] - a[1];
    const w = Math.hypot(dx, dz);
    if (w < 1.2) return null;
    const t = ((p[0] - a[0]) * dx + (p[2] - a[1]) * dz) / (w * w);
    if (t * w < .6 || (1 - t) * w < .6) return null;
    const x = a[0] + dx * t, z = a[1] + dz * t;
    if (Math.hypot(x - p[0], z - p[2]) > 3) return null;
    // La bandera sobresale perpendicular a la pared. Dejar paso al cable
    // por los lados aunque el anuncio sea largo.
    if (K.banderas.some(m => m.top > y - 1.3 && Math.hypot(x - m.x, z - m.z) < m.reach + .6 &&
        Math.abs((x - m.x) * m.nz - (z - m.z) * m.nx) < 1.15 + m.reach * .14)) return null;
    return [x, y, z];
  };
  // Si el vano está ocupado, buscar el siguiente par de fachadas.
  const y0 = 11.4, lucesRng = rng(329);
  let nT = 0;
  for (let s = VIEJO[0] + 20; s < VIEJO[1] - 20; s += 2) {
    const s2 = s + (lucesRng() - .5) * 4, a = frente(s, 1), b = frente(s2, -1);
    if (!a || !b || Math.min(a.h, b.h) < y0 + 1.6) continue;
    const mid = T.pos(s, 0);
    if (Math.hypot(mid[0] - 177, mid[2] - 463) < 30) continue;
    const B1 = world.barrier(s, 1) + C.FR, B2 = world.barrier(s2, -1) + C.FR;
    if (B1 + B2 > 46) continue;
    const p = T.pos(s, B1), q = T.pos(s2, -B2);
    // Si hay un cartel, subir los dos extremos juntos sin superar la fachada.
    const h1 = p[1] + y0 + lucesRng(), h2 = q[1] + y0 + lucesRng();
    let u, v;
    for (let j = 0; j < 8; j++) {
      u = anclaje(a, p, h1 + j * .7);
      v = anclaje(b, q, h2 + j * .7);
      if (u && v) break;
    }
    if (!u || !v || PUERTAS.some(g => Math.abs(s - g) < 9)) continue;
    if (vueltos.some(([x, , z]) => Math.min(Math.hypot(u[0] - x, u[2] - z), Math.hypot(v[0] - x, v[2] - z)) < 4.5)) continue;
    tira(u, v, 1.1, Math.round((B1 + B2) / 2), 1.04);
    luz(1, mid[0], mid[2], 15, .3);
    tinte(mid[0], mid[2], 13, '#ff5a28', .22);
    nT++;
    s += 24 + lucesRng() * 13;
  }
  for (const side of [1, -1]) for (let s = 660, k = 0; s < 2790; s += 5.2, k++) {
    const B = world.barrier(s, side), i = T.idx(s), yaw = Math.atan2(-side * T.lx[i], -side * T.lz[i]), P = (d) => T.pos(s, side * (B + d)), p = P(3.6), at = P(C.FR + 3); if (occ.at(at[0], at[2]) !== 2 || trk.at(...tp(s, side * (B + 4.6)))) continue;
    const y = Math.max(p[1] + 0.06, 0), viejo = s > VIEJO[0] && s < VIEJO[1]; if (viejo && k % 3 === 1) { const q = P(4.3); S.add('carrito', q[0], y, q[2], yaw + (r() - 0.5) * 0.2, 1, pick(TOL), k); luz(1, p[0], p[2], 8, 0.9); tinte(p[0], p[2], 7, '#ffa050', 0.4); if (r() < 0.6) puestos.push([q[0], y + 1.5, q[2]]); } else if (k % 6 === 3) lamp(p[0], y, p[2], 1, 12);
    if (viejo) { const q = P(4.9), v = P(2.3); if (k % 3 === 0 && r() < 0.5) { S.add('expende', q[0], y, q[2], yaw, 1, pick(CP), k); tinte(p[0], p[2], 4.5, '#bfe4ff', 0.5); luz(2, q[0], q[2], 5, 0.7); } else if (k % 3 === 2 && r() < 0.6) { S.add('cajas', q[0], y, q[2], yaw, 1); } if (r() < 0.4) for (let n = 0; n < 3; n++) { const m = T.pos(s + n * 0.85, side * (B + 2.2)); S.add('moto', m[0], y, m[2], yaw + 1.57 + (r() - 0.5) * 0.3 + 1.57, 1, pick(CP), k + n); } else if (r() < 0.55) { S.add('mesa', v[0], y, v[2], r() * 6, 1); for (const a of [0.4, 1.97, 3.54]) if (r() < 0.75) man('sienta', v[0] + Math.cos(a) * 0.75, y - 0.1, v[2] - Math.sin(a) * 0.75, a - 1.57); } else if (r() < 0.4) S.add('bici', v[0], y, v[2], yaw + 1.4, 1, pick(CP), k); }
    for (let n = 0; n < (viejo ? 3 : 1); n++) { const q = P(1.5 + r() * 3.4), t = r(); man(q && t < 0.62 ? 'pie' : t < 0.85 ? 'anda' : 'anima', q[0] + (r() - 0.5) * 2, y, q[2] + (r() - 0.5) * 2, yaw + (r() - 0.5)); }
  }
  // calles de la retícula: farolas, tiras de farolillos, coches aparcados y gente
  for (const c of C.calles) {
    const { Q, W, H, st } = c, h = st / 2; for (const [u, w] of [[-W, H + 1], [2, H + 1], [W + 1, 2]]) { const [x, z] = Q(u, w); if (!libre(x, z)) continue; if (c.dist < 460) lamp(x, suelo(x, z) + 0.05, z, 1.1, 14); else luz(1, x, z, 18, 0.8); }
    if (c.dist > 260) continue;
    if (c.t !== 'torres' && c.dist > 48) {
      // Solo edificios rectangulares de la misma calle, sin invadir el circuito.
      const blocks = C.lots.filter(l => l.nota?.recta && l.yaw === c.a && Math.hypot(l.x - c.x, l.z - c.z) < 85);
      const wall = (u, w, edge) => {
        const [x, z] = Q(u, w), y = suelo(x, z) + 7;
        for (const l of blocks) {
          const p = anclaje(l, [x, y, z], y, edge);
          if (p) return p;
        }
      };
      for (let u = -W + 6; u < W; u += 12) {
        const a = wall(u, H, 0), b = wall(u, H + st, 2);
        if (!a || !b || Math.abs(a[1] - b[1]) > 2 || !libre(...Q(u, H + h), h + 4)) continue;
        tira(a, b, .6, Math.round(st / 1.9));
      }
    }
    for (let k = 0; k < 5; k++) { const [x, z] = r() < 0.6 ? Q((r() * 2 - 1) * W, H + h + (r() - 0.5) * 4) : Q(W + h + (r() - 0.5) * 4, (r() * 2 - 1) * H); if (libre(x, z, 2)) man(r() < 0.7 ? 'anda' : 'pie', x, suelo(x, z) + 0.05, z, c.a + pick([0, 1.57, 3.14, 4.71])); }
    for (let u = -W + 3; u < W - 3; u += 6.4) if (r() < 0.55) { const [x, z] = Q(u, H + 1.3 + (st > 10 ? 0.8 : 0)); if (libre(x, z, 3)) CARS.add(pick(['turismo', 'suv', 'compacto', 'furgon']), x, suelo(x, z) + 0.02, z, c.a + (r() < 0.5 ? 0 : Math.PI), 1, pick(CP), u); }
  }
  // plazas: mercado nocturno con puestos en hilera bajo una carpa de luces
  for (const p of C.calles.plazas || []) { if (p.dist > 420) continue; const { Q, W, H } = p; luz(1, p.x, p.z, 34, 1.2); const y = suelo(p.x, p.z), med = [p.x, y + 9, p.z]; Gu.use(cable).bar([p.x, y, p.z], med, 0.09, 6); for (const [u, w] of [[-W, -H], [W, -H], [W, H], [-W, H], [0, -H], [0, H]]) { const [x, z] = Q(u * 0.94, w * 0.94); Gu.use(cable).bar([x, y, z], [x, y + 5.4, z], 0.06, 5); tira([x, y + 5.3, z], med, 0.8, 12); } for (let i = 0; i < W / 3 - 1; i++) for (let j = 0; j < H / 5; j++) { const [x, z] = Q(-W + 5 + i * 6, -H + 6 + j * 10); if (!libre(x, z, 3)) continue; S.add('carrito', x, suelo(x, z) + 0.05, z, p.a + (j % 2 ? Math.PI : 0), 1.1, pick(TOL), i); if (r() < 0.5) puestos.push([x, y + 1.6, z]); for (let q = 0; q < 2; q++) man(r() < 0.6 ? 'pie' : 'anda', x + (r() - 0.5) * 4, y + 0.05, z + 2 + r() * 2, r() * 6); } }

  // ------------------------------------------------------------ bajo el viaducto: aparcamiento y mercado
  for (let s = T.meta.over[0] + 40, k = 0; s < T.meta.over[1] - 40; s += 3.1, k++) { const i = T.idx(s); if (T.y[i] - T.yb[i] < 5.5) continue; const yaw = Math.atan2(-T.tz[i], T.tx[i]), merc = s > 3240 && s < 3480; for (const d of merc ? [-6.5, 6.5] : [-5.8, 5.8]) { const p = T.pos(s, d), x = p[0], z = p[2]; if (sobrePista(T, x, z, 7) || r() < 0.22) continue; const y = suelo(x, z) + 0.03; if (merc) { if (k % 2) continue; S.add('carrito', x, y, z, yaw + (d > 0 ? 0 : Math.PI), 1.1, pick(TOL), k); luz(1, x, z, 8, 1); if (r() < 0.4) puestos.push([x, y + 1.6, z]); man('pie', x + r() * 2 - 1, y, z + r() * 2 - 1, r() * 6); } else CARS.add(pick(['turismo', 'suv', 'compacto', 'turismo']), x, y, z, yaw + (r() < 0.5 ? 1.57 : -1.57), 1, pick(CP), k); } if (k % 9 === 0) luz(2, T.pos(s, 0)[0], T.pos(s, 0)[2], 17, 0.7); }

  // ------------------------------------------------------------ paseo marítimo
  for (let x = PASEO[0] + 6, n = 0; x < PASEO[1] - 4; x += 4.2, n++) {
    const zq = x < -640 ? -84 + 12 * (x + 900) / 260 : -72, at = (d) => [x, Math.max(MAR + 1.4, L.G(x, zq + 14) + 0.5), zq + d]; if (n % 6 === 0) lamp(...at(8.2), 1.1, 13); if (n % 4 === 1) { const p = at(9.6); S.add('palma', p[0], p[1] - 0.4, p[2], r() * 6, 0.9 + r() * 0.3); } if (n % 7 === 3) S.add('bench', ...at(3.2), Math.PI);
    if (n % 17 === 9) { const p = at(6.6); S.add('carrito', ...p, 0, 1.15, pick(TOL), n); luz(1, p[0], p[2], 9, 1.1); puestos.push([p[0], p[1] + 1.6, p[2]]); } for (let q = 0; q < (low ? 1 : 2); q++) if (r() < 0.62) { const b = r() < 0.45; man(b ? (r() < 0.6 ? 'apoya' : 'pie') : r() < 0.7 ? 'anda' : 'pie', x + r() * 4, at(0)[1], zq + (b ? 1.1 : 2.4 + r() * 5.5), b ? Math.PI : (r() < 0.5 ? 1.57 : -1.57) + (r() - 0.5) * 0.5); }
  }
  put(Gu);
  // huecos entre la pista y la ciudad: arbolado, farolas y coches aparcados, para que no quede ningún descampado
  { const AR = new Scatter(near, id, { cell: 44, near: 130 * big }), AL = new Scatter(far, id, { cell: 120, near: low ? 300 : 700, desde: 130 * big }), K = ['platano', 'tilo', 'platano']; for (let x = -740; x < 1080; x += 9.5) for (let z = -66; z < 860; z += 9.5) { const X = x + (r() - 0.5) * 5, Z = z + (r() - 0.5) * 5; if (occ.at(X, Z) || !occ.freeDisc(X, Z, 3) || L.sd(X, Z) < 14 || world.trackDist(X, Z) > 130) continue; const y = suelo(X, Z), t = r(); if (t < 0.3) { const k = pick(K), a = r() * 6, s = 0.7 + r() * 0.35; if (conCartel(X, Z, 3.4 * s)) continue; AR.add(k, X, y - 0.05, Z, a, s); AL.add(k + '_', X, y - 0.05, Z, a, s); } else if (t < 0.42) lamp(X, y, Z, 1, 13); else if (t < 0.6) CARS.add(pick(['turismo', 'suv', 'compacto', 'furgon']), X, y + 0.02, Z, r() < 0.5 ? 1.57 : -1.57, 1, pick(CP), x); } AR.finish(); AL.finish(10); }

  // ------------------------------------------------------------ barcos: amarrados, de paso y pescadores con sus luces
  const YP = [palette('#f6f6f3', null, '#e9e2d2', '#1b2a44', null), palette('#1d2b44', null, '#efe9dc', '#e9e2d2', null), palette('#2c3034', null, '#e9e2d2', '#c9a24a', null)];
  for (let x = -860, k = 0; x < 580; k++) { const y = [48, 0, 34, 0, 62, 0][k % 6], z = x < -640 ? -92 : -80; if (y) { VI.add('yate' + y + 'N', x, MAR, z - y * 0.1, r() < 0.5 ? 0 : Math.PI, 1, pick(YP), k, 0.92); x += y / 2 + 26; } else { VI.add('junco', x, MAR, z - 2, r() < 0.5 ? 0 : Math.PI, 1, pick(VEL), k); x += 40; } luz(1, x - 30, z - 6, 20, 0.6); x += r() * 40; }
  const loop = (cx, cz, rx, rz, m = 60) => Array.from({ length: m }, (_, k) => [cx + Math.cos(k / m * 6.2832) * rx, MAR, cz + Math.sin(k / m * 6.2832) * rz]);
  for (let k = 0; k < 10; k++) movers.add('junco', movers.path(loop(-780 + k * 190, -390 + (k % 3) * 40, 190 + (k % 4) * 36, 70 + (k % 3) * 26), true), (k % 2 ? 1 : -1) * (1.7 + r()), k * 160, VEL[k % 3], { bob: 0.12 });
  for (let k = 0; k < 4; k++) movers.add('ferry', movers.path(loop(120 + (k % 2) * 260, -400, 760, 190 + k * 16, 90), true), k % 2 ? 6 : -6, k * 640, 0, { bob: 0.06 });
  for (let k = 0; k < 46; k++) { const x = -1300 + r() * 3000, z = orilla(x) + 60 + r() * 560; if (z > -130) continue; chispas.push([x, MAR + 2.5, z, ...C3(r() < 0.8 ? '#ffd9a0' : '#e8f4ff', 4)]); }
  // tren y tráfico
  { const P = movers.path(C.tren.map((p) => [p.x, p.y + 0.12, p.z])); for (const [v, side, off] of [[17, -2.2, 0], [-16, -2.2, 700], [17, -2.2, 2100], [-16, -2.2, 2700]]) for (let k = 0; k < 6; k++) { const a = k === 0 || k === 5; movers.add(a ? 'vagonA' : 'vagonB', P, v, off - k * 17.9, 0, { side: v > 0 ? side : -side, flip: a && (v > 0 ? k === 5 : k === 0) }); } }
  { const cal = []; for (const c of C.calles) if (c.t === 'torres' && c.dist > 60 && c.dist < 420) cal.push(c); for (let n = 0; n < (low ? 6 : 16) && cal.length; n++) { const c = cal[(n * 13) % cal.length], pts = []; for (let u = -260; u <= 260; u += 13) { const [x, z] = c.Q(u, c.H + c.st / 2); if (trk.at(x, z) || L.sd(x, z) < 20) { if (u < 0) pts.length = 0; else break; } else pts.push([x, suelo(x, z) + 0.05, z]); } if (pts.length < 14) continue; const p = movers.path(pts); for (let k = 0; k < 5; k++) movers.add(pick(['turismoN', 'suvN', 'compactoN']), p, k % 2 ? 8 : -8, r() * p.L, pick(CP), { side: 2.2 }); }
    const ot = []; for (let x = -1580; x < 2080; x += 16) ot.push([x, 3.5, orilla(x) - 17]); const b = movers.path(ot); for (let k = 0; k < (low ? 30 : 90); k++) movers.add('luces', b, (k % 2 ? 1 : -1) * (13 + (k % 3)), r() * b.L, 0, { side: 2 + (k % 2) * 2 }); }
  // luces sueltas en los montes y resplandor de la ciudad sobre las nubes
  for (let k = 0; k < 500; k++) { const a = r() * 6.283, d = 1700 + r() * 2600, x = 180 + Math.cos(a) * d, z = 330 + Math.sin(a) * d; chispas.push([x, L.G(x, z) + 6 + r() * 10, z, ...C3(r() < 0.7 ? '#ffb468' : '#dfe9ff', 1.2 + r() * 2)]); }
  const DE = detalle(ctx, C, { conCartel, paneles, put, luz, tinte, r, low, trk, occ, movers, puntosLuz: chispas });
  for (const [x, y, z, a] of DE.plaza) { S.add('carrito', x, y, z, a, 1.15, pick(TOL), x); puestos.push([x, y + 1.6, z]); luz(1, x, z, 8, 0.8); for (let q = 0; q < 6; q++) { const e = r() * 6.283, d = 18 + r() * 26, X = 94 + Math.cos(e) * d, Z = 584 + Math.sin(e) * d; man(r() < 0.6 ? 'anda' : 'pie', X, y, Z, r() * 6); } }
  const lejos = puntos(scene, chispas); resplandor(scene, [100, -20, -1800], 5600, 1300, '#ff5aa0', 0.05); resplandor(scene, [300, -20, 2300], 6000, 1300, '#4a9aff', 0.045);
  // vapor: planchas de los puestos y rejillas de la acera
  const rej = []; for (let s = 700, k = 0; s < 2780; s += 31 + r() * 24, k++) { const d = k % 2 ? 1 : -1, p = T.pos(s, d * (world.barrier(s, d) + 1.7)); if (!trk.at(...tp(s, d * (world.barrier(s, d) + 4.6)))) rej.push([p[0], p[1] + 0.1, p[2], 1.7, k % 3 ? '#b3aea8' : '#c4b8aa']); }
  const VA = vapor(scene, [...puestos.map((p) => [...p, 1]), ...rej], low ? 3 : 5);
  // reflectores en las 5 azoteas más altas y fuegos sobre la bahía al ganar (exactos de 9f19044)
  const altas = C.torres.slice().sort((a, b) => b.top - a.top).filter((t, k, l) => l.slice(0, k).every((q) => Math.hypot(q.x - t.x, q.z - t.z) > 260)).slice(0, 5), haces = new Haces(scene, altas.flatMap((t, k) => [0, 1].map((e) => ({ p: [t.x, t.top + 2, t.z], az: k * 1.3 + e * 2.6, el: 0.95, l: 1000, w0: 1.4, w1: 34, c: LED[(k + e) % 4], k: 0.16, v: 0.16 + 0.05 * k, d: 0.7, e: 0.24 }))));
  const fuegos = new Fuegos(scene, [[-380, MAR, -330], [-120, MAR, -400], [140, MAR, -340], [420, MAR, -400], [680, MAR, -330], [900, MAR, -260]]);
  NM.bake(L.G); gen.finish(); for (const s of [S, PE, VI, CARS, LU, FO]) s.finish(); movers.finish(); C.fin();
  const cams = (list) => despeja([near, far], Object.fromEntries(Object.entries(id).filter(([n]) => n !== 'focos' && n !== 'pilon')), list);
  return { cams, near, far, movers, fuegos, nT, carteles: K.n, DE, event(e, sim) { if (sim.session && sim.session.id !== 'RACE') return; if (e.type === 'finish' && e.pos === 1) { fuegos.lanza(45); DE.fiesta(); } }, update(dt, cam) { K.u.uT.value += dt; VA.update(dt); haces.update(dt); const sun = world.render.sun, h = world.render.post?.lh || world.renderer.domElement.height; near.focus(sun); far.focus(sun); near.update(cam); far.update(cam); movers.update(dt); gen.ver(cam); lejos.update(dt, h); fuegos.update(dt, h); DE.update(dt, h, cam); } };
}
