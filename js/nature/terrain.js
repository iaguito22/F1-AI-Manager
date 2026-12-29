// Terreno de los mapas naturales: relieve erosionado (generado fuera de línea) que se encaja con la pista al cargar
// —taludes, cunetas, explanadas bajo gradas y boxes, viaductos— y se dibuja en losetas con detalle según la distancia.
import * as THREE from 'three';
import { between } from '../track.js';
import { reliefSampler, bilinear } from './relief.js';
import { clamp, sstep, lerp, noise2, fbm, curve } from './noise.js';

// cauce: el fondo baja siempre aguas abajo (la erosión y los taludes de la pista no pueden dejarlo embalsado)
function riverBed(R, H) {
  const cv = new THREE.CatmullRomCurve3(R.pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), n = Math.round(cv.getLength() / 6), C = 60, grid = new Map(), a = new THREE.Vector3(), t = new THREE.Vector3(); let lv = 1e9;
  for (let k = 0; k <= n; k++) { cv.getPointAt(k / n, a); cv.getTangentAt(k / n, t); let m = 1e9; for (let d = -9; d <= 9; d += 3) m = Math.min(m, H(a.x - t.z * d, a.z + t.x * d)); lv = Math.min(lv - 0.02, m); const p = [a.x, a.z, lv, curve(R.wid, k / n) * 1.1]; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = (Math.floor(a.x / C) + i) * 100003 + Math.floor(a.z / C) + j; let l = grid.get(q); if (!l) grid.set(q, l = []); l.push(p); } }
  return (x, z) => { const l = grid.get(Math.floor(x / C) * 100003 + Math.floor(z / C)); if (!l) return 1e9; let b = 1e9; for (const p of l) { const d = Math.max(0, Math.hypot(x - p[0], z - p[1]) - p[3]), v = p[2] + d * (R.bank ?? 1.5) + (R.bank ? 0 : 0.02 * d * d); if (v < b) b = v; } return b; };
}

