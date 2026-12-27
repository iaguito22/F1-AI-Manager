// Puerto Alba: monumentos, puerto, playa y todo lo que da vida a la ciudad (arbolado, mobiliario, gente, tráfico, trenes, barcos).
import * as THREE from 'three';
import { Geo, M } from './geo.js';
import { palette, cityMaterial } from './surf.js';
import { DynSet, Scatter, Movers, moduleAt } from './blocks.js';
import { MODS } from './modules.js';
import { catalog, peoplePal, carPal, PEOPLE } from './props.js';
import { REFL } from './water.js';
import { SEA, QUAY, PROM, ISLA, CASTILLO } from './alba.js';
import { addCrowd } from '../world/crowd.js';
import { rng, noise2 } from './plan.js';
import { viaducto } from './aereo.js';
import { surface } from '../render/materials.js';
import * as LM from './landmarks.js';

const PUENTE = -1165, NORIA = [848, -28], CONCHA = [-862, -26], TORRE = [912, 1217];
export function dressAlba(ctx, C) {
  const { T, world, scene } = ctx, { L, trk, low, quay, occ } = C, r = rng(777), cat = catalog(), id = cat.id, PP = peoplePal(), CP = carPal(), pick = (l) => l[Math.floor(r() * l.length)];
  const near = new DynSet(scene, cat.types, { near: 140, far: false }), far = new DynSet(scene, cat.types, { near: 900, layer: REFL });
  const big = low ? 0.6 : 1, S = new Scatter(near, id, { cell: 40, near: 130 * big }), TH = new Scatter(near, id, { cell: 44, near: 105 * big }), TL = new Scatter(far, id, { cell: 130, near: low ? 420 : 1000 }), PE = new Scatter(near, id, { cell: 40, near: 150 * big }), V = new Scatter(far, id, { cell: 90, near: 1500 }), CARS = new Scatter(near, id, { cell: 60, near: 210 * big });
  const tree = (k, x, y, z, s = 1) => { const a = r() * 6.28, sy = s * (0.9 + 0.25 * r()); TH.add(k, x, y - 0.05, z, a, s, 0, 0, 0, sy); TL.add(k + '_', x, y - 0.05, z, a, s, 0, 0, 0, sy); };
  const gente = [], POSE = { pie: [], anda: [], anima: [], apoya: [], sienta: [] }; PEOPLE.forEach(([p], k) => POSE[p].push('p' + k));
  // de pie: el público recortado de world/crowd.js en grupos de 110 m, con una sombra propia; sentados y tumbados, de bulto
  const GE = new Map(), man = (pose, x, y, z, yaw) => { if (pose === 'sienta') { PE.add(pick(POSE.sienta), x, y, z, yaw, 0.94 + r() * 0.12, pick(PP)); return; } const k = Math.floor(x / 110) * 1009 + Math.floor(z / 110); let l = GE.get(k); if (!l) GE.set(k, l = []); l.push({ p: [x, y, z], yaw }); };
  const stat = cityMaterial('static'), put = (g, x = 0, y = 0, z = 0, yaw = 0, o = {}) => [].concat(g).map((G) => {
    if (!G.done && !G.a.length) for (let k = 0; k < G.v; k++) G.a.push(0, 1, 0, 0.4);
    const m = new THREE.Mesh(G.build(), stat); m.position.set(x, y, z); m.rotation.y = yaw; if (o.s) m.scale.setScalar(o.s); m.castShadow = !o.noShadow; m.receiveShadow = true; m.layers.enable(REFL); m.userData.noOcclude = m.userData.dynamic = true; m.raycast = () => {}; m.updateMatrix(); m.matrixAutoUpdate = !!o.turn; scene.add(m); return m;
  });
  const Hi = new Geo().pal(0, 1);                       // césped de jardines, parques y boxes: una malla con la hierba de la biblioteca
  const top = (x, z) => L.top(x, z), libre = (x, z) => !occ.at(x, z) && !trk.at(x, z);

  // ------------------------------------------------------------ monumentos
  const br = LM.suspension({ x: PUENTE, z0: -1330, z1: 430, za: -262, zb: -690, y: 42, h: 118, w: 20, col: '#3f8f84', ground: (z) => L.G(PUENTE, z), water: SEA }); put(br.parts);
  // noria en la explanada del morro, al fondo de la recta
  const [wx, wz] = NORIA, wy = L.E(wx, wz) - 0.3, W = LM.wheel(40, 28), wh = put(W.ring, wx, wy + 47, wz, 0, { turn: true })[0]; put(W.legs, wx, wy + 47, wz); world.addOccluder(wx, wz, 5, 24, 0, wy, wy + 40);
  const nC = 28, cab = new THREE.InstancedMesh(W.cabin.build(), cityMaterial('inst'), nC); { const A = new Float32Array(nC * 4), pc = ['#e9e4d8', '#e8a23c', '#d9593a', '#3f8f84'].map((c) => palette(c, null, '#ffffff', c, null)); for (let k = 0; k < nC; k++) { A[k * 4] = pc[k % 4]; A[k * 4 + 1] = k; } cab.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(A, 4)); cab.frustumCulled = false; cab.raycast = () => {}; cab.userData.noOcclude = cab.userData.dynamic = true; cab.layers.enable(REFL); scene.add(cab); }
  let wa = 0; const mt = new THREE.Matrix4(), turn = (dt) => { wa += dt * 0.045; wh.rotation.x = -wa; for (let k = 0; k < nC; k++) { const a = k / nC * Math.PI * 2 + wa; mt.makeTranslation(wx, wy + 47 + Math.sin(a) * 40 - 2.5, wz + Math.cos(a) * 40); cab.setMatrixAt(k, mt); } cab.instanceMatrix.needsUpdate = true; }; turn(0);
  for (const [dx, dz] of [[-26, 30], [22, 34], [30, -30], [-22, -36], [26, 4]]) { const x = wx + dx, z = wz + dz; if (trk.at(x, z) || L.sd(x, z) < 4) continue; V.add('kiosk', x, wy, z, r() * 6, 1, pick(CP), 3, 0.8); for (let k = 0; k < 9; k++) man(r() < 0.5 ? 'pie' : 'anda', x + (r() - 0.5) * 12, wy + 0.05, z + (r() - 0.5) * 9, r() * 6.28); }
  { const [cx, cz] = CASTILLO; put(LM.castle((x, z) => L.G(cx + x, cz + z)), cx, 0, cz); world.addOccluder(cx, cz, 50, 34, 0, L.G(cx, cz) - 8, L.G(cx, cz) + 16); for (let k = 0; k < 130; k++) { const a = r() * 6.28, d = 72 + r() * 62, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (!occ.at(x, z) || occ.at(x, z) === 4) tree(r() < 0.6 ? 'pino' : r() < 0.6 ? 'olivo' : 'cipres', x, L.G(x, z), z, 0.9 + r() * 0.5); } }
  { const [cx, cz] = [330, 640]; let y = -99; for (const [a, b] of [[-23, -32], [23, -32], [-23, 32], [23, 32]]) y = Math.max(y, L.G(cx + a, cz + b)); put(LM.basilica(y), cx, 0, cz, 0.1); world.addOccluder(cx, cz, 23, 32, 0, y - 5, y + 45); }
  { const [cx, cz] = TORRE, y = Math.min(T.y[T.idx(2250)], T.y[T.idx(2370)]) + 0.1; put(LM.torreAlba(44), cx, y, cz); world.addOccluder(cx, cz, 5.5, 5.5, 0, y, y + 36); const G = new Geo().pal(0, 1); G.use(M('#d8d0c0', { l: 'calcada', r: 0.8 })).cyl(cx, y - 2, cz, 21, y + 0.02, 21, 40); put(G); for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, x = cx + Math.cos(a) * 17.5, z = cz + Math.sin(a) * 17.5; if (world.trackDist(x, z) < 11) continue; if (k % 2) tree('palma', x, y, z, 0.95); else { S.add('planter', x, y, z); S.add('flores', x, y + 0.55, z, r() * 6, 1.1); } } }
  { const [cx, cz] = [-298, 938], y = T.y[T.idx(3940)]; put(LM.fountain(), cx, y, cz, 0, { s: 0.6 }); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283; const x = cx + Math.cos(a) * 9.5, z = cz + Math.sin(a) * 9.5; if (world.trackDist(x, z) > 11) tree('palmera', x, y, z, 0.9); } }
  { const [cx, cz] = [-150, 470], y = top(cx, cz); const G = new Geo().pal(0, 1); G.use(M('#d8d0c0', { l: 'calcada', r: 0.8 })).cyl(cx, y - 1.5, cz, 34, y + 0.16, 34, 48); put(G); put(LM.fountain(), cx, y + 0.18, cz); for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283, q = k % 2 ? 20 : 27, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q; if (k % 2) S.add('bench', x, y + 0.16, z, Math.PI / 2 - a); else tree('palmera', x, y + 0.1, z, 1.1); } for (let k = 0; k < 60; k++) { const a = r() * 6.28, q = 10 + r() * 20; man(r() < 0.6 ? 'anda' : 'pie', cx + Math.cos(a) * q, y + 0.17, cz + Math.sin(a) * q, r() * 6.28); } }
  { const [cx, cz] = CONCHA, y = Math.max(L.E(cx, cz) - 0.4, 4); put(LM.concha(44), cx, y, cz, 0.95); world.addOccluder(cx, cz, 40, 22, 0.95, y, y + 34); for (let k = 0; k < 26; k++) { const a = k / 26 * 6.283, x = cx + Math.cos(a) * 60, z = cz + Math.sin(a) * 60; if (libre(x, z) || occ.at(x, z) === 4) tree('palma', x, L.G(x, z), z, 1.05); } }
  // isla: faro grande, casas blancas y pinar; faro rojo en la punta del espigón
  { const [ix, iz] = ISLA, g = L.isla, iy = g(ix, iz); put(LM.lighthouse(24, '#d9593a'), ix, iy - 1.5, iz); for (let k = 0; k < 170; k++) { const a = r() * 6.28, q = 24 + r() * 100, x = ix + Math.cos(a) * q, z = iz + Math.sin(a) * q, y = g(x, z); if (y > SEA + 3) tree(r() < 0.75 ? 'pino' : 'olivo', x, y - 0.4, z, 0.8 + r() * 0.5); } }
  put(LM.breakwater([862, -88], [1060, -226], 8, SEA + 2.6)); put(LM.lighthouse(14), 1060, SEA + 1.8, -226); put(LM.lighthouse(10, '#2f7a4f'), 806, L.E(806, -70) - 0.3, -66);

  // ------------------------------------------------------------ tren elevado
  put(viaducto(C.via, T, world, L));
  const movers = new Movers(scene, cat); { const P = movers.path(C.via.map((p) => [p.x, p.y + 0.02, p.z])); for (const [dir, base] of [[1, 0], [1, P.L * 0.5], [-1, P.L * 0.22], [-1, P.L * 0.74]]) for (let q = 0; q < 4; q++) movers.add(q === 0 || q === 3 ? 'trenA' : 'trenB', P, dir * 13.5, base - dir * q * 12.9, 0, { side: 2, flip: q === 3 }); }

  // ------------------------------------------------------------ grandes barcos y terminal de contenedores (orilla norte)
  put(LM.cruise(262, 33), -470, SEA, -96 - 20, Math.PI * 1.0); world.addOccluder(-470, -116, 131, 16, 0, 0, 44);
  const nz = -690, ny = 3.4; put(LM.cargo(250, 36), -330, SEA, nz + 19, Math.PI); put(LM.cargo(210, 32, 9), 60, SEA, nz + 17, 0);
  [[-520, '#d9593a', 0, 0.35], [-430, '#2f62a8', 0, 0.6], [-350, '#d9593a', 0, 0.2], [-250, '#2f62a8', 0, 0.75], [-140, '#d9593a', 1, 0], [-20, '#2f62a8', 0, 0.5], [70, '#d9593a', 0, 0.3], [160, '#2f62a8', 1, 0]].forEach(([x, c, up, t]) => put(LM.stsCrane(c, up, t), x, ny, nz - 2, Math.PI));
  { const cp = ['#b8452e', '#2f62a8', '#d8d5cc', '#3f7a52', '#c98a2c', '#6d2f3f', '#4f8aa0', '#8b8f92', '#d9662c'].map((c) => palette(c, 'corrugated', c, c, 'corrugated'));
    for (let bx = -640; bx < 230; bx += 74) for (let bz = nz - 48; bz > nz - 200; bz -= 34) { const h0 = 2 + Math.floor(r() * 4); for (let a = 0; a < 5; a++) for (let b = 0; b < 6; b++) { const x = bx + a * 12.6, z = bz - b * 2.6, n = Math.max(0, h0 + (noise2(bx * 0.1 + a * 0.6, bz * 0.1 + b * 0.5) * 3 | 0) - 1), y = L.G(x, z); for (let k = 0; k < Math.min(6, n); k++) V.add('container', x, y + k * 2.62, z, 0, 1, pick(cp), k); } } }

  // ------------------------------------------------------------ marina: yates amarrados de popa y pantalanes con veleros
  const YP = [palette('#f6f6f3', null, '#e9e2d2', '#1b2a44', null), palette('#f6f6f3', null, '#2b2f36', '#b52d2a', null), palette('#1d2b44', null, '#efe9dc', '#e9e2d2', null), palette('#d9dcde', null, '#7a5a3c', '#22262b', null), palette('#f2efe6', null, '#c2a06a', '#22565e', null), palette('#2c3034', null, '#e9e2d2', '#c9a24a', null)], WP = YP.slice(0, 2).concat(YP[4]);
  const popa = (x0, x1, z0) => { for (let x = x0, k = 0; x < x1; k++) { const b = [48, 34, 62, 48, 34, 48, 62, 34][k % 8], w = b * 0.175 + 4; x += w / 2; if (x + w / 2 > x1 + 4) break; const z = z0 - b / 2 - 3.2; V.add('yate' + b, x, SEA, z, Math.PI / 2, 1, r() < 0.72 ? pick(WP) : pick(YP), k, 0.5); const fr = b * 0.052; for (let q = 0; q < 5; q++) man(r() < 0.5 ? 'pie' : r() < 0.6 ? 'anima' : 'apoya', x + (r() - 0.5) * b * 0.1, SEA + fr + 0.02, z0 - 3.2 - b * (0.1 + r() * 0.07), r() * 1.2 - 0.6); for (const s of [-1, 1]) S.add('bollard', x + s * w * 0.4, world.quayY(x, z0 - 0.7) + 0.12, z0 + 0.8, 0, 1); x += w / 2; } };
  popa(340, 562, -48); popa(-280, 325, -72); popa(580, 800, -76);
  for (let k = 0; k < 6; k++) { const x = 330 + k * 66, z = -205; put(LM.pontoon(96), x, SEA, z, Math.PI / 2, { noShadow: true }); for (let q = 0; q < 14; q++) for (const s of [-1, 1]) { if (r() < 0.1) continue; const t = pick(['velero', 'velero', 'velero16', 'lancha', 'crucerito', 'velero']), len = { velero: 12, velero16: 16, lancha: 9, crucerito: 14 }[t]; V.add(t, x + s * (2 + len / 2), SEA, z - 44 + q * 6.6, s > 0 ? 0 : Math.PI, 1, pick(YP), q, 0.4); } }
  for (let k = 0; k < 22; k++) { const t = 0.08 + k * 0.042, x = -1060 + 180 * t * 1.0, z = -160 + 56 * t; V.add(k % 5 === 0 ? 'rabelo' : 'fishing', x, SEA, z - 9 - (k % 2) * 7, 0.3 + (r() - 0.5) * 0.2, 1, pick(CP), k); }
  for (let k = 0; k < 46; k++) { const s = 1000 + r() * 1080, w = L.width(s), p = T.pos(s, PROM.d + w + 45 + r() * 150); V.add(pick(['velero', 'fishing', 'lancha', 'crucerito', 'velero']), p[0], SEA, p[2], -2.2 + (r() - 0.5) * 0.7, 1, pick(YP), k, 0.4); }   // fondeados en la bahía

  // ------------------------------------------------------------ paseo del muelle
  for (let k = 0; k < QUAY.length - 1; k++) {
    const len = Math.hypot(QUAY[k + 1][0] - QUAY[k][0], QUAY[k + 1][1] - QUAY[k][1]); if (len < 30) continue; const yaw = Math.atan2(-(QUAY[k + 1][1] - QUAY[k][1]), QUAY[k + 1][0] - QUAY[k][0]);
    const at = (s, d) => { const [x, z] = quay.at(k, s / len, d); return trk.at(x, z) || (d < 1 ? 0 : [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => trk.at(x + a * 3, z + b * 3))) ? null : [x, world.quayY(x, z) + 0.06, z]; };
    for (let s = 1.6; s < len; s += 3) { const p = quay.at(k, s / len, 0.5); if (k < 3 || k > 8) S.add('rail', p[0], world.quayY(p[0], p[1]) + 0.12, p[1], yaw); }
    for (let s = 6; s < len; s += 12) { let p; if ((p = at(s, 12.6))) { tree(r() < 0.75 ? 'palma' : 'palmera', ...p, 0.95 + r() * 0.3); S.add('lantana', p[0] + 1, p[1], p[2], r() * 6, 0.9); } if ((p = at(s + 6, 21))) tree(r() < 0.35 ? 'jacaranda' : 'palma', ...p, 0.9 + r() * 0.3); }
    for (let s = 12; s < len; s += 24) { let p; if ((p = at(s, 11.4))) V.add('lampOld', ...p, yaw, 1.15); if ((p = at(s + 4, 3))) S.add('bench', ...p, yaw + Math.PI); if ((p = at(s + 11, 11.2))) S.add('planter', ...p, 0), S.add('flores', p[0], p[1] + 0.55, p[2], r() * 6, 1.1); }
    for (let s = 20; s < len; s += 62) { let p; if ((p = at(s, 17))) { V.add('kiosk', ...p, r(), 1, pick(CP), 5, 0.7); for (let q = 0; q < 7; q++) { const c = at(s + 5 + (q % 4) * 3.2, 15 + (q >> 2) * 3.6); if (c) { S.add('cafe', ...c, r() * 6, 1, pick(CP)); S.add('parasol', ...c, r() * 6, 1, pick(CP)); if (r() < 0.8) man('sienta', c[0] + 0.85, c[1], c[2] + 0.1, -1.57); } } } }
    for (let s = 3; s < len; s += low ? 6 : 2.1) { const d = r() < 0.4 ? 1.6 + r() * 2 : 3 + r() * 22, p = at(s, d); if (p) man(d < 3 ? 'pie' : r() < 0.6 ? 'anda' : 'pie', ...p, d < 3 ? (r() < 0.6 ? yaw : yaw + Math.PI) : yaw + (r() < 0.5 ? 1.57 : -1.57) + (r() - 0.5)); }
    for (let s = 15; s < len; s += 30) { const p = at(s, 25); if (p) V.add('flagpole', ...p, 0.5 + r() * 0.3, 1, pick(PP)); }
  }

  // ------------------------------------------------------------ paseo de la bahía y playa
  const TOL = ['#e8a23c', '#d9593a', '#3f8f84', '#f1ede2', '#2f6fae', '#e4c84a'].map((c) => palette(c, null, '#f6f3ea', c, null)), P3 = (s, d, dy = 0) => { const p = T.pos(T.wrap(s), d); return [p[0], T.y[T.idx(s)] - 0.4 + dy, p[2]]; }, yawB = (s) => { const i = T.idx(s); return Math.atan2(T.lx[i], T.lz[i]); };
  for (let s = PROM.s0 + 8; s < PROM.s1 - 4; s += 3) {
    const n = Math.round((s - PROM.s0 - 8) / 3), y = yawB(s), D = PROM.d, B = world.barrier(s, 1) + 8.4, w = L.width(s), hole = Math.round((s - PROM.s0) / 3) % 40 < 3;
    if (n % 4 === 0) { tree('palma', ...P3(s, D - 9.6), 1 + r() * 0.35); S.add('lantana', ...P3(s + 1.4, D - 9.6), r() * 6, 0.8); } if (n % 4 === 2 && D - 14.5 > B) tree(r() < 0.25 ? 'palmera' : 'palma', ...P3(s, D - 15), 1 + r() * 0.3);
    if (n % 8 === 5) V.add('lampOld', ...P3(s, D - 8.9), y, 1.2); if (n % 6 === 1 && !hole) S.add('bench', ...P3(s, D - 2), y); if (n % 10 === 3) { const p = P3(s, D - 9.6); S.add('planter', ...p); S.add('flores', p[0], p[1] + 0.55, p[2], r() * 6, 1.2); } if (n % 14 === 9) V.add('flagpole', ...P3(s, D - 12), 0.7, 1, pick(PP));
    if (n % 34 === 17) { V.add('kiosk', ...P3(s, D - 13), r(), 1.15, pick(CP), 5, 0.7); for (let q = 0; q < 10; q++) { const c = P3(s + 5 + (q % 5) * 3, D - 15.5 + (q >> 2) * 2.6); S.add('cafe', ...c, r() * 6, 1, pick(TOL)); S.add('parasol', ...c, r() * 6, 1, pick(TOL)); if (r() < 0.8) man('sienta', c[0] + 0.85, c[1], c[2] + 0.1, -1.57); } }
    if (!low || n % 2) for (let q = 0; q < 2; q++) { const d = r() < 0.35 ? D - 1.3 - r() * 0.4 : B + 1 + r() * (D - B - 3), rl = d > D - 2; man(rl ? 'apoya' : r() < 0.65 ? 'anda' : 'pie', ...P3(s + r() * 3, d), rl ? y : y + (r() < 0.5 ? 1.57 : -1.57) + (r() - 0.5) * 0.6); }
    if (w < 16) continue; const yT = T.y[T.idx(s)], A = (o, t) => { const p = T.pos(T.wrap(s + o), D + t); return [p[0], L.sand(s + o, t, yT) + 0.03, p[2]]; };
    // sombrillas en hileras con tumbonas, toallas, casetas a rayas junto al muro y bañistas
    for (let t = 13; t < w - 9; t += 5.2) { if (noise2(s * 0.021, t * 0.05 + 4) < 0.42 || r() < 0.18) continue; const j = r() * 1.4, p = A(j, t + r()); S.add('parasol', ...p, r() * 6, 0.95, pick(TOL)); for (const q of [-1, 1]) if (r() < 0.75) { const c = A(j + q * 1.05, t + 0.8 + r() * 0.3), a = y + (r() - 0.5) * 0.3, lie = r(); S.add(lie < 0.6 ? 'tumbona' : 'toalla', ...c, a, 1, pick(TOL)); if (r() < 0.7) PE.add('tumb' + (r() * 4 | 0), c[0], c[1] - (lie < 0.6 ? 0 : 0.27), c[2], a, 0.97, pick(PP)); } }
    if (n % 2 === 0 && noise2(s * 0.03, 9) > 0.45) V.add('caseta', ...A(0, 6.5), y, 1, TOL[(n >> 1) % 5]);
    for (let q = 0; q < 2; q++) if (r() < 0.55) man(r() < 0.7 ? 'anda' : 'pie', ...A(r() * 3, w - 7 + r() * 8.5), y + (r() - 0.5) * 3);
  }

  // ------------------------------------------------------------ aceras junto a la pista: público en la valla, arbolado y farolas
  for (const side of [1, -1]) for (let s = 0; s < T.L; s += 2.2) {
    const B = world.barrier(s, side), P = (o) => { const p = T.pos(T.wrap(s), side * (B + o)); return [p[0], p[1] + 0.12, p[2]]; }, i = T.idx(s), yaw = Math.atan2(-side * T.lx[i], -side * T.lz[i]), bahia = side > 0 && s > PROM.s0 && s < PROM.s1;
    const ok = (o) => { const p = P(o); return trk.at(p[0], p[2]) === 0 ? p : null; }; const p6 = ok(6); if (!p6) continue; const cl = noise2(s * 0.03, side * 5 + 9), n = Math.round(s / 2.2), promenade = bahia || L.sd(p6[0], p6[2]) < 40;
    if (cl > 0.36) for (let q = 0; q < (cl > 0.6 ? 3 : 2); q++) { if (r() < 0.25) continue; const p = P(1.9 + q * 0.9 + r() * 0.5); if (!trk.at(p[0], p[2])) man(q === 0 ? (r() < 0.3 ? 'anima' : 'pie') : r() < 0.45 ? 'anima' : 'pie', p[0] + (r() - 0.5), p[1], p[2] + (r() - 0.5), yaw + (r() - 0.5) * 0.5); }
    if (n % 12 === 5 && !promenade && !occ.at(p6[0], p6[2])) { const p = P(4.9); tree(pick(['tilo', 'tilo', 'jacaranda']), ...p, 0.6 + r() * 0.12); world.addOccluder(p[0], p[2], 1.5, 1.5, 0, p[1] + 2, p[1] + 6); }
    if (n % 12 === 11 && !bahia) { const p = P(5.4); V.add('lampOld', ...p, yaw + 1.57, 1.1); } if (n % 24 === 17) { const p = P(5.5); S.add('planter', ...p); S.add('flores', p[0], p[1] + 0.55, p[2], r() * 6, 1); } if (n % 24 === 2) S.add('bench', ...P(5.6), yaw);
    if (n % 46 === 20) V.add('flagpole', ...P(5.2), 0.6, 0.9, pick(PP));
  }
  // entrada y salida de boxes: césped entre el carril y el muro, y detrás una acera con setos, plátanos y furgones de los equipos
  {
    const G = new Geo().pal(0, 1), faro = [], LL = T.L, a0 = T.pit.entryA + 3, b0 = LL + T.pit.exitB - 12, bx0 = T.pit.boxes[0].s - 84, bx1 = LL + T.pit.boxes[10].s + 104, losa = M('#c4bcae', { l: 'pavers', r: 0.85 }), canto = M('#d2cbbd', { l: 'granite', r: 0.7 });
    const V = (s, d, h) => { const p = T.pos(T.wrap(s), -d); return [p[0], p[1] + h, p[2]]; }, wall = (s) => world.barrier(T.wrap(s), -1), hondo = (s) => { let d = wall(s) + 1.2; while (d < wall(s) + 13) { const p = V(s, d + 2.5, 0); if (occ.at(p[0], p[2]) === 2) break; d += 1; } return d; };
    for (const [a, b] of [[a0, bx0], [bx1, b0]]) for (let s = a, n = 0; s < b - 4; s += 4, n++) {
      const e = s + 4, li = (q) => Math.max(-T.pit.laneD(T.wrap(q)) + T.pit.halfW + 2.2, T.hw[T.idx(T.wrap(q))] + 4), l0 = li(s), l1 = li(e), w0 = wall(s), w1 = wall(e), h0 = hondo(s), h1 = hondo(e), st = (d0, d1, d2, d3, y0, y1, m) => (m ? G.use(m) : Hi).quad(V(s, d1, y1), V(e, d3, y1), V(e, d2, y0), V(s, d0, y0));
      if (w0 - l0 > 1.5 && w1 - l1 > 1.5 && Math.abs(w0 - w1) < 2) { st(l0, l0 + 0.35, l1, l1 + 0.35, 0, 0.13, canto); st(l0 + 0.35, w0 - 0.4, l1 + 0.35, w1 - 0.4, 0.13, 0.13, null); }
      st(w0 + 0.45, h0, w1 + 0.45, h1, 0.1, 0.1, losa); if (Math.abs(w0 - w1) > 2) continue; const y = Math.atan2(T.tx[T.idx(T.wrap(s))], T.tz[T.idx(T.wrap(s))]);
      if (h0 - w0 > 3) { S.add('seto', ...V(s + 1, w0 + 1.5, 0.1), r() * 6, 0.9); S.add('seto', ...V(s + 3, w0 + 1.5, 0.1), r() * 6, 0.9); if (n % 3 === 1) tree(pick(['platano', 'tilo', 'jacaranda']), ...V(s, w0 + 3.6, 0.12), 0.72 + r() * 0.2); if (n % 6 === 4) faro.push([s, w0 + 3.2]); }
      if (h0 - w0 > 9 && n % 2 && r() < 0.8) CARS.add(r() < 0.6 ? 'furgon' : 'suv', ...V(s, w0 + 8.6, 0.12), y + Math.PI / 2, 1.05, pick(CP)); if (r() < 0.6 && h0 - w0 > 5) man(r() < 0.6 ? 'anda' : 'pie', ...V(s + r() * 3, w0 + 5 + r() * 2, 0.12), r() * 6);
    }
    for (let e0 = T.pit.entryA + 4, q = e0 - 150; q < e0; q += 4) {
      const W0 = world.barrier(T.wrap(q), -1), W1 = world.barrier(T.wrap(q + 4), -1); if (Math.abs(W0 - W1) > 3) continue; let d1 = 7.4; for (; d1 < 34; d1++) { const p = V(q + 2, W0 + d1 + 2, 0); if (occ.at(p[0], p[2]) === 2) break; } if (d1 < 11) continue;
      G.use(losa).quad(V(q, W0 + d1, 0.07), V(q + 4, W1 + d1, 0.07), V(q + 4, W1 + 7, 0.06), V(q, W0 + 7, 0.06)); const n = Math.round((e0 - q) / 4);
      for (let d = 10; d < d1 - 1; d += 7) { if (n % 2) tree(d > 16 ? 'platano' : pick(['jacaranda', 'tilo']), ...V(q, W0 + d + (n % 4), 0.1), 0.8 + r() * 0.25); if (r() < 0.75) man(r() < 0.6 ? 'anda' : 'pie', ...V(q + r() * 4, W0 + d + r() * 5, 0.08), r() * 6); if (n % 4 === 2) S.add('bench', ...V(q, W0 + d + 1.5, 0.08), r() < 0.5 ? 0 : 1.57); if (n % 5 === 0) { S.add('cafe', ...V(q, W0 + d, 0.08), r() * 6, 1, pick(CP)); S.add('parasol', ...V(q, W0 + d, 0.08), 0, 1, pick(CP)); } }
    }
    for (const [s, d] of faro) S.add('lampOld', ...V(s, d, 0.1), 0, 1.15); put(G, 0, 0, 0, 0, { noShadow: true });
  }
  // gente en los balcones y galerías abiertas de primera fila
  const depth = { p_balc: 0.34, p_balcopen: 0.34, t_balc: 0.6, m_loggia: -0.45, m_loggiaaw: -0.45, v_balc: 0.34 };
  for (const l of C.lots) { if (l.dist > 95) continue; const R = l.res; for (const f of R.faces) { const mx = (f.ax + f.bx) / 2, mz = (f.az + f.bz) / 2; if (world.trackDist(mx + f.nx * 6, mz + f.nz * 6) > l.dist) continue; for (let b = 0; b < f.nb; b++) for (let k = 1; k < R.floors; k++) { const d = depth[MODS[moduleAt(f.st, b, k, R.floors, f.s2)]?.name]; if (d == null || r() > (k < 4 ? 0.5 : 0.25)) continue; const t = (b + 0.5) / f.nb; for (let q = 0; q < (r() < 0.45 ? 2 : 1); q++) { const o = (q ? 0.42 : -0.3) + (r() - 0.5) * 0.3; man(r() < 0.55 ? 'apoya' : r() < 0.5 ? 'anima' : 'pie', f.ax + (f.bx - f.ax) * t + f.nz * o + f.nx * d, R.y + R.hG + (k - 1) * R.fl + 0.1, f.az + (f.bz - f.az) * t - f.nx * o + f.nz * d, f.yaw + (r() - 0.5) * 0.7); } } } }

  // ------------------------------------------------------------ calles de los barrios: árboles, coches aparcados, farolas
  for (const k of C.blocks) {
    if (k.dist > (low ? 260 : 700)) continue; const { Q, W: w, H: h, d } = k, st = d.st, old = k.zn === 'viejo' || k.zn === 'casitas', sp = k.zn === 'mar' ? ['palma', 'palmera'] : k.zn === 'ensanche' ? pick([['platano'], ['tilo', 'jacaranda']]) : k.zn === 'moderno' ? ['platano', 'tilo', 'alamo'] : ['tilo', 'olivo', 'jacaranda'], sc = old ? 0.55 : 0.78;
    for (const [ax, len, off, dir] of [[0, w, h, 1], [0, w, -h, -1], [1, h, w, 1], [1, h, -w, -1]]) {
      const P = (u, o) => (ax ? Q(off + dir * o, u) : Q(u, off + dir * o)), ya = d.a + (ax ? Math.PI / 2 : 0);
      if (st > 7) for (let u = -len + 5; u < len - 4; u += old ? 19 : 9.5) { const [x, z] = P(u, -1.15); if (trk.at(x, z) || r() < 0.14) continue; tree(pick(sp), x, top(x, z) + 0.12, z, sc * (0.85 + r() * 0.3)); }
      if (k.dist > 420) continue; for (let u = -len + 9; u < len - 6; u += 24) { const [x, z] = P(u, -0.6); if (!trk.at(x, z)) S.add('lampOld', x, top(x, z) + 0.15, z, ya, 1.1); }
      if (st > 9) for (let u = -len + 5; u < len - 5; u += 5.6) { if (r() < 0.25) continue; const [x, z] = P(u, 1.25); if (!trk.at(x, z)) CARS.add(pick(['turismo', 'compacto', 'suv', 'turismo', 'compacto', 'furgon']), x, top(x, z) + 0.02, z, ya + (dir > 0 ? Math.PI : 0), 1, pick(CP), u); }
      if (k.dist < 260) for (let u = -len; u < len; u += 7) if (r() < 0.6) { const [x, z] = P(u + r() * 5, -0.6 - r() * 1.4); if (!trk.at(x, z)) man(r() < 0.75 ? 'anda' : 'pie', x, top(x, z) + 0.15, z, ya + (r() < 0.5 ? 1.57 : -1.57)); }
    }
  }
  // parques: césped, arboleda, paseos y fuente; patios con árboles; jardines en los solares entre barrios
  const Gp = new Geo().pal(0, 1), quadOn = (P, y) => Hi.quad(...P.map(([x, z]) => [x, top(x, z) + y, z]));
  for (const p of C.parks) {
    const { Q, W: w, H: h } = p, rc = (a, b, c, d) => [Q(a, d), Q(c, d), Q(c, b), Q(a, b)]; for (const a of [-1, 1]) for (const b of [-1, 1]) { const q = rc(Math.min(a * 2.2, a * (w - 3)), Math.min(b * 2.2, b * (h - 3)), Math.max(a * 2.2, a * (w - 3)), Math.max(b * 2.2, b * (h - 3))); quadOn(q, 0.2); }
    for (let k = 0; k < w * h / 26; k++) { const [x, z] = Q((r() * 2 - 1) * (w - 4), (r() * 2 - 1) * (h - 4)); tree(pick(['platano', 'tilo', 'jacaranda', 'pino', 'alamo', 'olivo']), x, top(x, z) + 0.15, z, 0.8 + r() * 0.45); } if (p.dist < 420) { for (let k = 0; k < 14; k++) { const [x, z] = Q((r() * 2 - 1) * (w - 4), (r() - 0.5) * 3); man(r() < 0.6 ? 'anda' : 'pie', x, top(x, z) + 0.16, z, r() * 6.28); } const [x, z] = Q(0, 0); put(LM.fountain(), x, top(x, z) + 0.15, z, 0, { s: 0.45, noShadow: true }); }
  }
  for (const c of C.courts) { if (c.dist > 650) continue; for (let k = 0; k < 6; k++) { const [x, z] = c.Q((r() * 2 - 1) * (c.W - 3), (r() * 2 - 1) * Math.max(1, c.H - 3)); if (!libre(x, z)) continue; tree(pick(['tilo', 'olivo', 'platano', 'jacaranda']), x, top(x, z) + 0.15, z, 0.7 + r() * 0.35); } }
  if (Gp.v) put(Gp, 0, 0, 0, 0, { noShadow: true });
  if (Hi.v) { const m = new THREE.Mesh(Hi.build(), surface('hierba', { color: 0x4f6a2c, macro: 0.2 })); m.receiveShadow = true; m.userData.dynamic = m.userData.noOcclude = true; m.raycast = () => {}; scene.add(m); }
  const bb = world.bb;
  for (let x = bb.x0 - 500; x < bb.x1 + 100; x += low ? 12 : 8.5) for (let z = -60; z < bb.z1 + 500; z += low ? 12 : 8.5) { const X = x + r() * 6, Z = z + r() * 6; if (r() < 0.3 || !C.hueco(X, Z) || world.trackDist(X, Z) > 560) continue; tree(pick(['platano', 'tilo', 'pino', 'jacaranda', 'olivo', 'palma']), X, L.G(X, Z), Z, 0.75 + r() * 0.5); }
  { const [cx, cz] = [700, 560]; for (let k = 0; k < 90; k++) { const a = r() * 6.28, q = 14 + r() * 44, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q; if (occ.at(x, z) !== 4) continue; tree(pick(['jacaranda', 'pino', 'palmera', 'tilo', 'cipres']), x, L.G(x, z), z, 0.9 + r() * 0.5); } put(LM.fountain(), cx, top(cx, cz) + 0.1, cz); }
  // laderas y otra orilla: pinar suelto
  for (let k = 0; k < (low ? 700 : 3600); k++) { const N2 = r() < 0.3, x = N2 ? -1300 + r() * 2300 : bb.x0 - 900 + r() * (bb.x1 - bb.x0 + 2300), z = N2 ? nz - 230 - r() * 420 : 1150 + r() * 1000; if (noise2(x * 0.008, z * 0.008) < 0.42) continue; const o = occ.at(x, z); if (o && o !== 255) continue; if (Math.abs(x - PUENTE) < 24 && z < 0) continue; const y = L.G(x, z); if (y < SEA + 1.5) continue; TL.add(pick(['pino_', 'olivo_', 'pino_', 'cipres_']), x, y - 0.2, z, r() * 6.28, 0.9 + r() * 0.6); }

  // ------------------------------------------------------------ tráfico: puente, calles largas que no cruzan el circuito; barcos y gaviotas
  { const P = []; for (let z = 420; z > -1320; z -= 20) P.push([PUENTE, br.deck(z) + 0.05, z]); const p = movers.path(P); for (let k = 0; k < (low ? 24 : 90); k++) movers.add(pick(['turismo', 'suv', 'compacto', 'furgon', 'turismo', 'bus']), p, (k % 2 ? 1 : -1) * (17 + (k % 5)), r() * p.L, pick(CP), { side: k % 4 < 2 ? 2.6 : 7 }); }
  { const seen = new Map(); for (const k of C.blocks) { if (k.dist > 380 || k.d.st < 11) continue; for (const ax of [0, 1]) { const key = `${k.d.x},${k.d.z},${ax},${ax ? k.i : k.j}`; let l = seen.get(key); if (!l) seen.set(key, l = []); l.push(k); } }
    let n = 0; for (const [key, l] of seen) {
      const ax = key.split(',')[2] === '1'; l.sort((a, b) => (ax ? a.j - b.j : a.i - b.i)); let run = [];
      const flush = () => { if (run.length >= 3 && n < 26) { const k0 = run[0], k1 = run[run.length - 1], hw = k0.d.st / 2, A = ax ? k0.Q(k0.W + hw, -k0.H) : k0.Q(-k0.W, k0.H + hw), B = ax ? k1.Q(k1.W + hw, k1.H) : k1.Q(k1.W, k1.H + hw), P = [], m = 24; let ok = true; for (let q = 0; q <= m; q++) { const x = A[0] + (B[0] - A[0]) * q / m, z = A[1] + (B[1] - A[1]) * q / m; if (occ.at(x, z)) ok = false; P.push([x, top(x, z) + 0.03, z]); } if (ok) { n++; const p = movers.path(P); for (let q = 0; q < p.L / 34; q++) movers.add(pick(['turismo', 'compacto', 'suv', 'furgon', 'turismo', 'tram']), p, (q % 2 ? 1 : -1) * (7 + r() * 3), r() * p.L, pick(CP), { side: 1.9 }); } } run = []; };
      for (const k of l) { const p = run[run.length - 1]; if (p && (ax ? k.j - p.j : k.i - p.i) !== 1) flush(); run.push(k); } flush();
    } }
  const loop = (cx, cz, rx, rz, n = 40, y = SEA) => Array.from({ length: n }, (_, k) => [cx + Math.cos(k / n * 6.2832) * rx, y, cz + Math.sin(k / n * 6.2832) * rz]);
  for (let k = 0; k < 9; k++) movers.add('navega', movers.path(loop(-250 + k * 110, -420 + (k % 3) * 40, 200 + r() * 120, 70 + r() * 50), true), (k % 2 ? 1 : -1) * (3 + r() * 2), r() * 900, pick(YP), { bob: 0.12 });
  for (let k = 0; k < 15; k++) movers.add('navega', movers.path(loop(1560 + (k % 5) * 90, 250 + k * 52, 150 + r() * 90, 90 + r() * 70), true), (k % 2 ? 1 : -1) * (3 + r() * 2), r() * 900, pick(YP), { bob: 0.14 });
  for (let k = 0; k < 6; k++) movers.add('lancha', movers.path(loop(1480, 420 + k * 70, 120 + k * 12, 160 + k * 14), true), 9 + r() * 5, r() * 900, pick(YP), { bob: 0.2 });
  for (let k = 0; k < 3; k++) movers.add('yate34', movers.path(loop(1250, -430 - k * 50, 620, 120), true), 5 + k, k * 1200, pick(YP), { bob: 0.08 });
  for (let k = 0; k < 54; k++) { const c = k % 3; movers.add('gull', movers.path(loop([560, 1290, -900][c] + r() * 60, [-90, 560 + r() * 500, -140][c] + r() * 50, 40 + r() * 70, 30 + r() * 50, 24, 16 + r() * 26), true), (r() < 0.5 ? 1 : -1) * (7 + r() * 4), r() * 300, 0, { flap: 6 + r() * 5, bank: 0.3, s: 1.5 }); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.16, 0, 0, 0.16, 0, 0, 0.24, 1.4, 0, 0.1, 1.78, 0, -0.1, 1.78, 0, -0.24, 1.4, 0, 0, 0, -0.14, 0, 0, 0.14, 0, 1.4, 0.17, 0, 1.78, 0.1, 0, 1.78, -0.1, 0, 1.4, -0.17], 3)); g.setIndex([0, 1, 2, 0, 2, 5, 5, 2, 3, 5, 3, 4, 6, 7, 8, 6, 8, 11, 11, 8, 9, 11, 9, 10]);
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), t = new THREE.Matrix4(); let n = 3;
    for (const l of GE.values()) { const gm = addCrowd(scene, l, { seed: n++, fans: 0.35 }); gm.userData.dynamic = true; gente.push(gm); if (low) continue; const q = new THREE.InstancedMesh(g, m, l.length); l.forEach((e, k) => { t.makeRotationY(e.yaw).setPosition(...e.p); q.setMatrixAt(k, t); }); q.castShadow = true; q.layers.set(7); q.userData.dynamic = q.userData.noOcclude = true; q.raycast = () => {}; q.matrixAutoUpdate = false; q.computeBoundingSphere(); scene.add(q); } }   // capa 7: solo la ve la cascada media
  const ver = (cam) => { const z = Math.min(1, Math.tan(cam.fov * Math.PI / 360) / 0.577); for (const m of gente) { const b = m.geometry.boundingSphere; m.visible = (b.center.distanceTo(cam.position) - b.radius) * z < 420; } };
  for (const s of [S, TH, PE, V, CARS]) s.finish(); TL.finish(10); movers.finish();
  // quita árboles, farolas y banderas que estorban a una cámara de TV
  const cams = (list) => { const quita = new Set([...Object.keys(id)].filter((n) => /^(platano|tilo|jacaranda|pino|alamo|olivo|palma|palmera|cipres|lampOld|flagpole|parasol|kiosk)/.test(n)).map((n) => id[n])); for (const D of [near, far]) for (const c of D.chunks) { const cs = list.filter((q) => Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < c.r + 10); if (cs.length) for (const [t, a] of c.items) if (quita.has(t)) for (let k = 0; k < a.length; k += 20) if (cs.some((q) => Math.hypot(q.pos.x - a[k + 12], q.pos.z - a[k + 14]) < 9.5)) for (let j = 0; j < 12; j++) a[k + j] = 0; } };
  return { cams, near, far, movers, update(dt, cam) { const sun = world.render.sun; near.focus(sun); far.focus(sun); near.update(cam); far.update(cam); movers.update(dt); turn(dt); ver(cam); } };
}
