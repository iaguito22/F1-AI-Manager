// Al Noor: desierto de noche con focos, hotel iluminado, palmeras y ciudad al fondo.
import * as THREE from 'three';
import * as TX from '../textures.js';
import { between } from '../track.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const hash = (x) => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };

// Caja (edificio) con UV por metros para que las ventanas no se estiren; se acumulan en una sola geometría
class Blocks {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.idx = []; this.n = 0; this.roof = []; }
  add(x, y, z, w, d, h, yaw, color, floorH = 3.2, bayW = 4) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (a, b, hh) => [x + a * c + b * s, y + hh, z - a * s + b * c];
    const cs = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    const floors = h / (floorH * 16);
    for (let k = 0; k < 4; k++) {
      const [a0, b0] = cs[k], [a1, b1] = cs[(k + 1) % 4];
      const len = Math.hypot(a1 - a0, b1 - b0), u = len / (bayW * 4);
      const base = this.n;
      for (const [p, t] of [[P(a0, b0, 0), [0, 0]], [P(a1, b1, 0), [u, 0]], [P(a1, b1, h), [u, floors]], [P(a0, b0, h), [0, floors]]]) {
        this.pos.push(...p); this.uv.push(...t); this.col.push(color.r, color.g, color.b); this.n++;
      }
      this.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    this.roof.push(cs.map(([a, b]) => P(a, b, h)));
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx); g.computeVertexNormals();
    return new THREE.Mesh(g, material);
  }
  roofMesh(material) {
    const pos = [], idx = []; let n = 0;
    for (const r of this.roof) { for (const p of r) pos.push(p[0], p[1] + 0.05, p[2]); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); material.side = THREE.DoubleSide; return m;
  }
}

// ¿cabe un objeto/edificio/roca (rectángulo orientado o radio) sin tocar pista, muros, gradas ni lo ya ocupado?
function makeFits(T, world, ctx) {
  return (x, z, w, d, yaw = 0, margin = 2) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const rad = Math.max(w, d) * 0.5;
    if (!ctx.occ.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + rad)) return false;
    if (world.trackDist(x, z) > 230 + Math.hypot(w, d)) return true;       // lejos de pista, muros y gradas
    const pts = [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, -d / 2], [0, d / 2], [-w / 2, 0], [w / 2, 0]];
    for (const [a, b] of pts) {
      const px = x + a * c + b * s, pz = z - a * s + b * c;
      const n = world.nearest(px, pz, 6);
      if (n.i < 0) continue;
      const sN = n.i * T.ds, dx = px - T.x[n.i], dz = pz - T.z[n.i];
      const side = dx * T.lx[n.i] + dz * T.lz[n.i] >= 0 ? 1 : -1;
      if (n.d < world.barrier(sN, side) + margin) return false;
      if (between(T, sN, T.wrap(T.pit.entryA - 60), T.wrap(T.pit.exitB + 60)) && side < 0 && n.d < 160) return false;
      if (world.stands) {
        for (const st of world.stands) {
          if (st.side === side && between(T, sN, T.wrap(st.s0 - 14), T.wrap(st.s0 + st.len + 14)) && n.d < world.barrier(sN, side) + st.depth + 16 + margin) return false;
        }
      }
      if (world.overheads) {
        for (const o of world.overheads) {
          if (Math.abs(T.rel(o.s, sN)) < o.len + 12 + margin && n.d < o.w + 8 + margin) return false;
        }
      }
    }
    return true;
  };
}

// ------------------------------------------------------------------ palmeras (paseo, oasis, paddock)
function palms(ctx, pts) {
  const { scene, G } = ctx;
  if (!pts.length) return;
  const trunk = new THREE.CylinderGeometry(0.22, 0.34, 9, 6); trunk.translate(0, 4.5, 0);
  const leaves = new THREE.BufferGeometry();
  { // 8 frondas caídas
    const pos = [], idx = []; let n = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const pts = [[0, 0, 0.5], [2.2, 0.7, 0.8], [4.6, -0.6, 0.35], [5.4, -1.8, 0]];
      for (const [d, h, w] of pts) { pos.push(ca * d - sa * w, 9 + h, sa * d + ca * w, ca * d + sa * w, 9 + h, sa * d - ca * w); }
      for (let j = 0; j < 3; j++) { const b = n + j * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      n += 8;
    }
    leaves.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); leaves.setIndex(idx); leaves.computeVertexNormals();
  }
  const it = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ color: 0x7a6040, roughness: 1 }), pts.length);
  const il = new THREE.InstancedMesh(leaves, new THREE.MeshStandardMaterial({ color: 0x3f7a32, roughness: 0.9, side: THREE.DoubleSide }), pts.length);
  pts.forEach(([x, z], k) => { const s = 0.85 + hash(x + z) * 0.45; const tilt = (hash(x) - 0.5) * 0.18; q.setFromEuler(new THREE.Euler(tilt, hash(z) * 6, tilt * 0.7)); m4.compose(v.set(x, G(x, z) - 0.2, z), q, sc.set(s, s, s)); it.setMatrixAt(k, m4); il.setMatrixAt(k, m4); });
  it.castShadow = il.castShadow = true; scene.add(it, il);
}