// costa de acantilado: el relieve, que cae en cuesta hasta el agua, se estira hacia la orilla y llega alto al borde (a 13 m)
const corte = (MR, H) => (x, z) => {
  const s = MR.sd(x, z); if (s > 46 || s < -2 || !MR.cinta(x, z)) return H(x, z);
  const e = 3, gx = MR.sd(x + e, z) - MR.sd(x - e, z), gz = MR.sd(x, z + e) - MR.sd(x, z - e), l = Math.hypot(gx, gz) || 1, d = 33 + Math.max(0, s - 13) * 13 / 33 - s; return H(x + gx / l * d, z + gz / l * d);
};
export function fitTrack(T, relief, plan) {
  const H0 = reliefSampler(relief), bed = plan.river ? riverBed(plan.river, H0) : null, H = bed ? (x, z) => Math.min(H0(x, z), bed(x, z)) : plan.mar ? corte(plan.mar, H0) : H0, STEP = 4, M = Math.floor(T.L / STEP), P = [0, 0, 0];
  const via = plan.viaducts || [], S = [], MR = plan.mar, TU = MR && plan.tunnel, TS = [], up = plan.cut || 0.62, dn = plan.fill || 0.55;   // (mar, túnel: Punta Serena)
  const padA = T.wrap(T.pit.boxes[0].s - 95), padB = T.wrap(T.pit.boxes[10].s + 115);
  for (let k = 0; k < M; k++) {
    const s = k * STEP, i = T.idx(s), w = T.hw[i] + (T.banked ? 3.2 : 2); let v = 0;
    for (const [a, b] of via) if (between(T, s, a, b)) v = Math.max(v, Math.min(1, T.ahead(a, s) / 10, T.ahead(s, b) / 10));
    T.pos(s, w, P); const yl = P[1]; T.pos(s, -w, P); const yr = P[1];
    // explanada horizontal más allá de la valla: paddock (hasta 152 m del eje) y gradas
    let fl = 0, fr = 0; const pad = between(T, s, padA, padB) ? sstep(0, 40, Math.min(T.ahead(padA, s), T.ahead(s, padB))) : 0; if (pad) fr = 120 * pad;
    for (const st of plan.stands || []) { const a = T.ahead(T.wrap(st.s0 - 30), s); if (a < st.len + 60) { const f = sstep(0, 26, Math.min(a, st.len + 60 - a)) * (st.depth + 14); if (st.side > 0) fl = Math.max(fl, f); else fr = Math.max(fr, f); } }
    for (const [a, b, l, r] of plan.llanos || []) if (between(T, s, a, b)) { const f = sstep(0, 24, Math.min(T.ahead(a, s), T.ahead(s, b))); fl = Math.max(fl, l * f); fr = Math.max(fr, r * f); }
    const boca = TU ? Math.min(Math.abs(T.rel(TU[0], s)), Math.abs(T.rel(TU[1], s))) : 1e9;   // junto a las bocas del túnel, cortado en la roca
    (TU && between(T, s, TU[0] + 1, TU[1] - 1) ? TS : S).push({ i, s, x: T.x[i], z: T.z[i], lx: T.lx[i], lz: T.lz[i], yl, yr, BL: T.barrier(s, 1), BR: T.barrier(s, -1), fl, fr, v, u: lerp(1.9, up, sstep(24, 95, boca)) });
  }
  const C = 50, R = 230, grid = new Map(), RC = Math.ceil(R / C); for (const p of S) { const k = Math.floor(p.x / C) * 100003 + Math.floor(p.z / C); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(p); }
  // celdas cercanas a la pista: lista de muestras a menos de R (precalculada por celda, sin buscar en cada vértice)
  const cache = new Map(), nearList = (x, z) => { const cx = Math.floor(x / C), cz = Math.floor(z / C), k = cx * 100003 + cz; let l = cache.get(k); if (l === undefined) { l = []; const mx = (cx + 0.5) * C, mz = (cz + 0.5) * C; for (let a = -RC - 1; a <= RC + 1; a++) for (let b = -RC - 1; b <= RC + 1; b++) for (const p of grid.get((cx + a) * 100003 + cz + b) || []) if ((p.x - mx) ** 2 + (p.z - mz) ** 2 < (R + 36) ** 2) l.push(p); if (!l.length) l = null; else { l.sort((p, q) => (p.x - mx) ** 2 + (p.z - mz) ** 2 - (q.x - mx) ** 2 - (q.z - mz) ** 2); } cache.set(k, l); } return l; };
  const info = { e: 1e9, d: 1e9, s: 0, side: 1, v: 0, z: 0 };
  // altura final; deja en info la distancia a la valla (e < 0: dentro), al eje (d), la estación y el lado
  const G0 = (x, z) => {
    const h0 = H(x, z), l = nearList(x, z); info.e = 1e9; info.d = 1e9; info.v = 0; if (!l) return h0;
    let ceil = 1e9, floor = -1e9, nb = null, nd = 1e18, near = null;
    for (const p of l) {
      const dx = x - p.x, dz = z - p.z, d2 = dx * dx + dz * dz; if (d2 > R * R) continue; const d = Math.sqrt(d2), lat = dx * p.lx + dz * p.lz, left = lat >= 0;
      if (d2 < nd) { nd = d2; near = p; }
      const B = left ? p.BL + p.fl : p.BR + p.fr, e = d - B, base = (left ? p.yl : p.yr) - 0.06, eo = e > 0 ? e : 0;
      const c = base + p.u * eo + 0.012 * eo * eo; if (c < ceil) ceil = c;
      const f = base - dn * eo - 0.012 * eo * eo - p.v * 300; if (f > floor) floor = f;
    }
    if (!near) return h0; const dx = x - near.x, dz = z - near.z, lat = dx * near.lx + dz * near.lz, left = lat >= 0, al = Math.abs(lat), d = Math.sqrt(nd);
    const B = left ? near.BL : near.BR, flat = left ? near.fl : near.fr, dd = Math.max(al, d - 2), e = dd - B, base = (left ? near.yl : near.yr) - 0.06;
    info.e = e; info.f = flat; info.d = d; info.s = near.s; info.side = left ? 1 : -1; info.v = near.v;
    let h = floor > ceil ? (floor + ceil) / 2 : h0 < floor ? floor : h0 > ceil ? ceil : h0;
    if (near.v > 0) { if (bed) h = Math.min(h, bed(x, z)); const under = Math.min(h, base - 3.2); if (e < 6) return lerp(e < 0 ? base - 0.5 : lerp(base, h, sstep(0.8, 7, e)), e < 0 ? under : lerp(under, h, sstep(0, 6, e)), sstep(0, 0.6, near.v)); return h; }
    if (bed && e > flat + 1.5) { const b = bed(x, z); if (b < h) h = lerp(h, b, sstep(1.5, 5, e - flat)); }
    if (e < 0 && T.banked && T.banked[near.i]) {   // peralte: el suelo va por debajo de la calzada inclinada, con holgura para la malla de 4 m
      const i = near.i, y = (q) => T.y[i] + T.lat(T.bank[i], T.bank1[i], T.hw[i], q); return Math.min(y(lat), y(lat - 4), y(lat + 4)) - 0.06 - 0.6 * sstep(0, 1.3, -e);
    }
    if (e < 0) return base - 0.55 * sstep(0, 1.3, -e);
    if (e < flat) return base - 0.28 * sstep(0.5, 3, e);
    const q = e - flat; if (q < 9) { h = lerp(base - (flat ? 0.28 : 0), h, sstep(1.0, 9, q)); h -= 0.55 * Math.exp(-((q - 3.4) ** 2) / 1.6) * (plan.ditch ?? 1); }
    return h;
  };
  if (!MR) return { G: G0, H, info, S, samples: S, ...plan.fitByways?.(T, G0, info) };
  // costa: mar, muelle y colina por encima del túnel. info.z: 1 encima del túnel, 3 su ladera (se une a todo lo de tierra), 2 mar bajo la galería (entre las demás zonas no se tiende malla)
  const [gA, gB] = plan.galeria, MAR = plan.water.lake, cerca = (x, z) => { let b = null, m = 4900; for (const p of TS) { const q = (x - p.x) ** 2 + (z - p.z) ** 2; if (q < m) { m = q; b = p; } } return b; };
  const orilla = (x, z, s, h, top) => (MR.cinta(x, z) ? lerp(MAR - 2.5, top, sstep(9.5, 13, s)) : h);   // detrás de la malla de roca
  const G = (x, z) => {
    const s = MR.sd(x, z), p = TS.length ? cerca(x, z) : null; info.z = 0;
    if (p) {
      const dx = x - p.x, dz = z - p.z, al = -dx * p.lz + dz * p.lx, lat = dx * p.lx + dz * p.lz, fuera = (p === TS[0] && al < -1) || (p === TS[TS.length - 1] && al > 1), y = (p.yl + p.yr) / 2;
      if (!fuera) {
        info.e = 60; info.d = Math.abs(lat); info.s = p.s; info.side = lat < 0 ? -1 : 1; info.v = 0; const gal = p.s > gA && p.s < gB;
        if (gal && lat > 9) { info.z = 2; return Math.min(MAR - 3, MR.fondo(x, z, Math.min(s, -1))); }
        if (s <= 0 && lat > 0) return Math.max(MR.fondo(x, z, s), MR.farallon(x, z));
        const h0 = H(x, z), a2 = Math.abs(lat), dp = Math.min(T.ahead(TU[0], p.s), T.ahead(p.s, TU[1])) + (T.ahead(TU[0], p.s) < 60 ? al : -al), techo = y + 9.4; let h = Math.min(Math.max(h0, techo - 0.7 * Math.max(0, a2 - 16)), techo + 1.25 * Math.max(0, dp - 8) + 2.2 * Math.max(0, a2 - 22)); info.z = a2 < 25 ? 1 : 3; if (gal && lat > -3) h = lerp(h, techo, sstep(-3, 4, lat)); if (s < 13 && !gal) h = lerp(h, orilla(x, z, s, Math.max(MAR + 0.4, MAR + 0.4 + (h - MAR - 0.4) * Math.pow(sstep(-1, 13, s), 0.7)), h), sstep(10.5, 14.5, a2)); return h;
      }
    }
    if (s <= 0) { info.e = 60; info.d = 1e3; info.s = 0; info.v = 0; return Math.max(MR.fondo(x, z, s), MR.farallon(x, z)); }
    let h = G0(x, z); if (info.side > 0 && info.e > 0.3 && info.e < 24 && between(T, info.s, plan.muelle[0] - 4, plan.muelle[1] + 4)) return Math.min(h, lerp(h, MAR - 1.5, sstep(0.3, 2.5, info.e)));   // bajo la losa del muelle
    if (s < 230 && info.e > 5 && info.e < 230) {   // del lado del mar el suelo baja desde la valla: desde la pista se ve el agua
      const e = info.e - info.f, q = T.idx(info.s), w = sstep(230, 150, s) * sstep(4, 20, e) * MR.hacia(x, z, q), m = Math.max(MAR + 6.5, T.y[q] - 13, T.y[q] - 0.3 - 0.15 * (e - 4)); if (w > 0 && h > m) h = lerp(h, m, w);
    }
    if (s < 13 && h > MAR + 0.4) { const c = MAR + 0.4 + (h - MAR - 0.4) * Math.pow(sstep(-1, 13, s), 0.7), h0 = H(x, z); if (!MR.enMuelle(x, z) && MR.cinta(x, z)) return orilla(x, z, s, h, h); if (h > h0 + 0.3) h = Math.max(c, Math.min(h, h0)); }
    return h;
  };
  return { G, H, info, S, samples: S, TS };
}

