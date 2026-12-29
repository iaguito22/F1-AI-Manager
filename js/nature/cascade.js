// Cascade Valley. El labio de la pared y las cubetas se tallan en tools/nature/designs.mjs.
import * as THREE from 'three';
import { rng, sstep } from './noise.js';
import { FALL, streamV } from './layout.js';
import { takimi } from './takimi.js';
import { understory } from './understory.js';
import { waterfall } from './waterfall.js';
import { byways } from './byways.js';
import { Kit, viaduct } from './kit.js';
import { lake, waterMaterial } from './water.js';
import { beside, clearing, fanHill } from './places.js';
import { birds } from './life.js';
import { mist } from './air.js';

const fans = [[2450, 1], [4130, -1], [5260, 1]];
const gaps = [1100, 1440, 1560, 1658, 1730, 1885, 1960, 2080, 2196, 2260, 2340, 2670, 2830, 2980, 3110, 3197, 3250, 3350, 3575, 4570, 4685, 4730, 4840, 4930, 5030, 5110];

export function design(nat, ctx) {
  const sun = ctx.world.sunDir, p = [];
  nat.windows = gaps.map(s => {
    ctx.T.pos(s, 0, p);
    const x = p[0] + 25 * sun.x / sun.y, z = p[2] + 25 * sun.z / sun.y;
    clearing(nat, x, z, 14, 22);
    return [x, z];
  });
  // El postprocesado integra la luz en coordenadas del mundo. Enviar solo
  // los claros próximos, también al cambiar de cámara durante una repetición.
  const post = ctx.world.render.post;
  const openings = gaps.map(s => {
    ctx.T.pos(s, 0, p);
    return new THREE.Vector3(...p);
  });
  nat.updates.push((dt, cam) => {
    const live = post.openings;
    if (!live) return;
    let i = 0;
    for (const q of openings) if (q.distanceToSquared(cam.position) < 145 ** 2 && i < live.length)
      live[i++].copy(q);
    while (i < live.length) live[i++].set(1e5, 0, 1e5);
  });
  for (const [s, side] of fans) {
    const [x, , z] = beside(ctx, s, side, 44);
    clearing(nat, x, z, 41, 69);
  }
  // Solo abrir la garganta, sin despejar el bosque de la orilla opuesta.
  nat.openAt = (x, z) => {
    const u = (x - FALL.x) * FALL.cos - (z - FALL.z) * FALL.sin;
    const v = (x - FALL.x) * FALL.sin + (z - FALL.z) * FALL.cos;
    return sstep(16, 33, Math.abs(v - streamV(Math.min(u, 0))) + Math.max(0, -180 - u, u - 90));
  };
}

