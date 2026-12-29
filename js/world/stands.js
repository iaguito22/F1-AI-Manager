// Gradas: graderío escalonado con asientos, pasillos y barandillas, tejado en voladizo sobre cerchas, fachada trasera,
// público persona a persona y banderas.
import * as THREE from 'three';
import { surface } from '../render/materials.js';
import { addCrowd, addFlags, addUmbrellas } from './crowd.js';
import { boardMaterial, chunked } from './barriers.js';
import { TEAMS } from '../teams.js';

const SEAT = { cascade: [0x006451, 0xd3e7d9], duna: [0xc9701a, 0xe3dccb], gp: [0x1f3f6e, 0xb9bdc2], urban: [0x9c2a22, 0xc3c5c8], coast: [0x1c6d86, 0xd5d2c8], mount: [0x7c1f1c, 0xb9bdc2], forest: [0x2c5238, 0xb9bdc2], night: [0x6b5230, 0xc9c2b2], neon: [0x2b3f5c, 0xb4b8bd] };
const rnd = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };

class Mesher {
  constructor() { this.P = []; this.U = []; this.I = []; this.n = 0; }
  // rejilla de filas × columnas de [x, y, z, u, v]
  grid(rows, flip = false) { const m = rows[0].length, b = this.n; for (const r of rows) for (const v of r) { this.P.push(v[0], v[1], v[2]); this.U.push(v[3] || 0, v[4] || 0); this.n++; } for (let i = 0; i < rows.length - 1; i++) for (let c = 0; c < m - 1; c++) { const a = b + i * m + c, e = a + m; flip ? this.I.push(a, a + 1, e, a + 1, e + 1, e) : this.I.push(a, e, a + 1, a + 1, e, e + 1); } }
  mesh(scene, mat, cast = true) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(this.I); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); return m; }
}
// cercha de un metro de fondo unitario: se construye a medida para cada grada (z hacia la pista)
function trussGeo(depth, colH, front) {
  const L = [], box = (w, h, d, x, y, z, rx = 0) => L.push([w, h, d, x, y, z, rx]);
  box(0.36, colH, 0.36, 0, colH / 2, 0); box(0.26, colH * 0.72, 0.26, 0, colH * 0.36, -2.4);
  const len = depth + front, ang = Math.atan2(1.2, len), n = Math.max(4, Math.round(len / 2.6));
  box(0.24, 0.26, len + 0.6, 0, colH - 0.2 + 0.6, len / 2 - 0.2, -ang * 0); box(0.16, 0.16, len, 0, colH - 1.35 + 0.65, len / 2, -Math.atan2(1.5, len));
  for (let i = 0; i < n; i++) { const z0 = (i * len) / n, z1 = ((i + 1) * len) / n, y1 = colH + 0.35, y0 = colH - 1.45 + (1.5 * (i % 2 ? z1 : z0)) / len, a = i % 2 ? [z0, y1, z1, y0] : [z0, y0, z1, y1], dz = a[2] - a[0], dy = a[3] - a[1]; box(0.09, 0.09, Math.hypot(dz, dy), 0, (a[1] + a[3]) / 2, (a[0] + a[2]) / 2, -Math.atan2(dy, dz)); }
  box(0.14, 0.14, 7, 0, colH - 2.6, -1.2 + 0, -1.1);
  const P = [], N = [], I = []; let n0 = 0;
  for (const [w, h, d, x, y, z, rx] of L) { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.translate(x, y, z); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (const i of g.index.array) I.push(i + n0); n0 += 24; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}

export function standMaterials(id, night) {
  const [sa, sb] = SEAT[id] || SEAT.gp, col = (h) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
  const tier = surface('hormigon', { color: 0x8f8b83, rough: 1.5, uv: true, macro: 0 });
  // uv: x metros a lo largo, y = fila + (0..0,5 contrahuella | 0,5..1 huella)
  tier.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSa: { value: col(sa) }, uSb: { value: col(sb) } });
    sh.fragmentShader = 'uniform vec3 uSa, uSb;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      float gR = floor( vMapUv.y ), gF = fract( vMapUv.y ), gX = vMapUv.x, gA = abs( fract( gX / 15.0 ) - 0.5 ) * 15.0; bool gAis = gA < 0.62;
      vec3 gC = texture2D( map, vec2( gX, vMapUv.y * 1.3 ) / 3.0 ).rgb; float gS = 0.0;
      if ( ! gAis ) { float x = abs( fract( gX / 0.5 ) - 0.5 ), w = fwidth( gX ) * 2.0; gS = ( 1.0 - smoothstep( 0.42, 0.42 + w + 0.01, x ) ) * ( gF < 0.5 ? smoothstep( 0.18, 0.2, gF ) : 1.0 - smoothstep( 0.62, 0.64, gF ) ); gS = mix( gS, 0.62 * step( abs( gF - 0.4 ), 0.24 ), smoothstep( 0.3, 1.0, w ) );
        float n = sfHash( ivec2( int( gX / 0.5 ), int( gR ) ) ); gC = mix( gC * ( gF < 0.5 ? 0.75 : 0.95 ), mix( uSa, uSb, step( 0.93, n ) ) / diffuse * ( 0.85 + 0.2 * n ) * ( gF < 0.5 ? 0.6 + 0.9 * gF : 1.0 ), gS ); }
      else { gC *= gF > 0.5 && gF < 0.56 ? vec3( 1.5, 1.25, 0.3 ) : vec3( gF < 0.5 ? 0.7 : 1.05 ); }
      diffuseColor.rgb *= gC;`).replace('#include <normal_fragment_maps>', '');
  };
  tier.customProgramCacheKey = () => 'stand-tier';
  return { tier,
    con: surface('hormigon_panel', { color: 0xa9a49a, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: night ? 0x9a9ea3 : 0xc3c7ca, roughness: 0.45, metalness: 0.35 }),
    roof: surface('chapa', { color: 0xc4c7c9, side: THREE.DoubleSide, size: 3.2, macro: 0.06 }), fascia: new THREE.MeshStandardMaterial({ color: sa, roughness: 0.4, side: THREE.DoubleSide }),
    clad: surface('panel_metal', { color: 0xb8bcc0, size: 4, side: THREE.DoubleSide, macro: 0.08 }), rail: new THREE.MeshStandardMaterial({ color: 0xb7bbbf, roughness: 0.35, metalness: 0.8 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff1da, emissiveIntensity: night ? 9 : 0.4 }), glass: new THREE.MeshStandardMaterial({ color: 0x16242c, roughness: 0.08, metalness: 0.4, emissive: 0xffd9a0, emissiveIntensity: night ? 0.5 : 0.02, side: THREE.DoubleSide }), board: boardMaterial(31) };
}

export function buildStand({ T, scene, pos, barrier, mats, quality, pool }, { s0, len, side, rows, roof, seed }) {
  const RD = 0.85, RH = 0.5, base = 1.9, depth = rows * RD, H = rows * RH, n = Math.ceil(len / 3), r = rnd(seed * 77 + 5), dB = (s) => barrier(s) + 6, S = (k) => s0 + (len * k) / n;
  const yawAt = (s) => { const i = T.idx(s); return Math.atan2(T.tx[i], T.tz[i]); }, face = (s) => yawAt(s) + (side > 0 ? -Math.PI / 2 : Math.PI / 2), pt = (s, o, h) => pos(s, side * (dB(s) + o), h), flip = side < 0;
  // graderío: contrahuella y huella de cada fila (caras con sus propias esquinas, para que el canto se vea vivo)
  { const riser = new Mesher(), tread = riser;
    for (let k = 0; k < rows; k++) { const R1 = [], R2 = []; for (let i = 0; i <= n; i++) { const s = S(i), u = s - s0; R1.push([[...pt(s, k * RD, base + k * RH - RH), u, k], [...pt(s, k * RD, base + k * RH), u, k + 0.499]]); R2.push([[...pt(s, k * RD, base + k * RH), u, k + 0.501], [...pt(s, (k + 1) * RD, base + k * RH), u, k + 0.999]]); } riser.grid(R1, flip); tread.grid(R2, flip); }
    riser.mesh(scene, mats.tier); }
  // frente: muro con publicidad y pasillo; barandillas de tubo
  const strip = (m, a, b, uL = 1) => { const R = []; for (let i = 0; i <= n; i++) { const s = S(i), u = ((side > 0 ? 1 : -1) * (s - s0)) / uL; R.push([[...pt(s, ...a), u, 0], [...pt(s, ...b), u, 1]]); } m.grid(R, flip); };
  { const f = new Mesher(); strip(f, [-1.6, -0.6], [-1.6, 1.9], 48); f.mesh(scene, mats.board); const c = new Mesher(); strip(c, [-1.6, 1.9], [-1.42, 1.9]); strip(c, [-1.42, 1.9], [-1.42, base - RH]); strip(c, [-1.42, base - RH], [0, base - RH]); c.mesh(scene, mats.con); }
  { const rail = new Mesher(); for (const [o, h] of [[-1.5, 2.45], [-1.5, 2.2]]) { strip(rail, [o, h], [o, h + 0.05]); strip(rail, [o + 0.05, h + 0.05], [o + 0.05, h]); strip(rail, [o, h + 0.05], [o + 0.05, h + 0.05]); } rail.mesh(scene, mats.rail);
    const ps = []; for (let s = s0; s <= s0 + len; s += 2) ps.push({ s, p: pt(s, -1.48, 1.9) }); if (pool) pool.ps.push(...ps); else chunked(scene, T, new THREE.BoxGeometry(0.05, 0.6, 0.05).translate(0, 0.3, 0), mats.rail, ps, { cell: 600, cast: false, tag: { noOcclude: true } });
    // barandilla central de los pasillos de escalera
    const st = []; for (let s = s0 + 7.5; s < s0 + len; s += 15) for (let k = 1; k < rows; k += 2) st.push({ s, p: pt(s, k * RD + 0.4, base + k * RH), yaw: face(s) }); if (pool) pool.st.push(...st); else chunked(scene, T, new THREE.BoxGeometry(0.045, 0.045, 2 * RD * 1.16).rotateX(Math.atan2(RH, RD)).translate(0, 0.95, 0), mats.rail, st, { cell: 600, cast: false, tag: { noOcclude: true } }); }
  // trasera: paneles, franja de vidrio y zócalo; costados cerrados
  const top = base + H + (roof ? 0.4 : 1.1);
  { const b = new Mesher(), g = new Mesher(), c = new Mesher(), o = depth + 0.9; strip(b, [o, 3.4], [o, top], 1); strip(g, [o + 0.02, Math.min(top - 1.6, 5)], [o + 0.02, Math.min(top - 0.6, 6.6)], 1); strip(c, [o, -0.8], [o, 3.4]); strip(c, [depth, base + H - RH], [o, base + H - RH]); strip(b, [depth, base + H - RH], [depth, base + H - RH]); strip(b, [o, top], [o - 0.15, top]); strip(b, [o - 0.15, top], [o - 0.15, base + H - RH]);
    b.mesh(scene, mats.clad); g.mesh(scene, mats.glass, false); c.mesh(scene, mats.con);
    const fins = []; for (let s = s0; s <= s0 + len + 0.1; s += 6) fins.push({ s, p: pt(s, o + 0.25, 0), yaw: face(s), scale: [1, top, 1] }); if (pool) pool.fins.push(...fins); else chunked(scene, T, new THREE.BoxGeometry(0.25, 1, 0.55).translate(0, 0.5, 0), mats.steel, fins, { cell: 600 }); }
  { const e = new Mesher(), er = new Mesher(); for (const s of [s0, s0 + len]) { const R = []; for (let k = 0; k <= rows; k++) { const h = base + Math.max(0, k - 1) * RH + 1.0; R.push([[...pt(s, k * RD, -0.8), 0, 0], [...pt(s, k * RD, h), 0, 1]]); } R.unshift([[...pt(s, -1.6, -0.8), 0, 0], [...pt(s, -1.6, 2.4), 0, 1]]); R.push([[...pt(s, depth + 0.9, -0.8), 0, 0], [...pt(s, depth + 0.9, top), 0, 1]]); e.grid(R); const o = s === s0 ? -0.06 : 0.06; er.grid(R.map((q, k) => { const [x, y, z] = q[1]; const w = pt(s + o, 0, 0), w0 = pt(s, 0, 0); return [[x + w[0] - w0[0], y - 0.22, z + w[2] - w0[2]], [x + w[0] - w0[0], y + 0.04, z + w[2] - w0[2]]]; })); } e.mesh(scene, mats.clad); er.mesh(scene, mats.fascia, false); }
  // torres de escalera por detrás
  { const tw = []; for (let s = s0 + 20; s < s0 + len - 10; s += 60) tw.push({ s, p: pt(s, depth + 2.6, 0), yaw: face(s), scale: [6.5, base + H, 3.4] }); if (pool) pool.tw.push(...tw); else chunked(scene, T, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mats.con, tw, { cell: 600 }); }
  // tejado: chapa con caída hacia atrás, canto de color, cerchas, focos y banderas
  const rh = base + H + 5.2;
  if (roof) {
    const a = new Mesher(), f = new Mesher(), F = -4.2, Bk = depth + 1.2; strip(a, [F, rh + 1.25], [Bk, rh + 0.75]); strip(a, [Bk, rh + 0.6], [F, rh + 1.1]); a.mesh(scene, mats.roof); strip(f, [F, rh + 0.85], [F, rh + 1.45]); strip(f, [Bk, rh + 0.95], [Bk, rh + 0.4]); f.mesh(scene, mats.fascia);
    for (const s of [s0, s0 + len]) { const e = new Mesher(); e.grid([[pt(s, F, rh + 0.85), pt(s, F, rh + 1.45)], [pt(s, Bk, rh + 0.35), pt(s, Bk, rh + 0.95)]]); e.mesh(scene, mats.fascia); }
    const tr = [], lamps = []; for (let s = s0 + 2; s <= s0 + len - 1; s += 10) tr.push({ s, p: pt(s, depth + 0.8, 0), yaw: face(s) }); chunked(scene, T, trussGeo(depth + 0.8, rh + 0.1, 3.8), mats.steel, tr, { cell: 400, tag: { noOcclude: true } });
    for (let s = s0 + 7; s < s0 + len; s += 10) for (const o of [0.5, depth * 0.55]) lamps.push({ s, p: pt(s, o, rh + 0.62), yaw: face(s) }); if (pool) pool.lamps.push(...lamps); else chunked(scene, T, new THREE.BoxGeometry(1.5, 0.08, 0.3), mats.lamp, lamps, { cell: 600, cast: false, tag: { noOcclude: true } });
    const fl = []; for (let s = s0 + 6; s < s0 + len; s += 24) { const t = TEAMS[Math.floor(r() * TEAMS.length)]; fl.push({ s, p: pt(s, F + 0.6, rh + 1.2), yaw: 0.6, w: 2.6, h: 1.6, pole: 5.2, c1: t.c1, c2: t.c2 }); } if (pool) pool.fl.push(...fl); else addFlags(scene, fl);
  }
  // público: sentados casi todos; en los pasillos y arriba, de pie
  const ppl = [], fl = [], dens = quality === 'low' ? 0.5 : 0.9;
  for (let k = 0; k < rows; k++) for (let u = 0.35; u < len - 0.3; u += 0.5) {
    const ai = Math.abs((((u / 15) % 1) + 1) % 1 - 0.5) * 15; if (ai < 0.75) { if (r() < 0.05) ppl.push({ p: pt(s0 + u, k * RD + 0.45, base + k * RH), yaw: face(s0 + u) + (r() - 0.5) * 2, sit: false }); continue; }
    if (r() > dens * (0.86 + 0.14 * Math.sin(u * 0.13 + k + seed))) continue; const s = s0 + u + (r() - 0.5) * 0.08, up = r() < 0.14;
    ppl.push({ p: pt(s, k * RD + (up ? 0.45 : 0.36), base + k * RH), yaw: face(s) + (r() - 0.5) * 0.5, sit: !up }); if (up && r() < 0.05) { const t = TEAMS[Math.floor(r() * TEAMS.length)]; fl.push({ s, p: pt(s, k * RD + 0.4, base + k * RH + 0.8), yaw: face(s) + 1.2 + r(), w: 1.3, h: 0.85, pole: 1.9, c1: t.c1, c2: t.c2 }); }
  }
  if (!roof) { ppl.forEach((o) => { o.out = 1; }); addUmbrellas(scene, ppl.filter((_, i) => (i * 7919) % 23 < 5), { seed }); }
  const part = 5200; for (let i = 0; i < ppl.length; i += part) addCrowd(scene, ppl.slice(i, i + part), { seed: seed + i }); if (pool) pool.fl.push(...fl); else addFlags(scene, fl);
  const eave = roof ? Array.from({ length: n + 1 }, (_, i) => { const p = pt(S(i), -4.24, rh + 0.86); return [p[0], p[1], p[2], pt(S(i), -4.24, 0)[1]]; }) : null;   // por aquí chorrea el agua (rain.js)
  return { eave, s0, len, side, depth: depth + 1, h: rh + 1.5 - (roof ? 0 : 5.5), roof: roof ? rh : 0, people: ppl.length };
}

export function flushStandPool(scene, T, mats, pool) {
  const RD = 0.85, RH = 0.5;
  if (pool.ps.length) chunked(scene, T, new THREE.BoxGeometry(0.05, 0.6, 0.05).translate(0, 0.3, 0), mats.rail, pool.ps, { cell: 600, cast: false, tag: { noOcclude: true } });
  if (pool.st.length) chunked(scene, T, new THREE.BoxGeometry(0.045, 0.045, 2 * RD * 1.16).rotateX(Math.atan2(RH, RD)).translate(0, 0.95, 0), mats.rail, pool.st, { cell: 600, cast: false, tag: { noOcclude: true } });
  if (pool.fins.length) chunked(scene, T, new THREE.BoxGeometry(0.25, 1, 0.55).translate(0, 0.5, 0), mats.steel, pool.fins, { cell: 600 });
  if (pool.tw.length) chunked(scene, T, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mats.con, pool.tw, { cell: 600 });
  if (pool.lamps.length) chunked(scene, T, new THREE.BoxGeometry(1.5, 0.08, 0.3), mats.lamp, pool.lamps, { cell: 600, cast: false, tag: { noOcclude: true } });
  if (pool.fl.length) {
    const by = new Map(); for (const it of pool.fl) { const k = Math.floor(T.wrap(it.s) / 600); let l = by.get(k); if (!l) by.set(k, l = []); l.push(it); }
    for (const l of by.values()) addFlags(scene, l);
  }
}