// ------------------------------------------------------------------ Al Noor: focos, hotel iluminado, palmeras y ciudad al fondo
export function buildNight(ctx) {
  const { T, world, scene, G, r, quality } = ctx;
  const P = [0, 0, 0];
  const pos = (s, d) => { T.pos(s, d, P); return [P[0], P[1], P[2]]; };
  const fits = makeFits(T, world, ctx);
  // torres de focos a lo largo de toda la pista, alternando lados, con el panel mirando a la pista
  const towers = [];
  for (let s = 0; s < T.L; s += 58) {
    const side = Math.floor(s / 58) % 2 ? 1 : -1;
    if (side < 0 && between(T, s, T.wrap(T.pit.entryA - 20), T.wrap(T.pit.exitB + 20))) continue;
    const B = world.barrier(s, side), p = pos(s, side * (B + 3.5));
    const gy = Math.max(p[1], G(p[0], p[2]));
    const i = T.idx(s), yaw = Math.atan2(-side * T.lx[i], -side * T.lz[i]);
    towers.push({ x: p[0], y: gy, z: p[2], yaw });
  }
  // en la recta de boxes, focos sobre el edificio
  for (const b of T.pit.boxes) { const p = pos(b.s, -40); towers.push({ x: p[0], y: p[1] + 12, z: p[2], yaw: Math.atan2(T.lx[T.idx(b.s)], T.lz[T.idx(b.s)]), short: true }); }
  const H = 26;
  const pole = new THREE.CylinderGeometry(0.28, 0.5, H, 8); pole.translate(0, H / 2, 0);
  const frame = new THREE.BoxGeometry(6.4, 3.4, 0.5); frame.translate(0, 0, 0);
  const panel = new THREE.PlaneGeometry(5.8, 2.8);
  const pm = new THREE.MeshStandardMaterial({ color: 0x5d636b, metalness: 0.7, roughness: 0.4 });
  const lm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf2f6ff, emissiveIntensity: 45 });
  const ip = new THREE.InstancedMesh(pole, pm, towers.length), iF = new THREE.InstancedMesh(frame, pm, towers.length), iL = new THREE.InstancedMesh(panel, lm, towers.length);
  const glowPts = [];
  const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.55);
  towers.forEach((t, k) => {
    const h = t.short ? 6 : H;
    m4.compose(v.set(t.x, t.y, t.z), q.identity(), sc.set(1, h / H, 1)); ip.setMatrixAt(k, m4);
    world.addOccluder(t.x, t.z, 0.45, 0.45, 0, t.y - 1, t.y + h + 3);
    q.setFromAxisAngle(Y, t.yaw).multiply(tilt);
    m4.compose(v.set(t.x, t.y + h + 1.2, t.z), q, sc.set(1, 1, 1)); iF.setMatrixAt(k, m4);
    const fwd = new THREE.Vector3(0, 0, 0.3).applyQuaternion(q);
    m4.compose(v.set(t.x + fwd.x, t.y + h + 1.2 + fwd.y, t.z + fwd.z), q, sc.set(1, 1, 1)); iL.setMatrixAt(k, m4);
    glowPts.push(t.x + fwd.x * 3, t.y + h + 1.2, t.z + fwd.z * 3);
  });
  ip.castShadow = true; scene.add(ip, iF, iL);
  // halos de los focos (se ven de lejos)
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(glowPts, 3));
  scene.add(new THREE.Points(gg, new THREE.PointsMaterial({ map: TX.glow(), size: 34, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.22, color: 0xf4f6ff, fog: false })));
  // luces en los tejados de las gradas
  const strips = [];
  for (const st of world.stands) for (let s = st.s0; s < st.s0 + st.len; s += 9) { const B = world.barrier(s, st.side); const p = pos(s, st.side * (B + 6 + st.depth * 0.5)); strips.push(p[0], p[1] + st.h - 0.2, p[2]); }
  if (strips.length) { const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(strips, 3)); scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ map: TX.glow(), size: 7, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3, color: 0xcfe4ff }))); }
  // hotel iluminado junto a la curva más lenta, con corona LED que cambia de color
  const slow = T.corners.slice().sort((a, b) => a.radius - b.radius)[0];
  const out = -(Math.sign(slow.dir) || 1);
  let hotel = null;
  for (let off = 70; off < 260 && !hotel; off += 20) {
    const p = pos(slow.apex, out * (world.barrier(slow.apex, out) + off));
    if (fits(p[0], p[2], 70, 70, 0, 8)) hotel = p;
  }
  const lit = [];
  if (hotel) {
    const b = new Blocks(), col = new THREE.Color(0x9aa3ad);
    const hy = G(hotel[0], hotel[2]) - 0.5;
    const parts = [[hotel[0] - 18, hotel[2], 24, 24, 78], [hotel[0] + 18, hotel[2] + 6, 24, 24, 64], [hotel[0], hotel[2] - 26, 50, 16, 18]];
    for (const [x, z, w, d, h] of parts) { b.add(x, hy, z, w, d, h, 0.3, col, 3.4, 3); world.addOccluder(x, z, w / 2, d / 2, 0.3, hy - 2, hy + h); }
    const hm = new THREE.MeshStandardMaterial({ map: TX.facade(4), emissiveMap: TX.litFacade(9), emissive: 0xffffff, emissiveIntensity: 1.4, vertexColors: true, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide });
    scene.add(b.mesh(hm)); scene.add(b.roofMesh(new THREE.MeshStandardMaterial({ color: 0x30343a })));
    const crown = new THREE.Mesh(new THREE.TorusGeometry(46, 1.6, 8, 64), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x3aa0ff, emissiveIntensity: 3, toneMapped: false }));
    crown.rotation.x = Math.PI / 2; crown.position.set(hotel[0], hy + 84, hotel[2]); scene.add(crown);
    ctx.claim(hotel[0], hotel[2], 70);
    lit.push(crown.material);
  }
  // ciudad encendida en el horizonte (anillo lejano)
  {
    const b = new Blocks(), col = new THREE.Color(0x5a6068);
    const cx = (world.bb.x0 + world.bb.x1) / 2, cz = (world.bb.z0 + world.bb.z1) / 2;
    for (let k = 0; k < (quality === 'low' ? 160 : 320); k++) {
      const a = 3.6 + r() * 1.6 + (r() < 0.3 ? 2.2 : 0), d = 2300 + r() * 900;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, w = 20 + r() * 30;
      b.add(x, G(x, z) - 2, z, w, w * (0.6 + r() * 0.6), 20 + r() * r() * 190, r(), col, 3.4, 3);
    }
    scene.add(b.mesh(new THREE.MeshStandardMaterial({ map: TX.facade(2), emissiveMap: TX.litFacade(3), emissive: 0xffffff, emissiveIntensity: 1.1, vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })));
  }
  // palmeras: paddock, borde de las rectas y oasis dispersos
  const pts = [];
  for (let s = 0; s < T.L; s += 26) for (const side of [1, -1]) {
    if (Math.sin(s * 0.004 + side * 1.7) < 0.35) continue;
    const p = pos(s, side * (world.barrier(s, side) + 14 + r() * 6)); if (fits(p[0], p[2], 3, 3, 0, 6)) pts.push([p[0], p[2]]);
  }
  for (let k = 0; k < 16; k++) {
    const x = world.bb.x0 - 400 + r() * (world.bb.x1 - world.bb.x0 + 800), z = world.bb.z0 - 400 + r() * (world.bb.z1 - world.bb.z0 + 800);
    if (!fits(x, z, 40, 40, 0, 20)) continue;
    for (let j = 0; j < 14; j++) { const a = r() * 6.28, d = r() * 26; pts.push([x + Math.cos(a) * d, z + Math.sin(a) * d]); }
  }
  palms(ctx, pts);
  // matojos del desierto
  {
    const g = new THREE.IcosahedronGeometry(0.9, 0); g.scale(1, 0.55, 1);
    const n = quality === 'low' ? 900 : 2200, pts2 = [];
    for (let t = 0; t < n * 4 && pts2.length < n; t++) { const x = world.bb.x0 - 900 + r() * (world.bb.x1 - world.bb.x0 + 1800), z = world.bb.z0 - 900 + r() * (world.bb.z1 - world.bb.z0 + 1800); if (world.trackDist(x, z) > 40 && ctx.occ.every((o) => Math.hypot(o.x - x, o.z - z) > o.r)) pts2.push([x, z]); }
    const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x6f6a3c, roughness: 1, flatShading: true }), pts2.length);
    pts2.forEach(([x, z], k) => { const s = 0.6 + hash(x) * 1.4; m4.compose(v.set(x, G(x, z), z), q.setFromAxisAngle(Y, hash(z) * 6), sc.set(s, s, s)); im.setMatrixAt(k, m4); });
    scene.add(im);
  }
  ctx.nightLit = lit;
}

