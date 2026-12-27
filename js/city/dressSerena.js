// Punta Serena: muelle, puerto, monumentos, playa, barcos, gente y pájaros.
import * as THREE from 'three';
import { Geo, M } from './geo.js';
import { palette } from './surf.js';
import { DynSet, Scatter, Movers } from './blocks.js';
import { catalog, peoplePal, carPal } from './props.js';
import { REFL } from './water.js';
import { Gente, despeja } from './gente.js';
import { noise2 } from './plan.js';
import { iglesia, vigia, CIMA, TORRE } from './pueblo.js';
import { VILLA, vinas } from './serenaMap.js';
import { MAR, GALERIA, TEMPLO, FARO, FARALLONES, ISLAS, playa } from './serena.js';
import { templo, casaFaro, faroSerena, villa, guirnalda } from './landSerena.js';
import * as LM from './landmarks.js';

export function dressSerena(ctx, { r, low, add, stat, pueblo, tunel, plan, mar, roca }) {
  const { T, world, scene } = ctx, cat = catalog(), id = cat.id, PP = peoplePal(), CP = carPal(), Y = world.meshY, pick = (l) => l[Math.floor(r() * l.length)], big = low ? 0.6 : 1;
  const near = new DynSet(scene, cat.types, { near: 140, far: false }), far = new DynSet(scene, cat.types, { near: 900, layer: REFL });
  const S = new Scatter(near, id, { cell: 40, near: 140 * big }), V = new Scatter(far, id, { cell: 90, near: 1500 }), PE = new Scatter(near, id, { cell: 40, near: 150 * big }), VI = new Scatter(near, id, { cell: 36, near: 420 * big }), CARS = new Scatter(near, id, { cell: 60, near: 260 * big });
  const gen = new Gente(scene, PE, r, low), man = (...a) => gen.add(...a), movers = new Movers(scene, cat), g1 = () => new Geo().pal(0, 1);
  const put = (g, x = 0, y = 0, z = 0, yaw = 0, o = {}) => [].concat(g).map((G) => { if (!G.a.length && !G.done) for (let k = 0; k < G.v; k++) G.a.push(0, 1, 0, 0.4); const m = add(G, { sombra: !o.noShadow }); m.position.set(x, y, z); m.rotation.y = yaw; if (o.s) m.scale.setScalar(o.s); m.updateMatrix(); return m; });
  const TOL = ['#e8a23c', '#d9593a', '#3f8f84', '#f1ede2', '#2f6fae', '#e4c84a'].map((c) => palette(c, null, '#f6f3ea', c, null)), BO = ['#2f6fae', '#d9593a', '#3f8f84', '#e4b23c', '#f1ede2', '#c23b32', '#5aa9c9'].map((c, k) => palette(c, null, '#f4f1e8', ['#f4f1e8', '#e4b23c', '#c23b32'][k % 3], null)), YP = [palette('#f6f6f3', null, '#e9e2d2', '#1b2a44', null), palette('#f6f6f3', null, '#2b2f36', '#b52d2a', null), palette('#1d2b44', null, '#efe9dc', '#e9e2d2', null), palette('#f2efe6', null, '#c2a06a', '#22565e', null)];
  const paso = (s, d, dy = 0) => { const p = T.pos(T.wrap(s), d); return [p[0], T.y[T.idx(s)] + dy, p[2]]; }, rumbo = (s) => { const i = T.idx(s); return Math.atan2(T.lx[i], T.lz[i]); };   // rumbo: mirando a la izquierda de la pista (el mar)
  const [q0, q1] = T.meta.quay, G = g1();

  // ------------------------------------------------------------ muelle: losas, cantil de sillería, bolardos, farolas y barcas
  const losa = M('#cfc2a8', { l: 'pavers', r: 0.85 }), canto = M('#ddd3bd', { l: 'granite', r: 0.7 }), sill = M('#b9a988', { l: 'ashlar', r: 0.95 }), alga = M('#4a5234', { l: 'rustic', r: 0.95 }), HB = -0.13;
  for (let s = q0 - 4; s < q1 + 2; s += 4) {
    const e = Math.min(q1 + 2, s + 4), a = world.barrier(s, 1) + 0.3, b = world.barrier(e, 1) + 0.3, A = T.hwAt(s) + 22, B = T.hwAt(e) + 22, st = (m, d0, d1, d2, d3, y0, y1) => G.use(m).quad(paso(s, d0, y0), paso(e, d2, y0), paso(e, d3, y1), paso(s, d1, y1));
    st(losa, a, A - 0.8, b, B - 0.8, HB, HB); st(canto, A - 0.8, A, B - 0.8, B, HB + 0.12, HB + 0.12); st(canto, A - 0.8, A - 0.8, B - 0.8, B - 0.8, HB, HB + 0.12);
    const c = (d0, y0, d1, y1, m) => G.use(m).quad([...paso(s, d0).slice(0, 1), y0, paso(s, d0)[2]], [paso(e, d1)[0], y0, paso(e, d1)[2]], [paso(e, d1)[0], y1 ?? paso(e, 0, HB + 0.12)[1], paso(e, d1)[2]], [paso(s, d0)[0], y1 ?? paso(s, 0, HB + 0.12)[1], paso(s, d0)[2]]); c(A, MAR + 0.7, B, null, sill); c(A + 0.03, -5, B + 0.03, MAR + 0.7, alga);
    // al pie de las casas: acera de losas hasta las fachadas
    const w0 = -world.barrier(s, -1) - 0.3, w1 = -world.barrier(e, -1) - 0.3; G.use(losa).quad(paso(s, w0 - 13.8, HB), paso(e, w1 - 13.8, HB), paso(e, w1, HB), paso(s, w0, HB));
  }
  for (const s of [q0 - 4, q1 + 2]) { const a = world.barrier(s, 1) + 0.3, A = T.hwAt(s) + 22, p = paso(s, a), q = paso(s, A), y = p[1] + HB + 0.1, l = [[p[0], -5, p[2]], [q[0], -5, q[2]], [q[0], y, q[2]], [p[0], y, p[2]]]; G.use(sill).poly(l).poly(l.slice().reverse()); }
  add(G, { sombra: true });
  const BF = [M('#c23b32'), M('#f1ede2'), M('#2f6fae'), M('#e4b23c'), M('#3f8f84')], GU = g1(); let ant = null;
  for (let s = q0 + 6; s < q1 - 2; s += 3) {
    const n = Math.round((s - q0 - 6) / 3), A = T.hwAt(s) + 22, B = world.barrier(s, 1), y = rumbo(s), W = -world.barrier(s, -1);
    if (n % 3 === 0) S.add('bollard', ...paso(s, A - 0.45, HB + 0.12), 0, 1.2); if (n % 6 === 2) { const p = paso(s, A - 3.4, HB); V.add('lampOld', ...p, y, 1.35); const t = [p[0], p[1] + 5.1, p[2]]; if (ant) guirnalda(GU, ant, t, BF, n); ant = t; } if (n % 5 === 3) S.add('bench', ...paso(s, A - 2.3, HB), y); if (n % 9 === 5) V.add('flagpole', ...paso(s, B + 2.3, HB), 0.5, 0.95, pick(PP));
    // barcas de pesca de colores amarradas de proa
    if (n % 2 === 0 && s < q1 - 14) V.add(r() < 0.75 ? 'fishing' : 'lancha', ...((p) => [p[0], MAR, p[2]])(paso(s, A + 7.2)), y - Math.PI / 2 + Math.PI + (r() - 0.5) * 0.12, 0.92, pick(BO), n, 0.4);
    if (n % 4 === 1) for (let k = 0; k < 3; k++) man(r() < 0.5 ? 'pie' : 'anda', ...paso(s + r() * 3, B + 3 + r() * (A - B - 5), HB), r() * 6.28); for (let k = 0; k < 3; k++) if (r() < 0.8) man(r() < 0.3 ? 'anima' : 'pie', ...paso(s + r() * 3, B + 1.2 + k * 0.8 + r() * 0.4, HB), y + Math.PI + (r() - 0.5) * 0.5);
    // paseo de las casas: terrazas de café con toldos, macetas y público
    if (n % 3 === 0) { S.add('planter', ...paso(s, W - 1.6, HB)); S.add('flores', ...paso(s, W - 1.6, HB + 0.55), r() * 6, 1.1); } if (r() < 0.7) for (let k = 0; k < 2; k++) { const c = paso(s + (r() - 0.5), W - 6.5 - k * 3, HB); S.add('cafe', ...c, r() * 6, 1, pick(TOL)); S.add('parasol', ...c, r() * 6, 1, TOL[(n >> 2) % 6]); if (r() < 0.8) man('sienta', c[0] + 0.85, c[1], c[2] + 0.1, -1.57); if (r() < 0.5) man('sienta', c[0] - 0.85, c[1], c[2], 1.57); }
    for (let k = 0; k < 4; k++) if (r() < 0.85) man(r() < 0.3 ? 'anima' : 'pie', ...paso(s + r() * 3, W - 1.1 - k * 0.75 - r() * 0.4, HB), y + (r() - 0.5) * 0.5);
  }
  // guirnaldas entre las casas y los postes de la valla
  for (let k = 0; k < plan.pueblo.muelle.length; k += 2) { const c = plan.pueblo.muelle[k], a = c.poly[0], w = world.barrier(c.s, -1), p = paso(c.s + 7, -(w + 1.2)); GU.use(M('#f1ede2')).cyl(p[0], p[1], p[2], 0.06, p[1] + 6.4, 0.05, 6); guirnalda(GU, [a[0], c.y + 8.6, a[1]], [p[0], p[1] + 6.3, p[2]], BF, k, 0.06); }
  add(GU);
  // pantalanes al abrigo del espigón
  for (const [x, z, L] of [[1115, 502, 78], [1172, 512, 78], [1230, 520, 74]]) { put(LM.pontoon(L), x, MAR, z, Math.PI / 2, { noShadow: true }); for (let q = -L / 2 + 5; q < L / 2 - 2; q += 5.6) for (const s of [-1, 1]) { if (r() < 0.12) continue; const t = pick(['velero', 'velero', 'velero16', 'lancha', 'crucerito', 'velero', 'fishing']), len = { velero: 12, velero16: 16, lancha: 9, crucerito: 14, fishing: 11 }[t]; V.add(t, x + s * (2 + len / 2), MAR, z + q, s > 0 ? 0 : Math.PI, 1, t === 'fishing' ? pick(BO) : pick(YP), q, 0.4); } for (let k = 0; k < 9; k++) man('anda', x + (r() - 0.5) * 1.6, MAR + 0.62, z + (r() - 0.5) * (L - 6), r() < 0.5 ? 0 : 3.14); }
  put(LM.breakwater([1345, 478], [1262, 640], 7, MAR + 3, 5)); put(LM.lighthouse(11, '#2f7a4f'), 1262, MAR + 2.4, 640); put(LM.breakwater([1052, 742], [1158, 686], 7, MAR + 3, 9)); put(LM.lighthouse(11, '#c9362e'), 1158, MAR + 2.4, 686);
  for (const [a, b] of [[[1345, 478], [1262, 640]], [[1052, 742], [1158, 686]]]) for (let k = 0; k < 40; k++) { const t = 0.05 + r() * 0.88; man(r() < 0.5 ? 'pie' : r() < 0.6 ? 'anima' : 'anda', a[0] + (b[0] - a[0]) * t + (r() - 0.5) * 3, MAR + 3, a[1] + (b[1] - a[1]) * t + (r() - 0.5) * 3, r() * 6.28); }
  // yates fondeados mirando la carrera y barcas sueltas
  for (const [x, z, t, w] of [[1135, 610, 'yate48', 2.5], [1450, 560, 'yate62', 2.2], [1420, 700, 'yate48', 2.8], [1290, 800, 'yate62', 0.4], [1130, 900, 'yate34', 1.2], [780, 1010, 'yate48', 0.3], [640, 1080, 'yate34', 0.6], [430, 1130, 'yate62', 2.9]]) V.add(t, x, MAR, z, w, 1, pick(YP), x, 0.5);
  for (let k = 0; k < 64; k++) { const c = k % 4, x = [1200, 700, 300, -900][c] + (r() - 0.5) * [420, 420, 420, 260][c], z = [860, 1050, 1130, 1020][c] + (r() - 0.5) * 180; if (mar.sd(x, z) > -45 || FARALLONES.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + 30)) continue; V.add(pick(['velero', 'lancha', 'velero16', 'crucerito', 'fishing', 'velero']), x, MAR, z, 0.6 + (r() - 0.5) * 0.8, 1, r() < 0.3 ? pick(BO) : pick(YP), k, 0.4); }

  // ------------------------------------------------------------ monumentos
  { const [x, z] = CIMA; let y = -9; for (let a = -14; a <= 14; a += 7) for (let b = -14; b <= 14; b += 7) y = Math.max(y, Y(x + a, z + b)); y += 0.1; const yw = -2.36; put(iglesia(), x, y, z, yw); world.addOccluder(x, z, 9, 15, yw, y - 3, y + 14); const P = g1(); P.use(M('#cbbd9f', { l: 'rustic', r: 0.95 })).cyl(x, y - 14, z, 27, y - 0.3, 25.5, 40, false); P.use(M('#cfc0a0', { l: 'cobble', r: 0.9 })).cyl(x, y - 0.4, z, 25.6, y - 0.02, 25.6, 40); P.use(M('#f1ebdd', { l: 'plaster', r: 0.9 })); for (let k = 0; k < 40; k++) { const a = k / 40 * 6.2832, b = a + 0.157; P.bar([x + Math.cos(a) * 25.3, y + 0.45, z + Math.sin(a) * 25.3], [x + Math.cos(b) * 25.3, y + 0.45, z + Math.sin(b) * 25.3], 0.62, 4); } add(P, { sombra: true }); plan.plaza = y; for (let k = 0; k < 34; k++) { const a = r() * 1.9 - 0.15, d = 19 + r() * 5; man(r() < 0.6 ? 'pie' : 'anda', x + Math.cos(a) * d, y, z + Math.sin(a) * d, r() * 6.28); } }
  { const [x, z] = TORRE, y = Y(x, z); put(vigia(17), x, y, z); world.addOccluder(x, z, 5, 5, 0, y, y + 16); V.add('flagpole', x, y + 17.7, z, 0.6, 1, pick(PP)); for (let k = 0; k < 8; k++) man('pie', x + Math.cos(k * 0.78) * 4.4, y + 17.75, z + Math.sin(k * 0.78) * 4.4, Math.PI / 2 - k * 0.78); }
  { const [x, z] = TEMPLO; let y = -9; for (let a = -26; a <= 26; a += 6) for (let b = -12; b <= 12; b += 6) y = Math.max(y, Y(x + a, z + b)); put(templo(r), x, y + 0.1, z, 0.22); world.addOccluder(x, z, 26, 11, 0.22, y, y + 9); for (let k = 0; k < 60; k++) { const a = r() * 6.28, d = 1 + r() * 0.5, X = x + Math.cos(a) * 32 * d, Z = z + Math.sin(a) * 18 * d; man(r() < 0.5 ? 'anda' : 'pie', X, Y(X, Z), Z, r() * 6.28); } }
  { const [x, z] = FARO, y = Y(x, z); put(faroSerena(), x, y - 0.4, z); put(casaFaro(), x, y + 0.1, z, 0.5); world.addOccluder(x, z, 4, 4, 0, y, y + 34); }
  { const [x, z] = VILLA; let y = -9; for (const [a, b] of [[-22, -12], [22, -12], [0, 0], [-22, 12], [22, 12]]) y = Math.max(y, Y(x + a, z + b)); y += 0.2; put(villa(), x, y, z, 0); world.addOccluder(x, z - 4, 19, 6, 0, y - 1, y + 7); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { S.add('tumbona', x + s * 10.5, y + 0.06, z + 14 + k * 2, s * 1.57, 1, TOL[3]); if (k % 2) S.add('parasol', x + s * 10.9, y + 0.06, z + 15 + k * 2, 0, 1, TOL[3]); } for (let k = 0; k < 16; k++) man(r() < 0.5 ? 'pie' : 'apoya', x + (r() - 0.5) * 40, y + 0.06, z + 27.8, (r() - 0.5) * 0.4); }
  // viñas en hileras siguiendo la ladera
  for (let a = -130; a < 130; a += 2.7) for (let b = -96; b < 96; b += 1.5) { const x = VILLA[0] + a * 0.94 - b * 0.34, z = VILLA[1] + a * 0.34 + b * 0.94; if (!vinas(x, z) || noise2(a * 0.4, 3) < 0.12 || world.trackDist(x, z) < 26 || mar.sd(x, z) < 18 || r() < 0.05) continue; VI.add('seto', x, Y(x, z) + 0.12, z, 0.35 + (r() - 0.5) * 0.3, 0.88, 0, 0, 0, 1.15 + r() * 0.3); }

  // ------------------------------------------------------------ playa de la cala
  for (let x = -10; x < 420; x += 5.4) for (let z = 885; z < 1015; z += 5.2) { const a = x + r() * 1.6, b = z + r() * 1.4, d = mar.sd(a, b); if (playa(a, b) < 0.6 || d < 11 || d > 52 || world.trackDist(a, b) < 24 || noise2(a * 0.03, b * 0.05) < 0.36 || r() < 0.2) continue; const y = Y(a, b) + 0.02; S.add('parasol', a, y, b, r() * 6, 0.95, TOL[Math.floor(noise2(a * 0.012, 5) * 14) % 6]); for (const q of [-1, 1]) if (r() < 0.8) { const lie = r(), X = a + q * 1.05, Z = b + 0.6, yy = Y(X, Z) + 0.02; S.add(lie < 0.6 ? 'tumbona' : 'toalla', X, yy, Z, (r() - 0.5) * 0.3, 1, pick(TOL)); if (r() < 0.65) PE.add('tumb' + (r() * 4 | 0), X, yy - (lie < 0.6 ? 0 : 0.27), Z, 0, 0.97, pick(PP)); } }
  for (let k = 0; k < 260; k++) { const x = -10 + r() * 430, z = 900 + r() * 125, d = mar.sd(x, z); if (playa(x, z) < 0.5 || d < -3 || d > 12) continue; man(r() < 0.6 ? 'anda' : 'pie', x, Math.max(MAR - 0.9, Y(x, z)), z, r() * 6.28); }
  for (const [x, z] of [[120, 922], [250, 918], [330, 915]]) if (world.trackDist(x, z) > 22) { const y = Y(x, z); V.add('kiosk', x, y, z, r(), 1.2, pick(CP), 5, 0.7); for (let k = 0; k < 7; k++) { const a = x + 5 + (k % 4) * 3, b = z + (k >> 2) * 3.2, h = Y(a, b); S.add('cafe', a, h, b, r() * 6, 1, pick(TOL)); S.add('parasol', a, h, b, r() * 6, 1, pick(TOL)); man('sienta', a + 0.85, h, b + 0.1, -1.57); } }

  // ------------------------------------------------------------ gente: valla de la pista a corros, balaustrada del túnel, terrazas del pueblo
  for (const side of [1, -1]) for (let s = 0; s < T.L; s += 1.6) { if (T.inTunnel(s) || (s > q0 - 6 && s < q1 + 4) || (side < 0 && (s < 700 || s > T.L - 700))) continue; const c = noise2(s * 0.018, side * 5 + 9); if (c < 0.55) continue; const d = world.barrier(s, side) + 2.2, i = T.idx(s), yaw = Math.atan2(-side * T.lx[i], -side * T.lz[i]); for (let k = 0; k < (c > 0.7 ? 4 : 2); k++) { if (r() < 0.25) continue; const p = T.pos(T.wrap(s + r() * 1.6), side * (d + k * 0.95 + r() * 0.5)), y = Y(p[0], p[2]); if (Math.abs(y - T.y[i]) > 1.8 + k * 0.8 || mar.sd(p[0], p[2]) < 2.5 || (ctx.occFree && !ctx.occFree(p[0], p[2], 0.6))) continue; man(r() < 0.3 ? 'anima' : 'pie', p[0], y, p[2], yaw + (r() - 0.5) * 0.5); } }
  for (const [x, y, z, w] of tunel.publico) if (r() < 0.8) man(r() < 0.55 ? 'apoya' : r() < 0.5 ? 'anima' : 'pie', x, y, z, w);
  for (const [x, y, z, w] of pueblo.terrazas) { if (world.trackDist(x, z) > 330) continue; for (let k = 0; k < 4; k++) if (r() < 0.45) man(r() < 0.6 ? 'pie' : 'anima', x + (r() - 0.5) * 4, y + 0.02, z + (r() - 0.5) * 4, w + Math.PI + (r() - 0.5)); if (r() < 0.4) S.add('parasol', x + 1, y, z, 0, 1, pick(TOL)); if (r() < 0.6) { S.add('planter', x - 1.8, y, z + 1.5, 0, 0.8); S.add('flores', x - 1.8, y + 0.42, z + 1.5, r() * 6, 0.9); } }
  for (const c of plan.pueblo.calles) c.L.forEach(([x, z, ox, oz], k) => { const X = x + ox * 1.7, Z = z + oz * 1.7; if (plan.pueblo.occ.at(X, Z) === 1) return; if (k % 7 === 3) S.add('lampOld', x + ox * 3.2, c.y + 0.04, z + oz * 3.2, Math.atan2(ox, oz), 0.95); if (k % 4 === 1) { S.add('planter', x + ox * 0.35, c.y + 0.04, z + oz * 0.35, 0, 0.7); S.add(r() < 0.6 ? 'flores' : 'lantana', x + ox * 0.35, c.y + 0.42, z + oz * 0.35, r() * 6, 0.85); } if (r() < 0.35) man(r() < 0.7 ? 'anda' : 'pie', X, c.y + 0.05, Z, Math.atan2(-oz, ox) + (r() < 0.5 ? 0 : 3.14)); if (r() < 0.16) man('apoya', x + ox * 3.05, c.y + 0.05, z + oz * 3.05, Math.atan2(ox, oz)); });

  // ------------------------------------------------------------ barcos en marcha y gaviotas
  const loop = (cx, cz, rx, rz, n = 40, y = MAR) => Array.from({ length: n }, (_, k) => [cx + Math.cos(k / n * 6.2832) * rx, y, cz + Math.sin(k / n * 6.2832) * rz]);
  for (let k = 0; k < 11; k++) movers.add('navega', movers.path(loop(1720 + (k % 3) * 130, 300 + k * 95, 170 + r() * 90, 120 + r() * 80), true), (k % 2 ? 1 : -1) * (3 + r() * 2), r() * 900, pick(YP), { bob: 0.14 });
  for (let k = 0; k < 9; k++) movers.add('navega', movers.path(loop(-300 + k * 130, 1480 + (k % 3) * 90, 190 + r() * 90, 70 + r() * 40), true), (k % 2 ? 1 : -1) * (3 + r() * 2), r() * 900, pick(YP), { bob: 0.14 }); for (let k = 0; k < 7; k++) movers.add('navega', movers.path(loop(-300 + k * 230, -480 - (k % 3) * 70, 190 + r() * 90, 90 + r() * 40), true), (k % 2 ? 1 : -1) * (3 + r() * 2), r() * 900, pick(YP), { bob: 0.14 });
  for (let k = 0; k < 5; k++) movers.add('lancha', movers.path(loop(1560 + k * 20, 860, 130 + k * 25, 180 + k * 16), true), 9 + r() * 5, r() * 900, pick(BO), { bob: 0.2 });
  for (let k = 0; k < 60; k++) { const c = k % 4; movers.add('gull', movers.path(loop([1060, 700, 10, -920][c] + r() * 90, [560, 960, 1160, 860][c] + r() * 60, 40 + r() * 80, 30 + r() * 50, 24, [14, 16, 60, 40][c] + r() * 26), true), (r() < 0.5 ? 1 : -1) * (7 + r() * 4), r() * 300, 0, { flap: 6 + r() * 5, bank: 0.3, s: 1.5 }); }
  for (let s = GALERIA[0] - 2; s < T.meta.tunnel[1]; s += 2.1) if (noise2(s / 13, 7) > 0.42) V.add(r() < 0.65 ? 'flores' : 'seto', ...paso(s, world.barrier(s, 1) + 2.05, 9.1 - r() * 0.7), r() * 6, 1.1 + r() * 0.8);
  for (const [x, y, z] of roca.repisas) V.add('seto', x, y, z, r() * 6, 0.6 + r() * 1.2);
  { const cr = put(LM.cruise(240, 31), 2350, MAR, 1500, 2.6, { noShadow: true }); void cr; }
  void ISLAS; void CARS; void stat;
  gen.finish(); for (const s of [S, V, PE, VI, CARS]) s.finish(); movers.finish();
  return { cams: (list) => despeja([near, far], id, list), near, far, movers, update(dt, cam) { const sun = world.render.sun; near.focus(sun); far.focus(sun); near.update(cam); far.update(cam); movers.update(dt); gen.ver(cam); } };
}
