// Mapas naturales (Monte Alto, Val d'Ambre, Neural Park): carga, terreno, vegetación y decorado propio.
// Uso: const nature = await loadNature(id, calidad) (null si el circuito no es de estos); world.js le pide el material de
// la hierba y scenery.js llama a nature.build(ctx) antes de montar el paddock.
import * as THREE from 'three';
import { PLANS } from './plans.js';
import { loadRelief, loadArray } from './assets.js';
import { buildTerrain, reliefMaps } from './terrain.js';
import { terrainMaterial, dataTex, SHARED } from './terrainMat.js';
import { clamp, sstep, noise2, fbm } from './noise.js';

export async function loadNature(id, quality = 'high') {
  const plan = PLANS[id]; if (!plan) return null; const hi = quality !== 'low', size = hi ? 1024 : 512;
  const [relief, tA, tN] = await Promise.all([loadRelief(id), loadArray(plan.layers.map((l) => `tex/${l.tex}_a.jpg`), { size, aniso: hi ? 8 : 2 }), loadArray(plan.layers.map((l) => `tex/${l.tex}_n.jpg`), { srgb: false, size, aniso: hi ? 4 : 1 })]);
  const n = relief.near.n, c1 = dataTex(new Uint8Array(n * n * 4), n), c2 = dataTex(new Uint8Array(n * n * 4), n), nf = relief.far.n, f1 = dataTex(new Uint8Array(nf * nf * 4), nf), f2 = dataTex(new Uint8Array(nf * nf * 4), nf);
  const rect = (g) => { const w = g.n * g.cell; return new THREE.Vector4(relief.c[0] - g.half - g.cell / 2, relief.c[1] - g.half - g.cell / 2, 1 / w, 1 / w); };
  const base = { tA, tN, layers: plan.layers, rock: plan.rock, snow: plan.snow, alt: plan.alt };
  const mats = { near: terrainMaterial({ ...base, c1, c2, rect: rect(relief.near) }, 'near'), far: terrainMaterial({ ...base, c1: f1, c2: f2, rect: rect(relief.far) }, 'far'), lawn: terrainMaterial({ ...base, c1, c2, rect: rect(relief.near) }, 'lawn') };
  const nat = { id, plan, relief, mats, quality, hi, ctl: { c1, c2, f1, f2 }, updates: [] };
  nat.build = (ctx) => build(nat, ctx);
  nat.update = (dt, cam, focus) => { SHARED.uTime.value += dt; const zoom = 0.577 / Math.tan(cam.fov * Math.PI / 360); nat.terrain?.update(cam.position, zoom); for (const f of nat.updates) f(dt, cam, focus, zoom); };
  return nat;
}

function paintControls(nat, sunDir) {
  const { relief: R, plan, ctl } = nat; const forest = nat.forestAt || (() => 0);
  for (const [g, a, b] of [[R.near, ctl.c1, ctl.c2], [R.far, ctl.f1, ctl.f2]]) {
    const { ao, sun } = reliefMaps(g, sunDir), A = a.image.data, B = b.image.data, { n, cell, half, h } = g;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = R.c[0] - half + i * cell, z = R.c[1] - half + j * cell;
      A[k * 4] = 255 * forest(x, z, h[k], g, k); A[k * 4 + 1] = 0; A[k * 4 + 2] = 255 * sun[k]; A[k * 4 + 3] = 255 * ao[k];
      B[k * 4] = g.ice[k]; B[k * 4 + 1] = g.talus[k]; B[k * 4 + 2] = g.flow[k]; B[k * 4 + 3] = 255;
    }
    a.needsUpdate = b.needsUpdate = true;
  }
}

function build(nat, ctx) {
  const { T, world, scene } = ctx, plan = nat.plan;
  nat.terrain = buildTerrain(T, world, scene, nat.relief, { ...plan, stands: world.stands }, nat.mats.near, nat.mats.far, nat.quality);
  world.groundY = world.meshY = ctx.G = nat.terrain.meshY; world.mat.terrain = nat.mats.near;
  paintControls(nat, world.sunDir);
}
