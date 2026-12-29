// Muros con publicidad, vallas de malla con cables y postes, y bloques de protección (tipo TecPro) uno a uno.
import * as THREE from 'three';
import { mountainRoad, mouth } from '../nature/byways.js';
import { SPONSORS } from '../textures.js';
import { surface, surf } from '../render/materials.js';

const rnd = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };

/** Malla romboidal de 6 cm con un cable por metro; la imagen mide 1 × 1 m. De lejos los mipmaps la dejan en un velo. */
export function fenceMaterial() {
  const N = 512, c = canvas(N, N), g = c.getContext('2d'), q = N / 16; g.lineCap = 'round';
  for (const [w, col] of [[3.2, 'rgba(70,74,78,1)'], [1.7, 'rgba(205,210,214,1)']]) {
    g.strokeStyle = col; g.lineWidth = w; g.beginPath();
    for (let i = -16; i <= 32; i++) { g.moveTo(i * q, 0); g.lineTo(i * q + N, N); g.moveTo(i * q, N); g.lineTo(i * q + N, 0); } g.stroke();
  }
  for (const [w, col] of [[7, '#4d5256'], [3, '#b9bec2']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(0, N / 2); g.lineTo(N, N / 2); g.stroke(); }
  const m = new THREE.MeshStandardMaterial({ map: tex(c), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.42, metalness: 0.55, color: 0xb4b8bb });
  m.map.minFilter = THREE.LinearMipmapLinearFilter; return m;
}

/** Tira de publicidad de 48 m × 1,5 m: cada marca se repite unas cuantas veces seguidas, como en un circuito de verdad. */
function boardTexture(seed) {
  const W = 4096, H = 128, c = canvas(W, H), g = c.getContext('2d'), r = rnd(seed); let x = 0, last = -1;
  const order = SPONSORS.map((_, i) => i).sort(() => r() - 0.5);
  for (let n = 0; x < W; n++) {
    let k = order[n % order.length]; if (k === last) k = order[(n + 1) % order.length]; last = k;
    const [name, bg, fg] = SPONSORS[k], w = 256 + 64 * Math.floor(r() * 2), reps = Math.min(Math.ceil((W - x) / w), 2 + Math.floor(r() * 2));
    for (let j = 0; j < reps && x < W; j++, x += w) {
      const ww = Math.min(w, W - x); g.fillStyle = bg; g.fillRect(x, 0, ww, H); g.fillStyle = fg;
      g.font = `900 ${H * 0.56}px "Titillium Web", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (ww > 180) g.fillText(name, x + ww / 2, H * 0.53, ww - 44);
      if (j % 2 === 1) { g.globalAlpha = 0.9; g.fillRect(x + 4, H * 0.88, ww - 8, 5); g.globalAlpha = 1; }
    }
  }
  return tex(c);
}
// suciedad, juntas cada 4 m, roces de neumático y zócalo de hormigón (uv: u = metros/48, v = 0 en el suelo, 1 a 1,2 m)
export function boardMaterial(seed, dust = [0.25, 0.23, 0.18]) {
  const m = new THREE.MeshStandardMaterial({ map: boardTexture(seed), roughness: 0.42, color: 0xe4e4e4 }), con = surf('hormigon');
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tCon = { value: con.map }; sh.uniforms.uDust = { value: new THREE.Vector3(...dust) };
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D tCon; uniform vec3 uDust; float bdR = 1.0;')
      .replace('#include <map_fragment>', `vec2 bU = vMapUv * vec2( 48.0, 1.5 ); bU.y -= 0.3; float bV = ( bU.y - 0.2 ) / 0.86;
        vec3 bC = texture2D( tCon, bU / 2.7 ).rgb * vec3( 0.62, 0.6, 0.56 ); float bIn = smoothstep( 0.0, fwidth( bV ) + 0.004, bV ) * smoothstep( 0.0, fwidth( bV ) + 0.004, 1.0 - bV );
        vec3 bA = texture2D( map, vec2( vMapUv.x, clamp( bV, 0.0, 1.0 ) ) ).rgb; float bN = sfNoise( bU * vec2( 1.1, 2.2 ) ), bN2 = sfNoise( bU * vec2( 7.0, 1.2 ) + 9.0 );
        bA *= 0.86 + 0.14 * bN; bA = mix( bA, bA * 0.7 + 0.02, smoothstep( 0.55, 0.9, bN2 ) * 0.35 * smoothstep( 0.0, 0.9, bU.y ) );
        diffuseColor.rgb *= mix( bC, bA, bIn ); bdR = mix( 2.0, 0.85 + 0.6 * bN, bIn );
        float bJ = abs( fract( bU.x / 4.0 + 0.5 ) - 0.5 ) * 4.0, bw = fwidth( bU.x ); diffuseColor.rgb *= 1.0 - 0.75 * ( 1.0 - smoothstep( 0.012, 0.02 + bw, bJ ) ) * min( 1.0, 0.03 / max( bw, 0.001 ) );
        float bS = sfNoise( vec2( bU.x * 0.23, bU.y * 26.0 ) ) * smoothstep( 0.62, 0.8, sfNoise( vec2( bU.x * 0.12 + 40.0, bU.y * 2.0 ) ) ); diffuseColor.rgb *= 1.0 - 0.7 * smoothstep( 0.55, 0.8, bS );
        diffuseColor.rgb = mix( diffuseColor.rgb, uDust, smoothstep( 0.5, 0.0, bU.y + 0.3 * ( bN - 0.5 ) ) * 0.6 );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( roughness * bdR, 0.05, 1.0 );');
  };
  return m;
}

/** Caja de lados 1 con cantos redondeados de radio r (en fracción de cada lado según el tamaño real sx, sy, sz). */
export function roundBox(sx, sy, sz, r, n = 3) {
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, no = g.attributes.normal, h = [sx / 2, sy / 2, sz / 2], v = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    for (let k = 0; k < 3; k++) { const u = p.getComponent(i, k) * n + n / 2, j = Math.round(u); v[k] = j === 0 ? -h[k] : j === n ? h[k] : n === 3 ? (j === 1 ? -h[k] + r : h[k] - r) : (-1 + (2 * j) / n) * (h[k] - r); q[k] = Math.max(-h[k] + r, Math.min(h[k] - r, v[k])); }
    const d = [v[0] - q[0], v[1] - q[1], v[2] - q[2]], l = Math.hypot(...d) || 1; p.setXYZ(i, q[0] + (d[0] / l) * r, q[1] + (d[1] / l) * r, q[2] + (d[2] / l) * r); no.setXYZ(i, d[0] / l, d[1] / l, d[2] / l);
  }
  return g;
}

/** Reparte copias en grupos de `cell` metros de circuito, para que lo que no se ve no se dibuje. items: { s, p:[x,y,z], yaw, scale?, color? } */
export function chunked(scene, T, geo, mat, items, { cell = 550, cast = true, receive = true, tag } = {}) {
  const by = new Map(); for (const it of items) { const k = Math.floor(T.wrap(it.s) / cell); let l = by.get(k); if (!l) by.set(k, l = []); l.push(it); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color(), out = [];
  for (const l of by.values()) {
    const im = new THREE.InstancedMesh(geo, mat, l.length);
    l.forEach((it, n) => { const k = it.scale ?? 1; im.setMatrixAt(n, m.compose(v.set(...it.p), it.q || q.setFromAxisAngle(up, it.yaw || 0), Array.isArray(k) ? sc.set(...k) : sc.set(k, k, k))); if (it.color != null) im.setColorAt(n, c.set(it.color)); });
    im.castShadow = cast; im.receiveShadow = receive; im.computeBoundingSphere(); im.matrixAutoUpdate = false; if (tag) Object.assign(im.userData, tag); scene.add(im); out.push(im);
  }
  return out;
}

const BLOCKS = { cascade: [0x006451, 0x008970, 0xe3e6dc], duna: [0xe08a1e, 0xe9e4d6, 0x1f6f8f, 0xe9e4d6], gp: [0xb3231f, 0xd8d6cf, 0x24508f, 0xd8d6cf], urban: [0xd8d6cf, 0x23262b], coast: [0x1f6f8f, 0xdcd9d0, 0xdcd9d0], mount: [0xb3231f, 0xd8d6cf], forest: [0x2c5a3a, 0xd8d6cf, 0xd8d6cf], night: [0xc7a45a, 0x1d2430, 0xe0ded8], neon: [0xc2185b, 0xd9dbe0, 0x137d94, 0xd9dbe0] };

function blockMaterial(dust) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDust = { value: new THREE.Vector3(...dust) };
    sh.vertexShader = 'varying vec3 vL; varying float vId;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;\n#ifdef USE_INSTANCING\nvId = fract( instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61 );\n#else\nvId = 0.5;\n#endif');
    sh.fragmentShader = 'varying vec3 vL; varying float vId; uniform vec3 uDust;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float a = abs( vL.y - 0.14 ), b = abs( abs( vL.z ) - 0.42 ), w = fwidth( vL.y ) + 0.002, g = max( 1.0 - smoothstep( 0.02, 0.02 + w, a ), ( 1.0 - smoothstep( 0.035, 0.035 + w, b ) ) * step( vL.y, 0.5 ) * 0.55 ) * step( 0.3, abs( vL.x ) );
        float n = sfNoise( vL.zy * 5.0 + vId * 90.0 ), n2 = sfNoise( vL.zy * vec2( 2.0, 40.0 ) + vId * 33.0 );
        diffuseColor.rgb *= ( 0.8 + 0.2 * n ) * ( 1.0 - 0.6 * g ) * ( 0.88 + 0.12 * vId ); diffuseColor.rgb *= 1.0 - 0.45 * smoothstep( 0.72, 0.9, n2 ) * step( 0.45, vId );
        diffuseColor.rgb = mix( diffuseColor.rgb, uDust, clamp( smoothstep( 0.1, -0.6, vL.y + 0.2 * n ) * 0.6 + 0.1 * n, 0.0, 1.0 ) ); }`);
  };
  return m;
}

/** Valla: cinta con la parte de arriba echada hacia la pista. pts(k) da la estación k. */
function fenceStrip(pos, list, side) {
  const P = [], U = [], I = []; let n = 0;
  for (const [s0, s1, d0, d1] of list) {
    const rows = [[0.3, 1.15], [0.3, 3.5], [0.12, 4.05], [-0.32, 4.5]], v = [0, 2.35, 2.93, 3.56];
    rows.forEach(([o, h], k) => { P.push(...pos(s0, d0 + side * o, h), ...pos(s1, d1 + side * o, h)); U.push(s0, v[k], s1, v[k]); });
    for (let k = 0; k < 3; k++) { const a = n + k * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } n += 8;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const mergeBoxes = (list) => {   // [ancho, alto, fondo, x, y, z, giro x]
  const P = [], N = [], I = []; let n = 0;
  for (const [w, h, d, x, y, z, rx = 0] of list) { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.translate(x, y, z); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (const i of g.index.array) I.push(i + n); n += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
};
/** Poste en H con el brazo inclinado; local +z mira a la pista. */
const postGeo = () => mergeBoxes([[0.13, 3.6, 0.02, 0, 1.75, 0.06], [0.13, 3.6, 0.02, 0, 1.75, -0.06], [0.02, 3.6, 0.12, 0, 1.75, 0], [0.09, 1.2, 0.09, 0, 3.98, 0.24, 0.62], [0.22, 0.03, 0.26, 0, 1.22, 0]]);

// Dos perfiles de acero sobre el muro de contención del puerto. Los pliegues
// captan la luz rasante incluso cuando la carretera está bajo las copas.
function guardrail(scene, pos, list, side, material) {
  const P = [], I = [];
  const profile = [[0, .015], [.04, .11], [.105, .11], [.17, .044], [.235, .11], [.3, .11], [.34, .015]];
  const section = (s, d, h) => {
    for (const [rise, out] of profile) P.push(...pos(s, d - side * out, h + rise));
  };
  for (const [s0, s1, d0, d1, blocks] of list) {
    if (blocks || mouth(s0,side) || (s0 >= 3398 && s0 < 3510)) continue;
    for (const h of [.33, .71]) {
      const base = P.length / 3;
      section(s0, d0, h);
      section(s1, d1, h);
      for (let j = 0; j < profile.length - 1; j++) {
        const k = base + j, m = k + profile.length;
        if (side > 0) I.push(k, m, m + 1, k, m + 1, k + 1);
        else I.push(m, k, k + 1, m, k + 1, m + 1);
      }
    }
  }
  if (!P.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  const rail = new THREE.Mesh(g, material);
  rail.receiveShadow = true;
  scene.add(rail);
}

export function buildBarriers({ T, id, scene, pos, STEP, M, BL, BR, typeL, typeR, addWall, dust, quality }) {
  const mats = { board: [boardMaterial(3, dust), boardMaterial(8, dust)], fence: fenceMaterial(), post: new THREE.MeshStandardMaterial({ color: 0x7d8286, metalness: 0.75, roughness: 0.42 }),
    concrete: surface('hormigon', { color: 0x9b968c, rough: 1.5, side: THREE.DoubleSide }), block: blockMaterial(dust) };
  const PG = postGeo(), BG = roundBox(0.92, 1.12, 1.5, 0.1), pal = BLOCKS[id] || BLOCKS.gp, yawAt = (s) => { const i = T.idx(s); return Math.atan2(T.tx[i], T.tz[i]); };
  const fenceAll = { 1: [], '-1': [] }, allPosts = [], allBlocks = [];
  const pass = s => id === 'cascade' && mountainRoad(s);
  if (id === 'cascade') {
    mats.rail = surface('chapa', { color: 0xe3e1cf, rough: 1.28, normal: .63, metalness: .29, side: THREE.DoubleSide });
    mats.retaining = surface('hormigon_panel', { color: 0x716f68, size: 3.8, rough: 1.28, side: THREE.DoubleSide });
  }
  const run = (list, side) => {   // list: [s0, s1, d0, d1, soft]
    const mountain = pass(list[0][0]);
    if (mountain) guardrail(scene, pos, list, side, mats.rail);
    const B = mountain ? mats.retaining : mats.board[side > 0 ? 0 : 1], P = [], U = [], I = [], TP = [], TI = []; let n = 0, tn = 0;
    const quad = (a, b, c, d, uv) => { P.push(...a, ...b, ...c, ...d); U.push(...uv); I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; };
    for (const [s0, s1, d0, d1, so] of list) {
      const junction = mountain && mouth(s0,side);
      const meshFence = !mountain || (!junction && so && Math.abs(d0) > 24);
      const height = junction ? .27 : mountain && !so && !(s0 >= 3398 && s0 < 3510) ? .22 : 1.2;
      if (meshFence) fenceAll[side].push([s0,s1,d0,d1]);
      const g0 = pos(s0, d0, -0.3), g1 = pos(s1, d1, -0.3), t0 = pos(s0, d0, height), t1 = pos(s1, d1, height), o0 = pos(s0, d0 + side * 0.4, -0.3), o1 = pos(s1, d1 + side * 0.4, -0.3), h0 = pos(s0, d0 + side * 0.4, height), h1 = pos(s1, d1 + side * 0.4, height), u0 = s0 / 48, u1 = s1 / 48;
      if (side > 0) { quad(g0, g1, t1, t0, [u0, 0, u1, 0, u1, 1, u0, 1]); quad(o1, o0, h0, h1, [-u1, 0, -u0, 0, -u0, 1, -u1, 1]); } else { quad(g1, g0, t0, t1, [-u1, 0, -u0, 0, -u0, 1, -u1, 1]); quad(o0, o1, h1, h0, [u0, 0, u1, 0, u1, 1, u0, 1]); }
      TP.push(...t0, ...t1, ...h1, ...h0); TI.push(tn, tn + 1, tn + 2, tn, tn + 2, tn + 3); tn += 4;
      addWall(g0[0], g0[2], g0[1], g1[0], g1[2], g1[1], meshFence ? 4.5 : height+.39, T.over[T.idx(s0)] ? -1.6 : undefined);
      if (meshFence && Math.round(s0 / STEP) % 2 === 0) allPosts.push({ s: s0, p: pos(s0, d0 + side * 0.3, 0), yaw: yawAt(s0) + (side > 0 ? -Math.PI / 2 : Math.PI / 2) });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const w = new THREE.Mesh(g, B); w.castShadow = w.receiveShadow = true; w.matrixAutoUpdate = false; scene.add(w);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(TP, 3)); tg.setIndex(TI); tg.computeVertexNormals(); const tm = new THREE.Mesh(tg, mats.concrete); tm.receiveShadow = true; scene.add(tm);
    // bloques: hilera de piezas de 1,5 m pegadas al muro
    // (separadas por la distancia real, no por la del eje: en curva el muro es más largo o más corto)
    let k = 0, carry = 0, prev = null;
    for (const [s0, s1, d0, d1, so] of list) {
      const closure = mountain && mouth(s0,side);
      if (!so || closure) { prev = null; continue; }
      const a = pos(s0, d0 - side * 0.5, 0.54), b = pos(s1, d1 - side * 0.5, 0.54), L = Math.hypot(b[0] - a[0], b[2] - a[2]), yaw = Math.atan2(b[0] - a[0], b[2] - a[2]); if (!prev) carry = 0.75;
      for (; carry < L; carry += 1.5) { const f = carry / L; allBlocks.push({ s: s0 + (s1 - s0) * f, p: a.map((v, n) => v + (b[n] - v) * f), yaw, color: pal[k++ % pal.length] }); }
      carry -= L; prev = s1;
    }
  };
  for (const side of [1, -1]) {
    const B = side > 0 ? BL : BR, tp = side > 0 ? typeL : typeR; let list = [];
    for (let i = 0; i < M; i++) {
      const i1 = (i + 1) % M, skip = tp[i] === 3 || tp[i1] === 3 || (T.inTunnel(i * STEP) && T.inTunnel((i + 1) * STEP));   // (el túnel tiene sus propias paredes)
      if (!skip) list.push([i * STEP, (i + 1) * STEP, side * B[i], side * B[i1], tp[i] >= 1]);
      if (list.length && (i === M - 1 || i % 150 === 149 || pass(i * STEP) !== pass((i + 1) * STEP))) { run(list, side); list = []; }   // en tramos de 300 m
    }
    if (fenceAll[side].length) {
      const f = new THREE.Mesh(fenceStrip(pos, fenceAll[side], side), mats.fence);
      f.receiveShadow = true; f.renderOrder = 3; f.matrixAutoUpdate = false; scene.add(f);
    }
  }
  if (allPosts.length) chunked(scene, T, PG, mats.post, allPosts, { cell: 400, tag: { noOcclude: true } });
  if (allBlocks.length) chunked(scene, T, BG, mats.block, allBlocks, { cell: 240, tag: { noOcclude: true } });
  /** Muro bajo con valla encima (el del pit): s0, largo, d y hacia qué lado queda la pista. */
  mats.pitFence = (s0, len, d, side) => { const l = []; for (let q = 0; q < len; q += STEP) l.push([s0 + q, s0 + Math.min(len, q + STEP), d, d]); const f = new THREE.Mesh(fenceStrip(pos, l, side), mats.fence); f.renderOrder = 3; scene.add(f); chunked(scene, T, PG, mats.post, l.filter((_, k) => k % 2 === 0).map(([s]) => ({ s, p: pos(s, d + side * 0.3, 0), yaw: yawAt(s) + (side > 0 ? -Math.PI / 2 : Math.PI / 2) })), { tag: { noOcclude: true } }); };
  return mats;
}
