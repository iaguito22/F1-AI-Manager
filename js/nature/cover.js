// Lo que cubre el suelo cerca de la cámara: hierba alta, flores, helechos, arbustos, rocas, troncos caídos y tocones.
// Celdas deterministas que se siembran al acercarse y se copian enteras a los búferes; el sombreador las encoge al alejarse.
import * as THREE from 'three';
import { clamp, sstep, rng, noise2 } from './noise.js';
import { floraMaterial, tuft, broadleaf } from './flora.js';
import { noiseTex } from './terrainMat.js';
import { loadProps } from './assets.js';

const nz = (x, z, ch) => { const d = noiseTex().image.data, u = ((x % 1) + 1) % 1 * 256, v = ((z % 1) + 1) % 1 * 256; return d[((v | 0) * 256 + (u | 0)) * 4 + ch] / 255; };
// misma mezcla de hierba seca que hace el material del terreno
export const dryAt = (alt, x, z, y, e) => clamp(sstep(0.38, 0.66, nz(x / 610, z / 610, 0) * 0.6 + nz(z / 97 + 0.3, x / 97 + 0.3, 1) * 0.4) * alt[2] + sstep(alt[0], alt[1], y + (nz(x / 610, z / 610, 1) - 0.5) * 160)) * sstep(2, 14, e);

