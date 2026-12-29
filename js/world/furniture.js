// Mobiliario de pista: pórtico de salida, puente publicitario, puestos de comisarios con panel luminoso, pantallas gigantes
// con la retransmisión, carteles de frenada y DRS, torres de cámara, extintores y máquinas de rescate.
import * as THREE from 'three';
import * as TX from '../textures.js';
import { between } from '../track.js';
import { SHOT } from '../render/chunks.js';
import { surface } from '../render/materials.js';
import { Kit } from './kit.js';
import { addCrowd } from './crowd.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, F = '"Titillium Web", Arial, sans-serif';
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
/** Vista del kit con ejes propios: s hacia delante, d hacia la izquierda, y hacia arriba desde el punto dado. */
const frame = (K, [x, y, z], yaw) => { const k = Object.create(K), S = Math.sin(yaw), C = Math.cos(yaw); k.pos = (s, d, h) => [x + S * s + C * d, y + h, z + C * s - S * d]; k.yaw = () => yaw; return k; };

// carteles: 4 × 4 casillas. 0-3: 300 200 100 DRS; 4: matriz de leds; 8-15: números de puesto
const cell = (k) => [(k % 4) / 4 + 0.002, 1 - ((k >> 2) + 1) / 4 + 0.002, (k % 4 + 1) / 4 - 0.002, 1 - (k >> 2) / 4 - 0.002];
function signAtlas() {
  const c = canvas(1024, 1024), g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  [300, 200, 100].forEach((n, k) => {
    const x = k * 256; g.fillStyle = '#eeeeea'; g.fillRect(x, 0, 256, 256); g.save(); g.beginPath(); g.rect(x, 186, 256, 70); g.clip(); g.fillStyle = '#c8202a';
    for (let i = -1; i < 3 - k + 1; i++) { const a = x + 40 + i * 74; if (i >= 0) { g.beginPath(); g.moveTo(a, 256); g.lineTo(a + 40, 186); g.lineTo(a + 72, 186); g.lineTo(a + 32, 256); g.fill(); } }
    g.restore(); g.fillStyle = '#121315'; g.font = `900 132px ${F}`; g.fillText(n, x + 128, 104, 236); g.strokeStyle = '#c4c4be'; g.lineWidth = 6; g.strokeRect(x + 3, 3, 250, 250);
  });
  g.fillStyle = '#07090a'; g.fillRect(768, 0, 256, 256); g.fillStyle = '#23f07a'; g.font = `900 118px ${F}`; g.fillText('DRS', 896, 134, 220); g.fillStyle = '#07090a'; for (let i = 0; i < 64; i++) { g.fillRect(768 + i * 4, 0, 1, 256); g.fillRect(768, i * 4, 256, 1); }
  g.fillStyle = '#000'; g.fillRect(0, 256, 256, 256); for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const q = g.createRadialGradient(i * 16 + 8, 264 + j * 16, 1, i * 16 + 8, 264 + j * 16, 7.5); q.addColorStop(0, '#fff'); q.addColorStop(0.5, '#ccc'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(i * 16, 256 + j * 16, 16, 16); }
  for (let k = 0; k < 8; k++) { const x = (k % 4) * 256, y = 512 + (k >> 2) * 256; g.fillStyle = '#f3f3ee'; g.fillRect(x, y, 256, 256); g.fillStyle = '#e8590c'; g.fillRect(x, y, 256, 34); g.fillRect(x, y + 222, 256, 34); g.fillStyle = '#141517'; g.font = `900 168px ${F}`; g.fillText(k + 1, x + 128, y + 136); }
  return tex(c);
}
// rótulos del pórtico: nombre, sello del circuito y patrocinadores
function gantryTex(id) {
  const c = canvas(2048, 256), g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, '#1a1d23'); q.addColorStop(1, '#0c0e12'); g.fillStyle = q; g.fillRect(0, 0, 2048, 256); g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const x of [0, 2048]) { g.fillStyle = '#c8102e'; const d = x ? -1 : 1; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + d * 420, 0); g.lineTo(x + d * 350, 128); g.lineTo(x, 128); g.fill(); g.fillStyle = '#f1f1ee'; g.beginPath(); g.moveTo(x + d * 440, 0); g.lineTo(x + d * 470, 0); g.lineTo(x + d * 400, 128); g.lineTo(x + d * 370, 128); g.fill(); }
  g.fillStyle = '#fff'; g.font = `900 104px ${F}`; g.fillText('F1 AI MANAGER', 1024, 68); g.font = `900 72px ${F}`; g.fillText('KAIROS', 180, 68); g.fillText('KAIROS', 1868, 68);
  for (let i = 0; i < 128; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#0b0c0e' : '#eceae4'; g.fillRect(i * 16, 128 + j * 16, 16, 16); }
  return tex(c);
}

