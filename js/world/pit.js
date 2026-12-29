// Edificio de boxes, garajes, muros de equipo, podio, torre de control y mecánicos de las paradas.
// Tres plantas: garajes, oficinas con balcón y Paddock Club bajo una cubierta en voladizo. Casi todo sale en una malla por material.
import * as THREE from 'three';
import { TEAMS } from '../teams.js';
import { surface } from '../render/materials.js';
import { Kit, Sweep, glassMaterial } from './kit.js';
import { addCrowd } from './crowd.js';
import { roundBox } from './barriers.js';

const ACC = { cascade: 0x008168, duna: 0xc9701a, gp: 0xb3231f, urban: 0x9c2a22, coast: 0x1c6d86, mount: 0x7c1f1c, forest: 0x2c5238, night: 0xb08a4a, neon: 0x8a2320 };
const rnd = (a) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const F = '"Titillium Web", Arial, sans-serif';

// rótulos de los once equipos en una sola imagen: a la izquierda el dintel, a la derecha el panel del fondo del garaje
function teamAtlas() {
  const W = 2048, H = 1536, R = H / 12, c = canvas(W, H), g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  TEAMS.forEach((t, k) => {
    const y = k * R; g.save(); g.beginPath(); g.rect(0, y, W, R); g.clip();
    g.fillStyle = '#101215'; g.fillRect(0, y, 1024, R); g.fillStyle = t.c1; g.beginPath(); g.moveTo(0, y); g.lineTo(150, y); g.lineTo(100, y + R); g.lineTo(0, y + R); g.fill(); g.fillStyle = t.c2; g.beginPath(); g.moveTo(162, y); g.lineTo(186, y); g.lineTo(136, y + R); g.lineTo(112, y + R); g.fill();
    g.fillStyle = '#f3f3f0'; g.font = `900 ${R * 0.6}px ${F}`; g.fillText(t.name.toUpperCase(), 590, y + R * 0.54, 780);
    const gr = g.createLinearGradient(1024, 0, W, 0); gr.addColorStop(0, t.c1); gr.addColorStop(1, '#0d0f12'); g.fillStyle = gr; g.fillRect(1024, y, 1024, R); g.fillStyle = t.c2; g.fillRect(1024, y + R - 9, 1024, 9);
    g.globalAlpha = 0.16; g.fillStyle = '#fff'; g.font = `900 ${R * 1.5}px ${F}`; g.fillText(t.short, 1760, y + R * 0.6); g.globalAlpha = 1; g.fillStyle = '#fff'; g.font = `900 ${R * 0.62}px ${F}`; g.fillText(t.short, 1400, y + R * 0.52, 620); g.restore();
  });
  // última fila: el juego
  g.fillStyle = '#c8102e'; g.fillRect(0, 11 * R, 1024, R); g.fillStyle = '#fff'; g.font = `900 ${R * 0.66}px ${F}`; g.fillText('F1 AI MANAGER', 512, 11.54 * R); g.fillStyle = '#0d1016'; g.fillRect(1024, 11 * R, 1024, R); g.fillStyle = '#fff'; g.fillText('F1 AI MANAGER', 1536, 11.54 * R); g.fillStyle = '#c8102e'; g.fillRect(1024, 12 * R - 10, 1024, 10);
  return tex(c);
}
const teamUV = (k, right) => [right ? 0.5 : 0, 1 - (k + 1) / 12, right ? 1 : 0.5, 1 - k / 12];
// ocho pantallas de telemetría en una imagen (4 × 2)
function screens() {
  const c = canvas(1024, 384), g = c.getContext('2d'), r = rnd(91); g.fillStyle = '#05070b'; g.fillRect(0, 0, 1024, 384);
  for (let k = 0; k < 8; k++) {
    const x = (k % 4) * 256, y = (k >> 2) * 192; g.save(); g.beginPath(); g.rect(x + 3, y + 3, 250, 186); g.clip(); g.fillStyle = k % 3 === 1 ? '#0a1626' : '#080b10'; g.fillRect(x, y, 256, 192); g.fillStyle = '#1d2836'; g.fillRect(x, y, 256, 20);
    if (k % 4 === 0) for (let i = 0; i < 11; i++) { g.fillStyle = TEAMS[(i * 3) % 11].c1; g.fillRect(x + 10, y + 28 + i * 14, 6, 10); g.fillStyle = '#d9dee4'; g.fillRect(x + 24, y + 30 + i * 14, 30 + r() * 20, 6); g.fillStyle = i % 3 ? '#8b95a1' : '#58d06a'; g.fillRect(x + 120, y + 30 + i * 14, 40, 6); g.fillStyle = '#8b95a1'; g.fillRect(x + 180, y + 30 + i * 14, 50, 6); }
    else if (k % 4 === 1) { g.strokeStyle = '#4fb3ff'; g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.283, R = 52 + 18 * Math.sin(a * 3 + 1) + 9 * Math.sin(a * 5); g.lineTo(x + 128 + Math.cos(a) * R * 1.4, y + 108 + Math.sin(a) * R * 0.95); } g.stroke(); for (let i = 0; i < 9; i++) { g.fillStyle = TEAMS[i].c1; g.beginPath(); g.arc(x + 60 + r() * 140, y + 50 + r() * 110, 5, 0, 7); g.fill(); } }
    else for (let q = 0; q < 3; q++) { g.strokeStyle = ['#ffd54a', '#55e07a', '#ff5a5a', '#62b7ff'][(q + k) % 4]; g.lineWidth = 2.4; g.beginPath(); let v = r(); for (let i = 0; i <= 60; i++) { v += (r() - 0.5) * 0.35; v = Math.max(0, Math.min(1, v)); g.lineTo(x + 8 + i * 4, y + 34 + q * 52 + v * 40); } g.stroke(); }
    g.restore();
  }
  return tex(c);
}
const scrUV = (k) => { const x = (k % 4) / 4, y = 1 - ((k >> 2) % 2) / 2; return [x + 0.004, y - 0.49, x + 0.246, y - 0.01]; };