class Scatter {
  constructor(group, size, R, types, gen) { this.size = size; this.R = R; this.types = types; this.gen = gen; this.cells = new Map(); this.tick = 0; this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sph = new THREE.Sphere(); this.last = '';
    for (const t of types) { t.m = new THREE.InstancedMesh(t.geo, t.mat, t.cap); t.geo.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(t.cap * 4), 4)); t.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); t.geo.attributes.aI.setUsage(THREE.DynamicDrawUsage); t.m.frustumCulled = false; t.m.castShadow = !!t.cast; t.m.receiveShadow = true; t.m.customDepthMaterial = t.mat.userData.depth; t.m.userData.noOcclude = true; t.m.matrixAutoUpdate = false; t.m.count = 0; if (t.cast) t.m.onBeforeShadow = (_r, o, _c, s) => { o.count = s.right > 160 ? 0 : t.n; }; if (t.cast) t.m.onAfterShadow = (_r, o) => { o.count = t.n; }; group.add(t.m); } }
  cell(i, j) {
    const k = i * 100003 + j; let c = this.cells.get(k); if (c) { c.t = this.tick; return c; } if (this.made && performance.now() > this.hasta) return null; this.made++;
    // se escribe directamente en matrices de trabajo que se reutilizan: con una lista por mata eran 8 MB de basura por fotograma
    const L = this.tmp ||= this.types.map(() => ({ n: 0, m: new Float32Array(16 * 512), a: new Float32Array(4 * 512) })); for (const l of L) l.n = 0; let lo = 1e9, hi = -1e9; const S = this.size, r = rng((i * 73856093) ^ (j * 19349663));
    this.gen(i * S, j * S, S, r, (t, x, y, z, s, yaw, sh, tilt = 0, sy = 1) => {
      const c2 = Math.cos(yaw) * s, s2 = Math.sin(yaw) * s, l = L[t]; if (l.n * 4 === l.a.length) { const m = new Float32Array(l.m.length * 2), a = new Float32Array(l.a.length * 2); m.set(l.m); a.set(l.a); l.m = m; l.a = a; }
      const m = l.m, a = l.a, o = l.n * 16, q = l.n * 4; l.n++; m[o] = c2; m[o + 1] = 0; m[o + 2] = -s2; m[o + 3] = 0; m[o + 4] = tilt * s * 0.5; m[o + 5] = s * sy; m[o + 6] = tilt * s * 0.3; m[o + 7] = 0; m[o + 8] = s2; m[o + 9] = 0; m[o + 10] = c2; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1; a[q] = 0; a[q + 1] = sh; a[q + 2] = 1; a[q + 3] = r(); if (y < lo) lo = y; if (y > hi) hi = y; });
    c = { t: this.tick, y: (lo + hi) / 2, h: hi > lo ? (hi - lo) / 2 : 0, any: hi >= lo, m: L.map((l) => l.m.slice(0, l.n * 16)), a: L.map((l) => l.a.slice(0, l.n * 4)) };
    this.cells.set(k, c); if (this.cells.size > 1400) for (const [q, v] of this.cells) if (v.t < this.tick - 600) this.cells.delete(q); return c;
  }
  update(cam, zoom) {
    this.tick++; this.made = 0; const cut = cam.userData.cut !== this.cut; this.cut = cam.userData.cut; this.hasta = performance.now() + (cut ? 14 : 1.5);   // siembra por tiempo: en un corte de plano, casi todo lo que se ve de una vez
    const p = cam.position, R = this.R * zoom, S = this.size, e = cam.matrixWorldInverse.elements;
    const giro = 12 * clamp(zoom, 1, 12), step = S >= 30 ? 4 : 2.5, key = `${Math.round(p.x / step)},${Math.round(p.y / step)},${Math.round(p.z / step)},${Math.round(e[2] * giro)},${Math.round(e[6] * giro)},${Math.round(e[10] * giro)},${Math.round(Math.log2(zoom) * 24)}`;
    if (key === this.last && !this.more) return; this.last = key;
    this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const t of this.types) t.n = 0;
    const px = p.x, py = p.y, pz = p.z, mw = cam.matrixWorld.elements, far = R + S, hF = far * Math.tan((cam.fov * Math.PI) / 360), wF = hF * (cam.aspect || 1.78);
    const fx = px - mw[8] * far, fz = pz - mw[10] * far, ex = Math.abs(mw[0]) * wF + Math.abs(mw[4]) * hF, ez = Math.abs(mw[2]) * wF + Math.abs(mw[6]) * hF;
    const i0 = Math.max(Math.floor((px - R) / S), Math.floor((Math.min(px, fx - ex) - S) / S)), i1 = Math.min(Math.floor((px + R) / S), Math.floor((Math.max(px, fx + ex) + S) / S));
    const j0 = Math.max(Math.floor((pz - R) / S), Math.floor((Math.min(pz, fz - ez) - S) / S)), j1 = Math.min(Math.floor((pz + R) / S), Math.floor((Math.max(pz, fz + ez) + S) / S)), list = [];
    // (con teleobjetivo se miran solo las celdas dentro de la caja del frustum, guardando la altura)
    const ys = this.ys ||= new Float32Array(1 << 20).fill(NaN), far2 = (R + S * 0.7) ** 2, top2 = (R + S) ** 2, sp = this.sph, C = sp.center; sp.radius = S * 0.75 + 5;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const x = (i + 0.5) * S, z = (j + 0.5) * S, dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz; if (d2 > far2) continue;
      const q = ((i & 1023) << 10) | (j & 1023); let y = ys[q]; if (y !== y) y = ys[q] = this.yAt(x, z);
      if (d2 + (y - py) * (y - py) > top2) continue; C.set(x, y, z); if (this.fr.intersectsSphere(sp)) list.push([Math.sqrt(d2), i, j]);
    }
    list.sort((a, b) => a[0] - b[0]); let falta = false;
    for (const [, i, j] of list) { const c = this.cell(i, j); if (!c) falta = true; if (!c || !c.any) continue; this.types.forEach((t, k) => { const n = Math.min(c.a[k].length / 4, t.cap - t.n); if (n <= 0) return; t.m.instanceMatrix.array.set(n * 16 === c.m[k].length ? c.m[k] : c.m[k].subarray(0, n * 16), t.n * 16); t.geo.attributes.aI.array.set(n * 4 === c.a[k].length ? c.a[k] : c.a[k].subarray(0, n * 4), t.n * 4); t.n += n; }); }
    this.more = falta;
    for (const t of this.types) { t.m.count = t.n; t.m.visible = t.n > 0; if (!t.n) continue; const a = t.m.instanceMatrix, b = t.geo.attributes.aI; a.clearUpdateRanges(); a.addUpdateRange(0, t.n * 16); a.needsUpdate = true; b.clearUpdateRanges(); b.addUpdateRange(0, t.n * 4); b.needsUpdate = true; }
  }
}

