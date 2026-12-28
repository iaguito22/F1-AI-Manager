// Edificios de la ciudad: huella poligonal + estilo + paleta. Cada fachada se dibuja de lejos como un plano con los módulos
// horneados (color, normal, oclusión, cristal) y de cerca con los módulos de verdad, instanciados. Las cubiertas son fijas.
import * as THREE from 'three';
import { PRECARGA } from '../render/precarga.js';
import { Geo, M, KIND } from './geo.js';
import { surfaces, cityMaterial, paletteTexture, packLod, FADE } from './surf.js';
import { MODS, STYLES } from './modules.js';
import { REFL } from './water.js';

const R = 256;                                          // píxeles por módulo horneado
export const hu = (a, b, c) => { let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
const styleOf = Object.values(STYLES);
export const moduleAt = (st, b, f, nF, sd) => styleOf[st].rule[f === 0 ? hu(b, 0, sd) & 3 : f === nF - 1 ? 12 + (hu(b, 5, sd) & 3) : 4 + (hu(b, 1, sd) & 3) * 2 + (hu(b, f, sd) & 1)];

// ---------------------------------------------------------------- horneado de los módulos
let baked = null;
export function bakeModules(renderer) {
  if (baked) return baked;
  const N = MODS.length, geos = [];
  const D = [0, 1, 2].map(() => new Uint8Array(R * R * 4 * N));
  const cam = new THREE.OrthographicCamera(-0.5, 0.5, 1, 0, 0.1, 20); cam.position.set(0, 0, 8); cam.updateMatrixWorld();
  const mat = new THREE.ShaderMaterial({
    uniforms: { pass: { value: 0 } }, glslVersion: THREE.GLSL3,
    vertexShader: 'in vec4 aCol, aMat; out vec3 N; out vec4 C; flat out vec4 T; out float Z; void main(){ N = normal; C = aCol; T = aMat; Z = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp float; in vec3 N; in vec4 C; flat in vec4 T; in float Z; out vec4 o; uniform int pass;
      void main(){ int s = int(T.y) & 7, k = int(T.y) >> 3; vec3 n = normalize(N);
        if (pass == 0) o = vec4(C.rgb, k == 1 ? 1.0 : 0.0);
        else if (pass == 1) o = vec4(n.xy * 0.5 + 0.5, T.z / 255.0, 1.0);
        else if (pass == 2) o = vec4(s == 1 ? 1.0 : 0.0, s == 2 ? 1.0 : 0.0, s == 3 ? 1.0 : 0.0, T.w / 255.0);
        else o = vec4(Z, 0.0, 0.0, 1.0); }`,
  });
  const rt = new THREE.WebGLRenderTarget(R, R, { samples: 4 }), rh = new THREE.WebGLRenderTarget(R, R, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.frustumCulled = false; scene.add(mesh);
  const keep = { t: renderer.getRenderTarget(), c: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), tm: renderer.toneMapping, cs: renderer.outputColorSpace, ac: renderer.autoClear, sh: renderer.shadowMap.enabled };
  renderer.setClearColor(0, 0); renderer.autoClear = true; renderer.shadowMap.enabled = false;
  const H = new Float32Array(R * R * 4), buf = new Uint8Array(R * R * 4);
  MODS.forEach((md, m) => {
    const g = md.build(), geo = g.build();
    // el módulo se guarda normalizado (x en ±0,5 vanos, y en 0..1 plantas); la instancia lo estira a su vano
    const p = geo.attributes.position, n = geo.attributes.normal;
    mesh.geometry = geo; cam.left = -md.w / 2; cam.right = md.w / 2; cam.top = md.h; cam.updateProjectionMatrix();
    for (let q = 0; q < 3; q++) { mat.uniforms.pass.value = q; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, R, R, buf); D[q].set(buf, m * R * R * 4); }
    mat.uniforms.pass.value = 3; renderer.setRenderTarget(rh); renderer.render(scene, cam); renderer.readRenderTargetPixels(rh, 0, 0, R, R, H);
    ambient(H, D[1], m, md);
    for (let k = 0; k < p.count; k++) {
      p.setXY(k, p.getX(k) / md.w, p.getY(k) / md.h);
      const a = n.getX(k) * md.w, b = n.getY(k) * md.h, c = n.getZ(k), l = Math.hypot(a, b, c) || 1; n.setXYZ(k, a / l, b / l, c / l);
    }
    p.needsUpdate = n.needsUpdate = true; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3); geos.push(geo);
  });
  renderer.setRenderTarget(keep.t); renderer.setClearColor(keep.c, keep.a); renderer.autoClear = keep.ac; renderer.shadowMap.enabled = keep.sh; rt.dispose(); rh.dispose(); mat.dispose();
  const tex = D.map((d) => { const t = new THREE.DataArrayTexture(d, R, R, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; });
  const rule = new Uint8Array(16 * 32); styleOf.forEach((s, k) => rule.set(s.rule, k * 16));
  const rt2 = new THREE.DataTexture(rule, 16, 32, THREE.RedIntegerFormat, THREE.UnsignedByteType); rt2.internalFormat = 'R8UI'; rt2.magFilter = rt2.minFilter = THREE.NearestFilter; rt2.unpackAlignment = 1; rt2.needsUpdate = true;
  const u = surfaces().u; u.uM0.value = tex[0]; u.uM1.value = tex[1]; u.uM2.value = tex[2]; u.uRule.value = rt2;
  baked = { geos }; return baked;
}
// oclusión ambiental desde el mapa de alturas (12 direcciones x 5 pasos, a un cuarto de resolución)
function ambient(H, out, m, md) {
  const q = 4, n = R / q, z = new Float32Array(n * n), ao = new Float32Array(n * n), px = md.w / n, py = md.h / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) z[j * n + i] = H[((j * q + 2) * R + i * q + 2) * 4];
  const dirs = Array.from({ length: 12 }, (_, k) => [Math.cos(k * 0.5236 + 0.2), Math.sin(k * 0.5236 + 0.2)]), step = [0.08, 0.2, 0.4, 0.75, 1.2];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let s = 0; const z0 = z[j * n + i];
    for (const [dx, dy] of dirs) { let t = 0; for (const r of step) { const a = Math.round(i + dx * r / px), b = Math.round(j + dy * r / py), h = z[Math.max(0, Math.min(n - 1, b)) * n + ((a % n) + n) % n] - z0; if (h > 0.01) t = Math.max(t, h / Math.hypot(h, r)); } s += t; }
    ao[j * n + i] = Math.max(0.12, 1 - 1.05 * s / dirs.length);
  }
  const o = m * R * R * 4;
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
    const u = Math.max(0, Math.min(n - 1.001, x / q - 0.5)), w = Math.max(0, Math.min(n - 1.001, y / q - 0.5)), a = Math.floor(u), b = Math.floor(w), fu = u - a, fw = w - b, k = b * n + a;
    out[o + (y * R + x) * 4 + 3] = 255 * ((ao[k] * (1 - fu) + ao[k + 1] * fu) * (1 - fw) + (ao[k + n] * (1 - fu) + ao[k + n + 1] * fu) * fw);
  }
}

const CASC = 6;                                        // capas 6, 7 y 8: lo que solo ve la cámara de sombra de cada cascada
// ---------------------------------------------------------------- conjunto de instancias que se rellena según la cámara
// Trozos (edificios, tramos de calle) con esfera y alcance; cada tipo de pieza es una sola malla instanciada.
export class DynSet {
  constructor(scene, types, { near = 110, layer = 0, far = true } = {}) {   // far: también da sombra en la cascada lejana
    this.scene = scene; this.types = types; this.near = near; this.chunks = []; this.on = new Set(); this.layer = layer; this.far = far; this.sc = [null, null]; this.sk = ''; this.sv = -1;
    PRECARGA.push(() => this.muestras()); this.mesh = types.map(() => null); this.dirty = false; this.onChange = null; this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sp = new THREE.Sphere();
  }
  // una pieza de cada material (y de su sombra) para la precarga: las mallas de verdad se crean al acercarse
  muestras() {
    const vistos = new Set(), out = []; for (const ty of this.types) {
      const k = ty.mat.uuid + (ty.depth?.uuid || '') + (ty.shadow === false); if (vistos.has(k)) continue; vistos.add(k); const g = new THREE.BufferGeometry(); for (const k in ty.geo.attributes) g.setAttribute(k, ty.geo.attributes[k]); g.setIndex(ty.geo.index); g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
      const m = new THREE.InstancedMesh(g, ty.mat, 1); m.receiveShadow = true; out.push(m);
      if (ty.shadow !== false) { const w = new THREE.InstancedMesh(g, ty.mat, 1); w.castShadow = true; w.layers.set(2); if (ty.depth) w.customDepthMaterial = ty.depth; out.push(w); }
    } for (const m of out) { m.setMatrixAt(0, new THREE.Matrix4()); m.frustumCulled = false; } return out;
  }
  // items: Map tipo -> Float32Array de 20 números por pieza (matriz + aInst), o función que lo devuelve (perezosa)
  add(x, y, z, r, items, near = this.near) { const c = { x, y, z, r, items, near, id: this.chunks.length, off: 0, dentro: false }; this.chunks.push(c); return c; }
  // las cascadas de sombra (js/render/light.js), ya colocadas para este fotograma
  focus(sun) { if (!this.sun) { this.sun = sun; sun.lights.forEach((l, i) => l.shadow.camera.layers.enable(CASC + i)); } }
  update(camera, k = 1) {
    this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm);
    const zoom = Math.max(0.25, Math.min(1, Math.tan(camera.fov * Math.PI / 360) / 0.577)), cx = camera.position.x, cy = camera.position.y, cz = camera.position.z; let ch = false;
    for (const c of this.chunks) {
      const dx = c.x - cx, dy = c.y - cy, dz = c.z - cz, d0 = Math.sqrt(dx * dx + dy * dy + dz * dz) - c.r, d = Math.max(0, d0) * zoom / k, was = c.dentro;
      let want = false;
      if (d < c.near * (was ? 1.12 : 1)) { this.sp.center.set(c.x, c.y, c.z); this.sp.radius = c.r + (was ? 14 : 6); want = d0 < 14 || this.fr.intersectsSphere(this.sp); }
      if (want !== was) { c.dentro = want; if (want) this.on.add(c); else this.on.delete(c); ch = true; }
    }
    if (ch) this.fill(); if (this.sun) this.shadows(cx, cy, cz, zoom / k); return ch;
  }
  // Quién da sombra no depende de hacia dónde mira la cámara: lo que tapa el sol en cada cascada, esté o no a la vista. El alcance es
  // mayor que el de la pieza y, en las cercanas, llega hasta donde acaba la cascada media (~200 m): así ninguna sombra sale de golpe.
  shadows(cx, cy, cz, z) {
    const S = this.sun, A = S.lights[0].target.position, B = S.lights[1].target.position, M = 20, zk = Math.round(Math.log2(z) * 6);
    const at = `${Math.round(A.x / 12)},${Math.round(A.z / 12)},${Math.round(B.x / 12)},${Math.round(B.z / 12)},${zk}`;
    const pick = (i, o) => { const l = []; for (const c of this.chunks) if (S.hits(i, c.x, c.y, c.z, c.r, i > 1 ? 0 : M) && (Math.hypot(c.x - cx, c.y - cy, c.z - cz) - c.r) * z < c.near * (i > 1 ? 1.3 : 2) && !(o && o.has(c))) l.push(c); return l; };
    if (at !== this.sk) {
      this.sk = at; const a = pick(0), b = pick(1, new Set(a)), id = a.map((c) => c.id) + '|' + b.map((c) => c.id);
      if (id !== this.si) { this.si = id; this.cast(0, a, b); }
    }
    if (this.far && this.sv !== S.version) { this.sv = S.version; this.cast(1, pick(2), []); }   // (la lejana, solo cuando se repinta)
  }
  // j: 0 cascadas fina y media (la fina dibuja solo las primeras), 1 la lejana
  cast(j, Z, A) {
    const n0 = new Uint32Array(this.types.length), n = new Uint32Array(this.types.length), G = this.sc[j] ||= this.types.map(() => null);
    for (const [l, first] of [[Z, 1], [A, 0]]) for (const c of l) { if (typeof c.items === 'function') c.items = c.items(); for (const [t, a] of c.items) { n[t] += a.length / 20; if (first) n0[t] += a.length / 20; } }
    this.types.forEach((ty, t) => {
      if (ty.shadow === false) return; let w = G[t]; if (!n[t]) { if (w) for (const m of w.m) m.visible = false; return; }
      if (!w || w.cap < n[t]) {
        const cap = Math.max(32, Math.ceil(n[t] * 1.5)); if (w) { this.scene.remove(...w.m); w.g.dispose(); for (const m of w.m) m.dispose(); }
        const g = new THREE.BufferGeometry(); for (const k in ty.geo.attributes) g.setAttribute(k, ty.geo.attributes[k]); g.setIndex(ty.geo.index); const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aInst', at);
        w = G[t] = { cap, g, at, m: (j ? [2] : [0, 1]).map((i) => { const m = new THREE.InstancedMesh(g, ty.mat, i === 1 ? 0 : cap); m.castShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; m.raycast = () => {}; m.layers.set(CASC + i); m.userData = { noOcclude: true, dynamic: true, city: true }; if (ty.depth) m.customDepthMaterial = ty.depth; this.scene.add(m); return m; }) };
        w.m[0].instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (w.m[1]) w.m[1].instanceMatrix = w.m[0].instanceMatrix;
      }
      const M = w.m[0].instanceMatrix, ma = M.array, a4 = w.at.array; let o = 0;
      for (const l of [Z, A]) for (const c of l) { const a = c.items.get(t); if (!a) continue; for (let k = 0, len = a.length; k < len; k += 20, o++) { const o16 = o * 16, o4 = o * 4; ma[o16] = a[k]; ma[o16 + 1] = a[k + 1]; ma[o16 + 2] = a[k + 2]; ma[o16 + 3] = a[k + 3]; ma[o16 + 4] = a[k + 4]; ma[o16 + 5] = a[k + 5]; ma[o16 + 6] = a[k + 6]; ma[o16 + 7] = a[k + 7]; ma[o16 + 8] = a[k + 8]; ma[o16 + 9] = a[k + 9]; ma[o16 + 10] = a[k + 10]; ma[o16 + 11] = a[k + 11]; ma[o16 + 12] = a[k + 12]; ma[o16 + 13] = a[k + 13]; ma[o16 + 14] = a[k + 14]; ma[o16 + 15] = a[k + 15]; a4[o4] = a[k + 16]; a4[o4 + 1] = a[k + 17]; a4[o4 + 2] = a[k + 18]; a4[o4 + 3] = a[k + 19]; } }
      w.m.forEach((m, i) => { m.count = i || j ? o : n0[t]; m.visible = m.count > 0; }); M.clearUpdateRanges(); M.addUpdateRange(0, o * 16); M.needsUpdate = true; w.at.clearUpdateRanges(); w.at.addUpdateRange(0, o * 4); w.at.needsUpdate = true;
    });
  }
  fill() {
    const n = this.types.map(() => 0), L = [...this.on];
    for (const c of L) { if (typeof c.items === 'function') c.items = c.items(); for (const [t, a] of c.items) n[t] += a.length / 20; }
    this.types.forEach((ty, t) => {
      let m = this.mesh[t]; if (!n[t]) { if (m) { m.visible = false; } return; }
      if (!m || m.userData.cap < n[t]) {
        const cap = Math.max(96, Math.ceil(n[t] * 1.6) + 32); if (m) { this.scene.remove(m); m.geometry.dispose(); m.dispose(); }
        const g = new THREE.BufferGeometry(); for (const k in ty.geo.attributes) g.setAttribute(k, ty.geo.attributes[k]); g.setIndex(ty.geo.index);
        g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); g.attributes.aInst.setUsage(THREE.DynamicDrawUsage);
        m = this.mesh[t] = new THREE.InstancedMesh(g, ty.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.userData = { cap, noOcclude: true, city: true, dynamic: true }; m.frustumCulled = false; m.matrixAutoUpdate = false; m.raycast = () => {};
        m.receiveShadow = true; if (this.layer) m.layers.enable(this.layer); this.scene.add(m);
      }
      let o = 0; const A = m.instanceMatrix.array, B = m.geometry.attributes.aInst.array;
      for (const c of L) { const a = c.items.get(t); if (!a) continue; for (let k = 0; k < a.length; k += 20) { for (let j = 0; j < 16; j++) A[o * 16 + j] = a[k + j]; B[o * 4] = a[k + 16]; B[o * 4 + 1] = a[k + 17]; B[o * 4 + 2] = a[k + 18]; B[o * 4 + 3] = a[k + 19]; o++; } }
      m.count = o; m.visible = true; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, o * 16); m.instanceMatrix.needsUpdate = true;
      const at = m.geometry.attributes.aInst; at.clearUpdateRanges(); at.addUpdateRange(0, o * 4); at.needsUpdate = true;
    });
    this.onChange?.();
  }
}
// matriz de una pieza: posición, giro en Y y escala
export const pushInst = (map, t, x, y, z, yaw, sx, sy, sz, a = 0, b = 0, c = 0, d = 0) => { const cs = Math.cos(yaw), sn = Math.sin(yaw); let l = map.get(t); if (!l) map.set(t, l = []); l.push(cs * sx, 0, -sn * sx, 0, 0, sy, 0, 0, sn * sz, 0, cs * sz, 0, x, y, z, 1, a, b, c, d); };
export const packItems = (map) => { const o = new Map(); for (const [t, l] of map) o.set(t, new Float32Array(l)); return o; };

// ---------------------------------------------------------------- ciudad
const FLAGS = 128;
export class City {
  constructor(scene, renderer, { near = 95, cell = 620, night = 0 } = {}) {
    this.scene = scene; this.cell = cell; this.n = 0; this.flats = new Map(); this.roofs = new Map(); this.finos = new Map(); this.det = []; this.night = night; this.tris = 0;
    const b = bakeModules(renderer); this.modMat = cityMaterial('inst', { module: true });
    this.dyn = new DynSet(scene, b.geos.map((geo) => ({ geo, mat: this.modMat })), { near, far: false });
    this.flag = new THREE.DataTexture(new Uint8Array(FLAGS * FLAGS * 2), FLAGS, FLAGS, THREE.RGFormat, THREE.UnsignedByteType); this.flag.magFilter = this.flag.minFilter = THREE.NearestFilter; this.flag.unpackAlignment = 1; this.flag.needsUpdate = true;
    surfaces().u.uFlag.value = this.flag; paletteTexture();
    this.nextId = 1; this.puestos = new Set();
  }
  chunk(map, x, z, mk, cell = this.cell) { const k = Math.floor(x / cell) * 10007 + Math.floor(z / cell); let c = map.get(k); if (!c) map.set(k, c = mk()); return c; }
  // Edificio. poly: [[x, z]…] en sentido que deja el interior a la izquierda visto desde arriba con z hacia abajo (se corrige solo).
  // edges[k]: 1 fachada, 0 medianera vista, −1 no se dibuja. near: distancia a la que puede salir en detalle (0: nunca)
  add({ poly, y, floors, style = 'viejo', pal = 0, seed = 1, edges = null, roof = 'flat', near = 1, lit = 0.3, ground = true, side = 'ciega', roofPal = null, detail = true }) {
    const S = STYLES[style], B = STYLES[side], n = poly.length; let ar = 0;
    for (let k = 0; k < n; k++) { const a = poly[k], b = poly[(k + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; }
    if (ar > 0) { poly = poly.slice().reverse(); if (edges) edges = edges.slice().reverse().map((_, k, l) => l[(k + 1) % n]); }   // caras hacia fuera
    let cx = 0, cz = 0; for (const [a, b] of poly) { cx += a / n; cz += b / n; }
    let rad = 0; for (const [a, b] of poly) rad = Math.max(rad, Math.hypot(a - cx, b - cz));
    const hG = ground ? S.g : S.fl, H = hG + (floors - 1) * S.fl, sd = seed & 0x3fffff, bid = near && this.nextId < FLAGS * FLAGS ? this.nextId++ : 0;
    const F = this.chunk(this.flats, cx, cz, () => ({ p: [], n: [], u: [], f: [], a: [], i: [], v: 0 })), faces = [];
    for (let k = 0; k < n; k++) {
      const e = edges ? edges[k] : 1; if (e < 0) continue;
      const [ax, az] = poly[k], [bx, bz] = poly[(k + 1) % n], L = Math.hypot(bx - ax, bz - az); if (L < 0.4) continue;
      const nx = -(bz - az) / L, nz = (bx - ax) / L, St = e ? S : B, nb = Math.max(1, Math.round(L / St.bay)), s2 = sd + k * 101;
      for (const [y0, y1, v0, v1] of [[y, y + hG, 0, 1], [y + hG, y + H, 1, floors]]) {
        if (v1 <= v0) continue; const b = F.v;
        for (const [x, yy, z, u, v] of [[ax, y0, az, 0, v0], [bx, y0, bz, nb, v0], [bx, y1, bz, nb, v1], [ax, y1, az, 0, v1]]) { F.p.push(x, yy, z); F.n.push(nx * 127, 0, nz * 127, 0); F.u.push(u, v); F.f.push(nb, floors, St.id, 0); F.a.push(pal, s2, bid, lit); F.v++; }
        F.i.push(b, b + 1, b + 2, b, b + 2, b + 3); this.tris += 2;
      }
      faces.push({ ax, az, bx, bz, nx, nz, L, nb, st: St.id, s2, yaw: Math.atan2(nx, nz) });
    }
    if (bid) {
      const alc = Math.min(255, Math.round(this.dyn.near * near));
      const c = this.dyn.add(cx, y + H / 2, cz, Math.hypot(rad, H / 2), () => {
        const map = new Map();
        for (const f of faces) for (let b = 0; b < f.nb; b++) { const t = (b + 0.5) / f.nb, x = f.ax + (f.bx - f.ax) * t, z = f.az + (f.bz - f.az) * t; for (let l = 0; l < floors; l++) { const m = moduleAt(f.st, b, l, floors, f.s2); pushInst(map, m, x, l ? y + hG + (l - 1) * S.fl : y, z, f.yaw, f.L / f.nb, l ? S.fl : hG, 1, pal, f.s2, packLod(alc, m), (l * 128 + b) + Math.min(0.99, lit)); } }
        return packItems(map);
      }, alc);
      c.bid = bid;
    }
    this.roof({ poly, y: y + H, base: y, style: S, pal, seed: sd, kind: roof, edges, cx, cz, rad, lit, detail }); this.n++;
    return { h: H, cx, cz, faces, floors, hG, fl: S.fl, y };
  }
  // cubierta: azotea con pretil e instalaciones, o tejado a cuatro aguas con alero y chimeneas; cornisa del estilo
  roof({ poly, y, base, style, pal, seed, kind, cx, cz, lit, edges, detail }) {
    const nG = () => { const g = new Geo(); g.pal(0); return g; }, G = this.chunk(this.roofs, cx, cz, nG, this.cell / 2), D = this.chunk(this.finos, cx, cz, nG, 155), n = poly.length, r = (k) => (hu(k, 77, seed) % 1000) / 1000; G.pal(pal, seed, 0, lit); D.pal(pal, seed, 0, lit);
    const off = (d) => poly.map((_, k) => { const a = poly[(k + n - 1) % n], b = poly[k], c = poly[(k + 1) % n], e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1, n1 = [-e1[1] / l1, e1[0] / l1], n2 = [-e2[1] / l2, e2[0] / l2], s = Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return [b[0] + (n1[0] + n2[0]) / s * d, b[1] + (n1[1] + n2[1]) / s * d]; });
    const band = (A, ya, B, yb, m) => { G.use(m); for (let k = 0; k < n; k++) { const a = A[k], b = A[(k + 1) % n], c = B[(k + 1) % n], d = B[k]; G.quad([a[0], ya, a[1]], [b[0], ya, b[1]], [c[0], yb, c[1]], [d[0], yb, d[1]]); } };
    const cap = (A, yy, m) => { G.use(m).poly(A.map(([x, z]) => [x, yy, z]), [0, 1, 0]); };
    const trim = M('#ffffff', { s: 'trim', l: 'smooth', r: 0.8 }), wall = M('#ffffff', { s: 'wall', l: 'plaster', r: 0.9 });
    const o0 = off(0), c0 = style.cornice ? off(0.38) : off(0.06); let y1 = y;
    if (style.cornice) { band(o0, y - 0.42, off(0.12), y - 0.36, trim); band(off(0.12), y - 0.36, off(0.14), y - 0.18, trim); band(off(0.14), y - 0.18, c0, y - 0.02, trim); band(c0, y - 0.02, c0, y + 0.14, trim); y1 = y + 0.14; }
    if (style.cornice === 2) { const g2 = off(0.16); band(c0, y1, off(0.15), y1, trim); band(g2, y1, g2, y1 + 0.2, trim); }
    if (kind === 'hip' && n === 4) {                    // tejado de teja a cuatro aguas (cumbrera por el lado largo)
      const e = off(0.5), w = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]), d = Math.hypot(e[2][0] - e[1][0], e[2][1] - e[1][1]), sh = Math.min(w, d) / 2, yr = y1 + sh * 0.52, tile = M(['#c07c5a', '#b57052', '#c68c6c', '#ab6d50', '#c9835e'][Math.abs(Math.round(e[0][0] * 7 + e[0][1] * 3)) % 5], { l: 'tile', r: 0.85 });
      band(c0, y1, e, y1 + 0.02, M('#8a7a68', { r: 0.9 })); band(e, y1 + 0.02, e, y1 + 0.14, tile); const ey = y1 + 0.14;
      const L = w >= d, P = (k) => e[k % 4], mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], t = sh / Math.max(w, d), s = L ? 0 : 1;
      const m0 = mid(P(s), P(s + 3), 0.5), m1 = mid(P(s + 1), P(s + 2), 0.5), r0 = mid(m0, m1, t), r1 = mid(m0, m1, 1 - t), V = (p, yy) => [p[0], yy, p[1]];
      G.use(tile); G.quad(V(P(s), ey), V(P(s + 1), ey), V(r1, yr), V(r0, yr)); G.quad(V(P(s + 2), ey), V(P(s + 3), ey), V(r0, yr), V(r1, yr)); G.poly([V(P(s + 1), ey), V(P(s + 2), ey), V(r1, yr)]); G.poly([V(P(s + 3), ey), V(P(s), ey), V(r0, yr)]);
      G.use(M('#b5673f', { r: 0.9 })).bar(V(r0, yr + 0.03), V(r1, yr + 0.03), 0.13, 4);
      if (!detail) return;
      const ch = 1 + (hu(1, 3, seed) & 1); for (let k = 0; k < ch; k++) { const q = mid(r0, r1, 0.2 + 0.6 * r(k)), px = q[0] + (r(k + 5) - 0.5) * sh * 0.8, pz = q[1] + (r(k + 9) - 0.5) * sh * 0.8, hh = yr + 0.9; G.use(wall).cbox(px, ey, pz, 0.7, hh - ey, 0.5, 'FBLR'); G.use(trim).cbox(px, hh, pz, 0.86, 0.14, 0.66); D.use(M('#a5583a', { r: 0.9 })); for (const s2 of [-0.18, 0.18]) D.cyl(px + s2, hh + 0.14, pz, 0.1, hh + 0.5, 0.08, 6); }
      return;
    }
    const ph = 0.55 + r(3) * 0.6, i0 = off(style.cornice ? -0.05 : 0), i1 = off(style.cornice ? -0.3 : -0.25), rm = [M('#b9b2a6', { l: 'gravel', r: 0.95 }), M('#a8623f', { l: 'pavers', r: 0.9 }), M('#c8c6c0', { l: 'smooth', r: 0.9 }), M('#77736c', { l: 'gravel', r: 0.95 })][hu(4, 4, seed) & 3];
    if (style.cornice) band(c0, y1, i0, y1, trim); band(i0, y1, i0, y1 + ph, wall); band(i0, y1 + ph, i1, y1 + ph, trim); band(i1, y1 + ph, i1, y1, wall); cap(i1, y1 + 0.02, rm);
    // instalaciones: castillete de escalera, máquinas, depósitos, antenas, placas y terrazas con sombrilla
    const ax = [poly[1][0] - poly[0][0], poly[1][1] - poly[0][1]], la = Math.hypot(...ax), yaw = Math.atan2(-ax[1], ax[0]); let mn = 1e9; for (let k = 0; k < n; k++) { const a = poly[k], b = poly[(k + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); mn = Math.min(mn, Math.abs((cx - a[0]) * (b[1] - a[1]) - (cz - a[1]) * (b[0] - a[0])) / (l || 1)); }
    if (mn < 3 || !detail) return; const q = mn - 1.6, wide = Math.min(la / 2 - 1.6, q * 2.2), yy = y1 + 0.02; G.at(cx, yy, cz, yaw); D.at(cx, yy, cz, yaw);
    G.use(wall).cbox((r(11) - 0.5) * wide, 0, -q * 0.35, 3.2, 2.5, 2.6, 'FBLRU'); const sx = (r(11) - 0.5) * wide; D.use(M('#5c4a3c', { r: 0.7 })).box(sx - 0.45, 0, -q * 0.35 + 1.3, sx + 0.45, 2.05, -q * 0.35 + 1.33, 'F'); G.use(trim).cbox(sx, 2.5, -q * 0.35, 3.5, 0.14, 2.9);
    const nA = 1 + Math.floor(r(12) * 4); for (let k = 0; k < nA; k++) { const x = (r(20 + k) - 0.5) * 2 * wide, z = (r(30 + k) - 0.3) * q; if (Math.abs(x - sx) < 2.4 && z < 0.6) continue; G.use(M('#c4c7c7', { r: 0.5, m: 0.4 })).cbox(x, 0.25, z, 1.5, 1.0, 0.9); D.use(M('#2b2d2e', { r: 0.7 })).cyl(x, 1.25, z, 0.33, 1.3, 0.33, 10); D.use(M('#6d7072')).cbox(x, 0, z, 1.3, 0.25, 0.7, 'FBLR'); }
    if (r(13) < 0.35) { const x = -sx * 0.8, z = q * 0.4; G.use(M('#d6d2c8', { r: 0.8 })).cyl(x, 0.6, z, 0.95, 2.4, 0.95, 9); D.use(M('#55585a')).cbox(x, 0, z, 1.3, 0.6, 1.3, 'FBLR'); }
    if (r(14) < 0.3) for (let k = 0; k < 3; k++) { const x = -wide * 0.5 + k * 2.2, z = q * 0.55; G.use(M('#1a2740', { r: 0.12, m: 0.5 })).quad([x - 0.95, 0.25, z + 0.6], [x + 0.95, 0.25, z + 0.6], [x + 0.95, 1.05, z - 0.6], [x - 0.95, 1.05, z - 0.6]); G.use(M('#9a9da0')).box(x - 0.95, 0, z - 0.62, x + 0.95, 1.03, z - 0.6, 'FB'); }
    if (r(15) < 0.5) { const x = sx + 0.8, z = -q * 0.35; D.use(M('#8d9092', { r: 0.4, m: 0.6 })).bar([x, 2.5, z], [x, 5.4 + r(16) * 2, z], 0.03); for (let k = 0; k < 5; k++) D.bar([x - 0.5 + k * 0.05, 4.2 + k * 0.22, z], [x + 0.5 - k * 0.05, 4.2 + k * 0.22, z], 0.014); }
    if (r(17) < 0.22) for (let k = 0; k < 2; k++) { const x = wide * (0.35 - k * 0.7), z = q * 0.5; G.use(M('#ece4d2', { r: 0.9 })).cyl(x, 2.0, z, 1.35, 2.55, 0.04, 8, false); D.use(M('#7b5b3c')).bar([x, 0, z], [x, 2.55, z], 0.03); D.cbox(x, 0.7, z, 0.9, 0.05, 0.9); }
    G.reset(); D.reset();
  }
  // orilla(x, z): si lo que hay ahí se ve reflejado en el agua
  finish(orilla = () => true) {
    const fm = cityMaterial('flat'), rm = cityMaterial('static'); this.fm = fm; this.rm = rm;
    for (const F of this.flats.values()) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(F.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(F.n), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(F.u), 2));
      g.setAttribute('aFac', new THREE.BufferAttribute(new Uint8Array(F.f), 4)); g.setAttribute('aInst', new THREE.BufferAttribute(new Float32Array(F.a), 4)); g.setIndex(F.v > 65535 ? new THREE.BufferAttribute(new Uint32Array(F.i), 1) : new THREE.BufferAttribute(new Uint16Array(F.i), 1));
      const m = new THREE.Mesh(g, fm); m.userData.dynamic = true; m.castShadow = m.receiveShadow = true; m.userData.noOcclude = true; m.matrixAutoUpdate = false; m.raycast = () => {}; m.layers.enable(REFL); this.scene.add(m);
    }
    const dm = cityMaterial('static', { det: true }), mk = (G, mt = rm) => { const m = new THREE.Mesh(G.build(), mt); m.userData.dynamic = m.userData.noOcclude = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.raycast = () => {}; this.scene.add(m); this.tris += G.tri; return m; };
    // la sombra de los tejados, solo en las dos cascadas cercanas (los muros ya la dan entera de lejos)
    for (const G of this.roofs.values()) if (G.v) { const m = mk(G), w = new THREE.Mesh(m.geometry, rm); m.geometry.computeBoundingSphere(); const bs = m.geometry.boundingSphere.center; if (orilla(bs.x, bs.z)) m.layers.enable(REFL); w.castShadow = true; w.layers.set(CASC); w.layers.enable(CASC + 1); w.userData.dynamic = w.userData.noOcclude = true; w.matrixAutoUpdate = false; w.raycast = () => {}; this.scene.add(w); }
    for (const G of this.finos.values()) if (G.v) { const m = mk(G, dm); m.geometry.computeBoundingSphere(); this.det.push(m); } this.finos.clear();
    this.flats.clear(); this.roofs.clear(); return this;
  }
  update(camera, k = 1) {
    const z = Math.max(0.25, Math.min(1, Math.tan(camera.fov * Math.PI / 360) / 0.577)), u = surfaces().u, p = camera.position, d = this.flag.image.data; let ch = false;
    camera.updateMatrixWorld(); u.uEye.value.set(p.x, p.y, p.z, z); u.uEyeK.value = k;   // (sin esto, en un corte se elegía el detalle con el encuadre anterior)
    this.dyn.update(camera, k);
    // estado de cada fachada plana: 0 entera · 100 repartiéndose los píxeles con sus módulos · 255 toda en detalle
    for (const b of this.puestos) if (!this.dyn.on.has(b)) { d[b.bid * 2] = 0; this.puestos.delete(b); ch = true; }
    for (const c of this.dyn.on) { const e = (Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) + c.r) * z / k < c.near * FADE.fachada ? 255 : 100, q = c.bid * 2; if (d[q] !== e) { d[q] = e; d[q + 1] = c.near; this.puestos.add(c); ch = true; } }
    if (ch) this.flag.needsUpdate = true;
    for (const m of this.det) { const b = m.geometry.boundingSphere; m.visible = (b.center.distanceTo(p) - b.radius) * z / k < FADE.tejado[1]; }
  }
}

// reparte piezas sueltas en trozos de `cell` metros dentro de un DynSet
export class Scatter {
  constructor(dyn, id, { cell = 48, near = 140, desde = 0 } = {}) { this.dyn = dyn; this.id = id; this.cell = cell; this.near = near; this.lod = packLod(near, desde);   // desde: hasta dónde llega el modelo de cerca al que releva
    this.m = new Map(); this.n = 0; }
  add(name, x, y, z, yaw = 0, s = 1, pal = 0, seed = 0, lit = 0, sy = s) {
    const k = Math.floor(x / this.cell) * 10007 + Math.floor(z / this.cell); let c = this.m.get(k); if (!c) this.m.set(k, c = { map: new Map(), a: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] });
    const t = typeof name === 'number' ? name : this.id[name]; if (t == null) throw new Error('pieza ' + name); pushInst(c.map, t, x, y, z, yaw, s, sy, s, pal, seed, this.lod, lit); const a = c.a; a[0] = Math.min(a[0], x); a[1] = Math.min(a[1], y); a[2] = Math.min(a[2], z); a[3] = Math.max(a[3], x); a[4] = Math.max(a[4], y); a[5] = Math.max(a[5], z); this.n++;
  }
  finish(pad = 6) { for (const { map, a } of this.m.values()) this.dyn.add((a[0] + a[3]) / 2, (a[1] + a[4]) / 2 + 2, (a[2] + a[5]) / 2, Math.hypot(a[3] - a[0], a[4] - a[1], a[5] - a[2]) / 2 + pad, packItems(map), this.near); this.m.clear(); }
}
// piezas en movimiento por recorridos (tráfico, barcos, pájaros): una malla instanciada por tipo
export class Movers {
  constructor(scene, cat, layer = REFL) { this.scene = scene; this.cat = cat; this.L = layer; this.g = new Map(); this.t = 0; }
  path(pts, closed = false) { const P = closed ? pts.concat([pts[0]]) : pts, S = [0]; for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][2] - P[k - 1][2])); return { P, S, L: S[S.length - 1], closed }; }
  add(name, path, v, off = 0, pal = 0, { side = 0, bob = 0, s = 1, bank = 0, flap = 0, flip = false } = {}) { let l = this.g.get(name); if (!l) this.g.set(name, l = []); l.push({ path, v, off, pal, side, bob, s, bank, flap, F: flip ? -1 : 1, seg: 0, seed: l.length * 7.3 }); }
  finish() { for (const [n, l] of this.g) { const ty = this.cat.types[this.cat.id[n]], g = new THREE.BufferGeometry(); for (const k in ty.geo.attributes) g.setAttribute(k, ty.geo.attributes[k]); g.setIndex(ty.geo.index); const A = new Float32Array(l.length * 4); l.forEach((o, k) => { A[k * 4] = o.pal; A[k * 4 + 1] = k; A[k * 4 + 3] = 0.6; }); g.setAttribute('aInst', new THREE.InstancedBufferAttribute(A, 4)); const m = new THREE.InstancedMesh(g, ty.mat, l.length); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.userData.noOcclude = m.userData.dynamic = true; m.raycast = () => {}; if (this.L) m.layers.enable(this.L); this.scene.add(m); l.mesh = m; } this.update(0); }
  update(dt) {
    this.t += dt; for (const l of this.g.values()) { const A = l.mesh.instanceMatrix.array; l.forEach((o, k) => {
      const { P, S, L } = o.path; let q = (o.off + o.v * this.t) % L; if (q < 0) q += L; let i = o.seg; if (S[i] > q) i = 0; while (i < S.length - 2 && S[i + 1] < q) i++; o.seg = i; const a = P[i], b = P[i + 1], t = (q - S[i]) / (S[i + 1] - S[i] || 1); let dx = b[0] - a[0], dz = b[2] - a[2]; const n = P[Math.min(P.length - 1, i + 2)] , pr = o.path.closed && i + 2 >= P.length ? P[1] : n; const e = t * t * 0.5; let ex = pr[0] - b[0], ez = pr[2] - b[2]; const l1 = Math.hypot(dx, dz) || 1, l2 = Math.hypot(ex, ez) || 1; dx = dx / l1 * (1 - e) + ex / l2 * e; dz = dz / l1 * (1 - e) + ez / l2 * e; const l3 = Math.hypot(dx, dz) || 1, sg = o.v < 0 ? -1 : 1, c = dx / l3 * sg, s = dz / l3 * sg, bo = o.bob ? Math.sin(this.t * 0.9 + o.seed) * o.bob : 0, r = o.bob ? Math.sin(this.t * 0.7 + o.seed * 2) * 0.03 : o.bank, j = k * 16, K = o.s, fy = o.flap ? Math.sin(this.t * o.flap + o.seed) : 1;
      const f = K * o.F; A[j] = c * f; A[j + 1] = 0; A[j + 2] = s * f; A[j + 4] = s * r * f; A[j + 5] = K * fy; A[j + 6] = -c * r * f; A[j + 8] = -s * f; A[j + 9] = r * K; A[j + 10] = c * f; A[j + 12] = a[0] + (b[0] - a[0]) * t - s * o.side; A[j + 13] = a[1] + (b[1] - a[1]) * t + bo; A[j + 14] = a[2] + (b[2] - a[2]) * t + c * o.side; A[j + 15] = 1; }); l.mesh.instanceMatrix.needsUpdate = true; }
  }
}