export function buildPit({ T, scene, world, pos, quality, night, sunset }) {
  const pit = T.pit, r = rnd(17), K = new Kit(T, pos), W = new Sweep(pos), id = T.id, lit = night ? 1 : sunset ? 0.7 : 0.35;
  const bA = T.wrap(pit.boxes[0].s - 40), bLen = T.ahead(bA, T.wrap(pit.boxes[pit.boxes.length - 1].s + 40)), bB = bA + bLen, BX = pit.boxes.map((b) => bA + T.ahead(bA, b.s)), sP = (BX[(BX.length >> 1) - 1] + BX[BX.length >> 1]) / 2;
  const vc = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), glow = (k) => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.color.setScalar(k); return m; };
  const atlas = teamAtlas(), scrT = screens(), scrM = new THREE.MeshBasicMaterial({ map: scrT, side: THREE.DoubleSide }); scrM.color.setScalar(night ? 1.6 : 2.2);
  const signM = new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: night ? 1.1 : 0.5, roughness: 0.35, side: THREE.DoubleSide });
  const DS = THREE.DoubleSide, mats = {
    panel: surface('hormigon', { color: 0xcfcdc7, rough: 1.2, side: DS, size: 4, macro: 0.1 }), conc: surface('hormigon_panel', { color: 0xa39f96, side: DS }), clad: surface('panel_metal', { color: 0x4a4f55, size: 4, side: DS, macro: 0.08 }), soffit: surface('chapa', { color: 0x8f9396, size: 3, side: DS, macro: 0.05, rough: 0.9 }),
    deck: surface('losa', { color: 0x9b958b, side: DS }), shut: surface('chapa', { color: 0xa9adb0, size: 1.7, side: DS, macro: 0.05 }), roof: surface('chapa', { color: 0xb9bdc0, size: 3.4, side: DS }), accent: new THREE.MeshStandardMaterial({ color: ACC[id] || ACC.gp, roughness: 0.35, metalness: 0.2, side: DS }),
    glass: glassMaterial({ night }), rail: new THREE.MeshStandardMaterial({ color: 0x9fb4bb, transparent: true, opacity: 0.22, roughness: 0.04, metalness: 0.2, depthWrite: false, side: DS }),
    epoxy: new THREE.MeshStandardMaterial({ color: 0x8b8f93, roughness: 0.16, side: DS }), wall: new THREE.MeshStandardMaterial({ color: 0xc9ccce, roughness: 0.55, side: DS }),
    paint: vc({ roughness: 0.4 }), matte: vc({ roughness: 0.85 }), metal: vc({ roughness: 0.32, metalness: 0.85 }), rubber: vc({ roughness: 0.9 }), floor: vc({ roughness: 0.5, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), glow: glow(night ? 7 : 5), led: glow(night ? 3 : 1.6), sign: signM, scr: scrM,
  };
  // ---- suelo, fachada de garajes y forjados
  W.strip('deck', bA, bLen, [-34, 0.02], [-52, 0.02]);
  const slab = (dF, y0, y1, top) => { W.strip(top, bA, bLen, [dF, y1], [-52.6, y1]); W.strip('soffit', bA, bLen, [dF, y0], [-52.6, y0]); W.strip('panel', bA, bLen, [dF, y0], [dF, y1]); W.strip('panel', bA, bLen, [-52.6, y0], [-52.6, y1]); };
  slab(-31.4, 6.05, 6.5, 'deck'); slab(-30.4, 10.35, 10.8, 'deck');
  W.strip('clad', bA, bLen, [-33.75, 4.5], [-33.75, 6.05]); W.strip('clad', bA, bLen, [-33.75, 4.5], [-34.6, 4.5]);
  for (let s = bA + 2.1; s < bB; s += 4.25) { K.box('glow', s, -32.6, 6.02, 0.9, 0.04, 0.12, 0xfff0da); K.box('glow', s, -31.9, 10.32, 0.9, 0.04, 0.12, 0xfff0da); }
  W.strip('glass', bA, bLen, [-34.9, 6.5], [-34.9, 10.35]); W.strip('glass', bA, bLen, [-35, 10.8], [-33.7, 14.95]);
  W.strip('panel', bA, bLen, [-52.3, 0], [-52.3, 6.05]); W.strip('glass', bA, bLen, [-52.4, 6.5], [-52.4, 10.35]); W.strip('clad', bA, bLen, [-52.4, 10.8], [-52.4, 12]); W.strip('glass', bA, bLen, [-52.4, 12], [-52.4, 15]);
  // ---- cubierta: ala fina que vuela sobre la terraza, con el canto del color del circuito
  const top = [[-26.4, 16.35], [-26.4, 16.7], [-38, 17.0], [-53.8, 16.1], [-53.8, 15.6], [-34, 15.0]];
  W.strip('accent', bA - 1.5, bLen + 3, top[0], top[1]); W.strip('roof', bA - 1.5, bLen + 3, top[1], top[2]); W.strip('roof', bA - 1.5, bLen + 3, top[2], top[3]); W.strip('accent', bA - 1.5, bLen + 3, top[3], top[4]); W.strip('soffit', bA - 1.5, bLen + 3, top[4], top[5]); W.strip('soffit', bA - 1.5, bLen + 3, top[5], top[0]);
  for (const s of [bA - 1.5, bB + 1.5]) { W.face('accent', pos(s, ...top[0]), pos(s, ...top[5]), pos(s, ...top[2]), pos(s, ...top[1])); W.face('accent', pos(s, ...top[5]), pos(s, ...top[4]), pos(s, ...top[3]), pos(s, ...top[2])); }
  for (let s = bA + 4.25; s < bB; s += 8.5) K.box('glow', s, -30, 15.62, 4.2, 0.05, 0.1, 0xfff0da, { rx: -0.178 });
  { const e = []; for (let s = bA - 1.5; s <= bB + 1.6; s += 3) { const p = pos(s, -26.36, 16.35); e.push([p[0], p[1], p[2], pos(s, -26.36, 0)[1]]); } (world.eaves ||= []).push(e); }   // agua que chorrea del alero (rain.js)
  // puntales en V de la terraza a la cubierta, montantes finos y barandillas
  for (let s = bA + 8.5; s < bB - 4; s += 17) { if (Math.abs(s - sP) < 9) continue; for (const o of [-2.1, 2.1]) K.bar('metal', pos(s, -30.9, 10.8), pos(s + o, -28.4, 16.05), 0.1, 0xc9cdd0, 8); K.box('panel', s, -31, 8.4, 0.4, 3.9, 0.4); }
  for (let s = bA + 1.6; s < bB; s += 3.2) K.box('paint', s, -33.95, 12.85, 0.07, 4.3, 0.75, 0xd6d8d9, { rx: 0.3 });
  for (const [d, y] of [[-31.55, 6.5], [-30.55, 10.8]]) { W.strip('rail', bA, bLen, [d, y + 0.08], [d, y + 1.08]); W.strip('steel', bA, bLen, [d + 0.03, y + 1.06], [d - 0.03, y + 1.12]); W.strip('steel', bA, bLen, [d + 0.03, y + 1.12], [d - 0.03, y + 1.06]); for (let s = bA; s <= bB; s += 2) K.box('metal', s, d, y + 0.55, 0.05, 1.1, 0.03, 0xb9bdc0); }
  mats.steel = new THREE.MeshStandardMaterial({ color: 0xc4c8cb, metalness: 0.85, roughness: 0.3, side: DS });
  // extremos: testero de hormigón con ventana y núcleo de escalera acristalado
  for (const [s, o] of [[bA, -1], [bB, 1]]) {
    W.face('panel', pos(s, -33.75, 0), pos(s, -52.6, 0), pos(s, -52.6, 15.5), pos(s, -33.75, 15));
    const a = s + o * 0.6, b = s + o * 7.5; for (const [p, q] of [[[a, -39], [b, -39]], [[b, -39], [b, -47]], [[b, -47], [a, -47]]]) W.face('glass', pos(p[0], p[1], 0), pos(q[0], q[1], 0), pos(q[0], q[1], 17.4), pos(p[0], p[1], 17.4));
    K.box('panel', s + o * 4.2, -43, 17.7, 8.2, 0.6, 9.4); for (const d of [-38.9, -47.1]) K.box('panel', b, d, 8.8, 0.5, 17.6, 0.5);
  }
  // tramos sin equipo: persianas entre pilares, y una entrada acristalada
  { const spans = []; let a = bA; for (const b of BX) { spans.push([a, b - 8]); a = b + 8; } spans.push([a, bB]);
    for (const [p, q] of spans) { const L = q - p; if (L < 2) continue; const n = Math.max(1, Math.round(L / 6)), w = L / n;
      for (let k = 0; k < n; k++) { const g = k === n >> 1 && n > 1; W.strip(g ? 'glass' : 'shut', p + k * w, w, [-34.3, 0], [-34.3, 4.5]); if (k) K.box('panel', p + k * w, -34.05, 2.25, 0.55, 4.5, 0.6); if (!g) K.box('metal', p + (k + 0.5) * w, -34.22, 0.25, w - 0.6, 0.09, 0.05, 0x8d9296); } } }
  for (const b of BX) for (const o of [-8.35, 8.35]) K.box('panel', b + o, -33.95, 2.25, 0.7, 4.5, 0.7);
  // azotea: máquinas de clima, placas solares y antenas
  for (let s = bA + 14; s < bB - 12; s += 30) { K.box('matte', s, -48, 17.4, 6, 1.9, 3.2, 0x8f9599, { r: 0.08 }); for (const o of [-1.6, 1.6]) K.cyl('matte', s + o, -48, 18.42, 0.75, 0.16, 0x33373a, { n: 16 }); K.box('matte', s + 6, -49, 17.0, 2.6, 1.2, 2, 0xa8adb0, { r: 0.06 }); for (let k = 0; k < 5; k++) K.box('metal', s + 9.5 + k * 3.1, -43, 17.25, 2.9, 0.06, 1.7, 0x10182b, { rx: 0.2 }); }
  // ---- entradas por el paddock, con el color de cada equipo
  TEAMS.forEach((t, k) => { K.box('paint', BX[k], -52.6, 3.0, 6.2, 0.16, 1.6, t.c1); for (const o of [-3, 3]) K.box('paint', BX[k] + o, -52.55, 1.5, 0.18, 3, 0.9, t.c1); W.face('glass', pos(BX[k] - 2.8, -52.4, 0), pos(BX[k] + 2.8, -52.4, 0), pos(BX[k] + 2.8, -52.4, 2.9), pos(BX[k] - 2.8, -52.4, 2.9)); K.quad('sign', pos(BX[k] - 6, -52.45, 3.9), pos(BX[k] + 6, -52.45, 3.9), pos(BX[k] + 6, -52.45, 5.4), pos(BX[k] - 6, -52.45, 5.4), teamUV(k, false)); });
  const sg = (key, s, d, y0, y1, L, uv, c) => K.quad(key, pos(s + L / 2, d, y0), pos(s - L / 2, d, y0), pos(s - L / 2, d, y1), pos(s + L / 2, d, y1), uv, c);
  // ---- garajes
  const crew = [];
  TEAMS.forEach((t, k) => {
    const b = BX[k], c1 = t.c1, c2 = t.c2, light = new THREE.Color(c1).getHSL({}).l > 0.6, dark = light ? c2 : c1;
    sg('sign', b, -33.7, 4.72, 5.86, 9.6, teamUV(k, false)); for (const o of [-6.6, 6.6]) K.box('paint', b + o, -33.7, 5.28, 3, 1.14, 0.08, c1); K.box('led', b, -33.62, 4.56, 16, 0.07, 0.06, c2);
    W.strip('epoxy', b - 8, 16, [-34, 0.03], [-44, 0.03]); W.strip('wall', b - 8, 16, [-44, 0], [-44, 4.5]); W.strip('clad', b - 8, 16, [-34.4, 4.5], [-44, 4.5]);
    for (const e of [-8, 8]) { W.face('wall', pos(b + e, -34, 0), pos(b + e, -44, 0), pos(b + e, -44, 4.5), pos(b + e, -34, 4.5)); const q = e * 0.994; K.box('matte', b + q, -39, 0.5, 0.05, 1, 10, 0x22262a); K.box('paint', b + q, -39, 1.55, 0.06, 0.34, 10, c1); K.box('paint', b + q, -39, 1.8, 0.06, 0.07, 10, c2); }
    sg('sign', b, -43.93, 2.35, 3.85, 12, teamUV(k, true));
    // iluminación: marcos de luz sobre cada coche; cercha con pantallas
    for (const u of [-4.5, 4.5]) { for (const o of [-1.7, 1.7]) K.box('glow', b + u + o, -39.3, 4.12, 0.1, 0.06, 7.2, 0xf4f8ff); for (const o of [-3.6, 3.6]) K.box('glow', b + u, -39.3 + o, 4.12, 3.5, 0.06, 0.1, 0xf4f8ff); K.box('metal', b + u, -39.3, 4.22, 3.7, 0.08, 7.5, 0x2a2e33);
      for (const o of [-1.45, 1.45]) K.box('floor', b + u + o, -39.7, 0.045, 0.1, 0.02, 7.4, dark); K.box('floor', b + u, -43.4, 0.045, 3, 0.02, 0.1, dark); K.box('floor', b + u, -36.0, 0.045, 3, 0.02, 0.1, dark); }
    K.box('metal', b, -36.2, 3.9, 15.6, 0.14, 0.14, 0x30343a); for (const u of [-5.6, -3.6, -1, 1, 3.6, 5.6]) { K.box('matte', b + u, -36.25, 3.35, 1.2, 0.72, 0.07, 0x0b0d10, { r: 0.02 }); sg('scr', b + u, -36.2, 3.02, 3.68, 1.12, scrUV((k + ((u + 6) | 0)) % 8)); }
    // muebles: armarios, bancos, carros de herramienta, estanterías con mantas, morros y alerones de repuesto
    for (const u of [-5.4, 5.4]) { K.box('paint', b + u, -43.35, 0.5, 4.2, 1, 1, dark, { r: 0.03 }); K.box('metal', b + u, -43.35, 1.03, 4.3, 0.06, 1.1, 0xb9bec4); for (let i = 0; i < 6; i++) K.box('matte', b + u - 1.75 + i * 0.7, -42.83, 0.55, 0.62, 0.8, 0.02, 0x16181b); for (let i = 0; i < 3; i++) sg('scr', b + u - 1.2 + i * 1.2, -43.7, 1.25, 1.85, 1.0, scrUV((i * 3 + k) % 8)); }
    for (const u of [-7.35, 7.35]) for (const d of [-36.6, -39.4]) { K.box('paint', b + u, d, 0.6, 0.75, 1.05, 1.5, light ? c1 : c1, { r: 0.05 }); K.box('metal', b + u, d, 1.15, 0.8, 0.05, 1.55, 0xc3c8cc); for (let i = 0; i < 4; i++) K.box('metal', b + u * 0.947, d, 0.25 + i * 0.23, 0.02, 0.03, 1.2, 0xd5d9dc); }
    for (const y of [0.08, 1.02, 1.96]) K.box('metal', b, -43.4, y, 3.4, 0.05, 0.8, 0x54595f); for (const o of [-1.7, 1.7]) K.box('metal', b + o, -43.4, 1.05, 0.06, 2.1, 0.8, 0x54595f);
    for (let i = 0; i < 4; i++) for (let h = 0; h < 2; h++) K.cyl('rubber', b - 1.25 + i * 0.83, -43.4, 0.46 + h * 0.94, 0.36, 0.38, (i + h) % 2 ? 0x141416 : new THREE.Color(c1).multiplyScalar(0.6).getHex(), { rx: Math.PI / 2, n: 20 });
    for (const o of [-1, 1]) { const u = o * 1.4; for (let h = 0; h < 3; h++) K.cyl('rubber', b + u, -35.4 - (h % 2) * 0.02, 0.2 + h * 0.37, 0.36, 0.35, h === 1 ? 0x17171a : new THREE.Color(c1).multiplyScalar(0.55).getHex(), { n: 20 }); }
    // brazo sobre la plaza: mangueras de las pistolas y semáforo del piloto
    for (const u of [-3.1, 3.1]) { K.box('paint', b + u, -29.7, 4.42, 0.16, 0.26, 8.1, dark); K.box('metal', b + u, -29.7, 4.2, 0.06, 0.1, 7.8, 0x9aa0a5); for (const o of [-26.4, -30]) { K.cyl('metal', b + u, o, 4.05, 0.13, 0.3, 0x2a2d31, { rz: Math.PI / 2 }); K.bar('rubber', pos(b + u, o, 3.95), pos(b + u, o + 0.05, 2.35), 0.018, 0xd9a400, 5); K.box('matte', b + u, o + 0.05, 2.28, 0.09, 0.24, 0.12, 0x1b1d20); } }
    K.box('paint', b, -25.75, 4.42, 6.4, 0.22, 0.22, dark); K.box('matte', b + 3.4, -25.75, 3.75, 0.5, 1.0, 0.24, 0x101214, { r: 0.05 }); K.box('led', b + 3.14, -25.75, 3.5, 0.03, 0.2, 0.16, 0x28ff6a); K.box('glow', b, -25.7, 4.28, 5.8, 0.04, 0.08, 0xffffff);
    // la plaza pintada: contorno, rayas de parada de los ejes y número de cables
    const m = pit.d - 3.5; for (const o of [-1.15, 1.15]) K.box('floor', b, m + o, 0.022, 7.2, 0.012, 0.09, c1); for (const o of [-3.55, 3.55]) K.box('floor', b + o, m, 0.022, 0.1, 0.012, 2.4, c1); for (const o of [-1.8, 1.8]) for (const q of [-0.95, 0.95]) { K.box('floor', b + o + 0.42, m + q, 0.022, 0.07, 0.012, 0.5, 0xf2f2ee); K.box('floor', b + o - 0.42, m + q, 0.022, 0.07, 0.012, 0.5, 0xf2f2ee); }
    for (let i = 0; i < 4; i++) K.box('floor', b + 4.18 + i * 0.27, m, 0.021, 0.11, 0.01, 2.4, c2); for (let i = 0; i < 4; i++) for (const o of [-1.1, 1.1]) K.cyl('rubber', b - 4.4 + i * 0.02, m - 3.1 + o * 0.7 - i * 0.0, 0.2 + i * 0.36, 0.36, 0.34, 0x151517, { n: 18 });
    // gente del garaje (cara a la pista)
    const face = K.yaw(b) + Math.PI / 2; for (const [u, d] of [[-6.4, -35.6], [-2.2, -37], [0.4, -35.2], [2.4, -41.5], [6.2, -36.2], [-5.6, -42.2], [5.1, -42.3], [1.1, -38.4]]) crew.push({ p: pos(b + u + r() * 0.4, d - r() * 0.4, 0.04), yaw: face + (r() - 0.5) * 2.6, sit: false, cell: [7, 11, 13, 14, 14, 13][(r() * 6) | 0], color: r() < 0.8 ? c1 : c2 });
    // ---- puesto del muro: plataforma, mesa de pantallas, taburetes y techo con el nombre
    const w = pit.wallD - 1.55; K.box('paint', b, w, 0.2, 5.6, 0.32, 1.9, 0x24272b, { r: 0.05 }); K.box('metal', b, w - 0.1, 0.37, 5.4, 0.03, 1.7, 0x8c9196);
    for (const u of [-2.6, 2.6]) { K.box('paint', b + u, w + 0.75, 1.55, 0.12, 2.4, 0.16, dark); K.box('paint', b + u, w + 0.1, 2.72, 0.14, 0.16, 1.9, dark, { rx: 0.06 }); }
    K.box('paint', b, w + 0.55, 1.02, 5.1, 0.08, 0.62, 0x15181b, { rx: 0.12 }); K.box('paint', b, w + 0.72, 1.62, 5.1, 0.98, 0.1, 0x15181b, { r: 0.03 });
    for (let i = 0; i < 6; i++) { const u = -2.1 + i * 0.84; for (const y of [1.18, 1.62]) K.quad('scr', pos(b + u - 0.39, w + 0.655, y), pos(b + u + 0.39, w + 0.655, y), pos(b + u + 0.39, w + 0.655, y + 0.4), pos(b + u - 0.39, w + 0.655, y + 0.4), scrUV((i + k + (y > 1.5 ? 3 : 0)) % 8)); if (i < 5) { K.cyl('metal', b + u + 0.42, w - 0.3, 0.7, 0.03, 0.66, 0xb9bdc1); K.cyl('matte', b + u + 0.42, w - 0.3, 1.05, 0.2, 0.09, 0x191b1e, { n: 14 }); if (r() < 0.85) crew.push({ p: pos(b + u + 0.42, w - 0.42, 0.62), yaw: K.yaw(b) + Math.PI / 2, sit: true, cell: [0, 2, 4, 5][(r() * 4) | 0], color: r() < 0.7 ? c1 : c2 }); } }
    K.box('paint', b, w - 0.05, 2.86, 6, 0.14, 2.5, c1, { rx: 0.06, r: 0.05 }); sg('sign', b, w + 1.18, 2.72, 3.12, 5.6, teamUV(k, false)); K.box('paint', b, w + 1.13, 2.92, 5.8, 0.48, 0.05, 0x14171a); K.box('glow', b, w, 2.75, 5, 0.03, 0.08, 0xfff4e2);
    for (const u of [-2.9, 2.9]) K.bar('metal', pos(b + u, w - 0.6, 2.9), pos(b + u, w - 0.6, 5.2), 0.02, 0xc0c4c7, 5);
  });
  // ---- podio volado en el centro
  K.box('panel', sP, -28.6, 6.42, 16, 0.5, 5.8); K.box('accent', sP, -25.66, 6.42, 16, 0.42, 0.08); W.strip('rail', sP - 8, 16, [-25.8, 6.75], [-25.8, 7.75]); for (let o = -8; o <= 8; o += 2) K.box('metal', sP + o, -25.8, 7.2, 0.05, 1.1, 0.04, 0xc3c7ca);
  for (const [o, h, c] of [[0, 1.0, 0xc9a13b], [2.6, 0.7, 0xb6bbc0], [-2.6, 0.5, 0xa86a3a]]) { K.box('paint', sP + o, -28.4, 6.67 + h / 2, 2.5, h, 1.8, 0x15181d, { r: 0.04 }); K.box('paint', sP + o, -27.48, 6.67 + h / 2, 2.2, h * 0.55, 0.03, c); }
  sg('sign', sP, -31.2, 6.9, 10.2, 15, [0.5, 0, 1, 1 / 12]); K.box('matte', sP, -31.35, 8.5, 15.6, 3.8, 0.25, 0x0c0e11); for (const o of [-7.7, 7.7]) K.box('metal', sP + o, -28.6, 8.6, 0.2, 3.9, 0.2, 0xc3c7ca); for (const o of [-6, -3, 0, 3, 6]) K.box('glow', sP + o, -29.4, 10.28, 1.2, 0.05, 0.2, 0xffffff);
  // ---- público del balcón y de la terraza
  { const ppl = [], cols = [0x1d2733, 0xf1f1ee, 0x2f4d7a, 0x8a2b2b, 0xd9c7a5, 0x3d5a40, 0x111111, 0xc2c7cc, 0xe0a24a], n = quality === 'low' ? 0.5 : 1, f = (s) => K.yaw(s) + Math.PI / 2;
    const fill = (d0, d1, y, every) => { for (let s = bA + 2; s < bB - 2; s += (every / n) * (0.3 + r() * 1.4)) { if (Math.abs(s - sP) < 8.5 && y < 10) continue; ppl.push({ p: pos(s, d0 + r() * (d1 - d0), y), yaw: f(s) + (r() - 0.5) * 1.6, sit: false, cell: r() < 0.75 ? [7, 9, 11, 13, 14][(r() * 5) | 0] : undefined }); } };
    fill(-31.9, -34.2, 6.5, 2.6); fill(-30.9, -31.6, 10.8, 0.95); fill(-31.6, -33.6, 10.8, 1.7); addCrowd(scene, ppl, { seed: 5, fans: 0, colors: cols }); addCrowd(scene, crew, { seed: 9 }); }
  // ---- torre de control
  { const ts = bB + 32, d = -44, c = pos(ts, d, 0), y0 = K.yaw(ts); K.box('conc', ts, d, 12, 7, 24, 7);
    if (id === 'cascade' || id === 'duna') K.box('conc', ts, d, -0.5, 7.8, 1.3, 7.8);
    for (const o of [-1, 1]) { W.face('glass', pos(ts + o * 3.56, d - 1.2, 0.5), pos(ts + o * 3.56, d + 1.2, 0.5), pos(ts + o * 3.56, d + 1.2, 23.5), pos(ts + o * 3.56, d - 1.2, 23.5)); W.face('glass', pos(ts - 1.2, d + o * 3.56, 0.5), pos(ts + 1.2, d + o * 3.56, 0.5), pos(ts + 1.2, d + o * 3.56, 23.5), pos(ts - 1.2, d + o * 3.56, 23.5)); }
    const N = 12, P = (R, y, i) => { const a = y0 + ((i + 0.5) / N) * Math.PI * 2; return [c[0] + Math.sin(a) * R, c[1] + y, c[2] + Math.cos(a) * R]; }, ring = (k, r0, h0, r1, h1) => { for (let i = 0; i < N; i++) W.face(k, P(r0, h0, i), P(r0, h0, i + 1), P(r1, h1, i + 1), P(r1, h1, i)); };
    ring('soffit', 3.6, 21.6, 8.6, 23.4); ring('panel', 8.6, 23.4, 8.6, 24.1); ring('glass', 7.6, 24.1, 9.2, 28.0); ring('panel', 9.9, 28.0, 9.9, 28.6); ring('soffit', 9.2, 28, 9.9, 28); ring('roof', 9.9, 28.6, 0.2, 29.4); ring('deck', 8.6, 24.1, 7.4, 24.1); ring('rail', 8.5, 24.15, 8.5, 25.2);
    for (const y of [6, 12, 18]) ring('accent', 5.05, y, 5.05, y + 0.25);
    const m = pos(ts, d, 29); K.bar('metal', m, [m[0], m[1] + 9, m[2]], 0.1, 0xc0c4c7, 8); for (const y of [2.5, 4.5, 6.5]) K.box('metal', ts, d, 29 + y, 1.6, 0.05, 0.05, 0xc0c4c7); K.box('glow', ts, d, 38.1, 0.25, 0.25, 0.25, 0xff2a18); K.cyl('matte', ts + 3, d + 2, 29.9, 0.9, 0.25, 0xd9dcde, { rx: 0.9, n: 18 }); }
  Object.assign(mats, {}); const no = ['glow', 'led', 'scr', 'sign', 'floor', 'rail', 'epoxy', 'deck']; W.build(scene, mats, { noCast: no }); K.build(scene, mats, { noCast: no });
  return { bA, bB, crews: [] };
}

