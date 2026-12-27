// Porto Cidade: agua, monumentos y todo lo que da vida a la ciudad (marina, arbolado, mobiliario, gente, tráfico, puerto).
import * as THREE from 'three';
import { Geo, M } from './geo.js';
import { palette, cityMaterial } from './surf.js';
import { DynSet, Scatter, Movers, pushInst, packItems, moduleAt } from './blocks.js';
import { MODS } from './modules.js';
import { catalog, peoplePal, carPal, PEOPLE } from './props.js';
import { Water, REFL } from './water.js';
import { SEA, QUAY } from './porto.js';
import { rng, sstep, noise2 } from './plan.js';
import * as LM from './landmarks.js';

export function dressPorto(ctx, C) {
  const { T, world, scene } = ctx, { L, trk, low, quay } = C, r = rng(777), cat = catalog(), id = cat.id, PP = peoplePal(), CP = carPal(), pick = (l) => l[Math.floor(r() * l.length)];
  const near = new DynSet(scene, cat.types, { near: 140, layer: 0, shadow: 85 }), far = new DynSet(scene, cat.types, { near: 900, layer: REFL, shadow: 95 });
  const big = low ? 0.6 : 1, S = new Scatter(near, id, { cell: 40, near: 130 * big }), TH = new Scatter(near, id, { cell: 44, near: 105 * big }), TL = new Scatter(far, id, { cell: 130, near: low ? 420 : 1000 }), PE = new Scatter(near, id, { cell: 40, near: 150 * big }), V = new Scatter(far, id, { cell: 90, near: 1500 }), CARS = new Scatter(near, id, { cell: 60, near: 210 * big });
  const tree = (k, x, y, z, s = 1) => { const a = r() * 6.28, sy = s * (0.9 + 0.25 * r()); TH.add(k, x, y - 0.05, z, a, s, 0, 0, 0, sy); TL.add(k + '_', x, y - 0.05, z, a, s, 0, 0, 0, sy); };
  const POSE = { pie: [], anda: [], anima: [], apoya: [], sienta: [] }; PEOPLE.forEach(([p], k) => POSE[p].push('p' + k));
  const man = (pose, x, y, z, yaw) => PE.add(pick(POSE[pose]), x, y, z, yaw, 0.94 + r() * 0.12, pick(PP));
  const reflectiveMat = cityMaterial('static'), put = (g, x = 0, y = 0, z = 0, yaw = 0, o = {}) => { const gs = [].concat(g); return gs.map((G) => { if (!G.a.length) for (let k = 0; k < G.v; k++) G.a.push(0, 1, 0, 0.4); const m = new THREE.Mesh(G.build(), reflectiveMat); m.position.set(x, y, z); m.rotation.y = yaw; m.castShadow = m.receiveShadow = !o.noShadow; m.layers.enable(REFL); m.userData.noOcclude = true; m.raycast = () => {}; scene.add(m); return m; }); };

  // ------------------------------------------------------------ agua
  const bb = world.bb, water = new Water(scene, world.renderer, { y: SEA, ground: L.G, box: [bb.x0 - 700, -1500, bb.x1 + 900, 500], res: low ? 256 : 512, amp: 0.16, sun: world.sunDir, deep: '#04222c', mid: '#0d4650', shallow: '#4d8f86', sky: ['#b4c6d6', '#4f7fb8'], reflect: low ? 0 : 0.5, clar: 3.2, shore: 0.7, active: (c) => c.position.z < 420 || c.position.y > 60 });
  scene.traverse((o) => { if (o.isSprite) o.layers.enable(REFL); }); if (ctx.out?.dome) ctx.out.dome.layers.enable(REFL);

  // ------------------------------------------------------------ monumentos
  const br = LM.suspension({ x: 2050, z0: -1620, z1: 900, za: -150, zb: -950, ground: L.G, water: SEA }); put(br.parts);
  const wx = 1325, wz = -36, wy = L.E(1262, -36) - 0.3; {
    const G = new Geo(); G.pal(0, 1, 0, 0.4); const x0 = 1256, x1 = 1392, z0 = -92, z1 = 22; G.use(M('#c9a77c', { l: 'wood', r: 0.85 })).quad([x0, wy, z1], [x1, wy, z1], [x1, wy, z0], [x0, wy, z0]); G.use(M('#c9c1b2', { l: 'granite' })).box(x0, wy - 1.4, z0, x1, wy - 0.02, z1, 'FBR'); G.use(M('#8f8a80', { l: 'concrete' })); for (let x = x0 + 8; x < x1; x += 14) for (const z of [z0 + 3, z0 + 40, z1 - 40, z1 - 3]) G.cyl(x, -6, z, 0.9, wy - 1.3, 0.9, 10, false); put(G);
    for (let x = 1266; x < 1391; x += 3) { S.add('rail', x, wy, z0 + 0.4, 0); S.add('rail', x, wy, z1 - 0.4, 0); } for (let z = z0 + 1.5; z < z1; z += 3) S.add('rail', x1 - 0.4, wy, z, Math.PI / 2);
    for (const [x, z] of [[1275, -80], [1300, -82], [1290, 10], [1330, 12], [1365, -78], [1370, 8]]) { V.add('kiosk', x, wy, z, r() * 6, 1, pick(CP), 3, 0.8); for (let k = 0; k < 9; k++) man(r() < 0.5 ? 'pie' : 'anda', x + (r() - 0.5) * 12, wy, z + (r() - 0.5) * 9, r() * 6.28); } for (let x = 1268; x < 1390; x += 17) for (const z of [-86, 16]) { V.add('lampOld', x, wy, z, 0, 1.15); tree('palma', x + 8, wy, z, 0.95); }
  }
  const W = LM.wheel(45, 32), wh = put(W.ring, wx, wy + 52, wz)[0]; put(W.legs, wx, wy + 52, wz); world.addOccluder(wx, wz, 5, 24, 0, wy, wy + 40);
  const cab = new THREE.InstancedMesh(W.cabin.build(), cityMaterial('inst'), 32); { const A = new Float32Array(128), pc = ['#d8372f', '#f0b52e', '#2f7fc1', '#f4f3ee'].map((c) => palette(c, null, '#ffffff', c, null)); for (let k = 0; k < 32; k++) { A[k * 4] = pc[k % 4]; A[k * 4 + 1] = k; } cab.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(A, 4)); cab.frustumCulled = false; cab.raycast = () => {}; cab.userData.noOcclude = true; cab.layers.enable(REFL); cab.castShadow = false; scene.add(cab); }
  let wa = 0; const mt = new THREE.Matrix4(), turn = (dt) => { wa += dt * 0.045; wh.rotation.x = -wa; for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2 + wa; mt.makeTranslation(wx, wy + 52 + Math.sin(a) * 45 - 2.5, wz + Math.cos(a) * 45); cab.setMatrixAt(k, mt); } cab.instanceMatrix.needsUpdate = true; }; turn(0);
  { const [cx, cz] = [230, 1560], yaw = 0; put(LM.castle((x, z) => L.G(cx + x, cz + z)), cx, 0, cz, yaw); for (let k = 0; k < 90; k++) { const a = r() * 6.28, d = 74 + r() * 60, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (!C.occ.at(x, z) || C.occ.at(x, z) === 4) tree(r() < 0.6 ? 'pino' : 'olivo', x, L.G(x, z), z, 0.9 + r() * 0.5); } }
  { const [cx, cz] = [560, 1330]; let y = -99; for (const [a, b] of [[-23, -32], [23, -32], [-23, 32], [23, 32]]) y = Math.max(y, L.G(cx + a, cz + b)); put(LM.basilica(y), cx, 0, cz, 0.12); world.addOccluder(cx, cz, 23, 32, 0, y - 5, y + 45); }
  { const [cx, cz] = [430, 745], y = L.top(cx, cz); put(LM.clockTower(y), cx, 0, cz); world.addOccluder(cx, cz, 8, 8, 0, y, y + 80); for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283, x = cx + Math.cos(a) * 22, z = cz + Math.sin(a) * 22; if (!C.occ.at(x, z) || C.occ.at(x, z) >= 3) tree('tilo', x, y, z, 0.8); } }
  { const [cx, cz] = [-330, 420], y = L.top(cx, cz); if (!trk.at(cx, cz)) put(LM.fountain(), cx, y + 0.1, cz); }
  put(LM.breakwater([420, -330], [1120, -362], 8, SEA + 2.6)); put(LM.lighthouse(17), 1120, SEA + 1.8, -362); put(LM.lighthouse(11, '#2f7a4f'), 1246, wy + 0.2, -88);

  // ------------------------------------------------------------ grandes barcos y terminal de contenedores
  put(LM.cruise(270, 34), -430, SEA, -152, Math.atan2(36, 200) * 0 , {}); world.addOccluder(-430, -152, 135, 17, 0, 0, 45);
  const yq = L.E(1700, 340) - 0.4; put(LM.cargo(250, 36), 1690, SEA, 306, Math.PI); [[1500, '#c9482f', 0, 0.35], [1590, '#2f62a8', 0, 0.6], [1650, '#c9482f', 0, 0.2], [1735, '#2f62a8', 0, 0.75], [1835, '#c9482f', 1, 0], [1900, '#2f62a8', 1, 0]].forEach(([x, c, up, t]) => put(LM.stsCrane(c, up, t), x, yq, 335.5));
  { const cp = ['#b8452e', '#2f62a8', '#d8d5cc', '#3f7a52', '#c98a2c', '#6d2f3f', '#4f8aa0', '#8b8f92', '#d9662c'].map((c) => palette(c, 'corrugated', c, c, 'corrugated'));
    for (let bx = 1436; bx < 1990; bx += 74) for (let bz = 392; bz < 990; bz += 34) { if (Math.abs(bx + 30 - 2050) < 75) continue; const h0 = 2 + Math.floor(r() * 4); for (let a = 0; a < 5; a++) for (let b = 0; b < 6; b++) { const x = bx + a * 12.6, z = bz + b * 2.6; if (trk.at(x - 7, z) || trk.at(x + 7, z) || L.sd(x, z) < 45) continue; const n = Math.max(0, h0 + (noise2(bx * 0.1 + a * 0.6, bz * 0.1 + b * 0.5) * 3 | 0) - 1), y = L.top(x, z); for (let k = 0; k < Math.min(6, n); k++) V.add('container', x, y + k * 2.62, z, 0, 1, pick(cp), k); } }
    for (let k = 0; k < 24; k++) { const x = 1440 + r() * 520, z = 372; V.add('furgon', x, yq + 0.4, z, r() < 0.5 ? 0 : Math.PI, 1.4, pick(CP), k); } }

  // ------------------------------------------------------------ marina: yates amarrados de popa y pantalanes con veleros
  const YP = [palette('#f6f6f3', null, '#e9e2d2', '#1b2a44', null), palette('#f6f6f3', null, '#2b2f36', '#b52d2a', null), palette('#1d2b44', null, '#efe9dc', '#e9e2d2', null), palette('#d9dcde', null, '#7a5a3c', '#22262b', null), palette('#f2efe6', null, '#c2a06a', '#22565e', null), palette('#2c3034', null, '#e9e2d2', '#c9a24a', null)], WP = YP.slice(0, 2).concat(YP[4]);
  for (let x = 322, k = 0; x < 918; k++) { const big2 = [48, 34, 62, 48, 34, 48, 62, 34][k % 8], w = big2 * 0.175 + 4; x += w / 2; const z = -48 - big2 / 2 - 3.2, p = r() < 0.72 ? pick(WP) : pick(YP); V.add('yate' + big2, x, SEA, z, Math.PI / 2, 1, p, k, 0.5); const fr = big2 * 0.052; for (let q = 0; q < 5; q++) man(r() < 0.5 ? 'pie' : r() < 0.6 ? 'anima' : 'apoya', x + (r() - 0.5) * big2 * 0.1, SEA + fr + 0.02, -48 - 3.2 - big2 * (0.1 + r() * 0.07), r() * 1.2 - 0.6); for (const s of [-1, 1]) S.add('bollard', x + s * w * 0.4, world.quayY(x, -48.7) + 0.12, -48.8, 0, 1); x += w / 2; }
  for (let k = 0; k < 6; k++) { const x = 330 + k * 100, z = -205; put(LM.pontoon(96), x, SEA, z, Math.PI / 2, { noShadow: true }); for (let q = 0; q < 14; q++) for (const s of [-1, 1]) { if (r() < 0.1) continue; const t = pick(['velero', 'velero', 'velero16', 'lancha', 'crucerito', 'velero']), len = { velero: 12, velero16: 16, lancha: 9, crucerito: 14 }[t]; V.add(t, x + s * (2 + len / 2), SEA, z - 44 + q * 6.6, s > 0 ? 0 : Math.PI, 1, pick(YP), q, 0.4); } }
  for (let k = 0; k < 9; k++) V.add(k % 3 ? 'rabelo' : 'fishing', -860 + k * 22, SEA, -131 - (k % 2) * 7 + (k > 4 ? 12 : 0), 0.1 + r() * 0.1, 1, pick(CP), k); for (let k = 0; k < 10; k++) V.add('fishing', 1244 - (k > 4 ? 0 : 0), SEA, 0, 0, 0.001);

  // ------------------------------------------------------------ paseo del muelle
  for (let k = 0; k < QUAY.length - 1; k++) {
    const len = Math.hypot(QUAY[k + 1][0] - QUAY[k][0], QUAY[k + 1][1] - QUAY[k][1]); if (k > 11) break; const yaw = Math.atan2(-(QUAY[k + 1][1] - QUAY[k][1]), QUAY[k + 1][0] - QUAY[k][0]);
    const at = (s, d) => { const [x, z] = quay.at(k, s / len, d); return trk.at(x, z) || (d < 1 ? 0 : [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => trk.at(x + a * 3, z + b * 3))) ? null : [x, world.quayY(x, z) + 0.06, z]; };
    for (let s = 1.6; s < len; s += 3) { const p = quay.at(k, s / len, 0.5); if (p[1] < -47 || p[0] > 940) if (Math.abs(p[1] + 48) > 1) S.add('rail', p[0], world.quayY(p[0], p[1]) + 0.12, p[1], yaw); }
    for (let s = 6; s < len; s += 12) { let p; if ((p = at(s, 12.6))) { tree(r() < 0.75 ? 'palma' : 'palmera', ...p, 0.95 + r() * 0.3); S.add('lantana', p[0] + 1, p[1], p[2], r() * 6, 0.9); } if ((p = at(s + 6, 21))) tree(r() < 0.35 ? 'jacaranda' : 'palma', ...p, 0.9 + r() * 0.3); }
    for (let s = 12; s < len; s += 24) { let p; if ((p = at(s, 11.4))) V.add('lampOld', ...p, yaw, 1.15); if ((p = at(s + 4, 3))) S.add('bench', ...p, yaw + Math.PI); if ((p = at(s + 11, 11.2))) S.add('planter', ...p, 0), S.add('flores', p[0], p[1] + 0.55, p[2], r() * 6, 1.1); }
    for (let s = 20; s < len; s += 62) { let p; if ((p = at(s, 17))) { V.add('kiosk', ...p, r(), 1, pick(CP), 5, 0.7); for (let q = 0; q < 7; q++) { const c = at(s + 5 + (q % 4) * 3.2, 15 + (q >> 2) * 3.6); if (c) { S.add('cafe', ...c, r() * 6, 1, pick(CP)); S.add('parasol', ...c, r() * 6, 1, pick(CP)); if (r() < 0.8) man('sienta', c[0] + 0.85, c[1], c[2] + 0.1, -1.57); } } } }
    for (let s = 3; s < len; s += low ? 6 : 2.1) { const d = r() < 0.4 ? 1.6 + r() * 2 : 3 + r() * 22, p = at(s, d); if (p) man(d < 3 ? 'pie' : r() < 0.6 ? 'anda' : 'pie', ...p, d < 3 ? (r() < 0.6 ? yaw : yaw + Math.PI) : yaw + (r() < 0.5 ? 1.57 : -1.57) + (r() - 0.5)); }
    for (let s = 15; s < len; s += 30) { const p = at(s, 25); if (p) V.add('flagpole', ...p, 0.5 + r() * 0.3, 1, pick(PP)); }
  }

  // ------------------------------------------------------------ aceras junto a la pista: público en la valla, arbolado y farolas
  for (const side of [1, -1]) for (let s = 0; s < T.L; s += 2.2) {
    const B = world.barrier(s, side), P = (o) => { const p = T.pos(T.wrap(s), side * (B + o)); return [p[0], p[1] + 0.12, p[2]]; }, i = T.idx(s), yaw = Math.atan2(-side * T.lx[i], -side * T.lz[i]);
    const ok = (o) => { const p = P(o); return trk.at(p[0] , p[2]) === 0 ? p : null; }; const p6 = ok(6); if (!p6) continue; const cl = noise2(s * 0.03, side * 5 + 9), n = Math.round(s / 2.2), promenade = L.sd(p6[0], p6[2]) < 40;
    if (cl > 0.36) for (let q = 0; q < (cl > 0.6 ? 3 : 2); q++) { if (r() < 0.25) continue; const p = P(1.9 + q * 0.9 + r() * 0.5); if (!trk.at(p[0], p[2])) man(q === 0 ? (r() < 0.3 ? 'anima' : 'pie') : r() < 0.45 ? 'anima' : 'pie', p[0] + (r() - 0.5), p[1], p[2] + (r() - 0.5), yaw + (r() - 0.5) * 0.5); }
    if (n % 12 === 5 && !promenade && !C.occ.at(p6[0], p6[2])) { const p = P(4.9); tree(pick(['tilo', 'tilo', 'jacaranda']), ...p, 0.6 + r() * 0.12); world.addOccluder(p[0], p[2], 1.5, 1.5, 0, p[1] + 2, p[1] + 6); }
    if (n % 12 === 11) { const p = P(5.4); V.add('lampOld', ...p, yaw + 1.57, 1.1); } if (n % 24 === 17) { const p = P(5.5); S.add('planter', ...p); S.add('flores', p[0], p[1] + 0.55, p[2], r() * 6, 1); } if (n % 24 === 2) S.add('bench', ...P(5.6), yaw);
    if (n % 46 === 20) V.add('flagpole', ...P(5.2), 0.6, 0.9, pick(PP));
  }
  // gente en los balcones de primera fila
  const depth = { p_balc: 0.34, p_balcopen: 0.34, t_balc: 0.6, m_loggia: -0.45, m_loggiaaw: -0.45, v_balc: 0.34 };
  for (const l of C.lots) { if (l.dist > 95) continue; const R = l.res; for (const f of R.faces) { const mx = (f.ax + f.bx) / 2, mz = (f.az + f.bz) / 2; if (world.trackDist(mx + f.nx * 6, mz + f.nz * 6) > l.dist) continue; for (let b = 0; b < f.nb; b++) for (let k = 1; k < R.floors; k++) { const d = depth[MODS[moduleAt(f.st, b, k, R.floors, f.s2)]?.name]; if (d == null || r() > (k < 4 ? 0.5 : 0.25)) continue; const t = (b + 0.5) / f.nb; for (let q = 0; q < (r() < 0.45 ? 2 : 1); q++) { const o = (q ? 0.42 : -0.3) + (r() - 0.5) * 0.3; man(r() < 0.55 ? 'apoya' : r() < 0.5 ? 'anima' : 'pie', f.ax + (f.bx - f.ax) * t + f.nz * o + f.nx * d, R.y + R.hG + (k - 1) * R.fl + 0.1, f.az + (f.bz - f.az) * t - f.nx * o + f.nz * d, f.yaw + (r() - 0.5) * 0.7); } } } }

  // ------------------------------------------------------------ calles de los barrios: árboles, coches aparcados, farolas
  const movers = new Movers(scene, cat), gy = (x, z) => L.top(x, z);
  for (const k of C.blocks) {
    if (k.dist > (low ? 260 : 700)) continue; const { Q, W: w, H: h, d } = k, st = d.st, old = k.zn === 'viejo' || k.zn === 'casitas', sp = k.zn === 'hotel' || k.zn === 'cais' ? ['palma', 'palmera'] : k.zn === 'baixa' ? ['tilo', 'jacaranda'] : k.zn === 'finanzas' ? ['platano', 'tilo'] : pick([['platano'], ['tilo', 'tilo', 'jacaranda'], ['platano', 'tilo']]), sc = old ? 0.55 : 0.78;
    for (const [ax, len, off, dir] of [[0, w, h, 1], [0, w, -h, -1], [1, h, w, 1], [1, h, -w, -1]]) {
      const P = (u, o) => (ax ? Q(off + dir * o, u) : Q(u, off + dir * o)), ya = d.a + (ax ? Math.PI / 2 : 0);
      for (let u = -len + 5; u < len - 4; u += old ? 19 : 9.5) { const [x, z] = P(u, -1.15); if (trk.at(x, z) || r() < 0.14) continue; tree(pick(sp), x, gy(x, z) + 0.12, z, sc * (0.85 + r() * 0.3)); }
      if (k.dist > 420) continue; for (let u = -len + 9; u < len - 6; u += 24) { const [x, z] = P(u, -0.6); if (!trk.at(x, z)) S.add('lampOld', x, gy(x, z) + 0.15, z, ya, 1.1); }
      if (st > 9) for (let u = -len + 5; u < len - 5; u += 5.6) { if (r() < 0.25) continue; const [x, z] = P(u, 1.25); if (!trk.at(x, z)) CARS.add(pick(['turismo', 'compacto', 'suv', 'turismo', 'compacto', 'furgon']), x, gy(x, z) + 0.02, z, ya + (dir > 0 ? Math.PI : 0), 1, pick(CP), u); }
      if (k.dist < 260) for (let u = -len; u < len; u += 7) if (r() < 0.6) { const [x, z] = P(u + r() * 5, -0.6 - r() * 1.4); if (!trk.at(x, z)) man(r() < 0.75 ? 'anda' : 'pie', x, gy(x, z) + 0.15, z, ya + (r() < 0.5 ? 1.57 : -1.57)); }
    }
  }
  // parques: césped, arboleda, paseos y fuente; patios y plazas con árboles
  const Gp = new Geo().pal(0, 1), quadOn = (P, y) => Gp.quad(...P.map(([x, z]) => [x, gy(x, z) + y, z]));
  for (const p of C.parks) {
    const { Q, W: w, H: h } = p, rc = (a, b, c, d) => [Q(a, d), Q(c, d), Q(c, b), Q(a, b)]; Gp.use(M('#5d7a35', { l: 'gravel', r: 1 })); for (const a of [-1, 1]) for (const b of [-1, 1]) { const q = rc(Math.min(a * 2.2, a * (w - 3)), Math.min(b * 2.2, b * (h - 3)), Math.max(a * 2.2, a * (w - 3)), Math.max(b * 2.2, b * (h - 3))); quadOn(q, 0.2); }
    for (let k = 0; k < w * h / 26; k++) { const [x, z] = Q((r() * 2 - 1) * (w - 4), (r() * 2 - 1) * (h - 4)); tree(pick(['platano', 'tilo', 'jacaranda', 'pino', 'alamo', 'olivo']), x, gy(x, z) + 0.15, z, 0.8 + r() * 0.45); } if (p.dist < 420) { for (let k = 0; k < 14; k++) { const [x, z] = Q((r() * 2 - 1) * (w - 4), (r() - 0.5) * 3); man(r() < 0.6 ? 'anda' : 'pie', x, gy(x, z) + 0.16, z, r() * 6.28); } const [x, z] = Q(0, 0); put(LM.fountain(), x, gy(x, z) + 0.15, z).forEach((m) => m.scale.setScalar(0.45)); }
  }
  for (const c of C.courts) { if (c.dist > 650) continue; const n = c.plaza ? 10 : 4; for (let k = 0; k < n; k++) { const [x, z] = c.plaza ? c.Q((k % 2 ? 1 : -1) * (c.W - 5), (k / n - 0.45) * 2 * (c.H - 4)) : c.Q((r() * 2 - 1) * (c.W - 3), (r() * 2 - 1) * Math.max(1, c.H - 3)); tree(c.plaza ? 'palmera' : pick(['tilo', 'olivo', 'platano']), x, gy(x, z) + 0.15, z, c.plaza ? 1 : 0.7 + r() * 0.3); } }
  if (Gp.v) put(Gp, 0, 0, 0, 0, {});
  // laderas y otra orilla: pinar suelto
  for (let k = 0; k < (low ? 700 : 3200); k++) { const x = bb.x0 - 900 + r() * (bb.x1 - bb.x0 + 1800), z = r() < 0.4 ? -1230 - r() * 260 : 1250 + r() * 900; if (noise2(x * 0.008, z * 0.008) < 0.45) continue; const o = C.occ.at(x, z); if (z > 0 && o && o !== 255) continue; if (Math.abs(x - 2050) < 24) continue; const y = L.G(x, z); if (y < SEA + 1) continue; const a = r() * 6.28, s = 0.9 + r() * 0.6; TL.add(pick(['pino_', 'olivo_', 'pino_', 'cipres_']), x, y - 0.2, z, a, s); }

  // ------------------------------------------------------------ tráfico: puente, y calles largas que no cruzan el circuito; barcos y gaviotas
  { const P = []; for (let z = 880; z > -1600; z -= 20) P.push([2050, br.deck(z) + 0.05, z]); const p = movers.path(P); for (let k = 0; k < (low ? 30 : 110); k++) movers.add(pick(['turismo', 'suv', 'compacto', 'furgon', 'turismo', 'bus']), p, (k % 2 ? 1 : -1) * (19 + (k % 5)), r() * p.L, pick(CP), { side: (k % 2 ? 1 : -1) * (k % 4 < 2 ? 3.2 : 8.4) }); }
  { const seen = new Map(); for (const k of C.blocks) { if (k.dist > 380 || k.d.st < 11) continue; for (const ax of [0, 1]) { const key = C.blocks.indexOf(k) * 0 + `${k.d.x},${k.d.z},${ax},${ax ? k.i : k.j}`; let l = seen.get(key); if (!l) seen.set(key, l = []); l.push(k); } }
    let n = 0; for (const [key, l] of seen) { const ax = key.split(',')[2] === '1'; l.sort((a, b) => (ax ? a.j - b.j : a.i - b.i)); let run = []; const flush = () => { if (run.length >= 3 && n < 26) { const k0 = run[0], k1 = run[run.length - 1], hw = k0.d.st / 2, A = ax ? k0.Q(k0.W + hw, -k0.H) : k0.Q(-k0.W, k0.H + hw), B = ax ? k1.Q(k1.W + hw, k1.H) : k1.Q(k1.W, k1.H + hw), P = [], m = 24; let ok = true; for (let q = 0; q <= m; q++) { const x = A[0] + (B[0] - A[0]) * q / m, z = A[1] + (B[1] - A[1]) * q / m; if (C.occ.at(x, z)) ok = false; P.push([x, gy(x, z) + 0.03, z]); } if (ok) { n++; const p = movers.path(P); for (let q = 0; q < p.L / 34; q++) movers.add(pick(['turismo', 'compacto', 'suv', 'furgon', 'turismo', 'tram']), p, (q % 2 ? 1 : -1) * (7 + r() * 3), r() * p.L, pick(CP), { side: (q % 2 ? 1 : -1) * 1.9 }); } } run = []; }; for (const k of l) { const p = run[run.length - 1]; if (p && (ax ? k.j - p.j : k.i - p.i) !== 1) flush(); run.push(k); } flush(); } }
  const loop = (cx, cz, rx, rz, n = 40, y = SEA) => Array.from({ length: n }, (_, k) => [cx + Math.cos(k / n * 6.2832) * rx, y, cz + Math.sin(k / n * 6.2832) * rz]);
  for (let k = 0; k < 16; k++) movers.add('navega', movers.path(loop(100 + k * 95, -620 + (k % 4) * 60, 260 + r() * 160, 120 + r() * 90), true), (k % 2 ? 1 : -1) * (3 + r() * 2), r() * 900, pick(YP), { bob: 0.12 }); for (let k = 0; k < 5; k++) movers.add('lancha', movers.path(loop(700 + k * 120, -470, 330, 70 + k * 14), true), 9 + r() * 5, r() * 900, pick(YP), { bob: 0.2 }); for (let k = 0; k < 3; k++) movers.add('yate34', movers.path(loop(900, -760 + k * 60, 900, 130), true), 5 + k, k * 1200, pick(YP), { bob: 0.08 }); movers.add('rabelo', movers.path(loop(-200, -330, 420, 60), true), 2.4, 0, CP[0], { bob: 0.06 }); movers.add('rabelo', movers.path(loop(-100, -390, 520, 60), true), 2.2, 700, CP[4], { bob: 0.06 });
  for (let k = 0; k < 46; k++) { const c = k % 3; movers.add('gull', movers.path(loop([700, 1300, -200][c] + r() * 60, [-90, -60, -120][c] + r() * 50, 40 + r() * 70, 30 + r() * 50, 24, 18 + r() * 26), true), (r() < 0.5 ? 1 : -1) * (7 + r() * 4), r() * 300, 0, { flap: 6 + r() * 5, bank: 0.3, s: 1.5 }); }
  for (const s of [S, TH, PE, V, CARS]) s.finish(); TL.finish(10); movers.finish();
  return { water, near, far, movers, update(dt, cam, focus) { near.focus(focus.x, focus.z); far.focus(focus.x, focus.z); near.update(cam); far.update(cam); water.update(dt, cam); movers.update(dt); turn(dt); } };
}