function canopy(nat, ctx) {
  const { T, world } = ctx;
  const r = rng(731), p = [];
  for (const [start, end] of [[990, 1220], [1490, 2350], [2580, 3390], [3510, 3670], [4470, 5180]]) {
    for (const side of [-1, 1]) {
      if (start === 3510 && side > 0) continue;
      for (let s = start + 9 * r(); s < end; s += 8 + r() * 13) {
        const d = world.barrier(s, side) + 3 + r() * 2;
        if (d > 34) continue;
        T.pos(s, side * d, p);
        const y = world.meshY(p[0], p[2]);
        if (y < p[1] - 3 || nat.edgeRaw(p[0], p[2]) < 0 ||
            nat.windows.some(([x, z]) => Math.hypot(p[0] - x, p[2] - z) < 27)) continue;
        nat.extraTrees.push([p[0], p[2], start === 3510 ? 'roble' : 'dosel', .95 + r() * .42]);
      }
    }
  }
  // En el puente la sombra viene de los árboles de la orilla, no del tablero.
  // El sol proyecta la copa río abajo. Dejar libre la vista hacia el salto.
  for (const s of [3368, 3387, 3405, 3436, 3462, 3494, 3518, 3543, 3574]) {
    T.pos(s, 0, p);
    const h = 31 + 9 * r(), { sunDir: sun, meshY } = world;
    const x = p[0] + h * sun.x / sun.y, z = p[2] + h * sun.z / sun.y;
    const y = meshY(x, z);
    if (y <= nat.waterY(x, z) || nat.edgeRaw(x, z) < 3) continue;
    // Si la orilla queda muy por debajo del tablero, la copa ancha invadiría
    // la calzada. En esa orilla crece un cedro estrecho.
    nat.extraTrees.push([x, z, y < p[1] - 8 || s > 3480 ? 'sugi' : 'dosel', Math.min(1.67, Math.max(.94, (h + p[1] - y) / 26))]);
  }
  // Sotobosque junto a la valla. Alternar matorral, cedros jóvenes y árboles
  // medianos en lugar de repetir la misma silueta a intervalos regulares.
  for (const side of [-1, 1]) for (let s = 950; s < 5340; s += 1.7 + r() * 3) {
    if ((s > 3390 && s < 3510) || (side > 0 && s > 3350 && s < 3700)) continue;
    const off = 2.8 + 9 * r();
    T.pos(s, side * (world.barrier(s, side) + off), p);
    const [x, , z] = p, y = world.meshY(x, z);
    if (nat.edgeRaw(x, z) < 1 || y < nat.waterY(x, z) + 1 || ctx.occFree?.(x, z, 1) === false) continue;
    const small = off < 6 || r() < 0.58;
    const grove = Math.sin(s / 62 + side * .87);
    const species = small ? 'espino' : r() < .55 ? (grove < -.24 ? 'hinoki' : 'sugi') : 'tilo';
    const bamboo = (s > 1530 && s < 1650) || (s > 2770 && s < 2900) || (s > 4880 && s < 5020);
    nat.extraTrees.push([x, z, !small && bamboo ? 'bambu' : !small && grove > .65 ? 'arce' : species,
      small ? .47 + r() : .39 + r() * .64]);
  }
  // Matas arraigadas en fisuras de la pared húmeda.
  for (let i = 0; i < 1450; i++) {
    const u = -39 + 102 * r(), v = (r() < .5 ? 1 : -1) * (15 + 143 * r());
    const x = FALL.x + FALL.cos * u + FALL.sin * v, z = FALL.z - FALL.sin * u + FALL.cos * v, y = world.meshY(x, z);
    if (y < 5 || y > 146 || r() < .28 + .24 * Math.sin(v / 9 + y / 16)) continue;
    nat.extraTrees.push([x, z, r() < .86 ? 'espino' : 'tilo', .55 + r() * .96]);
  }
}

// Placa esmaltada a la entrada del puente Takimi. En equipos sin fuente
// japonesa se mantiene el nombre en alfabeto latino.
function bridgeSign(g, k, T, s) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  c.width = 1024;
  c.height = 384;
  ctx.fillStyle = '#164551';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = ctx.fillStyle = '#f6f7ec';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.roundRect(16, 16, 992, 352, 19);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = 'bold 179px "Yu Gothic", "Hiragino Kaku Gothic ProN", "Noto Sans CJK JP", sans-serif';
  const jp = ctx.measureText('滝').actualBoundingBoxRight !== ctx.measureText('糸').actualBoundingBoxRight;
  if (jp) ctx.fillText('滝 見 橋', 512, 214);
  ctx.font = jp ? 'bold 77px Arial' : 'bold 126px Arial';
  ctx.fillText('Takimi Bridge', 512, jp ? 319 : 232);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.2),
    new THREE.MeshStandardMaterial({ map, roughness: .48, metalness: .13 }));
  const p = [], i = T.idx(s), yaw = Math.atan2(-T.tx[i], -T.tz[i]);
  T.pos(s, T.barrier(s, 1) + 2.6, p);
  k.push(...p, yaw);
  const metal = { l: 'chapa', c: [1.32, 1.48, 1.52], k: .61, r: .44 };
  for (const x of [-.96, .96]) k.cyl(x, -6, 0, .084, .078, 11.6, 8, metal);
  k.box(0, 4.65, .12, 3.24, 1.24, .12, metal, 'nsewtb');
  k.pop();
  sign.position.set(p[0] + .19 * Math.sin(yaw), p[1] + 5.27, p[2] + .19 * Math.cos(yaw));
  sign.rotation.y = yaw;
  sign.receiveShadow = true;
  g.add(sign);
}

