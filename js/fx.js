// Efectos de pista: lee la física (car.w y los campos de siempre) y reparte entre los sistemas de js/show:
//   soft.js  humo, polvo, vapor y agua levantada      bits.js   chispas, piedras, terrones y hojas
//   marks.js huellas de goma y vapor de aleta         aquí      daños del coche, piezas rotas, barreras movidas y grava en pista
// Nada de esto escribe en la simulación.
import * as THREE from 'three';
import { HALF_W } from './track.js';
import * as TX from './textures.js';
import { ATM } from './render/index.js';
import { buildSoft, PUFF, WISP, DROPS } from './show/soft.js';
import { buildBits } from './show/bits.js';
import { buildMarks } from './show/marks.js';
import { buildMarbles } from './show/marbles.js';
import { surface, SURFACE, clamp } from './show/tyres.js';
import { SHOW } from './show/signals.js';
import { buildWreck } from './show/wreck.js';

const rnd = Math.random, spread = (a) => (rnd() - 0.5) * 2 * a;
const WX = [0.8, -0.8, 0.78, -0.78], WZ = [1.8, 1.8, -1.8, -1.8], WW = [0.15, 0.15, 0.19, 0.19];

export function buildFx(scene, T, sim, visuals, world, quality = 'high') {
  const R3 = world.render, soft = buildSoft(R3.post, scene, quality), bits = buildBits(scene, quality), marks = buildMarks(scene, soft, quality), marbles = buildMarbles(scene, T, sim, quality);
  const wreck = buildWreck(scene, T, sim, visuals, soft, bits);
  const LOW = quality === 'low', night = !!world.night, autumn = !!T.meta?.autumn;
  const DETAIL = { low: 0.4, medium: 0.7, high: 1, ultra: 1.35 }[quality] || 1;
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), tmpE = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
  const F = new THREE.Vector3(), L = new THREE.Vector3(), W = new THREE.Vector3(), cam = new THREE.Vector3();
  const P = [0, 0, 0], P2 = [0, 0, 0];
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);

  // compresiones y crestas del trazado: ahí es donde el fondo toca siempre en el mismo sitio, vuelta tras vuelta
  const N = T.N, d2y = new Float32Array(N);
  { const sp = Math.max(2, Math.round(3.5 / T.ds)), q = (sp * T.ds) ** 2; for (let i = 0; i < N; i++) d2y[i] = (T.y[(i + sp) % N] - 2 * T.y[i] + T.y[(i - sp + N) % N]) / q; }
  const bump = (s) => Math.sin(s * 0.033 + 1.4) * Math.cos(s * 0.077 + 0.8) + 0.45 * Math.sin(s * 0.163);

  const state = sim.cars.map((c, i) => ({ acc: {}, scrape: 0, cool: i * 0.13, mist: 0, ls: 0, lockT: 0 }));
  // cuántas tocan en este fotograma para un ritmo por segundo (sin perder los restos)
  const due = (st, k, n) => { const v = (st.acc[k] || 0) + n, c = Math.floor(v); st.acc[k] = v - c; return Math.min(c, 24); };

  // ---------------------------------------------------------------- piezas rotas: planchas de carbono y trozos de alerón
  const MAXD = 160, plate = (() => {
    const g = new THREE.BufferGeometry(), o = [[-1, -0.5], [-0.3, -1], [0.7, -0.75], [1, 0.1], [0.35, 0.9], [-0.55, 0.65]], p = [];
    const y = (x, z) => 0.10 * x * x - 0.05 * z, v = (i, h) => [o[i % 6][0], y(...o[i % 6]) + h, o[i % 6][1]];
    for (let i = 1; i < 5; i++) { p.push(...v(0, 0.05), ...v(i + 1, 0.05), ...v(i, 0.05)); p.push(...v(0, -0.05), ...v(i, -0.05), ...v(i + 1, -0.05)); }
    for (let i = 0; i < 6; i++) p.push(...v(i, 0.05), ...v(i + 1, -0.05), ...v(i, -0.05), ...v(i, 0.05), ...v(i + 1, 0.05), ...v(i + 1, -0.05));
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
  })();
  const dMesh = new THREE.InstancedMesh(plate, new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.15 }), MAXD);
  dMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); dMesh.castShadow = true; dMesh.receiveShadow = true; dMesh.frustumCulled = false; scene.add(dMesh);
  const pieces = Array.from({ length: MAXD }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), s: new THREE.Vector3(), life: 0, rest: false, g: 0, rep: false, born: 0 }));
  for (let i = 0; i < MAXD; i++) { dMesh.setMatrixAt(i, zero); dMesh.setColorAt(i, new THREE.Color(0x181818)); }
  let dNext = 0; const cC = new THREE.Color(0x101113), cT = new THREE.Color();
  function piece(x, y, z, vx, vy, vz, sx, sy, sz, color, gy) {
    const q = pieces[dNext]; q.on = true; q.rest = false; q.life = 0; q.rep = again; q.born = sim.t; q.g = gy; q.p.set(x, y, z); q.v.set(vx, vy, vz); q.s.set(sx, sy, sz); q.r.set(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3); q.w.set(spread(14), spread(9), spread(14));
    dMesh.setColorAt(dNext, color); dMesh.instanceColor.needsUpdate = true; dNext = (dNext + 1) % MAXD;
  }
  function breakUp(car, part, sev, broken) {
    const V = visuals[car?.i]; if (!V) return;
    const o = V.root.position; F.set(0, 0, 1).applyQuaternion(V.root.quaternion); L.set(1, 0, 0).applyQuaternion(V.root.quaternion);
    const [f, l, u] = part === 'fw' ? [2.8, 0, 0.18] : part === 'rw' ? [-2.4, 0, 0.8] : [1.6, 0.85, 0.35], x = o.x + F.x * f + L.x * l, y = o.y + u, z = o.z + F.z * f + L.z * l;
    cT.set(car.team?.c1 ?? 0x282828); const v = car.v || 20, n = broken ? 14 + Math.floor(rnd() * 8) : 5 + Math.floor((sev || 0.2) * 9);
    for (let i = 0; i < n; i++) { const k = v * (0.25 + rnd() * 0.5), s = 0.04 + rnd() * rnd() * 0.16; piece(x + spread(0.5), y + rnd() * 0.2, z + spread(0.5), F.x * k + spread(4.5), 1.5 + rnd() * 6, F.z * k + spread(4.5), s * (0.6 + rnd()), 0.05 + s * 0.3, s * (0.8 + rnd() * 1.4), rnd() < 0.4 ? cT : cC, o.y); }
    // un trozo largo de cada plano; el ala entera, cuando se arranca, la lleva show/wreck.js
    if (broken && part !== 'susp') for (let i = 0; i < 2; i++) piece(x + L.x * spread(0.5), y + 0.2, z + L.z * spread(0.5), F.x * v * 0.45 + spread(4), 4 + rnd() * 5, F.z * v * 0.45 + spread(4), 0.62, 0.22, 0.13, i ? cC : cT, o.y);
    // polvo de carbono
    for (let i = 0; i < (broken ? 16 : 6); i++) soft.emit(x + spread(0.4), y + rnd() * 0.3, z + spread(0.4), F.x * v * 0.3 + spread(3), 0.5 + rnd() * 2, F.z * v * 0.3 + spread(3), 0.7 + rnd() * 0.9, 0.12, 0.8 + rnd() * 0.8, 0.35, 2.5, 0, 0.05, 0.05, 0.055, PUFF + Math.floor(rnd() * 8));
  }
  // en una repetición no están las piezas que aún no se han roto; al volver, fuera las repetidas
  let shown = null;
  const swap = () => { for (let i = 0; i < MAXD; i++) { const q = pieces[i]; if (!q.on) continue; if (q.rep) { q.on = false; dMesh.setMatrixAt(i, zero); } else dMesh.setMatrixAt(i, again && q.born > (window.__app?.replay?.t ?? 0) ? zero : tmpM.compose(q.p, tmpQ.setFromEuler(tmpE.set(q.r.x, q.r.y, q.r.z)), q.s)); } dMesh.instanceMatrix.needsUpdate = true; };
  function movePieces(dt) {
    let dirty = false; if (shown !== again) { shown = again; swap(); }
    for (let i = 0; i < MAXD; i++) {
      const q = pieces[i]; if (!q.on || again && !q.rep) continue; q.life += dt;
      if (q.life > 75) { q.on = false; dMesh.setMatrixAt(i, zero); dirty = true; continue; }
      if (q.rest) continue;
      const air = Math.exp(-dt * 0.9); q.v.x *= air; q.v.z *= air; q.v.y -= 9.81 * dt; q.p.addScaledVector(q.v, dt); q.r.addScaledVector(q.w, dt);
      if (q.p.y < q.g + 0.02) {
        q.p.y = q.g + 0.02; const hv = Math.hypot(q.v.x, q.v.z);
        if (hv > 9 && rnd() < 0.5) bits.spark(q.p.x, q.p.y + 0.02, q.p.z, q.v.x * 0.7 + spread(1.5), 0.6 + rnd() * 1.5, q.v.z * 0.7 + spread(1.5), 0.2 + rnd() * 0.25, 0.006, q.g);
        q.v.y = Math.abs(q.v.y) > 0.7 ? -q.v.y * 0.34 : 0; q.v.x *= 0.72; q.v.z *= 0.72; q.w.multiplyScalar(0.55);
        if (hv < 0.6 && q.v.y === 0) { q.rest = true; q.r.x = 0; q.r.z = 0; }
      }
      tmpQ.setFromEuler(tmpE.set(q.r.x, q.r.y, q.r.z)); dMesh.setMatrixAt(i, tmpM.compose(q.p, tmpQ, q.s)); dirty = true;
    }
    if (dirty) dMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- barreras TecPro desplazadas
  const MAXB = 80, tec = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.95, 1.4), world.mat?.tecpro || new THREE.MeshStandardMaterial({ map: TX.tecpro(), roughness: 0.7 }), MAXB);
  tec.castShadow = tec.receiveShadow = true; tec.frustumCulled = false; scene.add(tec); for (let i = 0; i < MAXB; i++) tec.setMatrixAt(i, zero);
  let tNext = 0;
  function barrier(e) {
    const { s, side, sev = 5 } = e, wall = side * T.wallIn(s, side);
    // solo hay TecPro que mover donde se dibuja (escapatorias de grava o asfalto); en lo demás es muro
    const softWall = T.soft(s, side) && Math.abs(T.wall(s, side) - T.barrier(s, side)) < 0.01;
    T.pos(s, wall, P); T.pos(s + 2, wall, P2);
    const yaw = Math.atan2(P2[0] - P[0], P2[2] - P[2]), nx = -Math.cos(yaw) * side, nz = Math.sin(yaw) * side, tx = Math.sin(yaw), tz = Math.cos(yaw), v = e.car?.v || 20;
    const hit = Math.min(1, sev / 14);
    if (!softWall) for (let i = 0; i < 30 + 70 * hit; i++) bits.spark(P[0] + spread(0.8) * tx, P[1] + 0.15 + rnd() * 0.5, P[2] + spread(0.8) * tz, tx * v * (0.2 + rnd() * 0.7) - nx * rnd() * 5, 0.5 + rnd() * 5, tz * v * (0.2 + rnd() * 0.7) - nz * rnd() * 5, 0.35 + rnd() * 0.7, 0.007 + rnd() * 0.006, P[1]);
    // nube de polvo de hormigón o de las lonas
    for (let i = 0; i < 10 + 26 * hit; i++) soft.emit(P[0] + spread(1.2) * tx, P[1] + 0.2 + rnd() * 0.7, P[2] + spread(1.2) * tz, tx * v * 0.25 * rnd() - nx * rnd() * 4, 0.6 + rnd() * 2.4, tz * v * 0.25 * rnd() - nz * rnd() * 4, 1.2 + rnd() * 2, 0.3, 1.6 + rnd() * 1.8, 0.35, 1.8, 0, 0.42, 0.4, 0.37, PUFF + Math.floor(rnd() * 8));
    if (softWall) {
      const n = Math.min(5, 2 + Math.floor(sev / 5)), push = 0.35 + Math.min(1.8, sev * 0.08);
      for (let k = 0; k < n; k++) {
        T.pos(s + (k - (n - 1) / 2) * 1.35, wall, P); const f = push * (0.8 + rnd() * 0.4);
        tmpQ.setFromEuler(tmpE.set(spread(0.18), yaw + spread(0.3), spread(0.18), 'YXZ')); tec.setMatrixAt(tNext, tmpM.compose(tmpV.set(P[0] + nx * f + spread(0.15), P[1] + 0.48 + rnd() * 0.12, P[2] + nz * f + spread(0.15)), tmpQ, ONE)); tNext = (tNext + 1) % MAXB;
      }
      tmpE.order = 'XYZ'; tec.instanceMatrix.needsUpdate = true;
    }
    SHOW.emit('hit', { car: e.car, wall: true, soft: softWall, k: hit, x: P[0], y: P[1], z: P[2] });
  }

  // ---------------------------------------------------------------- grava arrastrada a la pista (sim.gravel): piedras de verdad, quietas
  const MAXG = LOW ? 900 : 2600, gr = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.95 }), MAXG);
  gr.frustumCulled = false; gr.receiveShadow = true; gr.count = 0; scene.add(gr);
  const pal = [0x9a8f7c, 0x7a7063, 0xb0a48e, 0x625a50, 0xc2b69e].map((c) => new THREE.Color(c)), hash = (x) => { const v = Math.sin(x) * 43758.5453; return v - Math.floor(v); };
  let gKey = '', gT = 0;
  function gravel(dt) {
    gT -= dt; if (gT > 0) return; gT = 0.5;
    const list = sim.gravel || [], key = list.map((g) => `${g.s.toFixed(0)}:${Math.max(0, g.amt - (sim.t - g.t) / 300).toFixed(1)}`).join(); if (key === gKey) return; gKey = key;
    let n = 0;
    for (const g of list) {
      const amt = g.amt - (sim.t - g.t) / 300; if (amt <= 0) continue;
      const base = Number.isFinite(g.d) ? g.d : HALF_W - 2, seed = Math.floor(g.s * 10), cnt = Math.min(220, Math.floor(g.len * 5 * amt));
      for (let k = 0; k < cnt && n < MAXG; k++) {
        const a = hash(seed + k * 13.7), b = hash(seed + k * 29.3), c = hash(seed + k * 7.1), z = 0.010 + c * c * 0.028;
        T.pos(g.s + a * g.len, base + (b + hash(seed + k * 3.3) - 1) * (g.w || 3.5), P);
        gr.setMatrixAt(n, tmpM.compose(tmpV.set(P[0], P[1] + z * 0.4, P[2]), tmpQ.setFromEuler(tmpE.set(a * 6, b * 6, c * 6)), W.set(z * 1.3, z * 0.8, z))); gr.setColorAt(n, pal[Math.floor(c * 4.99)]); n++;
      }
    }
    gr.count = n; if (n) { gr.instanceMatrix.needsUpdate = true; gr.instanceColor.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- agua levantada
  // Tres capas: láminas que salen de lado de las ruedas (cortas y con gotas), la cola que tiran ruedas traseras y difusor
  // (sube hasta 3-5 m) y la niebla que se queda colgada sobre la pista varios segundos, que es la que ciega al de detrás.
  // Va con el cuadrado de la velocidad: a 100 km/h moja, a 300 es un muro.
  const water = (car) => { const x = sim.wx; if (!x || x.wet < 0.01) return 0; if (sim.zonas) return clamp(sim.wetAt(car)); const off = clamp((Math.abs(car.dev || 0) - 1.8) / 3); return clamp((x.line + (x.wet - x.line) * off) * (sim.cell ? sim.rainCell(car.s) : 1)); };
  const WHITE = [0.80, 0.83, 0.86];
  function spray(car, st, o, lod, near, dt) {
    const w = car.inPit ? (sim.wx?.wet || 0) * 0.5 : water(car), v = car.v; if (w < 0.03 || v < 5) return;
    const q = clamp((v - 4) / 66), depth = Math.sqrt(clamp(w * 1.6)), force = depth * Math.pow(q, 1.6); if (force < 0.004) return;
    const [r, g, b] = WHITE, big = 1 + (1 - lod) * 0.7, vx = F.x * v, vz = F.z * v, k = depth * (0.25 + 0.75 * q) * lod * DETAIL * v;   // por metro recorrido: la estela no se corta al ir deprisa
    const dense = 0.35 + 0.65 * depth;
    // láminas laterales de las cuatro ruedas
    for (let i = 0; i < 4; i++) {
      const sd = i % 2 ? -1 : 1, rear = i > 1, y = o.y + 0.06; W.set(o.x + L.x * WX[i] + F.x * (WZ[i] - 0.2), y, o.z + L.z * WX[i] + F.z * (WZ[i] - 0.2));
      for (let n = due(st, 'l' + i, k * (rear ? 1.5 : 1.2) * dt); n > 0; n--) {
        const out = sd * (0.6 + rnd() * 4.2) * (0.35 + 0.65 * q), f = 0.34 + rnd() * 0.36;
        soft.emit(W.x + L.x * sd * 0.12, y + rnd() * 0.2, W.z + L.z * sd * 0.12, vx * f + L.x * out, (0.7 + rnd() * 2.8) * (0.35 + 0.65 * q), vz * f + L.z * out,
          0.3 + rnd() * 0.4, 0.16 + rnd() * 0.12, (0.7 + rnd() * 0.7) * big, 0.34 * dense * (0.4 + 0.6 * q), 2.2, -4, r, g, b, WISP + Math.floor(rnd() * 4));
      }
      if (near > 0) for (let n = due(st, 'd' + i, near * force * DETAIL * (rear ? 70 : 55) * dt); n > 0; n--) {
        const out = sd * rnd() * 6.5, f = 0.2 + rnd() * 0.55;
        soft.emit(W.x, y + 0.04, W.z, vx * f + L.x * out, 0.8 + rnd() * rnd() * 7 * q, vz * f + L.z * out, 0.3 + rnd() * 0.5, 0.10 + rnd() * 0.12, 0.34 + rnd() * 0.4, 0.62, 0.9, -9, r * 1.15, g * 1.15, b * 1.15, DROPS + Math.floor(rnd() * 4), 0.022, 0.2);
      }
    }
    // cola: sale de detrás de las traseras y del difusor, sube y se abre
    for (let n = due(st, 'c', k * 2.6 * dt); n > 0; n--) {
      const c = rnd(), sd = c < 0.36 ? 1 : c < 0.72 ? -1 : 0, lat = sd ? sd * 0.78 + spread(0.2) : spread(0.5), f = 0.22 + rnd() * 0.36, up = (sd ? 2 : 2.6) + rnd() * 5;
      soft.emit(o.x - F.x * 2.2 + L.x * lat, o.y + 0.15 + rnd() * 0.4, o.z - F.z * 2.2 + L.z * lat, vx * f + spread(1.6), up * (0.2 + 0.8 * q), vz * f + spread(1.6),
        0.8 + rnd() * 1.1, 0.42 + rnd() * 0.25, (1.5 + rnd() * 1.4) * big, 0.30 * dense * (0.35 + 0.65 * q), 1.7, -1.8, r, g, b, rnd() < 0.5 ? WISP + Math.floor(rnd() * 4) : PUFF + Math.floor(rnd() * 8));
    }
    // niebla que se queda: bocanadas enormes y tenues que se funden unas con otras
    st.mist += v * dt; const gap = (1.7 + 4 * (1 - lod)) / DETAIL; if (st.mist > gap * 8) st.mist = gap * 8;
    while (st.mist > gap) {
      st.mist -= gap;
      soft.emit(o.x - F.x * (3 + rnd() * 3) + L.x * spread(1), o.y + 0.5 + rnd() * 1.2, o.z - F.z * (3 + rnd() * 3) + L.z * spread(1), vx * (0.08 + rnd() * 0.16) + spread(1.2), 0.5 + rnd() * 2 * q, vz * (0.08 + rnd() * 0.16) + spread(1.2),
        (2.2 + rnd() * 2.8) * (0.5 + 0.5 * q), 1.3 * big, (3.4 + rnd() * 2.4) * Math.sqrt(big), 0.17 * Math.min(1, force * 1.4) * dense, 1.0, -0.08, r, g, b, PUFF + Math.floor(rnd() * 8));
    }
  }
  // lo que ve una cámara metida en la estela: bruma continua según los coches que lleva delante
  let haze = 0;
  function hazeAt(focus, onboard, dt, cut) {
    let h = 0;
    if (sim.wx && sim.wx.wet > 0.03) for (const c of sim.cars) {
      if (c.out || c.state === 'garage' || c.v < 15) continue; const p = visuals[c.i].root.position, dx = p.x - cam.x, dz = p.z - cam.z, dist = Math.hypot(dx, dz); if (dist > 230) continue;
      F.set(0, 0, 1).applyQuaternion(visuals[c.i].root.quaternion);
      const along = dx * F.x + dz * F.z, side = Math.abs(dx * F.z - dz * F.x); if (along < 1 || (onboard && c === focus)) continue;     // solo ciega el que va por delante
      const v = clamp((c.v - 10) / 70); h += water(c) * v * v * Math.exp(-along / 75) * Math.exp(-((side / 6) ** 2)) * Math.exp(-(Math.max(0, cam.y - p.y - 2) / 2.5));
    }
    const goal = Math.min(0.055, h * 0.032); haze = cut ? goal : haze + (goal - haze) * (1 - Math.exp(-dt * 2.5)); soft.haze = haze; SHOW.now.spray = clamp(haze / 0.04);
  }

  // ---------------------------------------------------------------- gomas: humo, polvo, huellas
  const SM = [0.62, 0.63, 0.66];
  let again = false;   // repitiendo: las huellas ya están en el suelo
  function tyres(car, st, V, o, lod, near, dt) {
    const wet = sim.wx?.wet || 0, dry = 1 - clamp(wet * 2.2), v = car.v, spin = car.mistake?.type === 'spin', w4 = car.w;
    let smoke = 0;
    if (car.fly > 0.15) return;
    for (let i = 0; i < 4; i++) {
      if (car.lost >> i & 1) continue;
      const w = w4?.[i], rear = i > 1, surf = surface(T, car, i), load = clamp((w?.load ?? 2500) / 2600, 0, 1.4);
      W.set(o.x + L.x * WX[i] + F.x * WZ[i], o.y + 0.03, o.z + L.z * WX[i] + F.z * WZ[i]);
      const lock = Math.max(w?.lock ?? 0, rear ? 0 : car.lock || 0), slip = Math.max(0, w?.slip ?? 0), ang = Math.abs(w?.ang ?? car.beta ?? 0), sl = Math.abs(car.slide || 0);
      // cuánto se arrastra la goma por el suelo, 0..1
      const drag = spin ? clamp(v / 9) : Math.max(clamp((lock - 0.1) * 1.3), rear ? clamp((slip - 0.09) * 5) : 0, clamp((Math.max(ang, sl) - (rear ? 0.10 : 0.16)) * 4.5)) * clamp(v / 6 + slip * 4);
      if (surf === SURFACE.road || surf === SURFACE.kerb || surf === SURFACE.runoff) {
        if (!again) marks.wheel(car.i * 4 + i, W.x, W.y - 0.016, W.z, F.x, F.z, WW[i], drag * load * dry * (surf === SURFACE.kerb ? 0.5 : 0.8), 0);
        if (drag > 0.06 && dry > 0.05) {
          smoke = Math.max(smoke, drag * dry);
          const heat = drag * dry * Math.min(1.5, 0.35 + v / 22);
          for (let n = due(st, 's' + i, heat * lod * DETAIL * (spin ? 46 : 34) * dt); n > 0; n--) {
            const f = 0.10 + rnd() * 0.22, sd = i % 2 ? -1 : 1;
            soft.emit(W.x + spread(0.16) - F.x * 0.25, W.y + 0.06 + rnd() * 0.1, W.z + spread(0.16) - F.z * 0.25, F.x * v * f + spread(1) + L.x * sd * 0.8, 0.5 + rnd() * 1.5, F.z * v * f + spread(1) + L.z * sd * 0.8,
              1.0 + rnd() * (1.5 + 1.6 * drag), 0.13 + 0.08 * drag, 1.0 + rnd() * 1.4 + 1.3 * drag, (0.12 + 0.24 * drag) * (0.6 + 0.6 * rnd()), 1.5, 0.35, SM[0], SM[1], SM[2], PUFF + Math.floor(rnd() * 8));
          }
        }
        // vapor al patinar en mojado
        if (drag > 0.15 && wet > 0.12) for (let n = due(st, 'v' + i, drag * lod * 14 * dt); n > 0; n--) soft.emit(W.x, W.y + 0.1, W.z, F.x * v * 0.2 + spread(1), 0.6 + rnd(), F.z * v * 0.2 + spread(1), 0.8 + rnd(), 0.2, 1.2, 0.16, 1.6, 0.4, 0.8, 0.8, 0.82, PUFF + Math.floor(rnd() * 8));
        // polvo y virutas al pisar lo sucio, fuera de la trazada
        const off = Math.abs(car.dev || 0);
        if (dry > 0.3 && v > 38 && (off > 3.2 || surf === SURFACE.runoff)) for (let n = due(st, 'p' + i, lod * dry * clamp((off - 2.5) / 4) * v * 0.05 * dt * (surf === SURFACE.runoff ? 3 : 1)); n > 0; n--) soft.emit(W.x, W.y + 0.05, W.z, F.x * v * 0.3 + spread(0.8), 0.3 + rnd() * 0.8, F.z * v * 0.3 + spread(0.8), 0.9 + rnd() * 1.2, 0.15, 1.3 + rnd(), 0.09, 1.7, 0.1, 0.42, 0.37, 0.31, PUFF + Math.floor(rnd() * 8));
        // arena en la pista: la levantan las ruedas de atrás
        if (rear && sim.track.sand && dry > 0.3 && v > 15) { const sa = sim.track.sand[Math.max(0, car.cell) * 11 + (i % 2 ? car.lb : car.la)] || 0; if (sa > 0.1) for (let n = due(st, 'a' + i, lod * sa * v * 0.16 * dt * DETAIL); n > 0; n--) soft.emit(W.x, W.y + 0.06, W.z, F.x * v * (0.1 + 0.2 * rnd()) + spread(1.2), 0.4 + rnd() * 1.4, F.z * v * (0.1 + 0.2 * rnd()) + spread(1.2), 0.9 + rnd() * 1.3, 0.2, 1.6 + rnd() * 1.6, 0.13 * (0.4 + sa), 1.5, 0.1, 0.60, 0.52, 0.39, PUFF + Math.floor(rnd() * 8)); }
        if (near > 0 && dry > 0.3 && v > 30 && off > 3) for (let n = due(st, 'm' + i, near * v * 0.06 * dt); n > 0; n--) bits.stone(W.x + spread(0.2), W.y + 0.04, W.z + spread(0.2), F.x * v * 0.35 + spread(2.5), 0.8 + rnd() * 2.4, F.z * v * 0.35 + spread(2.5), 1.6, 0.008 + rnd() * 0.012, o.y, 1.2, 0.3, 9.81, 0, 0.02, 0.02, 0.021);
      } else if (v > 2) {
        const gravelS = surf === SURFACE.gravel, k = clamp(v / 32) * (0.45 + 0.55 * clamp(ang * 5 + lock + slip * 4 + (spin ? 1 : 0))), mud = clamp(wet * 1.6);
        if (!again) marks.wheel(car.i * 4 + i, W.x, W.y - 0.012, W.z, F.x, F.z, WW[i] * 1.15, 0.35 + 0.5 * k, gravelS ? 2 : 1);
        for (let n = due(st, 'g' + i, k * lod * DETAIL * (gravelS ? 42 : 20) * dt * (1 - 0.8 * mud)); n > 0; n--) {
          const f = 0.12 + rnd() * 0.3, [r, g, b] = gravelS ? [0.56, 0.48, 0.37] : [0.34, 0.27, 0.18];
          soft.emit(W.x + spread(0.25), W.y + 0.08, W.z + spread(0.25), F.x * v * f + spread(1.8), 0.7 + rnd() * 2.6 * k, F.z * v * f + spread(1.8), 1.3 + rnd() * 2.6, 0.25, 1.4 + rnd() * 2.2 * (0.5 + k), (gravelS ? 0.42 : 0.24) * (0.5 + 0.5 * k), 1.5, -0.05, r, g, b, PUFF + Math.floor(rnd() * 8));
        }
        const thr = Math.max(near, lod * 0.35);
        for (let n = due(st, 't' + i, k * thr * DETAIL * (gravelS ? 95 : 30) * dt); n > 0; n--) {
          const f = 0.15 + rnd() * 0.65, dark = 0.6 + rnd() * 0.7, col = gravelS ? [0.46 * dark, 0.40 * dark, 0.31 * dark] : rnd() < 0.5 && !mud ? [0.07 * dark, 0.13 * dark, 0.03 * dark] : [0.10 * dark, 0.066 * dark, 0.04 * dark];
          bits.stone(W.x + spread(0.22), W.y + 0.05, W.z + spread(0.22), F.x * v * f + spread(3), 1 + rnd() * 6.5 * k, F.z * v * f + spread(3), 2.2 + rnd() * 5, gravelS ? 0.010 + rnd() * rnd() * 0.034 : 0.015 + rnd() * rnd() * 0.05, o.y - 0.01, 0.55, gravelS ? 0.38 : 0.12, 9.81, 0, ...col);
        }
      }
    }
    if (smoke > 0.35 && st.lockT <= 0) { st.lockT = 1.2; SHOW.emit('smoke', { car, k: smoke, x: o.x, y: o.y, z: o.z }); }
  }

  // ---------------------------------------------------------------- fondo contra el suelo
  function floor(car, st, V, o, lod, dt) {
    const v = car.v; if (v < 55 || car.inPit || car.retired) { st.scrape = 0; return; }
    const i = T.idx(car.s), wet = sim.wx?.wet || 0, dry = Math.max(0.05, 1 - wet * 1.1);
    const comp = v * v * d2y[i], kerb = Math.max(0, Math.abs(car.d) - T.hwAt(car.s) + 1.4), susp = Math.max(0, ((car.w?.[2]?.susp ?? 0) + (car.w?.[3]?.susp ?? 0)) * 0.5 - 0.03) * 40;
    // aplastado por la carga + compresión del terreno + bache de ese metro de pista + morro clavado al frenar + depósito
    const sq = clamp((v - 66) / 22), hit = sq * (0.35 + 0.9 * Math.max(0, bump(car.s) - 0.35)) + clamp((comp - 1.2) * 0.28, 0, 1.4) + clamp(kerb * 0.5) * clamp((v - 45) / 30) + susp + clamp(-car.pitch * 26, 0, 0.5) * sq + (car.fuel || 0) * 0.0022 * sq;
    st.cool -= dt;
    if (st.scrape <= 0 && st.cool <= 0 && hit > 0.62 && rnd() < dt * 7) { st.scrape = 0.12 + rnd() * 0.42; st.pow = Math.min(1.8, hit); st.cool = 0.5 + rnd() * 1.6; if (lod > 0.25) SHOW.emit('sparks', { car, k: st.pow, x: o.x, y: o.y, z: o.z }); }
    if (st.scrape <= 0) return; st.scrape -= dt;
    const gy = o.y + 0.005;
    for (let n = due(st, 'k', (240 + 420 * st.pow) * Math.max(0.2, lod) * DETAIL * dry * dt); n > 0; n--) {
      const z = rnd() < 0.3 ? 0.4 + rnd() * 0.3 : -1.3 + rnd() * 0.5, x = spread(0.17), f = 0.30 + rnd() * 0.55, fan = spread(1.6 + 2.6 * rnd());
      bits.spark(o.x + F.x * z + L.x * x, o.y + 0.03, o.z + F.z * z + L.z * x, F.x * v * f + L.x * fan, 0.2 + rnd() * rnd() * 4.2, F.z * v * f + L.z * fan, 0.18 + rnd() * rnd() * 0.75, 0.0035 + rnd() * 0.0045, gy);
    }
    if (rnd() < dt * 14 * lod) soft.emit(o.x - F.x * 1.5, o.y + 0.08, o.z - F.z * 1.5, F.x * v * 0.3, 0.5, F.z * v * 0.3, 0.6 + rnd() * 0.5, 0.15, 0.9, 0.10, 2, 0.2, 0.5, 0.48, 0.46, PUFF + Math.floor(rnd() * 8));
  }

  // hojas del bosque: las levanta el que pasa
  function litter(car, o, lod, near, st, dt) {
    if (!autumn || car.v < 25 || lod < 0.3 || (sim.wx?.wet || 0) > 0.5) return;
    for (let n = due(st, 'h', Math.max(near, 0.3) * car.v * 0.075 * dt); n > 0; n--) {
      const sd = rnd() < 0.5 ? -1 : 1, d = sd * (3 + rnd() * 7), c = rnd(), col = c < 0.35 ? [0.42, 0.17, 0.03] : c < 0.7 ? [0.50, 0.30, 0.05] : [0.24, 0.11, 0.04];
      if (Math.abs(car.d + d) < T.hwAt(car.s) - 1.5 && rnd() < 0.8) continue;
      T.pos(car.s - 2 - rnd() * 6, car.d + d, P); bits.leaf(P[0], P[1] + 0.05, P[2], F.x * car.v * (0.12 + rnd() * 0.2) + L.x * sd * rnd() * 2, 1.5 + rnd() * 3.2, F.z * car.v * (0.12 + rnd() * 0.2) + L.z * sd * rnd() * 2, 5 + rnd() * 6, 0.035 + rnd() * 0.03, P[1] + 0.01, 1.4, 0, 1.9, 0.5, ...col);
    }
  }

  // ---------------------------------------------------------------- sucesos
  const live = () => sim.session && !sim.session.done && !window.__app?.skipping;
  function onEvent(e, replaying) {
    if (!e) return;
    if (e.type === 'session' || e.type === 'sessionEnd') { if (!replaying) reset(e.type === 'session'); return; }
    if (!replaying && !live()) return;
    wreck.event(e, replaying);
    if (e.type === 'debris') { breakUp(e.car, e.part, e.sev, e.broken); SHOW.emit('debris', { car: e.car, k: e.sev, broken: !!e.broken }); }
    else if (e.type === 'barrier') barrier(e);
    else if (e.type === 'contact' && !e.wall && (e.sev || 0) > 2) {
      const V = visuals[e.car?.i], O = visuals[e.other?.i]; if (!V) return; const p = V.root.position, q = O?.root.position || p, k = clamp(e.sev / 14), x = (p.x + q.x) / 2, y = p.y, z = (p.z + q.z) / 2, v = e.car.v;
      F.set(0, 0, 1).applyQuaternion(V.root.quaternion);
      if (e.sev > 4) for (let i = 0; i < 14 + 50 * k; i++) bits.spark(x + spread(0.3), y + 0.2 + rnd() * 0.3, z + spread(0.3), F.x * v * (0.4 + rnd() * 0.5) + spread(5), 0.5 + rnd() * 4, F.z * v * (0.4 + rnd() * 0.5) + spread(5), 0.25 + rnd() * 0.5, 0.005 + rnd() * 0.005, y);
      for (let i = 0; i < 4 + 12 * k; i++) soft.emit(x + spread(0.3), y + 0.3, z + spread(0.3), F.x * v * 0.4 + spread(2), 0.5 + rnd(), F.z * v * 0.4 + spread(2), 0.6 + rnd() * 0.7, 0.15, 0.9, 0.22, 2, 0.2, 0.5, 0.5, 0.52, PUFF + Math.floor(rnd() * 8));
      SHOW.emit('hit', { car: e.car, other: e.other, wall: false, k, x, y, z });
    }
  }
  sim.on((e) => onEvent(e, false));
  function clearAir() { wreck.fresh(); if (pieces.some((q) => q.on && q.rep)) shown = null; soft.clear(); bits.clear(); marks.lift(); haze = 0; for (const s of state) { s.acc = {}; s.scrape = 0; s.mist = 0; } }
  function reset(all = true) {
    for (let i = 0; i < MAXD; i++) { pieces[i].on = false; dMesh.setMatrixAt(i, zero); } dMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAXB; i++) tec.setMatrixAt(i, zero); tec.instanceMatrix.needsUpdate = true;
    wreck.reset(); clearAir(); if (all) marks.clear(); gKey = '';
  }

  // luz para las nubes: la del sol y el cielo del render; de noche, los focos
  const light = R3.sun?.light, U = soft.U;
  function lighting(camera) {
    const tun = ATM[21];
    if (light) U.uSun.value.set(light.color.r, light.color.g, light.color.b).multiplyScalar(light.intensity * 0.32 * (tun < 1 ? tun * tun : 1));
    U.uAmb.value.set((ATM[0] + ATM[4]) / 2, (ATM[1] + ATM[5]) / 2, (ATM[2] + ATM[6]) / 2).multiplyScalar(1.22); if (night) U.uAmb.value.addScalar(0.34); U.uAmb.value.multiplyScalar(tun);
    U.uGnd.value.copy(U.uAmb.value).multiplyScalar(0.42).addScaledVector(U.uSun.value, 0.12);
    // luces traseras más cercanas: tiñen de rojo su propia estela
    const list = [];
    for (const car of sim.cars) { const V = visuals[car.i], e = V.rain?.material?.emissiveIntensity || 0; if (e < 0.5 || car.out || car.state === 'garage') continue; const d = V.root.position.distanceToSquared(camera.position); if (d < 40000) list.push([d, V, e]); }
    list.sort((a, b) => a[0] - b[0]);
    soft.setLights(list.slice(0, 8).map(([, V, e]) => {
      V.body.localToWorld(tmpV.set(0, 0.3, -2.5)); const x = tmpV.x, y = tmpV.y, z = tmpV.z; F.set(0, 0, 1).applyQuaternion(V.root.quaternion); tmpV.sub(camera.position).normalize();
      const f = clamp(0.06 + 1.5 * tmpV.dot(F), 0.04, 1); e *= f;      // la lámpara mira hacia atrás: de frente la tapa el propio coche
      return { x, y, z, k: 0.07, r: 0.095 * e, g: 0.004 * e, b: 0.002 * e, e };
    }));
  }

  // racha (Duna Brava): arena que cruza la pista a ras de suelo por donde mira la cámara, y humo y polvo que se van con ella
  let blow = 0;
  function gusts(dt, burst) {
    const k = sim.wind.k, A = sim.T.aire, [wx, wz] = sim.T.meta.viento.dir, g = sim.track;
    U.uWind.value.set(wx * (1.4 + 6 * k), 0, wz * (1.4 + 6 * k));
    const fc = window.__dir?.focus; if (!burst || !fc || dt <= 0 || k < 0.05 || (sim.wx?.wet || 0) > 0.15) { blow = 0; return; }
    blow += dt * 120 * k * DETAIL;
    for (let n = Math.min(12, Math.floor(blow)); n > 0; n--) {
      blow--;
      const s = sim.T.wrap(fc.s + (rnd() < 0.7 ? rnd() * 150 : -rnd() * 60)), e = A.exp[Math.min(g.n - 1, Math.floor(s / g.step))]; if (rnd() > e) continue;
      sim.T.pos(s, spread(30), P); const v = (7 + 9 * rnd()) * (0.5 + 0.6 * k);
      soft.emit(P[0], P[1] + 0.12 + rnd() * rnd() * 1.1, P[2], wx * v, 0.15 + rnd() * 0.5, wz * v, 1.6 + rnd() * 1.8, 0.7 + rnd(), 3.2 + rnd() * 3, 0.06 + 0.07 * k * rnd(), 0.25, 0.05, 0.60, 0.52, 0.39, WISP + Math.floor(rnd() * 4), 1.6);
    }
    blow = Math.min(blow, 12);
  }

  let wasReplay = false, vapT = 0;
  function update(dt, camera, onboard = false, cut = false) {
    if (dt <= 0 || !camera) return;
    const app = window.__app, isReplay = !!app?.replay?.active || SHOW.now.photo;
    again = isReplay;
    if (isReplay !== wasReplay) { wasReplay = isReplay; clearAir(); }
    if (app?.skipping) { if (soft.alive) clearAir(); return; }
    const mult = SHOW.now.roll ? 1 : SHOW.now.photo ? 0 : isReplay ? app.replay.rate || 1 : sim.session && !sim.session.done ? app?.speed ?? 1 : 1;
    const simDt = Math.min(0.25, dt * mult), burst = mult > 8 ? 0 : 1;
    cam.copy(camera.position); const zoom = Math.max(0.25, Math.tan(camera.fov * Math.PI / 360) / 0.577);
    const vap = [];
    soft.update(simDt);
    if (sim.wind) gusts(simDt, burst);
    for (const car of sim.cars) {
      const V = visuals[car.i]; if (!V) continue;
      const st = state[car.i]; st.lockT -= simDt;
      if (simDt <= 0 || !burst || car.out || car.state === 'garage' || car.parked) continue;
      const o = V.root.position, eff = o.distanceTo(cam) * zoom; if (eff > 420) { st.scrape = 0; continue; }
      const lod = clamp(1.25 - eff / 230, 0.12, 1), near = clamp(1.4 - eff / 38);
      F.set(0, 0, 1).applyQuaternion(V.root.quaternion); L.set(1, 0, 0).applyQuaternion(V.root.quaternion);
      spray(car, st, o, lod, near, simDt); tyres(car, st, V, o, lod, near, simDt); floor(car, st, V, o, lod, simDt); litter(car, o, lod, near, st, simDt);
      // vapor de aleta: mucha carga en curva rápida; con humedad se ve casi siempre
      const lat = Math.abs(car.alat || 0) / 45, hum = (sim.wx?.wet || 0) * 0.5 + (autumn ? 0.15 : 0), k = clamp((clamp((car.v - 48) / 25) * (0.25 + lat) - 0.55 + hum) * 1.8);
      if (eff < 60) vap.push({ i: car.i, root: V.root, k, eff });
    }
    vap.sort((a, b) => a.eff - b.eff); marks.vapour(simDt, vap, 0.5, 0.93, -2.55);
    hazeAt(window.__dir?.focus, onboard, dt, cut || isReplay !== wasReplay); lighting(camera);
    const fc = window.__dir?.focus; if (fc) marbles.update(fc, onboard ? 1 : cam.y - visuals[fc.i].root.position.y, sim.raceOrder?.[0]?.lap ?? (sim.t / 500));
    movePieces(simDt); wreck.update(simDt, cam, zoom, isReplay); gravel(dt); marks.flush();
    const cv = R3.renderer.domElement; bits.update(simDt, cv.width, cv.height);
  }
  // cambio de ángulo en una repetición: se vuelve atrás en el tiempo, fuera lo que quedaba en el aire
  return { update, reset, fresh: clearAir, replayEvent: (e) => onEvent(e, true), soft, bits, marks };
}
