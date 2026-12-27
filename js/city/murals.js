// Murales en las medianeras: ocho pinturas dibujadas en una sola textura y pegadas a los muros ciegos que se ven desde la pista.
import * as THREE from 'three';
import { STYLES } from './modules.js';

const W = 512, H = 768, TAU = Math.PI * 2;
const rnd = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
const poly = (g, P, c) => { g.fillStyle = c; g.beginPath(); P.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const disc = (g, x, y, r, c, a = 0, b = TAU) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, a, b); g.closePath(); g.fill(); };
const leaf = (g, x, y, a, l, w, c, v) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.4, -w, l, 0); g.quadraticCurveTo(l * 0.4, w, 0, 0); g.fill(); if (v) { g.strokeStyle = v; g.lineWidth = Math.max(1.5, w * 0.06); g.beginPath(); g.moveTo(l * 0.04, 0); g.lineTo(l * 0.93, 0); for (let k = 1; k < 7; k++) for (const s of [-1, 1]) { const t = k / 7.5; g.moveTo(l * t, 0); g.quadraticCurveTo(l * (t + 0.08), s * w * 0.2, l * (t + 0.13), s * w * 0.62 * Math.sin(Math.PI * Math.min(0.96, t + 0.1))); } g.stroke(); } g.restore(); };
const bird = (g, x, y, s, a, c) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.fillStyle = c; g.beginPath(); g.moveTo(46, 0); g.quadraticCurveTo(20, -14, -6, -8); g.quadraticCurveTo(-30, -60, -78, -74); g.quadraticCurveTo(-48, -36, -34, -2); g.lineTo(-86, 10); g.lineTo(-40, 8); g.lineTo(-78, 34); g.lineTo(-22, 12); g.quadraticCurveTo(-26, 52, -52, 84); g.quadraticCurveTo(6, 60, 12, 12); g.quadraticCurveTo(34, 10, 46, 0); g.fill(); g.restore(); };
const fish = (g, x, y, s, a, c1, c2, c3) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.fillStyle = c1; g.beginPath(); g.moveTo(80, 0); g.quadraticCurveTo(20, -34, -60, -3); g.lineTo(-92, -24); g.lineTo(-82, 0); g.lineTo(-92, 24); g.lineTo(-60, 3); g.quadraticCurveTo(20, 34, 80, 0); g.fill(); g.fillStyle = c2; g.beginPath(); g.moveTo(80, 0); g.quadraticCurveTo(20, -34, -60, -3); g.quadraticCurveTo(10, -10, 80, 0); g.fill(); disc(g, 60, -3, 4.5, c3); g.strokeStyle = c3; g.lineWidth = 3; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(36 - k * 15, 0, 13 - k * 1.2, -1, 1); g.stroke(); } g.restore(); };