// Losetas: árbol cuadrante fijo según la distancia a la pista; cada una con índices a 1×, 2× y 4× (elige la cámara) y faldón
export function buildTerrain(T, world, scene, relief, plan, matNear, matFar, quality) {
  const fit = fitTrack(T, relief, plan), { G, info } = fit, c = relief.c, near = relief.near, Q = 40, hi = quality !== 'low';
  const HALF = Math.floor(near.half / 1280) * 1280, x0 = c[0] - HALF, z0 = c[1] - HALF, tiles = [], look = new Map(), group = new THREE.Group(); group.name = 'terreno'; group.userData.dynamic = true;   // (dynamic: con detalle por distancia, que nadie lo junte)
  const dTrack = (x, z) => world.trackDist(x, z), MR = plan.mar;
  const idx = [1, 2, 4].map((st) => {
    const W = Q + 1, a = [], q = Q / st; const at = (i, j) => j * W + i;
    for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const p = at(i * st, j * st), r = at((i + 1) * st, j * st), s = at(i * st, (j + 1) * st), t = at((i + 1) * st, (j + 1) * st); if ((i + j) & 1) a.push(p, s, r, r, s, t); else a.push(p, s, t, p, t, r); }
    // faldón: tapa las rendijas entre losetas de distinto detalle
    const sk = W * W; for (let k = 0; k < Q; k += st) { const n = k + st; const e = [[at(k, 0), at(n, 0), k, n], [at(n, Q), at(k, Q), W + n, W + k], [at(0, n), at(0, k), 2 * W + n, 2 * W + k], [at(Q, k), at(Q, n), 3 * W + k, 3 * W + n]]; for (const [p, r, u, v] of e) a.push(p, r, sk + u, r, sk + v, sk + u); }
    return new THREE.BufferAttribute(new Uint16Array(a), 1);
  });
  const make = (tx, tz, size) => {
    const st = size / Q, W = Q + 1, E = W + 2, hh = new Float32Array(E * E), ee = new Float32Array(E * E), zz = MR ? new Uint8Array(E * E) : null; let mix = 0;
    for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) { hh[j * E + i] = G(tx + (i - 1) * st, tz + (j - 1) * st); ee[j * E + i] = info.e; if (zz) { zz[j * E + i] = info.z; mix |= 1 << info.z; } }
    const n = W * W + 4 * W, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), trk = new Uint8Array(n * 4); let lo = 1e9, hiY = -1e9;
    const put = (k, i, j, drop) => { const q = (j + 1) * E + i + 1, y = hh[q]; pos[k * 3] = tx + i * st; pos[k * 3 + 1] = y - drop; pos[k * 3 + 2] = tz + j * st; const gx = (hh[q + 1] - hh[q - 1]) / (2 * st), gz = (hh[q + E] - hh[q - E]) / (2 * st), l = 127 / Math.hypot(gx, 1, gz); nor[k * 4] = -gx * l; nor[k * 4 + 1] = l; nor[k * 4 + 2] = -gz * l; const e = ee[q]; trk[k * 4] = 255 * clamp(e / 64); lo = Math.min(lo, y - drop); hiY = Math.max(hiY, y); };
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) put(j * W + i, i, j, 0);
    const d = st * 1.6, sk = W * W; for (let k = 0; k < W; k++) { put(sk + k, k, 0, d); put(sk + W + k, k, Q, d); put(sk + 2 * W + k, 0, k, d); put(sk + 3 * W + k, Q, k, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('trk', new THREE.BufferAttribute(trk, 4, true)); g.setIndex(idx[0]);
    const cy = (lo + hiY) / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(tx + size / 2, cy, tz + size / 2), Math.hypot(size / 2, size / 2, (hiY - lo) / 2)); g.boundingBox = new THREE.Box3(new THREE.Vector3(tx, lo, tz), new THREE.Vector3(tx + size, hiY, tz + size));
    const hondo = MR && hiY < plan.water.lake - 1, m = new THREE.Mesh(g, matNear); if (hondo) m.visible = false; let fijo = false;   // (lo que está bien hundido no se ve: el agua es opaca)
    if (zz && (mix & 6) && mix & (mix - 1)) {   // túnel: fuera los triángulos que unirían la colina de arriba con la calzada o el mar
      const a = []; for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const p = j * W + i, r = p + 1, s = p + W, t = s + 1, V = (k) => ((k / W | 0) + 1) * E + (k % W) + 1; for (const q of (i + j) & 1 ? [[p, s, r], [r, s, t]] : [[p, s, t], [p, t, r]]) { const [u, v, w] = q.map(V), y0 = Math.min(hh[u], hh[v], hh[w]), y1 = Math.max(hh[u], hh[v], hh[w]); const zs = 1 << zz[u] | 1 << zz[v] | 1 << zz[w]; if (zs & (zs - 1) && (!(zs & 8) || zs & 4) && y1 - y0 > 3.2) continue; a.push(...q); } }
      g.setIndex(a); fijo = true;
    }
    m.receiveShadow = true; m.castShadow = false; m.userData.noOcclude = true; m.matrixAutoUpdate = false; group.add(m);
    const h2 = new Float32Array(W * W); for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) h2[j * W + i] = hh[(j + 1) * E + i + 1];
    const t = { costa: MR && MR.cinta(tx + size / 2, tz + size / 2) && Math.abs(MR.sd(tx + size / 2, tz + size / 2)) < size * 0.72 + 14, m, fijo, x: tx, z: tz, size, st, h: h2, lod: 0, cx: tx + size / 2, cz: tz + size / 2, cy }; tiles.push(t);
    for (let a = 0; a < size / 160; a++) for (let b = 0; b < size / 160; b++) look.set(((tx - x0) / 160 + a) * 4096 + (tz - z0) / 160 + b, t);
  };
  const thr = hi ? { 1280: 1000, 640: 420, 320: 95 } : { 1280: 700, 640: 260, 320: -1 };
  const split = (tx, tz, size) => { const d = dTrack(tx + size / 2, tz + size / 2) - size * 0.72; if (size > 160 && (d < thr[size] || (MR && hi && size === 320 && d < 700 && Math.abs(MR.sd(tx + 160, tz + 160)) < 215))) { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) split(tx + a * size / 2, tz + b * size / 2, size / 2); } else make(tx, tz, size); };
  for (let a = 0; a < (2 * HALF) / 1280; a++) for (let b = 0; b < (2 * HALF) / 1280; b++) split(x0 + a * 1280, z0 + b * 1280, 1280);
  // costura con la vecina más gruesa: el borde fino se pega a sus aristas (si no, queda un escalón con el faldón a la vista)
  const tileAt = (x, z) => look.get(Math.floor((x - x0) / 160) * 4096 + Math.floor((z - z0) / 160));
  for (const t of tiles) {
    const W = Q + 1, p = t.m.geometry.attributes.position, d = t.st * 1.6;
    for (const [ax, sd] of [[0, 0], [0, 1], [1, 0], [1, 1]]) for (let k = 0; k <= Q; k++) {
      const i = ax ? sd * Q : k, j = ax ? k : sd * Q, x = t.x + i * t.st, z = t.z + j * t.st, e = sd ? 1 : -1, kk = k === Q ? -0.01 : 0.01, o = tileAt(ax ? x + e : x + kk, ax ? z + kk : z + e); if (!o || o.st <= t.st) continue;
      const u = ax ? (z - o.z) / o.st : (x - o.x) / o.st, i0 = Math.min(Q - 1, Math.floor(u + 1e-6)), f = u - i0, far = sd ? 0 : Q, y = ax ? o.h[i0 * W + far] * (1 - f) + o.h[(i0 + 1) * W + far] * f : o.h[far * W + i0] * (1 - f) + o.h[far * W + i0 + 1] * f;
      t.h[j * W + i] = y; p.array[(j * W + i) * 3 + 1] = y; const sk = W * W + (ax ? 2 + sd : sd) * W + k; p.array[sk * 3 + 1] = y - d;
    }
  }
  // altura de la malla tal como se dibuja (mismos triángulos)
  const farG = new Map(), farY = (x, z) => {   // lo mismo en los anillos del fondo (los pueblos de fuera se apoyan en estos triángulos)
    const b = farG.get(Math.floor((x - c[0]) / 1280) * 4096 + Math.floor((z - c[1]) / 1280)); if (!b) return fit.H(x, z);
    const { q, st, h } = b, u = Math.min(q - 1e-4, Math.max(0, (x - b.x) / st)), w = Math.min(q - 1e-4, Math.max(0, (z - b.z) / st)), i = Math.floor(u), j = Math.floor(w), a = u - i, e = w - j, k = j * (q + 1) + i, p = h[k], r = h[k + 1], s = h[k + q + 1], v = h[k + q + 2];
    if ((i + j) & 1) return a + e <= 1 ? p + (r - p) * a + (s - p) * e : v + (s - v) * (1 - a) + (r - v) * (1 - e); return e >= a ? p + (s - p) * e + (v - s) * a : p + (r - p) * a + (v - r) * e;
  };
  const meshY = (x, z) => {
    const t = look.get(Math.floor((x - x0) / 160) * 4096 + Math.floor((z - z0) / 160)); if (!t) return farY(x, z);
    const u = Math.min(Q - 1e-4, Math.max(0, (x - t.x) / t.st)), w = Math.min(Q - 1e-4, Math.max(0, (z - t.z) / t.st)), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * (Q + 1) + i, h = t.h, p = h[k], r = h[k + 1], s = h[k + Q + 1], v = h[k + Q + 2];
    if ((i + j) & 1) return a + b <= 1 ? p + (r - p) * a + (s - p) * b : v + (s - v) * (1 - a) + (r - v) * (1 - b);
    return b >= a ? p + (s - p) * b + (v - s) * a : p + (r - p) * a + (v - r) * b;
  };
  // montañas del fondo: anillos concéntricos alrededor del cuadrado de cerca, más finos los primeros
  {
    const F = relief.far, ring = [], pos = [], nor = [], ix = [], put = (x, z, drop) => { const y = fit.H(x, z), e = 60; pos.push(x, y - drop, z); const gx = (fit.H(x + e, z) - fit.H(x - e, z)) / (2 * e), gz = (fit.H(x, z + e) - fit.H(x, z - e)) / (2 * e), l = 1 / Math.hypot(gx, 1, gz); nor.push(-gx * l, l, -gz * l); return pos.length / 3 - 1; };
    const FH = Math.floor((F.half - 40) / 1280) * 1280, box = (tx, tz, size, q) => { const st = size / q, a = pos.length / 3; for (let j = 0; j <= q; j++) for (let i = 0; i <= q; i++) put(tx + i * st, tz + j * st, 0); { const h = new Float32Array((q + 1) * (q + 1)); for (let k = 0; k < h.length; k++) h[k] = pos[(a + k) * 3 + 1]; farG.set(Math.round((tx - c[0]) / 1280) * 4096 + Math.round((tz - c[1]) / 1280), { x: tx, z: tz, q, st, h }); } if (MR) { let y = -1e9; for (let k = a; k < pos.length / 3; k++) y = Math.max(y, pos[k * 3 + 1]); if (y < plan.water.lake - 3) { pos.length = nor.length = a * 3; return; } } for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const p = a + j * (q + 1) + i; if ((i + j) & 1) ix.push(p, p + q + 1, p + 1, p + 1, p + q + 1, p + q + 2); else ix.push(p, p + q + 1, p + q + 2, p, p + q + 2, p + 1); }
      const sk = (f) => { let prev = null; for (let k = 0; k <= q; k++) { const [i, j] = f(k), t = a + j * (q + 1) + i, b = put(tx + i * st, tz + j * st, st * 0.9); if (prev) ix.push(prev[0], t, prev[1], t, b, prev[1]); prev = [t, b]; } }; sk((k) => [k, 0]); sk((k) => [q - k, q]); sk((k) => [0, q - k]); sk((k) => [q, k]); };
    const flush = () => { if (!ix.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix.slice()); const m = new THREE.Mesh(g, matFar); m.userData.noOcclude = true; m.matrixAutoUpdate = false; group.add(m); pos.length = nor.length = ix.length = 0; };
    const B = 2560; for (let tx = -FH; tx < FH; tx += B) for (let tz = -FH; tz < FH; tz += B) { for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const ox = tx + a * 1280, oz = tz + b * 1280; if (ox >= -HALF && ox < HALF && oz >= -HALF && oz < HALF) continue; const r = Math.max(Math.abs(ox + 640), Math.abs(oz + 640)); box(c[0] + ox, c[1] + oz, 1280, r < 5200 ? (hi ? 32 : 20) : r < 8000 ? (hi ? 24 : 14) : 14); } flush(); }
  }
  scene.add(group);
  const update = (cam, zoom) => { const z = Math.min(zoom, 4.0); for (const t of tiles) { if (t.fijo) continue; const dx = cam.x - t.cx, dz = cam.z - t.cz, d = Math.max(0, Math.hypot(dx, dz, cam.y - t.cy) - t.size * 0.7) / z, w = d / t.st, l = w > (t.lod > 1 ? 380 : 420) && !t.costa ? 2 : w > (t.lod ? 172 : 190) ? 1 : 0;   // (con holgura: el zoom de la tele rondaba el límite y parpadeaba)
    if (l !== t.lod) { t.lod = l; t.m.geometry.setIndex(idx[l]); } } };
  return { ...fit, meshY, tiles, group, update, x0, z0, size: 2 * HALF };
}

