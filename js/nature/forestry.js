// Bosque: densidad según altura, pendiente, humedad y claros; siembra; y dibujo en tres niveles (modelo entero, modelo ligero,
// impostor). Los dos primeros se eligen árbol a árbol según lo grande que se ve en pantalla (las cámaras de TV usan teleobjetivo).
import * as THREE from 'three';
import { clamp, sstep, noise2, fbm, rng, hash1 } from './noise.js';
import { floraMaterial, floraPrepass, impostorMaterial, bakeImpostors, conifer, broadleaf, deadTree, entra, sale } from './flora.js';
import { zelkova, bamboo } from './grove.js';

const SHADE = 9;   // primera capa de los árboles que solo dan sombra, una por cascada

const GEN = { conifer, broadleaf, dead: deadTree, zelkova, bamboo };

// distancia a la valla más cercana en la rejilla de cerca (e < 0: dentro), con un tope de 90 m
export function edgeMap(nat, fit) {
  const g = nat.relief.near, { n, cell, half } = g, c = nat.relief.c, E = new Float32Array(n * n).fill(90), RAD = 100;
  for (const p of fit.samples) {
    const u = (p.x - c[0] + half) / cell, w = (p.z - c[1] + half) / cell, q = Math.ceil((RAD + Math.max(p.BL + p.fl, p.BR + p.fr)) / cell);
    for (let j = Math.max(0, Math.floor(w - q)); j <= Math.min(n - 1, w + q); j++) for (let i = Math.max(0, Math.floor(u - q)); i <= Math.min(n - 1, u + q); i++) {
      const dx = c[0] - half + i * cell - p.x, dz = c[1] - half + j * cell - p.z, d = Math.sqrt(dx * dx + dz * dz), e = d - (dx * p.lx + dz * p.lz >= 0 ? p.BL + p.fl : p.BR + p.fr), k = j * n + i; if (e < E[k]) E[k] = e;
    }
  }
  return E;
}
// densidad de árboles 0..1 en una rejilla del relieve
export function densityMap(nat, g, edge) {
  const P = nat.plan, F = P.forest, c = nat.relief.c, { n, cell, half, h, ice, talus, flow } = g, D = new Float32Array(n * n), near = !!edge, CL = nat.clears?.length ? new Float32Array(n * n).fill(1) : null;
  if (CL) for (const [cx, cz, r, r2] of nat.clears) for (let j = Math.max(0, Math.floor((cz - r2 - c[1] + half) / cell)); j <= Math.min(n - 1, (cz + r2 - c[1] + half) / cell); j++) for (let i = Math.max(0, Math.floor((cx - r2 - c[0] + half) / cell)); i <= Math.min(n - 1, (cx + r2 - c[0] + half) / cell); i++) CL[j * n + i] *= sstep(r, r2, Math.hypot(c[0] - half + i * cell - cx, c[1] - half + j * cell - cz));
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, y = h[k], x = c[0] - half + i * cell, z = c[1] - half + j * cell; if (ice[k] > 20 || (P.water && y < P.water.lake + 1.5)) continue; const e = near ? edge[k] : 90; if (e < 4) continue;
    const gx = (h[k + 1] - h[k - 1]) / (2 * cell), gz = (h[k + n] - h[k - n]) / (2 * cell), sl = Math.sqrt(gx * gx + gz * gz); if (sl > F.steep) continue;
    const big = fbm(x / 520, z / 520, 4, 11), mid = noise2(x / 90, z / 90, 5), tl = F.treeline + noise2(x / 300, z / 300, 9) * 70 + gz * 0;
    let d = sstep(F.clear[0], F.clear[1], big + 0.28 * mid + F.slope * sstep(0.12, 0.45, sl) + (F.bias ? F.bias(x, z, y, e) : 0)); if (F.hedge) d = Math.max(d, F.hedge(x, z)); d *= 1 - sstep(tl - 90, tl + 40, y); d *= 1 - 0.85 * sstep(60, 160, talus[k]); if (F.hollow) d = Math.max(d, 0.55 * sstep(90, 170, flow[k]) * (1 - sstep(tl - 90, tl, y)));
    d *= sstep(4, F.edge ?? 16, e); if (CL) d *= CL[k]; if (nat.openAt) d *= nat.openAt(x, z); D[k] = d < 0.06 ? 0 : d;
  }
  return D;
}