export function buildCover(nat, ctx) {
  const { world, scene } = ctx, P = nat.plan, C = P.cover, hi = nat.hi, g = nat.relief.near, c = nat.relief.c, { n, cell, half } = g, L = (nm) => nat.leafNames.indexOf(nm), Y = world.meshY, group = new THREE.Group(); group.name = 'suelo'; group.userData.dynamic = true; scene.add(group);
  const kOf = (x, z) => { const i = Math.round((x - c[0] + half) / cell), j = Math.round((z - c[1] + half) / cell); return i < 1 || j < 1 || i > n - 2 || j > n - 2 ? -1 : j * n + i; };
  const eAt = (x, z) => { const u = (x - c[0] + half) / cell, w = (z - c[1] + half) / cell, i = Math.floor(u), j = Math.floor(w); if (i < 0 || j < 0 || i > n - 2 || j > n - 2) return 90; const a = u - i, b = w - j, k = j * n + i, E = nat.edge; return (E[k] * (1 - a) + E[k + 1] * a) * (1 - b) + (E[k + n] * (1 - a) + E[k + n + 1] * a) * b; };
  const slope = (x, z) => Math.hypot(Y(x + 1.5, z) - Y(x - 1.5, z), Y(x, z + 1.5) - Y(x, z - 1.5)) / 3; nat.edgeAt = eAt;
  const R1 = hi ? (C.R ?? 62) * 1.35 : 30, R2 = hi ? 170 : 90, cov = (R) => floraMaterial(nat.leaf.tFA, nat.leaf.tFN, { cover: R, zoom: nat.uZoom, woodland: !!P.forest.grove }), m1 = cov(R1), m2 = cov(R2);
  // --- hierba y flores
  const G1 = C.tufts.map((t, k) => ({ geo: tuft(L(t.leaf), t.w, t.h, t.n || 3, 40 + k, t.flat || 0), mat: m1, cap: hi ? 24000 : 2500 })), dens = (hi ? 1 : 0.45) * (C.dens ?? 1.5), wet = P.water ? P.water.lake + 0.4 : -1e9, blocked = nat.blocked || (() => false);
  const grass = new Scatter(group, 12, R1, G1, (x0, z0, S, r, put) => {
    const N = Math.round(S * S * dens); for (let q = 0; q < N; q++) {
      const x = x0 + r() * S, z = z0 + r() * S, k = kOf(x, z); if (k < 0) continue; const e = Math.max(eAt(x, z), C.meadow?.(x, z) ?? 0); if (e < 0.9 || blocked(x, z)) continue; const y = Y(x, z); if (y < wet || g.ice[k] > (C.ice ?? 20) || y > P.snow[0] - 40) continue; const sl = slope(x, z); if (sl > 0.75 || g.talus[k] > 90) continue; const d = nat.densAt(x, z), sh = clamp(nat.shadeY(x, z) - y, -8, 60), wear = nat.wear ? nat.wear[k] : 0; if (wear > 0.3 && r() < wear * 1.3) continue; if (nat.farmAt && nat.farmAt(x, z)) continue;
      const w = C.mix({ x, z, y, e, d, sl, dry: dryAt(P.alt, x, z, y, e), n: noise2(x / 23, z / 23, 3), flow: g.flow[k], ice: g.ice[k], r }); let t = 0; for (const v of w) t += v; if (r() > t) continue; let u = r() * t, m = 0; while (m < w.length - 1 && (u -= w[m]) > 0) m++;
      put(m, x, y, z, (0.55 + 0.75 * r()) * (0.4 + 0.6 * sstep(0.8, 7, e)) * (1 - 0.4 * d), r() * 6.28, sh, (r() - 0.5) * 0.2, 0.75 + 0.5 * r());
    }
  });
  grass.yAt = Y; const sets = [grass]; nat.updates.push((dt, cam, f, zoom) => { for (const s of sets) s.update(cam, zoom); });
  // --- arbustos, rocas y madera caída
  loadProps(nat.leafNames).then((props) => {
    const list = [], add = (o) => list.push({ mat: m2, cap: hi ? 700 : 200, cast: false, ...o }) - 1, tag = { roca: [], tronco: [], tocon: [], mata: [], helecho: [] };
    for (const p of props) { const kd = /roca/.test(p.n) ? 'roca' : /tronco/.test(p.n) ? 'tronco' : 'tocon'; if (kd === 'roca' && (C.rocks || []).length && !C.rocks.includes(p.n)) continue; tag[kd].push(add({ geo: p.g[1], cap: 260, cast: false })); }
    for (const b of C.bushes || []) for (let v = 0; v < 2; v++) tag.mata.push(add({ geo: broadleaf({ H: 2, R: 1.5, y0: 0, limbs: 6, first: 0.03, lead: 0.35, trunk: 0.03, cards: 46, card: 0.95, rise: 0.35, bark: L(b.bark), ...b, leaf: b.leaf.map(L) }, 1, 300 + v * 7) }));
    for (const f of C.ferns || []) tag.helecho.push(add({ geo: tuft(L(f), 1.25, 0.85, 4, 90, 0.3), cap: 1500, cast: false }));
    const pick = (a, r) => a[Math.floor(r() * a.length)];
    const s = new Scatter(group, 40, R2, list, (x0, z0, S, r, put) => {
      const B = C.big, cl = rng(((x0 / S) * 83492791) ^ ((z0 / S) * 2654435)), N = 150; for (let q = 0; q < N; q++) {
        const x = x0 + r() * S, z = z0 + r() * S, k = kOf(x, z); if (k < 0) continue; const e = eAt(x, z); if (e < 2.5 || blocked(x, z)) continue; const y = Y(x, z); if (y < wet - 1.5 || g.ice[k] > 60) continue; const sl = slope(x, z), d = nat.densAt(x, z), sh = clamp(nat.shadeY(x, z) - y, -8, 60), o = { x, z, y, e, d, sl, talus: g.talus[k] / 255, flow: g.flow[k] / 255, n: noise2(x / 31, z / 31, 8), r }, w = B(o), u = r(); let a = 0;
        if (u < (a += w.roca || 0)) { const c2 = 1 + Math.floor(cl() * 3); for (let h = 0; h < c2; h++) { const xx = x + (r() - 0.5) * 5 * (h ? 1 : 0), zz = z + (r() - 0.5) * 5 * (h ? 1 : 0), s1 = (0.25 + 1.3 * Math.pow(r(), 3)) * (h ? 0.6 : 1) * (w.rs || 1); if (e < 2 + s1 * 2) continue; put(pick(tag.roca, r), xx, Y(xx, zz) - 0.12 * s1, zz, s1, r() * 6.28, sh, (r() - 0.5) * 0.4); } }
        else if (u < (a += w.mata || 0) && tag.mata.length) put(pick(tag.mata, r), x, y - 0.05, z, 0.45 + 0.8 * r(), r() * 6.28, sh, 0, 0.8 + 0.4 * r());
        else if (u < (a += w.helecho || 0) && tag.helecho.length) put(pick(tag.helecho, r), x, y - (P.forest.grove ? .13 : 0), z, 0.6 + 0.7 * r(), r() * 6.28, sh);
        else if (u < (a += w.tronco || 0) && e > 6 && sl < 0.5) put(pick(tag.tronco, r), x, y - 0.02, z, 0.9 + 1.1 * r(), r() * 6.28, sh);
        else if (u < (a += w.tocon || 0)) put(pick(tag.tocon, r), x, y - 0.04, z, 0.7 + 0.5 * r(), r() * 6.28, sh);
      }
    }); s.yAt = Y; sets.push(s);
  });
  return { sets };
}