// Mapas de control de la rejilla de cerca (1024²): R suelo de bosque, G tierra/pisado, B humedad, A oclusión · y máscara de sol
// D: densidad de árboles; can: altura de copas (echan sombra larga). ray: altura a la que empieza el sol en cada punto
export function reliefMaps(g, sunDir, D = null, can = 0) {
  const { n, cell, h } = g, N = n * n, ao = new Float32Array(N), sun = new Float32Array(N).fill(1);
  let top = h;
  if (D) {
    top = new Float32Array(N);
    for (let k = 0; k < N; k++) { const d = D[k]; top[k] = d > 0.25 ? h[k] + can * (d * 1.3 < 1 ? d * 1.3 : 1) : h[k]; }
  }
  // oclusión: cuánto sobresale el entorno a dos escalas (media por cajas)
  const a = new Float32Array(N);
  const box = (src, r, out) => {
    const inv = 1 / (2 * r + 1), nm1 = n - 1;
    for (let j = 0; j < n; j++) {
      const row = j * n; let s = 0;
      for (let i = -r; i <= r; i++) s += src[row + (i < 0 ? 0 : i > nm1 ? nm1 : i)];
      for (let i = 0; i < n; i++) { a[row + i] = s * inv; s += src[row + (i + r + 1 < n ? i + r + 1 : nm1)] - src[row + (i - r > 0 ? i - r : 0)]; }
    }
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = -r; j <= r; j++) s += a[(j < 0 ? 0 : j > nm1 ? nm1 : j) * n + i];
      for (let j = 0; j < n; j++) { out[j * n + i] = s * inv; s += a[(j + r + 1 < n ? j + r + 1 : nm1) * n + i] - a[(j - r > 0 ? j - r : 0) * n + i]; }
    }
    return out;
  };
  const b1 = box(h, 3, new Float32Array(N)), b2 = box(h, 12, new Float32Array(N));
  const ic1 = 1 / (cell * 1.1), ic2 = 1 / (cell * 5);
  for (let k = 0; k < N; k++) {
    const hk = h[k], d1 = b1[k] - hk, d2 = b2[k] - hk;
    const v = 1 - (d1 > 0 ? d1 * ic1 : 0) - (d2 > 0 ? d2 * ic2 : 0);
    ao[k] = v < 0.25 ? 0.25 : v > 1 ? 1 : v;
  }
  // sol: barrido en la dirección de la luz guardando la altura del rayo que roza lo ya visto
  const az = Math.atan2(sunDir.z, sunDir.x), tan = sunDir.y / Math.hypot(sunDir.x, sunDir.z), cx = Math.cos(az), cz = Math.sin(az), ray = new Float32Array(N), majX = Math.abs(cx) > Math.abs(cz);
  const sx = Math.sign(cx) || 1, sz = Math.sign(cz) || 1, step = cell / Math.max(Math.abs(cx), Math.abs(cz)), k2 = majX ? cz / Math.abs(cx) : cx / Math.abs(cz);
  for (let a = 0; a < n; a++) { const m = majX ? (sx > 0 ? n - 1 - a : a) : (sz > 0 ? n - 1 - a : a); for (let b = 0; b < n; b++) { const k = majX ? b * n + m : m * n + b, pm = m + (majX ? sx : sz), pb = b + k2; let r = -1e9; if (pm >= 0 && pm < n && pb >= 0 && pb < n - 1) { const f = Math.floor(pb), t = pb - f, q = majX ? f * n + pm : pm * n + f, q2 = majX ? q + n : q + 1; r = Math.max(ray[q], top[q]) * (1 - t) + Math.max(ray[q2], top[q2]) * t - step * tan; } ray[k] = r; sun[k] = clamp(1 - (r - h[k]) / (cell * 0.9)); } }
  return { ao, sun, ray };
}
