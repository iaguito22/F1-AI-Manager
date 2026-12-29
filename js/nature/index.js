// Mapas naturales (Monte Alto, Val d'Ambre, Neural Park): carga, terreno, vegetación y decorado propio.
// Uso: const nature = await loadNature(id, calidad) (null si el circuito no es de estos); world.js le pide el material de
// la hierba y scenery.js llama a nature.build(ctx) antes de montar el paddock.
import * as THREE from 'three';
import { PLANS } from './plans.js';
import { loadRelief, loadArray } from './assets.js';
import { buildTerrain, reliefMaps } from './terrain.js';
import { terrainMaterial, dataTex, SHARED } from './terrainMat.js';
import { clamp, sstep, noise2, fbm } from './noise.js';
import { buildCover } from './cover.js';
import { kitTextures, kitMaterial } from './kit.js';
import { flags, smoke } from './life.js';
import { paintWear, setEdge } from './places.js';
import * as MOUNT from './mount.js';
import * as FOREST from './forest.js';
import * as GP from './gp.js';
import * as DUNA from './duna.js';
import { buildForest, densityMap, edgeMap } from './forestry.js';
import { serena } from '../city/serena.js';
import * as COAST from '../city/serenaMap.js';

import * as CASCADE from './cascade.js';

const SCENES = { cascade: CASCADE, mount: MOUNT, forest: FOREST, gp: GP, coast: COAST, duna: DUNA };

export async function loadNature(id, quality = 'high') {
  const plan = PLANS[id]; if (!plan) return null; const hi = quality !== 'low', size = hi ? 1024 : 512;
  SHARED.uWind.value.set(...(plan.wind || [0.8, 0.6, 1, 0]));
  const lf = plan.leaves, lsz = hi ? 512 : 256;
  const [kit, relief, tA, tN, tFA, tFN] = await Promise.all([kitTextures(hi),loadRelief(id), loadArray(plan.layers.map((l) => `tex/${l.tex}_a.jpg`), { size, aniso: hi ? 4 : 2 }), loadArray(plan.layers.map((l) => `tex/${l.tex}_n.jpg`), { srgb: false, size, aniso: hi ? 2 : 1 }),
    loadArray(lf.map((l) => `leaf/${l}_a.jpg`), { size: lsz, aniso: 2 }), loadArray(lf.map((l) => `leaf/${l}_n.jpg`), { srgb: false, size: lsz, aniso: 2 })]);
  const n = relief.near.n, c1 = dataTex(new Uint8Array(n * n * 4), n), c2 = dataTex(new Uint8Array(n * n * 4), n), nf = relief.far.n, f1 = dataTex(new Uint8Array(nf * nf * 4), nf), f2 = dataTex(new Uint8Array(nf * nf * 4), nf);
  const rect = (g) => { const w = g.n * g.cell; return new THREE.Vector4(relief.c[0] - g.half - g.cell / 2, relief.c[1] - g.half - g.cell / 2, 1 / w, 1 / w); };
  const base = { tA, tN, layers: plan.layers, rock: plan.rock, snow: plan.snow, alt: plan.alt, fields: plan.fields, mar: !!plan.mar, dunas: !!plan.dunas, volcano: plan.volcano };
  const mats = { near: terrainMaterial({ ...base, c1, c2, rect: rect(relief.near) }, 'near'), far: terrainMaterial({ ...base, c1: f1, c2: f2, rect: rect(relief.far) }, 'far'), lawn: terrainMaterial({ ...base, c1, c2, rect: rect(relief.near) }, 'lawn') };
  if (plan.mar || plan.gorge) mats.cliff = terrainMaterial({ ...base, c1, c2, rect: rect(relief.near), gorge: plan.gorge }, 'cliff');
  const nat = { id, plan, relief, mats, quality, hi, ctl: { c1, c2, f1, f2 }, leaf: { tFA, tFN }, leafNames: lf, kit, group: new THREE.Group(), flagList: [], smokes: [], uZoom: { value: 1 }, updates: [] };
  nat.build = (ctx) => build(nat, ctx);
  // cámaras de TV: se tala lo que tape la pista en el tramo que cubre cada una
  nat.clearViews = (T, cams) => { const P = [0, 0, 0], b = new THREE.Vector3(); let n = 0; for (const c of cams) { nat.trees.clearDisc(c.pos.x, c.pos.z, 7); for (const q of c.cov || []) { T.pos(q * 10, 0, P); b.set(P[0], P[1] + 0.8, P[2]); if (b.distanceTo(c.pos) > 12) n += nat.trees.clearLine(c.pos, b, 1.2); } } console.info('talados', n); };
  const calm = SHARED.uWind.value.z;   // con racha (sim/viento.js), la hierba, los árboles y las banderas se doblan más
  nat.update = (dt, cam, focus, sim) => { SHARED.uTime.value += dt; if (sim?.wind) SHARED.uWind.value.z += (calm * (1 + .45 * sim.wind.k) - SHARED.uWind.value.z) * Math.min(1, dt); const zoom = Math.min(4.0, 0.577 / Math.tan(cam.fov * Math.PI / 360)); nat.uZoom.value = zoom; nat.terrain?.update(cam.position, zoom); nat.trees?.update(cam, focus, zoom); for (const f of nat.updates) f(dt, cam, focus, zoom, sim); };
  return nat;
}