// Torii de la poza y pretiles del puente. Quedan fuera de las protecciones.
function crossing(k, T, [a, b]) {
  const lacquer = { l: 'tabla', c: [2.4, .115, .034], r: .44 };
  const bronze = { c: [.032, .046, .044], k: .56, r: .43 };
  const granite = { l: 'silleria', c: [.72, .79, .78] };
  const gold = { c: [.71, .42, .11], k: .68, r: .32 };
  k.push(-486, FALL.pool, 1276, 2.06, 1.32);
  for (const sign of [-1, 1]) {
    const x = 4.3 * sign;
    k.cyl(x, -18, 0, .92, .92, 18.5, 16, granite);
    k.cyl(x, .5, 0, .73, .63, 1.6, 16, bronze);
    k.cyl(x, 2.1, 0, .59, .49, 7.1, 16, lacquer);
    k.cyl(x, 9.2, 0, .76, .76, .39, 16, bronze);
    k.cyl(x, 2.1, 0, .65, .65, .08, 16, gold);
  }
  k.box(0, 7, 0, 13, .57, .41, lacquer, 'nsewtb');
  k.box(0, 7.57, 0, .65, 2.1, .41, lacquer);
  k.box(0, 7.68, .26, 1.26, 1.72, .19, gold);
  k.box(0, 7.76, .37, 1.1, 1.55, .08, bronze);
  for (let j = -8; j < 8; j++) {
    const pt = (i, y) => [i * .96, y + .69 * (i / 8) ** 4, 0];
    k.beam(pt(j, 9.9), pt(j + 1, 9.9), 1.04, .72, lacquer);
    k.beam(pt(j, 10.36), pt(j + 1, 10.36), 1.48, .29, bronze);
  }
  k.pop();
  for (const side of [-1, 1]) {
    const at = (s, h) => {
      const p = [];
      T.pos(s, side * (T.barrier(s, side) + .94), p);
      return [p[0], p[1] + h, p[2]];
    };
    for (let s = a; s <= b; s += 3) {
      const [x, y, z] = at(s, 0);
      k.cyl(x, y - .3, z, .14, .14, 1.94, 10, lacquer);
      k.cyl(x, y + 1.64, z, .17, .12, .17, 10, bronze);
      if (s < b) for (const h of [.46, .96, 1.46]) k.beam(at(s, h), at(s + 3, h), .15, .12, lacquer);
      if ((s - a) % 18) continue;
      k.box(x, y - .46, z, .82, 2.2, .82, granite);
      k.box(x, y + 1.74, z, .93, .12, .93, bronze);
      k.cyl(x, y + 1.86, z, .11, .073, 1.49, 8, lacquer);
      k.cyl(x, y + 3.22, z, .17, .17, .06, 8, gold);
      k.box(x, y + 3.29, z, .59, .08, .59, bronze);
      k.box(x, y + 3.35, z, .46, .65, .46, { c: [1, .75, .43], e: .55 });
      for (const i of [-1, 1]) for (const j of [-1, 1])
        k.box(x + i * .23, y + 3.35, z + j * .23, .046, .65, .046, bronze);
      for (const h of [3.47, 3.86]) k.box(x, y + h, z, .485, .039, .485, bronze);
      k.cyl(x, y + 4, z, .6, .08, .31, 4, bronze);
      k.cyl(x, y + 4.31, z, .065, .018, .125, 8, gold);
    }
  }
}