const ART = [
  (g) => {                                              // sol y olas
    const s = ['#f3e2b8', '#f2c14e', '#ec8f3c', '#d9593a', '#a8383b']; g.fillStyle = '#23566b'; g.fillRect(0, 0, W, H); for (let k = 0; k < 24; k++) if (k % 2) { g.fillStyle = '#2c6b80'; g.beginPath(); g.moveTo(256, 330); g.arc(256, 330, 900, k / 24 * TAU, (k + 1) / 24 * TAU); g.fill(); }
    s.slice().reverse().forEach((c, k) => disc(g, 256, 330, 210 - k * 38, c)); const w = ['#f3ead6', '#7fb9b0', '#3f8f84', '#1f6270', '#f2c14e', '#17404f'];
    w.forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 4) g.lineTo(x, 430 + k * 58 + Math.sin(x / 512 * TAU * 2 + k * 1.3) * 22); g.lineTo(W, H); g.fill(); }); for (const [x, y, z] of [[110, 120, 0.4], [400, 90, 0.55], [330, 190, 0.3]]) bird(g, x, y, z, -0.5, '#f3ead6');
  },
  (g, r) => {                                           // banco de sardinas
    g.fillStyle = '#14324a'; g.fillRect(0, 0, W, H); for (let k = 0; k < 40; k++) { g.strokeStyle = k % 3 ? '#1d4660' : '#28607a'; g.lineWidth = 5; g.beginPath(); for (let x = 0; x <= W; x += 8) g.lineTo(x, k * 20 + Math.sin(x * 0.02 + k * 0.5) * 7); g.stroke(); }
    for (let k = 0; k < 9; k++) for (let i = 0; i < 4; i++) { const x = i * 158 - 40 + (k % 2) * 76, y = 50 + k * 84 + Math.sin(x * 0.012) * 26; fish(g, x, y, 0.86, Math.cos(x * 0.012) * 0.3, ['#dfe6e4', '#b9cfd2', '#e8a23c', '#d9593a'][r() < 0.12 ? 2 + (r() * 2 | 0) : (k + i) % 2], '#3c7d97', '#14324a'); }
  },
  (g, r) => {                                           // hojas y flor de jacaranda
    g.fillStyle = '#e2b25a'; g.fillRect(0, 0, W, H); disc(g, 256, 290, 190, '#f0d79a'); const c = ['#1f4a3a', '#2f6b4f', '#4c8a5c', '#163529', '#7aa566'];
    for (let k = 0; k < 26; k++) { const a = -Math.PI / 2 + (k / 25 - 0.5) * 3.4, b = k % 2; leaf(g, 256, 790, a, 420 + b * 190 + r() * 90, 46 + r() * 22, c[k % 5], b ? '#8fb77a' : '#0f2a20'); }
    for (let k = 0; k < 34; k++) { const a = r() * TAU, d = Math.sqrt(r()) * 180, x = 256 + Math.cos(a) * d, y = 250 + Math.sin(a) * d * 0.9, s = 16 + r() * 20; for (let q = 0; q < 5; q++) disc(g, x + Math.cos(q * 1.257 + a) * s * 0.7, y + Math.sin(q * 1.257 + a) * s * 0.7, s * 0.62, ['#7a5bb0', '#9478c8', '#5d4192'][k % 3]); disc(g, x, y, s * 0.32, '#f2e3a0'); }
  },
  (g) => {                                              // faro
    g.fillStyle = '#d9593a'; g.fillRect(0, 0, W, H); for (let k = 0; k < 20; k++) if (k % 2) { g.fillStyle = '#e8804a'; g.beginPath(); g.moveTo(256, 190); g.arc(256, 190, 900, k / 20 * TAU, (k + 1) / 20 * TAU); g.fill(); }
    disc(g, 256, 190, 128, '#f2c14e'); disc(g, 256, 190, 92, '#f7e3a8'); poly(g, [[210, 236], [302, 236], [338, 640], [174, 640]], '#f3ead6'); for (let k = 0; k < 3; k++) { const y = 290 + k * 124, a = 0.09; poly(g, [[256 - 46 - (y - 236) * a, y], [256 + 46 + (y - 236) * a, y], [256 + 46 + (y - 176) * a, y + 60], [256 - 46 - (y - 176) * a, y + 60]], '#1f3b57'); }
    g.fillStyle = '#1f3b57'; g.fillRect(196, 226, 120, 14); g.fillRect(222, 150, 68, 76); g.fillStyle = '#f7e3a8'; g.fillRect(232, 160, 48, 60); poly(g, [[212, 150], [300, 150], [256, 104]], '#1f3b57'); poly(g, [[0, 690], [120, 610], [250, 640], [390, 600], [512, 680], [512, 768], [0, 768]], '#2b2430'); for (let k = 0; k < 5; k++) { g.fillStyle = ['#3f8f84', '#f3ead6', '#2c6b80', '#7fb9b0', '#1f3b57'][k]; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 4) g.lineTo(x, 676 + k * 19 + Math.abs(Math.sin(x * 0.026 + k)) * -15); g.lineTo(W, H); g.fill(); }
  },
  (g, r) => {                                           // golondrinas
    const G = g.createLinearGradient(0, 0, 0, H); G.addColorStop(0, '#3f8f9c'); G.addColorStop(1, '#bfdcd2'); g.fillStyle = G; g.fillRect(0, 0, W, H); for (let k = 0; k < 11; k++) { const x = r() * W, y = 60 + r() * 640, s = 40 + r() * 60; for (let q = 0; q < 4; q++) disc(g, x + (q - 1.5) * s * 0.75, y, s * (q % 3 ? 0.72 : 0.5), ['#f3ead6', '#dcebe2'][k % 2], Math.PI, TAU); }
    for (const [x, y, s, a] of [[300, 180, 2.0, -0.6], [150, 400, 1.6, -0.35], [380, 520, 2.3, -0.8], [130, 640, 1.1, -0.2], [440, 330, 0.9, -0.5]]) { bird(g, x + 9, y + 12, s, a, '#2d6f7c'); bird(g, x, y, s, a, '#17283c'); disc(g, x + 30 * s * Math.cos(a), y + 30 * s * Math.sin(a), 9 * s, '#d9593a'); }
  },
  (g, r) => {                                           // círculos y cuartos
    const c = ['#d9593a', '#1f3b57', '#f2c14e', '#3f8f84', '#f3ead6', '#e8a8a0', '#2c6b80']; const q = 128; for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) { const x = i * q, y = j * q, p = () => c[Math.floor(r() * 7)]; g.fillStyle = p(); g.fillRect(x, y, q, q); const t = Math.floor(r() * 4), cx = x + (t & 1) * q, cy = y + (t >> 1) * q; g.save(); g.beginPath(); g.rect(x, y, q, q); g.clip(); if (r() < 0.62) for (const rr of [128, 92, 56, 24]) disc(g, cx, cy, rr, p()); else { for (const rr of [60, 40, 18]) disc(g, x + 64, y + 64, rr, p()); } g.restore(); }
  },
  (g) => {                                              // cartel de carreras
    g.fillStyle = '#efe2c4'; g.fillRect(0, 0, W, H); poly(g, [[0, 0], [512, 0], [512, 330], [0, 520]], '#c7402f'); for (let k = 0; k < 7; k++) poly(g, [[0, 520 - k * 26], [512, 330 - k * 52], [512, 330 - k * 52 + 9], [0, 520 - k * 26 + 5]], '#e8a23c');
    g.save(); g.translate(262, 420); g.rotate(-0.12); g.fillStyle = '#17283c'; g.beginPath(); g.moveTo(-210, 30); g.quadraticCurveTo(-150, -42, -40, -44); g.quadraticCurveTo(-10, -84, 40, -46); g.quadraticCurveTo(170, -40, 222, 26); g.lineTo(222, 44); g.lineTo(-210, 48); g.fill(); disc(g, -16, -62, 24, '#f3ead6'); g.fillStyle = '#17283c'; g.fillRect(-20, -70, 32, 12); for (const x of [-128, 136]) { disc(g, x, 40, 54, '#101419'); disc(g, x, 40, 30, '#b9b2a0'); disc(g, x, 40, 9, '#101419'); } disc(g, 44, 2, 33, '#f3ead6'); g.fillStyle = '#17283c'; g.font = '900 46px "Titillium Web", Arial'; g.textAlign = 'center'; g.fillText('7', 44, 18); g.restore();
    g.fillStyle = '#17283c'; g.textAlign = 'center'; g.font = '900 88px "Titillium Web", Arial'; g.fillText('PUERTO', 256, 630, 460); g.fillText('ALBA', 256, 712, 460); g.fillStyle = '#efe2c4'; g.font = '900 44px "Titillium Web", Arial'; g.fillText('GRAN PREMIO', 256, 84, 420);
  },
  (g, r) => {                                           // regata
    g.fillStyle = '#e9d6b0'; g.fillRect(0, 0, W, H); disc(g, 370, 170, 84, '#e8804a'); const c = ['#f7f1e2', '#d9593a', '#2c6b80', '#f2c14e', '#1f3b57', '#7fb9b0']; const b = (x, y, s, k) => { poly(g, [[x, y], [x, y - 230 * s], [x + 104 * s, y]], c[k % 6]); poly(g, [[x - 8 * s, y], [x - 8 * s, y - 200 * s], [x - 70 * s, y]], c[(k + 2) % 6]); poly(g, [[x - 84 * s, y + 9 * s], [x + 116 * s, y + 9 * s], [x + 84 * s, y + 36 * s], [x - 60 * s, y + 36 * s]], '#3a2a24'); };
    for (let j = 0; j < 5; j++) { const y = 320 + j * 100, s = 0.55 + j * 0.22; g.fillStyle = ['#9cc4bd', '#6aa7a6', '#3f8f8f', '#2c6b80', '#1f4a63'][j]; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 4) g.lineTo(x, y + Math.sin(x * 0.018 + j * 2) * 9); g.lineTo(W, H); g.fill(); for (let i = 0; i < 4 - (j >> 1); i++) b(50 + i * (150 + j * 34) + r() * 50, y + 4, s, j * 3 + i); }
  },
];
let mat = null;
function material() {
  if (mat) return mat; const c = document.createElement('canvas'); c.width = W * 4; c.height = H * 2; const g = c.getContext('2d');
  ART.forEach((f, k) => { g.save(); g.translate((k % 4) * W, (k >> 2) * H); g.beginPath(); g.rect(0, 0, W, H); g.clip(); f(g, rnd(k * 77 + 5)); // desgaste: desconchones, chorretes y pintura apagada
    const r = rnd(k + 91); for (let q = 0; q < 700; q++) { g.fillStyle = `rgba(${r() < 0.5 ? '214,202,178' : '60,52,44'},${0.03 + r() * 0.07})`; const s = 2 + r() * r() * 34; g.beginPath(); g.ellipse(r() * W, r() * H, s, s * (0.4 + r()), r() * 3, 0, TAU); g.fill(); }
    for (let q = 0; q < 26; q++) { const x = r() * W, l = 60 + r() * 300, G = g.createLinearGradient(0, 0, 0, l); G.addColorStop(0, 'rgba(50,42,34,0.2)'); G.addColorStop(1, 'rgba(50,42,34,0)'); g.fillStyle = G; g.fillRect(x, 0, 2 + r() * 7, l); } g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, color: 0xcfcac2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); return mat;
}
// lots: solares construidos ({ res, dist, y, h }); mira que el muro no lo tape el vecino y pinta la parte que asoma
export function murals(scene, lots, { max = 60, dist = 230, seed = 3 } = {}) {
  const r = rnd(seed), P = [], N = [], U = [], I = [], inside = (l, x, z) => { let c = false; const p = l.poly; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  let n = 0, last = -1; const L = lots.filter((l) => l.dist < dist + 60).sort((a, b) => a.dist - b.dist), put = [];
  const H2 = new Map(), key = (x, z) => Math.floor(x / 40) * 10007 + Math.floor(z / 40); for (const l of L) { const k = key(l.res.cx, l.res.cz); let a = H2.get(k); if (!a) H2.set(k, a = []); a.push(l); }
  const cerca = (x, z) => { const o = []; for (let i = -40; i <= 40; i += 40) for (let j = -40; j <= 40; j += 40) o.push(...(H2.get(key(x + i, z + j)) || [])); return o; };
  for (const l of L) {
    if (l.dist > dist || n >= max) continue;
    for (const f of l.res.faces) {
      if (f.st !== STYLES.ciega.id || f.L < 7.5) continue; const mx = (f.ax + f.bx) / 2 + f.nx * 1.6, mz = (f.az + f.bz) / 2 + f.nz * 1.6; if (put.some(([a, b]) => Math.hypot(a - mx, b - mz) < 42)) continue; let y0 = l.y + 1.2; const top = l.y + l.h - 1.1;
      for (const q of cerca(mx, mz)) if (q !== l && Math.hypot(q.res.cx - mx, q.res.cz - mz) < 40 && inside(q, mx, mz)) y0 = Math.max(y0, q.y + q.h + (q.res.floors > 3 ? 1.6 : 4));
      const h = top - y0; if (h < 8.5 ) continue; put.push([mx, mz]); let k = Math.floor(r() * 8); if (k === last) k = (k + 3) % 8; last = k;
      const w = Math.min(f.L - 0.9, h / 1.35), hh = Math.min(h, w * 1.5), y = y0 + (h - hh) * (r() < 0.5 ? 1 : 0.5), t0 = 0.5 - w / f.L / 2, t1 = 0.5 + w / f.L / 2, X = (t) => [f.ax + (f.bx - f.ax) * t + f.nx * 0.05, f.az + (f.bz - f.az) * t + f.nz * 0.05], a = X(t0), b = X(t1), e = 0.004;
      const u0 = (k % 4) / 4 + e, u1 = (k % 4 + 1) / 4 - e, v1 = 1 - (k >> 2) / 2 - e, v0 = v1 - 0.5 * (hh / w / 1.5) + 2 * e, q = P.length / 3;
      P.push(a[0], y, a[1], b[0], y, b[1], b[0], y + hh, b[1], a[0], y + hh, a[1]); for (let j = 0; j < 4; j++) N.push(f.nx, 0, f.nz); U.push(u0, v0, u1, v0, u1, v1, u0, v1); I.push(q, q + 1, q + 2, q, q + 2, q + 3); n++;
    }
  }
  if (!n) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, material()); m.name = 'murales'; m.receiveShadow = true; m.userData.dynamic = m.userData.noOcclude = true; m.matrixAutoUpdate = false; m.raycast = () => {}; scene.add(m); return m;
}