/** Pantalla de leds: la imagen de la retransmisión (el fotograma anterior) con los rótulos encima; de cerca se ven los leds. */
function ledMaterial(map) {
  const m = new THREE.MeshBasicMaterial({ map }); m.defines = { NO_WET: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SHOT);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tShot; uniform float uShot;').replace('#include <map_fragment>', `
      { vec4 t = texture2D( map, vMapUv ); vec2 u = vec2( vMapUv.x, 0.5 + ( vMapUv.y - 0.5 ) * 0.89 ); vec3 v = uShot > 0.5 ? min( texture2D( tShot, u ).rgb, vec3( 3.0 ) ) * vec3( 1.05, 1.08, 1.16 ) : vec3( 0.02, 0.025, 0.035 );
        vec3 c = mix( v, t.rgb * 1.25, t.a ); vec2 g = vMapUv * vec2( 640.0, 320.0 ), w = fwidth( g ); float k = 1.0 - smoothstep( 0.25, 0.7, max( w.x, w.y ) ); vec2 f = fract( g ) - 0.5;
        c *= mix( 1.0, 1.9 * ( 1.0 - smoothstep( 0.2, 0.5, length( f ) ) ), k ); vec2 p = abs( fract( vMapUv * vec2( 16.0, 8.0 ) ) - 0.5 ); c *= 1.0 - 0.18 * step( 0.494, max( p.x, p.y ) ); diffuseColor.rgb = c * 0.92; }`);
  };
  m.customProgramCacheKey = () => 'pantalla'; return m;
}
/** Rótulos de la pantalla: torre de tiempos y vuelta. Lo transparente deja ver la retransmisión. */
export function drawScreen(scr, sim) {
  const g = scr.ctx, race = sim.session?.id === 'RACE', order = race ? sim.raceOrder || sim.cars : sim.classification?.() || sim.cars; g.clearRect(0, 0, 1024, 512); g.textBaseline = 'middle';
  g.fillStyle = 'rgba(9,11,15,.94)'; g.fillRect(22, 20, 300, 472); g.fillStyle = '#c8102e'; g.fillRect(22, 20, 300, 52); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = `900 32px ${F}`;
  g.fillText(sim.session ? (race ? `VUELTA ${Math.max(1, Math.min(sim.raceLaps, (order[0]?.lap ?? 0) + 1))}/${sim.raceLaps}` : sim.session.label.toUpperCase()) : 'F1 AI MANAGER', 36, 48, 272);
  order.slice(0, 10).forEach((car, k) => {
    const y = 93 + k * 41; if (k % 2) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(22, y - 20, 300, 41); }
    g.fillStyle = '#e9ecef'; g.textAlign = 'right'; g.font = `700 30px ${F}`; g.fillText(k + 1, 70, y); g.fillStyle = car.team.c1; g.fillRect(82, y - 14, 9, 28); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = `900 33px ${F}`; g.fillText(car.code, 104, y);
    if (race && k) { const d = sim.gapTo?.(car, order[0]); if (d > 0) { g.fillStyle = '#aab3bd'; g.textAlign = 'right'; g.font = `600 27px ${F}`; g.fillText('+' + d.toFixed(1), 310, y); } }
  });
  scr.tex.needsUpdate = true;
}

export function buildFurniture({ T, scene, world, pos, quality, night, HW, stands, groundY }) {
  const id = T.id, K = new Kit(T, pos), ppl = [], occ = [], spots = { tele: [], screen: [], bridge: [] }, DS = THREE.DoubleSide, L = T.L, cT = (i) => T.corners[i % T.corners.length], yaw = (s) => K.yaw(s), B = (s, d) => world.barrier(T.wrap(s), d), vc = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const atlas = signAtlas(), gt = gantryTex(id), ads = TX.sponsorBoard(21, 96), sign = (map, e) => { const m = new THREE.MeshStandardMaterial({ map, roughness: 0.45, side: DS, ...(night ? { emissiveMap: map, emissive: 0xffffff, emissiveIntensity: e } : {}) });
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nfloat sgR = dFdx( vMapUv.x ) * dFdy( vMapUv.y ) - dFdx( vMapUv.y ) * dFdy( vMapUv.x ); if ( sgR < 0.0 ) diffuseColor.rgb = vec3( 0.05 );').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif ( sgR < 0.0 ) totalEmissiveRadiance = vec3( 0.0 );'); };   // por detrás no se lee del revés: chapa oscura
    m.customProgramCacheKey = () => 'rotulo'; return m; };
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: DS }); glow.color.setScalar(night ? 7 : 4);
  const mats = { alu: vc({ roughness: 0.34, metalness: 0.9 }), paint: vc({ roughness: 0.42 }), matte: vc({ roughness: 0.85 }), tarp: vc({ roughness: 0.75, side: DS }), glass: new THREE.MeshStandardMaterial({ color: 0x1b2226, roughness: 0.06, metalness: 0.7 }), conc: surface('hormigon', { color: 0xb5b2aa, size: 2.4 }), sign: sign(atlas, 0.5), gantry: sign(gt, 0.75), ads: sign(ads, 0.7), glow };
  const claim = (p, r) => (world.screenSpots ||= []).push({ x: p[0], z: p[2], r }), block = (p, r, h) => occ.push([p[0], p[2], r, r, 0, p[1] - 1, p[1] + h]);
  const G = (s, d) => { const p = pos(s, d, 0); p[1] = Math.abs(d) > T.hwAt(s) + 6 ? groundY(p[0], p[2]) : p[1]; return p; };
  const pitZone = (s) => between(T, s, T.wrap(T.pit.entryA - 40), T.wrap(T.pit.exitB + 40)), clear = (s, side, off, m = 6) => !stands.some((st) => st.side === side && between(T, s, T.wrap(st.s0 - m), T.wrap(st.s0 + st.len + m)) && off > B(s, side) + 3) && !(side < 0 && pitZone(s));
  // cercha cuadrada entre dos puntos [d, y] o de pie
  const truss = (k, a, b, w, h, up, c = 0xb9bec3, r = 0.055, bay = 1.4) => {   // a, b: extremos [s, d, y]; w a lo largo de la pista, h en la dirección "up" ('y' o 'd')
    const n = Math.max(2, Math.round(Math.hypot(b[1] - a[1], b[2] - a[2]) / bay)), P = (t, i, j) => { const s = a[0] + (i - 0.5) * w, d = a[1] + (b[1] - a[1]) * t + (up === 'd' ? (j - 0.5) * h : 0), y = a[2] + (b[2] - a[2]) * t + (up === 'y' ? (j - 0.5) * h : 0); return k.pos(s, d, y); };
    for (const i of [0, 1]) for (const j of [0, 1]) k.bar('alu', P(0, i, j), P(1, i, j), r, c, 6);
    for (let q = 0; q < n; q++) { const t0 = q / n, t1 = (q + 1) / n, z = q % 2; for (const i of [0, 1]) k.bar('alu', P(t0, i, z), P(t1, i, 1 - z), r * 0.6, c, 4); for (const j of [0, 1]) k.bar('alu', P(t0, z, j), P(t1, 1 - z, j), r * 0.6, c, 4); if (q) for (const i of [0, 1]) k.bar('alu', P(t0, i, 0), P(t0, i, 1), r * 0.6, c, 4); }
  };
  // rótulo transversal en la estación s, de d1 a d0, mirando hacia atrás (f = -1, lo que ven los pilotos) o hacia delante
  const across = (key, s, d0, d1, y0, y1, f, uv, c) => (f < 0 ? K.quad(key, pos(s, d1, y0), pos(s, d0, y0), pos(s, d0, y1), pos(s, d1, y1), uv, c) : K.quad(key, pos(s, d0, y0), pos(s, d1, y0), pos(s, d1, y1), pos(s, d0, y1), uv, c));

  // ---------- pórtico de salida
  {
    const s = 6, dL = Math.min(B(s, 1) + 1.5, HW + 16), dR = B(s, -1) > 30 ? T.pit.wallD : -Math.min(B(s, -1), HW + 16), W = dL - dR, y0 = 6.75, y1 = 8.55;
    for (const d of [dL, dR]) { const p = pos(s, d, 0), h = d === dR ? 1.2 : -0.3; truss(K, [s, d, h], [s, d, y1 + 0.35], 1.1, 0.8, 'd', 0x9aa0a6, 0.07); if (d === dL) K.box('conc', s, d, 0.05, 2.4, 0.9, 2.2); K.box('matte', s, d, h + 0.05, 1.5, 0.1, 0.95, 0x2a2d31); block(p, 0.6, 9); }
    truss(K, [s, dR, (y0 + y1) / 2], [s, dL, (y0 + y1) / 2], 1.1, y1 - y0, 'y', 0x9aa0a6, 0.07, 1.8);
    for (const f of [-1, 1]) { const q = s + f * 0.66; across('gantry', q, dR + 0.6, dL - 0.6, y0 + 0.1, y1 + 0.2, f, [0, 0.5, 1, 1]); across('gantry', q, dR + 0.6, dL - 0.6, y0 - 0.12, y0 + 0.1, f, [0, 0.03, 1, 0.22]); across('glow', q + f * 0.01, dR + 0.6, dL - 0.6, y1 + 0.2, y1 + 0.25, f, undefined, 0xffffff); }
    world.overheads.push({ s, h0: 5.1, h1: 9, w: Math.max(dL, -dR) + 0.6, len: 1.2 });
    // cinco columnas de luces, colgadas de la cercha y mirando a la parrilla; detrás, el mismo cuadro para el muro
    const lampOff = new THREE.MeshStandardMaterial({ color: 0x2a0506, emissive: 0x000000, roughness: 0.18 }), yw = yaw(s); lampOff.userData.live = true;
    const lensGeo = new THREE.SphereGeometry(0.145, 16, 8, 0, Math.PI * 2, 0, 1.1);
    for (let k = 0; k < 5; k++) {
      const d = (k - 2) * 1.25, lamps = []; K.box('matte', s - 0.75, d, 5.92, 0.34, 1.62, 1.02, 0x0b0c0e, { r: 0.06 }); K.box('alu', s - 0.6, d, 6.8, 0.08, 0.3, 0.08, 0x8e9499);
      for (let j = 0; j < 4; j++) {
        const lm = lampOff.clone(), o = new THREE.Group(), y = 6.48 - j * 0.37; lm.userData.live = true;
        for (const e of [-0.23, 0.23]) { const lens = new THREE.Mesh(lensGeo, lm); lens.position.set(...pos(s - 0.985, d + e, y)); lens.rotation.set(-Math.PI / 2, 0, 0); const h = new THREE.Object3D(); h.rotation.y = yw; h.position.copy(lens.position); lens.position.set(0, 0, 0); h.add(lens); o.add(h); K.cyl('matte', s - 0.95, d + e, y + 0.02, 0.17, 0.12, 0x0b0c0e, { rz: Math.PI / 2, n: 14 }); }
        o.traverse((m) => { m.userData.noOcclude = true; }); scene.add(o); lamps.push(lm);
      }
      world.lights.push(lamps);
    }
    K.box('alu', s - 0.7, 0, 6.86, 0.1, 0.1, 6.4, 0x8e9499);
  }

  // ---------- puente publicitario: pasarela cubierta con torres de escalera
  {
    const s = T.wrap(T.meta.footbridge ?? T.meta.bridge ?? (T.drs[1] ? T.drs[1].a + T.ahead(T.drs[1].a, T.drs[1].b) * 0.4 : 2000)), dL = B(s, 1) + 3.4, dR = -B(s, -1) - 3.4, W = dL - dR, mid = (dL + dR) / 2, w = 3.2, y0 = 8.3; spots.bridge.push([s, 0]); const body = { gp: 0xe4e4e0, urban: 0xdcdad4, coast: 0xe8e6df, duna: 0xe6ddc8, mount: 0x6a4630, forest: 0x33473a, night: 0xe0d8c8, neon: 0x2a2f3a }[id] || 0xe4e4e0;
    K.box('conc', s, mid, y0, w, 0.35, W); K.box('paint', s, mid, y0 + 3.45, w + 0.7, 0.16, W + 0.4, body); K.box('matte', s, mid, y0 + 3.6, w + 0.2, 0.14, W, 0x3b4045);
    for (const f of [-1, 1]) { truss(K, [s + f * (w / 2 - 0.06), dR, y0 + 1.75], [s + f * (w / 2 - 0.06), dL, y0 + 1.75], 0.1, 3.2, 'y', 0x5d646b, 0.06, 2.6); const q = s + f * (w / 2 + 0.12), a = -HW - 5, b = HW + 5; K.box('paint', s + f * (w / 2 + 0.05), (a + b) / 2, y0 + 1.1, 0.08, 2.5, b - a + 0.2, 0x14171b); across('ads', q, a, b, y0 - 0.05, y0 + 2.25, f, [0.1, 0, 0.1 + (b - a) / 24.5, 1]); across('glow', q + f * 0.02, a, b, y0 + 2.27, y0 + 2.32, f, undefined, 0xfff2dc); }
    for (let d = dR + 1.5; d < dL; d += 3) K.box('glow', s, d, y0 + 3.33, 0.12, 0.04, 1.2, 0xffe9c8);
    for (const [d, o] of [[dL, 1], [dR, -1]]) {
      const c = d + o * 1.9, p = G(s, c), gy = p[1] - pos(s, c, 0)[1], H = y0 + 3.6; claim(p, 6); block(p, 2.4, H);
      for (const a of [-1.75, 1.75]) for (const b of [-1.75, 1.75]) K.box('paint', s + a, c + b, (H + gy) / 2 - 0.2, 0.26, H - gy + 0.4, 0.26, 0x5d646b); K.box('conc', s, c, gy, 4.4, 0.5, 4.4); K.box('paint', s, c, H - 0.1, 4.3, 0.18, 4.3, body);
      const n = Math.max(3, Math.round((y0 - gy) / 1.55)); for (let i = 0; i < n; i++) { const h0 = gy + ((y0 - gy) * i) / n, h1 = gy + ((y0 - gy) * (i + 1)) / n, e = i % 2 ? -0.8 : 0.8, u = i % 2 ? 1 : -1, A = [s + u * 1.35, h0], Z = [s - u * 1.35, h1]; for (const v of [-0.7, 0.7]) { K.bar('paint', pos(A[0], c + e + v, A[1]), pos(Z[0], c + e + v, Z[1]), 0.07, 0x5d646b, 4); K.bar('alu', pos(A[0], c + e + v, A[1] + 1), pos(Z[0], c + e + v, Z[1] + 1), 0.03, 0xb9bec3, 5); }
        for (let j = 0; j < 9; j++) { const t = (j + 0.5) / 9; K.box('matte', A[0] + (Z[0] - A[0]) * t, c + e, h0 + (h1 - h0) * t, 0.3, 0.05, 1.4, 0x747a80); } K.box('matte', Z[0] - u * 0.25, c, h1, 0.7, 0.08, 3.2, 0x747a80); }
      K.box('paint', s, c + o * 1.95, (H + gy) / 2 + 1, 3.6, (H - gy) * 0.62, 0.08, body);
    }
    world.overheads.push({ s, h0: y0 - 0.4, h1: y0 + 3.8, w: Math.max(dL, -dR) + 4, len: 1.9 });
  }

  // ---------- puestos de comisarios: tarima con techo, extintores, mangueta y panel luminoso sobre el muro
  {
    const O = 0xe8590c; let n = 0;
    for (let s0 = 120; s0 < L - 40; s0 += 380) {
      let s = s0, side = Math.sin(s0 * 12.9) < 0 ? 1 : -1, ok = false; for (const [q, e] of [[0, 1], [0, -1], [45, 1], [45, -1], [-45, 1], [-45, -1]]) if (clear(s0 + q, side * e, 99, 8)) { s = s0 + q; side *= e; ok = true; break; }
      const off = B(s, side) + (ok ? 2.4 : 1.1), p = G(s, side * off), k = frame(K, p, yaw(s)), o = side; claim(p, 4.5);
      if (ok) {
        const y = Math.max(0.55, pos(s, side * B(s, side), 0)[1] - p[1] + 0.75); block(p, 1.4, y + 2.6);
        k.box('alu', 0, 0, y, 3.4, 0.08, 2.2, 0x7d848a); for (const a of [-1.6, 1.6]) for (const b of [-1, 1]) k.box('paint', a, b, (y + 2.45) / 2 - 0.4, 0.08, y + 3.25, 0.08, 0x3b4147);
        k.box('tarp', 0, 0, y + 2.52, 3.8, 0.07, 2.7, O, { rx: -0.09 * o }); k.box('tarp', 0, -o * 1.34, y + 2.52 - 0.02, 3.8, 0.34, 0.05, 0xf1efe8); k.box('tarp', 0, o * 1.05, y + 1.2, 3.2, 2.3, 0.05, 0xd9d6cc); k.box('matte', 0, -o * 1.02, y + 0.5, 3.2, 0.9, 0.05, 0x2d3237);
        K.quad('sign', ...[[-1, 0.12], [1, 0.12], [1, 0.9], [-1, 0.9]].map(([e, h]) => k.pos(e * 0.45 * o, -1.07 * o, y + h)), cell(8 + (n % 8)));
        for (const a of [-1.15, -0.85]) { k.cyl('paint', a, o * 0.75, y + 0.32, 0.09, 0.5, 0xc21a1a, { n: 10 }); k.cyl('matte', a, o * 0.75, y + 0.62, 0.035, 0.12, 0x111111, { n: 6 }); }
        k.box('glow', 0, 0, y + 2.42, 1.6, 0.04, 0.08, 0xfff0d8); const f = yaw(s) - o * Math.PI / 2;
        for (const [a, b, c] of [[-0.7, -0.35, 13], [0.75, -0.25, 14], [0.1, 0.3, 11]]) ppl.push({ p: k.pos(a, b * o, y + 0.05), yaw: f + (a > 0 ? 0.5 : -0.4), sit: false, cell: c, color: O });
      }
      // panel de la FIA: caja negra con matriz de leds sobre un poste, cara a los que llegan
      const q = pos(s - 3, side * (B(s, side) + 0.75), 0), kp = frame(K, q, yaw(s - 3) + 0.22 * side), lm = new THREE.MeshStandardMaterial({ color: 0x060606, emissive: 0x000000, emissiveMap: atlas, roughness: 0.4 }); lm.userData.live = true;
      kp.bar('alu', kp.pos(0, 0, -0.5), kp.pos(0, 0, 3.4), 0.06, 0x8e9499, 8); kp.box('matte', 0, 0, 3.75, 0.16, 1.36, 1.36, 0x0a0b0d, { r: 0.05 }); kp.box('matte', -0.14, 0, 4.42, 0.24, 0.04, 1.36, 0x0a0b0d);
      const g = new THREE.BufferGeometry(), [u0, v0, u1, v1] = cell(4), Q = [kp.pos(-0.09, 0.6, 3.15), kp.pos(-0.09, -0.6, 3.15), kp.pos(-0.09, -0.6, 4.35), kp.pos(-0.09, 0.6, 4.35)]; g.setAttribute('position', new THREE.Float32BufferAttribute(Q.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
      const m = new THREE.Mesh(g, lm); m.userData.noOcclude = true; scene.add(m); world.marshal.push({ s, mat: lm }); n++;
    }
  }

  // ---------- pantallas gigantes (una sola textura con los rótulos; la imagen es la de la retransmisión)
  {
    const S0 = TX.screenTex('F1 AI MANAGER'); S0.ctx.clearRect(0, 0, 1024, 512); const led = ledMaterial(S0.tex); world.screens.push(S0);
    const screen = (s, side, w = 16) => {
      let off = B(s, side) + 24, leg = 6.5; for (const st of stands) if (st.side === side && between(T, s, T.wrap(st.s0 - w), T.wrap(st.s0 + st.len + w))) { off = Math.max(off, B(s, side) + 6 + st.depth + 9); leg = Math.max(leg, st.h + 2.5); }
      const p = G(s, side * off), h = w / 2, k = frame(K, p, yaw(s) + side * 0.5), o = side, y = leg + h / 2; claim(p, w / 2 + 2); block(p, 3, leg + h); spots.screen.push([s, side * off, leg + h / 2]);
      k.box('matte', 0, o * 0.28, y, w + 0.5, h + 0.5, 0.5, 0x101214); for (const a of [-1, 1]) { const q = a * (w / 2 - 1.2); k.box('conc', q, o * 1.6, 0.2, 2.2, 1.4, 4); truss(k, [q, o * 1.1, 0.5], [q, o * 1.1, leg + h + 0.5], 0.9, 0.9, 'd', 0x9aa0a6, 0.06); k.bar('alu', k.pos(q, o * 4.4, 0), k.pos(q, o * 1.5, leg + h * 0.6), 0.07, 0x9aa0a6); k.box('conc', q, o * 4.4, 0.1, 1.6, 0.9, 1.6); }
      k.box('paint', 0, o * 0.1, leg + h + 0.75, w + 0.5, 1, 0.5, 0x15181c); const z = -o * 0.17, U = (y0, y1, key, uv) => K.quad(key, ...[[-1, y0], [1, y0], [1, y1], [-1, y1]].map(([e, h]) => k.pos((e * o * w) / 2, z, h)), uv);
      U(leg + h + 0.3, leg + h + 1.2, 'ads', [0.2, 0, 0.2 + w / 10, 1]); U(leg, leg + h, 'led', [0, 0, 1, 1]);
    };
    mats.led = led; screen(T.wrap(-150), 1); screen(T.wrap(cT(0).apex), -Math.sign(cT(0).dir) || 1); screen(T.wrap(cT(7).sIn - 60), -Math.sign(cT(7).dir) || 1);
  }

  // ---------- carteles de frenada y DRS
  {
    const cs = T.corners, heavy = cs.filter((c, n) => c.radius < 60 && T.ahead(cs[(n - 1 + cs.length) % cs.length].sOut, c.sIn) > 200), pitSide = (s) => between(T, s, T.wrap(T.pit.entryA - 60), T.wrap(T.pit.exitB + 80));
    for (const c of heavy) for (const [i, dist] of [300, 200, 100].entries()) {
      const s = T.wrap(c.sIn - dist + 40); let side = -(Math.sign(c.dir) || 1); if (side < 0 && pitSide(s)) side = 1;
      const d = side * Math.min(T.hwAt(s) + 6, B(s, side) - 0.7), k = frame(K, pos(s, d, 0), yaw(s) + side * 0.1); k.box('paint', 0.05, 0, 1.0, 0.07, 1.34, 1.34, 0xd6d6d0, { r: 0.03 });
      for (const a of [-0.45, 0.45]) k.box('alu', 0.05, a, 0.17, 0.06, 0.5, 0.06, 0x8e9499); K.quad('sign', k.pos(0.0, 0.64, 0.36), k.pos(0.0, -0.64, 0.36), k.pos(0.0, -0.64, 1.64), k.pos(0.0, 0.64, 1.64), cell(i));
    }
    for (const z of T.drs) for (const side of [1, -1]) { if (side < 0 && pitSide(z.a)) continue; const k = frame(K, pos(z.a, side * (B(z.a, side) - 0.45), 0), yaw(z.a) + side * 0.1); k.box('matte', 0, 0, 1.75, 0.18, 1.1, 1.5, 0x0a0b0d, { r: 0.04 }); k.bar('alu', k.pos(0.02, 0, -0.2), k.pos(0.02, 0, 1.3), 0.06, 0x8e9499); K.quad('drs', k.pos(-0.1, 0.7, 1.24), k.pos(-0.1, -0.7, 1.24), k.pos(-0.1, -0.7, 2.26), k.pos(-0.1, 0.7, 2.26), cell(3)); }
    mats.drs = new THREE.MeshBasicMaterial({ map: atlas }); mats.drs.color.setScalar(night ? 2.2 : 3);
  }

  // ---------- máquinas de rescate por fuera de las curvas
  {
    let tele = 0, last = -1e9;
    for (const c of T.corners) {
      const side = -(Math.sign(c.dir) || 1), s = T.wrap(c.apex ?? c.sIn); if (c.sIn - last < 160) continue; last = c.sIn;
      // manipulador telescópico: chasis, cabina, brazo con pluma y cuatro ruedas grandes
      const s2 = T.wrap(s - 26), d2 = side * (B(s2, side) + 6.5); if (tele < 5 && id !== 'urban' && id !== 'neon' && clear(s2, side, 99, 12)) {
        const p = G(s2, d2), h2 = G(s2, d2 + side * 3)[1] - p[1], h3 = G(T.wrap(s2 + 4), d2)[1] - p[1]; if (Math.abs(h2) > 0.9 || Math.abs(h3) > 0.9 || (world.nature?.plan?.viaducts || []).some(([a, b]) => s2 > a - 15 && s2 < b + 15)) continue; tele++; spots.tele.push([s2, d2]); claim(p, 6); block(p, 2, 2.6); const k = frame(K, p, yaw(s2)), c1 = [0xe0a800, 0x2c7a3f, 0xd8571b][tele % 3];
        k.box('paint', 0, 0, 0.95, 4.6, 0.6, 1.5, 0x26292d, { r: 0.08 }); k.box('paint', -0.3, side * 0.62, 1.42, 2.6, 0.75, 0.9, c1, { r: 0.12 }); k.box('glass', 0.1, -side * 0.62, 1.95, 1.5, 1.25, 0.86, 0, { r: 0.1 }); k.box('paint', 0.1, -side * 0.62, 2.62, 1.55, 0.09, 0.92, c1, { r: 0.03 }); k.box('paint', 0.1, -side * 0.62, 1.35, 1.6, 0.35, 0.95, c1, { r: 0.05 });
        for (const a of [-1.5, 1.5]) for (const b of [-0.98, 0.98]) { k.cyl('matte', a, b, 0.62, 0.62, 0.42, 0x131416, { rx: Math.PI / 2, n: 20 }); k.cyl('paint', a, b + Math.sign(b) * 0.02, 0.62, 0.3, 0.42, 0xd9d6cc, { rx: Math.PI / 2, n: 14 }); }
        k.bar('paint', k.pos(-2.1, side * 0.05, 2.05), k.pos(3.1, side * 0.05, 2.75), 0.19, c1, 4); k.bar('alu', k.pos(3.1, side * 0.05, 2.75), k.pos(4.5, side * 0.05, 2.94), 0.13, 0xb4b9bd, 4); k.bar('matte', k.pos(4.45, side * 0.05, 2.9), k.pos(4.45, side * 0.05, 1.9), 0.02, 0x222222, 5); k.box('paint', 4.45, side * 0.05, 1.8, 0.14, 0.2, 0.14, 0xc21a1a); k.box('glow', 0.1, -side * 0.62, 2.74, 0.2, 0.12, 0.2, 0xff8a1a);
        ppl.push({ p: k.pos(-2.9, -side * 0.9, 0), yaw: yaw(s2) - side * Math.PI / 2, sit: false, cell: 13, color: 0xe8590c }, { p: k.pos(-3.6, -side * 0.6, 0), yaw: yaw(s2) - side * Math.PI / 2 + 0.6, sit: false, cell: 14, color: 0xe8590c });
      }
    }
  }
  addCrowd(scene, ppl, { seed: 21 });
  K.build(scene, mats, { noCast: ['glow', 'sign', 'ads', 'gantry', 'led', 'drs'], name: 'mobiliario' });
  world.spots = spots; return occ;
}

/** Torres de las cámaras de televisión: cams = [{ pos, s, side }], el punto de vista de cada una. El andamio queda justo debajo;
 *  la cámara, su trípode y el operador, detrás del punto de vista, para no taparlo nunca. */
export function buildCameraTowers({ T, scene, world, cams, G }) {
  const K = new Kit(T, (s, d, y) => T.pos(s, d, [0, 0, 0]).map((v, i) => v + (i === 1 ? y : 0))), ppl = [], vc = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), S = 0xaab0b5;
  for (const [n, c] of cams.entries()) {
    const gy = G(c.pos.x, c.pos.z), y = c.pos.y - gy - 1.62, o = c.side, yw = Math.atan2(T.tx[T.idx(c.s)], T.tz[T.idx(c.s)]), i = T.idx(c.s), p = [c.pos.x + T.lx[i] * o * 1.25, gy, c.pos.z + T.lz[i] * o * 1.25], k = frame(K, p, yw), H = Math.max(0.3, y);   // k: d positivo hacia la izquierda; la pista queda en -o
    for (const a of [-1.2, 1.2]) for (const b of [-1.2, 1.2]) { k.bar('alu', k.pos(a, b, -0.4), k.pos(a, b, H + (b * o > 0 ? 1.1 : 0.55)), 0.035, S, 5); k.box('matte', a, b, 0.03, 0.3, 0.08, 0.3, 0x55504a); }
    const m = Math.ceil(H / 1.9); for (let q = 0; q < m; q++) { const h0 = (H * q) / m, h1 = (H * (q + 1)) / m, z = q % 2 ? -1 : 1; for (const e of [-1.2, 1.2]) { k.bar('alu', k.pos(-1.2 * z, e, h0), k.pos(1.2 * z, e, h1), 0.024, S, 4); k.bar('alu', k.pos(e, 1.2 * z, h0), k.pos(e, -1.2 * z, h1), 0.024, S, 4); k.bar('alu', k.pos(-1.2, e, h1), k.pos(1.2, e, h1), 0.026, S, 4); k.bar('alu', k.pos(e, -1.2, h1), k.pos(e, 1.2, h1), 0.026, S, 4); } }
    k.box('wood', 0, 0, H, 2.6, 0.07, 2.6, 0x8b7a5e); for (const e of [-1.2, 1.2]) k.bar('alu', k.pos(e, -1.2, H + 0.55), k.pos(e, 1.2, H + 1.08), 0.028, S, 4); k.bar('alu', k.pos(-1.2, o * 1.2, H + 1.08), k.pos(1.2, o * 1.2, H + 1.08), 0.028, S, 4); k.box('tarp', 0, -o * 1.24, H + 0.27, 2.5, 0.52, 0.03, [0x1b1f24, 0x7a1f22, 0x1f3f66][n % 3]);
    for (let q = 0; q < Math.floor(H / 0.32); q++) k.bar('alu', k.pos(1.24, o * 0.75, 0.3 + q * 0.32), k.pos(1.24, o * 1.15, 0.3 + q * 0.32), 0.016, S, 4);
    // cámara de estudio: cuerpo, óptica larga, visor y trípode
    for (let q = 0; q < 3; q++) { const a = q * 2.094 + 0.5; k.bar('matte', k.pos(Math.cos(a) * 0.5, o * 0.35 + Math.sin(a) * 0.5, H), k.pos(0, o * 0.35, H + 1.1), 0.026, 0x16181a, 5); }
    k.cyl('matte', 0, o * 0.35, H + 1.18, 0.12, 0.16, 0x222528); k.box('matte', 0, o * 0.42, H + 1.42, 0.3, 0.32, 0.62, 0x1a1c1f, { r: 0.05 }); k.box('matte', 0, -o * 0.12, H + 1.42, 0.27, 0.27, 0.5, 0x0d0e10, { r: 0.04 }); k.cyl('matte', 0, -o * 0.4, H + 1.42, 0.13, 0.1, 0x070809, { rx: Math.PI / 2, n: 12 }); k.box('matte', 0.02, o * 0.62, H + 1.66, 0.24, 0.17, 0.12, 0x0d0e10, { r: 0.02 }); k.box('led', 0.17, o * 0.5, H + 1.56, 0.02, 0.04, 0.07, 0xff2015);
    for (const e of [-0.2, 0.2]) k.bar('matte', k.pos(e * 0.4, o * 0.6, H + 1.25), k.pos(e, o * 0.95, H + 1.08), 0.016, 0x16181a, 4);
    ppl.push({ p: k.pos(0.12, o * 1.02, H + 0.04), yaw: yw - o * Math.PI / 2, sit: false, cell: [11, 7, 13][n % 3], color: [0x20262e, 0x5b2024, 0x24405e][n % 3] });
    if (n % 2) { k.bar('alu', k.pos(-0.9, o * 1.0, H), k.pos(-0.9, o * 1.0, H + 2.6), 0.022, S, 4); for (let q = 0; q < 8; q++) { const a = (q / 8) * 6.2832, b = ((q + 1) / 8) * 6.2832, P = (t, r, h) => k.pos(-0.5 + Math.cos(t) * r, o * 0.9 + Math.sin(t) * r, H + h); K.quad('tarp', P(a, 1.3, 2.4), P(b, 1.3, 2.4), P(b, 0.02, 2.85), P(a, 0.02, 2.85), undefined, q % 2 ? 0xe9e6dd : 0x2a4a6b); } }
  }
  K.build(scene, { alu: vc({ roughness: 0.34, metalness: 0.9 }), matte: vc({ roughness: 0.6 }), wood: vc({ roughness: 0.9 }), tarp: vc({ roughness: 0.75, side: THREE.DoubleSide }), led: new THREE.MeshBasicMaterial({ vertexColors: true }) }, { noCast: ['led'], name: 'torres de cámara' });
  addCrowd(scene, ppl, { seed: 31 });
}