// mapas de control: suelo de bosque, tierra pisada, sol y oclusión (con la sombra que echan los propios árboles)
function paintControls(nat, sunDir) {
  const { relief: R, plan, ctl } = nat, c = R.c, FM = plan.fields ? SCENES[nat.id].fieldMask : null, CAN = plan.forest?.canopy ?? 0;
  for (const [g, a, b, D] of [[R.near, ctl.c1, ctl.c2, nat.dens], [R.far, ctl.f1, ctl.f2, nat.densF]]) {
    const { ao, sun, ray } = reliefMaps(g, sunDir, D, CAN), A = a.image.data, B = b.image.data, { n, h } = g; if (g === R.near) nat.ray = ray;
    for (let k = 0; k < n * n; k++) {
      A[k * 4] = 255 * clamp(D[k] * 1.15); A[k * 4 + 1] = 255 * (nat.wear && g === R.near ? nat.wear[k] : 0); A[k * 4 + 2] = 255 * sun[k]; A[k * 4 + 3] = 255 * ao[k] * (1 - 0.35 * D[k]);
      B[k * 4] = g.ice[k]; B[k * 4 + 1] = g.talus[k]; B[k * 4 + 2] = g.flow[k]; B[k * 4 + 3] = FM ? 255 * (1 - FM(c[0] - g.half + (k % n) * g.cell, c[1] - g.half + Math.floor(k / n) * g.cell) * clamp(1 - D[k] * 5)) : 255;
    }
    a.needsUpdate = b.needsUpdate = true;
  }
}

function build(nat, ctx) {
  const { T, world, scene, renderer } = ctx, plan = nat.plan, t0 = performance.now(), lap = [], mark = (n) => lap.push(n + ' ' + Math.round(performance.now() - t0));
  if (plan.mar) { nat.mar = serena(T); world.isSea = (x, z, r = 0) => nat.mar.sd(x, z) < r + 14; }   // (Punta Serena: línea de costa y fondo del mar, js/city/serena.js)
  nat.terrain = buildTerrain(T, world, scene, nat.relief, { ...plan, stands: world.stands, mar: nat.mar }, nat.mats.near, nat.mats.far, nat.quality); mark('terreno');
  world.groundY = world.meshY = ctx.G = nat.terrain.meshY; world.mat.terrain = nat.mats.near;
  nat.edge = edgeMap(nat, nat.terrain); 
  { const g = nat.relief.near, c = nat.relief.c; nat.edgeRaw = (x, z) => { const i = clamp(Math.round((x - c[0] + g.half) / g.cell), 0, g.n - 1), j = clamp(Math.round((z - c[1] + g.half) / g.cell), 0, g.n - 1); return nat.edge[j * g.n + i]; }; }
  setEdge(nat.edgeRaw); const SC = SCENES[nat.id]; SC?.design(nat, ctx); nat.group.name = 'decorado'; nat.group.userData.dynamic = true; scene.add(nat.group); if (SC) { nat.mats.kit = kitMaterial(nat.kit); SC.decorate(nat, ctx, nat.mats.kit); flags(nat.group, nat.flagList); smoke(nat.group, nat.smokes); } paintWear(nat); mark('decorado');
  nat.blocked = (x, z) => (nat.ocupado && nat.ocupado(x, z)) || (nat.blockR || []).some((b) => Math.hypot(x - b[0], z - b[1]) < b[2]) || (!!nat.waterY && world.meshY(x, z) < nat.waterY(x, z) + 0.15);
  if (plan.fields) nat.farmAt = (x, z) => SCENES[nat.id].fieldMask(x, z) > 0.5 && nat.densAt(x, z) < 0.1;
  nat.dens = densityMap(nat, nat.relief.near, nat.edge); nat.densF = densityMap(nat, nat.relief.far, null); mark('densidad');
  paintControls(nat, world.sunDir); mark('luces');
  { const g = nat.relief.near, c = nat.relief.c; nat.shadeY = (x, z) => { const i = clamp(Math.round((x - c[0] + g.half) / g.cell), 0, g.n - 1), j = clamp(Math.round((z - c[1] + g.half) / g.cell), 0, g.n - 1); return nat.ray[j * g.n + i]; }; }
  nat.trees = buildForest(nat, ctx, world.renderer);
  for (const [a,b] of nat.sunWindows || []) nat.trees.clearLine(a,b,4.35);
  world.treeBlocked = nat.trees.hides; mark('bosque');
  if (plan.cover) nat.cover = buildCover(nat, ctx); mark('suelo');
  console.info('naturaleza (ms):', lap.join(' · '));
}