export function decorate(nat, ctx, kitMat) {
  const { T, world } = ctx, Y = world.meshY, g = nat.group, kit = new Kit();
  const water = waterMaterial({ lake: true, deep: [.005,.028,.017], shallow: [.029,.11,.056], wave: .75 });
  g.add(lake(Y, FALL.pool, -650, -360, 1130, 1420, 2, water));
  g.add(lake(Y, 23, -303, -178, 1095, 1380, 2, water));
  nat.waterY = (x, z) => x < -360 ? FALL.pool : x > -303 && x < -178 && z > 1095 && z < 1380 ? 23 : -Infinity;
  viaduct(kit, T, ...nat.plan.viaducts[0], Y, { span: 16, pier: 3 });
  crossing(kit, T, nat.plan.viaducts[0]);
  bridgeSign(g, kit, T, nat.plan.viaducts[0][0] - 11);
  nat.extraTrees = [];
  canopy(nat, ctx);
  // El talud de T1 es demasiado empinado para el público. Escalonar el
  // sotobosque por debajo de los cedros sin invadir la escapatoria.
  const slopeRng = rng(919);
  for (let x = 771; x < 824; x += 6) for (let z = -29; z < 44; z += 7) {
    const a = x + slopeRng() * 5, b = z + slopeRng() * 6;
    if (nat.edgeRaw(a, b) < 5 || slopeRng() < .32) continue;
    nat.extraTrees.push([a, b, slopeRng() < .55 ? 'espino' : 'arce', .65 + slopeRng() * .52]);
  }
  waterfall(nat);
  byways(nat, kit, T);
  takimi(nat,kit,T,world);
  understory(nat,ctx,kit);
  fans.forEach(([s, side], i) => nat.smokes.push(...fanHill(nat, ctx, kit,
    { s, side, off: 19, r: 34, n: 270, tents: 10, seed: 172 + i })));
  g.add(kit.mesh(kitMat));
  birds(g, [[-745, 95, 1060, 68, 15, 0.9], [570, 126, 780, 110, 22, 1.2]]);
  mist(nat, ctx, null, { n: 18, size: 72, k: 0.17 });

  // En el tramo de bosque de montaña, el relieve y los árboles tapan por completo
  // el complejo de meta y los tramos lejanos de barreras. Ocultarlos solo con
  // cámara pegada a la pista (nunca en TV, aérea, repetición ni menú; coches intactos).
  const KEEP = new Set(['bosque', 'terreno', 'decorado', 'suelo', 'cielo', 'sol', 'césped', 'sombra coches']);
  const NON_GROUND = new Set(['track', 'heli', 'aerial', 'wide', 'free']);
  let cullList = null, hidden = false;
  const sp = new THREE.Sphere(), pCam = [0, 0, 0];
  const collectCull = () => {
    const sc = ctx.scene, cars = new Set();
    for (const r of world.render?.cars || []) r.traverse((o) => cars.add(o));
    const list = [];
    for (const root of sc.children) {
      if (KEEP.has(root.name) || cars.has(root)) continue;
      const isComplex = root.name === 'boxes' || root.name === 'paddock';
      root.traverse((o) => {
        if (!o.isMesh || !o.geometry || cars.has(o) || !(o.layers.mask & 1)) return;
        if (isComplex) { list.push(o); return; }
        if (o.isInstancedMesh || o.geometry.isInstancedBufferGeometry) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const bs = o.geometry.boundingSphere;
        if (!bs || bs.radius > 220) return;
        sp.copy(bs).applyMatrix4(o.matrixWorld);
        const nr = T.nearest(sp.center.x, sp.center.z, 6);
        if (!nr || nr.i < 0) return;
        const sm = nr.i * T.ds;
        // Solo piezas del sector de meta/recta principal (lejos del bosque de montaña).
        if (sm < 820 || sm > 5550) list.push(o);
      });
    }
    return list;
  };
  const setHidden = (v) => {
    if (v === hidden || !cullList) return;
    hidden = v;
    for (let i = 0; i < cullList.length; i++) {
      if (v) cullList[i].layers.disable(0);
      else cullList[i].layers.enable(0);
    }
  };
  nat.updates.push((dt, cam, focus, zoom, sim) => {
    if (!cullList) cullList = collectCull();
    if (!sim?.session || zoom >= 1.35 || cam.fov < 36) { setHidden(false); return; }
    const app = window.__app, dir = window.__dir;
    if (app?.replay?.playing || app?.replay?.active || (dir && NON_GROUND.has(dir.actualType || dir.type))) {
      setHidden(false); return;
    }
    const h = cam.position.y - world.groundY(cam.position.x, cam.position.z);
    if (h > 7.5) { setHidden(false); return; }
    const nr = T.nearest(cam.position.x, cam.position.z, 5);
    if (!nr || nr.i < 0 || nr.d2 > 28 * 28) { setHidden(false); return; }
    const s = nr.i * T.ds;
    // Histéresis de 30 m en el tramo del bosque orientado hacia la recta de meta.
    if (!hidden && s >= 1520 && s <= 2180) setHidden(true);
    else if (hidden && (s < 1490 || s > 2210)) setHidden(false);
  });
}