export function buildForest(nat, ctx, renderer) {
  const { world, scene } = ctx, P = nat.plan, F = P.forest, g = nat.relief.near, c = nat.relief.c, { n, cell, half } = g, D = nat.dens, E = nat.edge, hi = nat.hi, layerOf = (nm) => { const k = nat.leafNames.indexOf(nm); if (k < 0) throw new Error('Falta la capa ' + nm); return k; };
  // --- modelos
  const kinds = [], byName = {};
  for (const [name, sp] of Object.entries(P.species)) {
    const o = { ...sp, leaf: (sp.leaf || []).map(layerOf), bark: layerOf(sp.bark) }; byName[name] = [];
    for (let v = 0; v < (sp.vars || 2); v++) { const oo = { ...o, H: o.H * (1 + (v % 2 ? -0.13 : 0.06)), R: o.R * (1 + (v % 2 ? 0.08 : -0.05)) }, seed = 100 + kinds.length * 17; byName[name].push(kinds.length); const gSh = hi && sp.fineShadow && sp.gen === 'zelkova' ? GEN[sp.gen](oo, 2, seed) : null; kinds.push({ name, g0: hi ? GEN[sp.gen](oo, 0, seed) : null, g1: GEN[sp.gen](oo, 1, seed), gSh, H: oo.H, R: oo.R, clearStem: oo.clearStem }); if (!hi) kinds[kinds.length - 1].g0 = kinds[kinds.length - 1].g1; }
  }
  if (kinds.length > 24) throw new Error('Demasiadas variantes de árbol');
  // --- siembra
  const px = [], py = [], pz = [], ps = [], pr = [], pk = [], pe = [], sp0 = F.space * (hi ? 1 : 1.35), r = rng(F.seed || 5), N = Math.floor((2 * half - 60) / sp0), Y = world.meshY, dAt = (x, z) => { const u = (x - c[0] + half) / cell, w = (z - c[1] + half) / cell, i = Math.floor(u), j = Math.floor(w); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return 0; const a = u - i, b = w - j, k = j * n + i; return (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + n] * (1 - a) + D[k + n + 1] * a) * b; };
  nat.densAt = dAt; const mix = {};
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = c[0] - half + 30 + (i + 0.1 + 0.8 * r()) * sp0, z = c[1] - half + 30 + (j + 0.1 + 0.8 * r()) * sp0, q = r(), d = dAt(x, z); if (d <= 0) continue; const thin = P.farThin ? 1 - P.farThin * sstep(1200, 2400, Math.hypot(x - c[0], z - c[1])) : 1; if (q > d * thin * (F.max ?? 0.95)) continue;
    const k = Math.round((z - c[1] + half) / cell) * n + Math.round((x - c[0] + half) / cell), y = Y(x, z), e = E[k], w = F.mix(x, z, y, d, { e, flow: g.flow[k], n: noise2(x / 140, z / 140, 21), r }); let t = 0; for (const s in w) t += w[s]; if (t <= 0) continue; let u = r() * t, nm = null; for (const s in w) { u -= w[s]; if (u <= 0) { nm = s; break; } } if (!nm) continue;
    if (e < 9 && kinds[byName[nm][0]].R > 3.2 && r() < 0.7) continue; if ((ctx.occFree ? !ctx.occFree(x, z, 0) : ctx.occ.some((o) => Math.hypot(o.x - x, o.z - z) < o.r)) || nat.waterY && y < nat.waterY(x, z) + 0.6) continue;
    const vs = byName[nm], ed = d < 0.5 ? 0.84 : 1, ht = clamp(1 - sstep(F.treeline - 160, F.treeline + 40, y) * 0.55, 0.3, 1); px.push(x); py.push(y); pz.push(z); ps.push((0.72 + 0.5 * Math.pow(r(), 0.8)) * ed * ht); pr.push(r() * 6.283); pk.push(vs[Math.floor(r() * vs.length)]); pe.push(r()); mix[nm] = (mix[nm] || 0) + 1;
  }
  for (const t of nat.extraTrees || []) { const vs = byName[t[2]]; if (!vs) continue; px.push(t[0]); py.push(t[4] ?? Y(t[0], t[1])); pz.push(t[1]); ps.push(t[3] || 1); pr.push(r() * 6.283); pk.push(vs[Math.floor(r() * vs.length)]); pe.push(r()); }
  const M = px.length, X = Float32Array.from(px), Yy = Float32Array.from(py), Z = Float32Array.from(pz), S = Float32Array.from(ps), Ro = Float32Array.from(pr), K = Uint8Array.from(pk), Se = Float32Array.from(pe), Sh = new Float32Array(M), C = new Float32Array(M), Sn = new Float32Array(M);
  for (let k = 0; k < M; k++) { Yy[k] -= 0.12; C[k] = Math.cos(Ro[k]); Sn[k] = Math.sin(Ro[k]); Sh[k] = clamp((nat.shadeY(X[k], Z[k]) - Yy[k]) / S[k], -8, 60); }
  // --- impostores por bloques
  const { tFA, tFN } = nat.leaf, uLod = { value: new THREE.Vector3(hi ? 90 : 50, hi ? 128 : 76, 1) }, B = bakeImpostors(renderer, kinds.map((k) => k.g1), tFA, tFN, hi, P.forest.grove), im = impostorMaterial(B, world.sunDir, uLod, P.forest.grove), group = new THREE.Group(); group.name = 'bosque'; scene.add(group);
  // aQ.x conserva la especie entera. El cuarto de unidad indica la primera
  // línea del bosque, que conserva su malla veinte metros más en calidad alta.
  const front = P.forest.grove && hi ? Uint8Array.from(X, (x,k) => nat.edgeRaw(x,Z[k]) < 22 ? 1 : 0) : null;
  const sun = world.render.sun;
  const meshCameras = sun.lights.slice(0, F.grove ? 2 : 1).map(l => l.shadow.camera);
  const CH = 640, blocks = new Map(); for (let k = 0; k < M; k++) { const b = Math.floor((X[k] - c[0]) / CH) * 1000 + Math.floor((Z[k] - c[1]) / CH); let l = blocks.get(b); if (!l) blocks.set(b, l = []); l.push(k); }
  const where = new Int32Array(M), wb = new Array(M), quad = new THREE.PlaneGeometry(1, 1), imps = [];
  for (const l of blocks.values()) {
    const gg = new THREE.InstancedBufferGeometry(); gg.index = quad.index; gg.setAttribute('position', quad.attributes.position); gg.setAttribute('normal', quad.attributes.normal); gg.setAttribute('uv', quad.attributes.uv); const a = new Float32Array(l.length * 4), b = new Float32Array(l.length * 4), bb = new THREE.Box3(), v = new THREE.Vector3();
    l.forEach((k, q) => { a.set([X[k], Yy[k], Z[k], S[k]], q * 4); b.set([K[k] + (front?.[k] ? .25 : 0), Ro[k], Sh[k], Se[k]], q * 4); where[k] = q; wb[k] = gg; bb.expandByPoint(v.set(X[k], Yy[k], Z[k])); bb.expandByPoint(v.set(X[k], Yy[k] + 30, Z[k])); });
    gg.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); gg.setAttribute('aQ', new THREE.InstancedBufferAttribute(b, 4)); gg.instanceCount = l.length; gg.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); gg.boundingSphere.radius += 12; gg.boundingBox = bb;
    const m = new THREE.Mesh(gg, im); m.customDepthMaterial = im.userData.depth; m.receiveShadow = false; m.castShadow = true; m.renderOrder = 3; m.userData.noOcclude = true; m.matrixAutoUpdate = false; m.onBeforeShadow = (_r, _o, _c, sc) => { gg.instanceCount = meshCameras.includes(sc) ? 0 : l.length; }; m.onAfterShadow = () => { gg.instanceCount = l.length; }; group.add(m); imps.push(m);
  }
  // --- modelos cercanos
  const mat = floraMaterial(tFA, tFN, { grove: P.forest.grove }); nat.mats.flora = mat; const CAP = [hi ? 90 : 8, hi ? 900 : 260];
  const sets = kinds.map((kd) => [kd.g0, kd.g1].map((geo, L) => { const m = new THREE.InstancedMesh(geo.clone(), mat, CAP[L]); m.geometry.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(CAP[L] * 4), 4)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.geometry.attributes.aI.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = mat.userData.depth; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.renderOrder = L + 1; m.userData.noOcclude = true; m.count = 0; m.userData.vis = 0; m.matrixAutoUpdate = false; group.add(m); return m; }));
  // prepasada de profundidad: las mismas mallas y matrices, antes que nada (renderOrder −1), sin color
  const pre = P.forest.grove && hi ? floraPrepass(mat) : null; if (pre) for (const s of sets) for (const m of s) { const q = new THREE.InstancedMesh(m.geometry, pre, 1); q.instanceMatrix = m.instanceMatrix; q.name = 'prepasada'; q.frustumCulled = false; q.renderOrder = -1; q.userData.noOcclude = true; q.count = 0; q.matrixAutoUpdate = false; m.userData.pre = q; group.add(q); }
  const CC = 48, cells = new Map(); for (let k = 0; k < M; k++) { const q = Math.floor(X[k] / CC) * 100003 + Math.floor(Z[k] / CC); let l = cells.get(q); if (!l) cells.set(q, l = { cx: (Math.floor(X[k] / CC) + 0.5) * CC, cz: (Math.floor(Z[k] / CC) + 0.5) * CC, y0: 1e9, y1: -1e9, overhang: 0, l: [] }); l.l.push(k); l.y0 = Math.min(l.y0, Yy[k]); l.y1 = Math.max(l.y1, Yy[k] + 28);
    // Las copas sobre la calzada pueden sobresalir una celda entera.
    const tree = kinds[K[k]];
    if (tree.clearStem || F.grove) {
      l.y1 = Math.max(l.y1, Yy[k] + tree.H * S[k]);
      l.overhang = Math.max(l.overhang, tree.R * S[k]);
    } }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), D0 = hi ? 26 : -2, D0b = hi ? (F.grove ? 62 : 46) : -1;
  const radius = B.dims.map(([w, , h]) => Math.hypot(w, h));
  const ancha = kinds.map((kd) => clamp(kd.R / 4, 1, 1.5));   // las copas grandes cambian más lejos y más despacio: ocupan media pantalla
  const put = (m, q, k, fade) => { const e = m.instanceMatrix.array, o = q * 16, s = S[k], co = C[k] * s, si = Sn[k] * s; e[o] = co; e[o + 1] = 0; e[o + 2] = -si; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = s; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = si; e[o + 9] = 0; e[o + 10] = co; e[o + 11] = 0; e[o + 12] = X[k]; e[o + 13] = Yy[k]; e[o + 14] = Z[k]; e[o + 15] = 1; const a = m.geometry.attributes.aI.array, p = q * 4; a[p] = 0; a[p + 1] = Sh[k]; a[p + 2] = fade; a[p + 3] = Se[k]; };
  // En Cascade las copas cubren la pista. Mantener la misma geometría de
  // sombra en los dos mapas cercanos evita que el dibujo cambie al avanzar.
  // Los impostores se reservan para el mapa lejano en ese bosque.
  const bare = (g) => { const o = new THREE.BufferGeometry(); for (const k in g.attributes) if (k !== 'aI') o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); return o; };   // (mismos vértices, sin copiarlos)
  const casters = meshCameras.map((camera, level) => {
    camera.layers.enable(SHADE + level);
    const cast = kinds.map((kd) => {
      const geo = bare(kd.gSh || (P.species[kd.name].fineShadow ? kd.g0 : kd.g1));
      const m = new THREE.InstancedMesh(geo, mat, 384);
      m.name = 'sombra árboles'; m.customDepthMaterial = mat.userData.depth;
      m.frustumCulled = false; m.castShadow = true; m.userData.noOcclude = true;
      m.layers.set(SHADE + level); m.matrixAutoUpdate = false; m.count = 0;
      geo.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(384 * 4), 4));
      group.add(m); return m;
    });
    return { level, cast, last: new THREE.Vector3(Infinity, 0, 0) };
  });
  const shadeL = kinds.map(() => []);
  const room = (m, n) => {   // sitio para n árboles de esta clase
    const old = m.instanceMatrix.count; if (n <= old) return; const cap = Math.ceil(n * 1.5), im = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16), at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), g = bare(m.geometry);
    im.setUsage(THREE.DynamicDrawUsage); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aI', at); m.geometry = g; m.instanceMatrix = im;
  };
  const shade = ({ level, cast, last }) => {
    const A = sun.lights[level].target.position;
    // El margen de hits cubre cualquier desplazamiento hasta el siguiente repaso.
    if (last.distanceToSquared(A) < 16) return;
    last.copy(A);
    for (const a of shadeL) a.length = 0;
    // En el valle se recorre hasta el plano más próximo al sol. La prueba
    // por celda descarta las laderas cuya proyección no toca este mapa.
    const R = F.grove ? meshCameras[level].far * .5 + sun.radii[level] * 1.5 + CC : sun.reach(level) + 52;
    const i0 = Math.floor((A.x - R) / CC), i1 = Math.floor((A.x + R) / CC), j0 = Math.floor((A.z - R) / CC), j1 = Math.floor((A.z + R) / CC);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = cells.get(i * 100003 + j); if (!l) continue; const cy = (l.y0 + l.y1) / 2, cr = Math.hypot(CC * 0.71, (l.y1 - l.y0) / 2) + 4 + l.overhang; if (!sun.hits(level, l.cx, cy, l.cz, cr, 4, F.grove)) continue;
      for (const k of l.l) {
        if (!S[k]) continue;
        const h = (F.grove ? B.dims[K[k]][2] : kinds[K[k]].H * .55) * S[k];
        const r = F.grove ? radius[K[k]] * S[k] + 2 : h + 2;
        if (sun.hits(level, X[k], Yy[k] + h, Z[k], r, 4, F.grove)) shadeL[K[k]].push(k);
      }
    }
    shadeL.forEach((a, q) => { const m = cast[q], n = a.length; room(m, n); m.count = n; m.visible = n > 0; if (!n) return; let o = 0; for (const k of a) put(m, o++, k, 1);
      const im = m.instanceMatrix, t = m.geometry.attributes.aI; im.clearUpdateRanges(); im.addUpdateRange(0, n * 16); im.needsUpdate = true; t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = true; });
  };
  const qBuf = sets.map((s) => s.map((_, L) => ({ k: new Int32Array(CAP[L]), f: new Float32Array(CAP[L]), d: new Float32Array(CAP[L]), n: 0 })));
  const pushQ = (b, k, fade, dist, cap) => { const n = b.n; if (n >= cap) return; b.k[n] = k; b.f[n] = fade; b.d[n] = dist; b.n = n + 1; };
  let lastKey = '';
  const update = (cam, focus, zoom) => {
    for (const map of casters) shade(map);
    const zT = Math.min(zoom, 4.0);
    uLod.value.z = 1 / zT; const R1 = (uLod.value.y + (front ? 20 : 0)) * zT, R0 = uLod.value.x * zT, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z; cam.updateMatrixWorld();
    const ce = cam.matrixWorldInverse.elements;
    const giro = 24 * clamp(zT, 1, 4);   // con teleobjetivo, un giro de nada ya mete árboles nuevos por el borde
    const key = `${Math.round(cx / 1.5)},${Math.round(cy / 1.5)},${Math.round(cz / 1.5)},${Math.round(ce[2] * giro)},${Math.round(ce[6] * giro)},${Math.round(ce[10] * giro)},${Math.round(Math.log2(zT) * 24)}`;
    if (key === lastKey) return; lastKey = key;
    fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const s of qBuf) { s[0].n = 0; s[1].n = 0; }
    const q0 = Math.ceil(Math.max(R1, 0) / CC) + 1, ic = Math.floor(cx / CC), jc = Math.floor(cz / CC);
    const mw = cam.matrixWorld.elements, far = R1 + CC, hF = far * Math.tan((cam.fov * Math.PI) / 360), wF = hF * (cam.aspect || 1.78);
    const fx = cx - mw[8] * far, fz = cz - mw[10] * far, ex = Math.abs(mw[0]) * wF + Math.abs(mw[4]) * hF, ez = Math.abs(mw[2]) * wF + Math.abs(mw[6]) * hF;
    const i0 = Math.max(ic - q0, Math.floor((Math.min(cx, fx - ex) - CC) / CC)), i1 = Math.min(ic + q0, Math.floor((Math.max(cx, fx + ex) + CC) / CC));
    const j0 = Math.max(jc - q0, Math.floor((Math.min(cz, fz - ez) - CC) / CC)), j1 = Math.min(jc + q0, Math.floor((Math.max(cz, fz + ez) + CC) / CC));
    const visit = (l) => {
      const hh = (l.y1 - l.y0) / 2; sph.center.set(l.cx, (l.y0 + l.y1) / 2, l.cz); sph.radius = Math.hypot(CC * 0.71, hh) + 4 + l.overhang; if (!fr.intersectsSphere(sph)) return;
      for (const k of l.l) {
        if (!S[k]) continue;
        // Misma distancia al centro de la copa que usa el impostor en la GPU.
        const centerY = Yy[k] + B.dims[K[k]][2] * S[k];
        const dx = X[k] - cx, dy = centerY - cy, dz = Z[k] - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d >= R1) continue;
        const tree = kinds[K[k]];
        sph.center.set(X[k], centerY, Z[k]);
        sph.radius = radius[K[k]] * S[k] + 3;
        if (!fr.intersectsSphere(sph)) continue;
        const qb = qBuf[K[k]], de = d / zT, f1 = sale((de - (front?.[k] ? 20 : 0) - uLod.value.x) / (uLod.value.y - uLod.value.x), Se[k]); if (!f1) continue;   // (cada árbol cambia a su distancia, en 20 m: ver RELEVO en flora.js)
        const g0 = ((de - (tree.clearStem ? 8 * S[k] : 0)) / ancha[K[k]] - D0) / (D0b - D0), h0 = sale(g0, Se[k]), h1 = entra(g0, Se[k]); if (h0 > 0) { if (qb[0].n < CAP[0]) { pushQ(qb[0], k, h0, d, CAP[0]); if (h1 > 0) pushQ(qb[1], k, -h1, d, CAP[1]); continue; } }
        pushQ(qb[1], k, f1, d, CAP[1]);
      }
    };
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = cells.get(i * 100003 + j); if (l && Math.hypot(l.cx - cx, l.cz - cz) < R1 + CC) visit(l); }
    for (let qi = 0; qi < sets.length; qi++) for (let L = 0; L < 2; L++) {
      const m = sets[qi][L], b = qBuf[qi][L], a = b.n; m.userData.vis = a; m.count = a; m.visible = a > 0; if (m.userData.pre) { m.userData.pre.count = a; m.userData.pre.visible = a > 0; }
      if (!a) continue;
      // Ordenar de cerca a lejos para aprovechar Early-Z en copas densas sin cambiar un solo píxel.
      const bk = b.k, bf = b.f, bd = b.d;
      for (let i = 1; i < a; i++) {
        const dk = bd[i], kk = bk[i], fk = bf[i]; let j = i - 1;
        while (j >= 0 && bd[j] > dk) { bd[j + 1] = bd[j]; bk[j + 1] = bk[j]; bf[j + 1] = bf[j]; j--; }
        bd[j + 1] = dk; bk[j + 1] = kk; bf[j + 1] = fk;
      }
      for (let i = 0; i < a; i++) put(m, i, bk[i], bf[i]);
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, a * 16); m.instanceMatrix.needsUpdate = true;
      const t = m.geometry.attributes.aI; t.clearUpdateRanges(); t.addUpdateRange(0, a * 4); t.needsUpdate = true;
    }
  };
  // las cámaras de TV tienen que ver la pista: se talan los árboles que se cruzan
  const remove = (k) => { if (!S[k]) return; S[k] = 0; const at = wb[k].attributes.aP; at.array[where[k] * 4 + 3] = 0; at.needsUpdate = true; for (const map of casters) map.last.x = Infinity; };
  // Bajo las copas altas solo el tronco puede ocultar un coche.
  const sightRadius = (kd, scale, h) => kd.clearStem && h < kd.clearStem.height * scale
    ? kd.clearStem.radius * scale : kd.R * scale;
  const clearLine = (a, b, w) => {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), seen = new Set(); let cut = 0; for (let t = 0; t <= L; t += CC * 0.45) { const x = a.x + dx * t / L, z = a.z + dz * t / L, i = Math.floor(x / CC), j = Math.floor(z / CC); for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) { const id = (i + p) * 100003 + j + q; if (seen.has(id)) continue; seen.add(id); const l = cells.get(id); if (!l) continue; for (const k of l.l) { if (!S[k]) continue; const u = clamp(((X[k] - a.x) * dx + (Z[k] - a.z) * dz) / (L * L)), ex = X[k] - a.x - dx * u, ez = Z[k] - a.z - dz * u, kd = kinds[K[k]]; if (Math.hypot(ex, ez) < sightRadius(kd, S[k], a.y + (b.y - a.y) * u - Yy[k]) * 0.9 + w && Yy[k] + kd.H * S[k] > a.y + (b.y - a.y) * u - 1.5) { remove(k); cut++; } } } } return cut;
  };
  // ¿tapa alguna copa la línea de a a b? (dron y helicóptero de la realización)
  const hides = (a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L2 = dx * dx + dz * dz, L = Math.sqrt(L2) || 1, seen = new Set();
    for (let t = 0; t <= L; t += CC * 0.4) for (const [ox, oz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { const q = Math.floor((a.x + dx * t / L + ox) / CC) * 100003 + Math.floor((a.z + dz * t / L + oz) / CC); if (seen.has(q)) continue; seen.add(q);
      for (const k of cells.get(q)?.l || []) { if (!S[k]) continue; const ex = X[k] - a.x, ez = Z[k] - a.z, u = Math.max(0, (ex * dx + ez * dz) / L2); if (u > 0.97) continue; const kd = kinds[K[k]], R = sightRadius(kd, S[k], a.y + dy * u - Yy[k]) + 0.9, px = ex - dx * u, pz = ez - dz * u; if (px * px + pz * pz > R * R) continue;
        const h = (a.y + dy * u - Yy[k]) / (kd.H * S[k]); if (h > 0.12 && h < 1 && Math.hypot(px, pz) < R * Math.min(1, 1.25 - h)) return true; } }
    return false;
  };
  const clearDisc = (x, z, rad) => { for (let i = Math.floor((x - rad) / CC); i <= Math.floor((x + rad) / CC); i++) for (let j = Math.floor((z - rad) / CC); j <= Math.floor((z + rad) / CC); j++) for (const k of cells.get(i * 100003 + j)?.l || []) if (Math.hypot(X[k] - x, Z[k] - z) < rad) remove(k); };
  const near = (x, z, rad, f) => { for (let i = Math.floor((x - rad) / CC); i <= Math.floor((x + rad) / CC); i++) for (let j = Math.floor((z - rad) / CC); j <= Math.floor((z + rad) / CC); j++) for (const k of cells.get(i * 100003 + j)?.l || []) if (S[k] && Math.hypot(X[k] - x, Z[k] - z) < rad) f(X[k], Yy[k], Z[k], S[k], kinds[K[k]]); };
  console.info('bosque', M, 'árboles', JSON.stringify(mix), 'modelos', kinds.map((k) => k.name + ' ' + k.g0.index.count / 3 + '/' + k.g1.index.count / 3).join(', '));
  return { update, hides, clearLine, clearDisc, near, group, count: M, kinds, sets, imps, uLod };
}