// mecánico de la parada: mono, brazos, casco con visera (una malla por equipo, 14 copias que se colocan en cada parada)
function crewGeo(team) {
  const K = new Kit({ idx: () => 0, tx: [0], tz: [1] }, (s, d, y) => [0, y, 0]), p = K.part('a'), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), dark = 0x15171a;
  const cap = (r, l, x, y, z, c, rx = 0, rz = 0) => K.put(p, new THREE.CapsuleGeometry(r, l, 3, 8), m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, 0, rz)), new THREE.Vector3(1, 1, 1)), c);
  for (const x of [-0.11, 0.11]) { cap(0.085, 0.42, x, 0.36, 0.02, team.c1, 0.12); K.put(p, roundBox(0.12, 0.1, 0.28, 0.04), m.makeTranslation(x, 0.05, 0.05), dark); }
  cap(0.17, 0.34, 0, 1.03, 0.02, team.c1, 0.16); K.put(p, roundBox(0.36, 0.1, 0.3, 0.04), m.makeTranslation(0, 0.8, 0), dark); K.put(p, roundBox(0.3, 0.18, 0.05, 0.02), m.makeTranslation(0, 1.12, -0.14), team.c2);
  for (const x of [-1, 1]) { cap(0.06, 0.26, x * 0.24, 1.12, 0.1, team.c1, -0.9, x * 0.25); cap(0.05, 0.22, x * 0.22, 0.98, 0.33, team.c1, -1.45); K.put(p, new THREE.SphereGeometry(0.055, 8, 6), m.makeTranslation(x * 0.21, 0.98, 0.5), dark); }
  K.put(p, new THREE.SphereGeometry(0.155, 14, 10), m.makeTranslation(0, 1.5, 0.05), team.c2); K.put(p, new THREE.SphereGeometry(0.158, 14, 5, 0.35, 2.45, 1.15, 0.65), m.makeTranslation(0, 1.5, 0.05), 0x0a0c10);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(p.C, 3)); g.setIndex(p.I); return g;
}
const SPOTS = [[1.3, 1.8], [-1.3, 1.8], [1.3, -1.8], [-1.3, -1.8], [1.9, 1.8], [-1.9, 1.8], [1.9, -1.8], [-1.9, -1.8], [0, 3.6], [0, -3.4], [1.2, 0.2], [-1.2, 0.2], [2.4, 0.6], [-2.4, -0.6]];
function buildCrews(scene, T) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  return TEAMS.map((team, k) => {
    const im = new THREE.InstancedMesh(crewGeo(team), mat, SPOTS.length); im.visible = false; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.userData.dynamic = im.userData.noOcclude = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im);
    const men = SPOTS.map((b) => { const o = new THREE.Object3D(); o.userData.base = b; return o; });
    return { grp: im, men, s: T.pit.boxes[k].s, flush() { men.forEach((o, i) => { o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.instanceMatrix.needsUpdate = true; } };
  });
}
