// Alrededores comunes: paddock, aparcamientos, torres de cámaras de TV y helicóptero de la tele. El decorado de cada circuito
// está en js/nature (los tres mapas naturales), js/city (Puerto Alba y la noche) y js/coast.js.
import { buildCameraTowers } from './world/furniture.js';
import * as THREE from 'three';
import * as TX from './textures.js';
import { between } from './track.js';
import { buildUrban } from './city/urban.js';
import { buildNight } from './city/night.js';
import { buildCoast } from './coast.js';
import { buildSerena } from './city/buildSerena.js';
import { buildPaddock, parkedCars, tvHelicopter } from './nature/paddock.js';

function rng(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

export function buildScenery(T, scene, world, quality, sunDir) {
  const r = rng(4242);
  const occ = [], occGrid = new Map(), OCC_C = 64;
  const occFree = (x, z, rad) => {
    const r0 = Math.floor((x - rad) / OCC_C), r1 = Math.floor((x + rad) / OCC_C);
    const c0 = Math.floor((z - rad) / OCC_C), c1 = Math.floor((z + rad) / OCC_C);
    for (let cx = r0; cx <= r1; cx++) for (let cz = c0; cz <= c1; cz++) {
      const lst = occGrid.get(cx * 100003 + cz); if (!lst) continue;
      for (let i = 0; i < lst.length; i++) {
        const o = lst[i], dx = o.x - x, dz = o.z - z, rr = o.r + rad;
        if (dx * dx + dz * dz <= rr * rr) return false;
      }
    }
    return true;
  };
  const claim = (x, z, rad) => {
    const o = { x, z, r: rad }; occ.push(o);
    const r0 = Math.floor((x - rad) / OCC_C), r1 = Math.floor((x + rad) / OCC_C);
    const c0 = Math.floor((z - rad) / OCC_C), c1 = Math.floor((z + rad) / OCC_C);
    for (let cx = r0; cx <= r1; cx++) for (let cz = c0; cz <= c1; cz++) {
      const k = cx * 100003 + cz; let lst = occGrid.get(k); if (!lst) occGrid.set(k, (lst = []));
      lst.push(o);
    }
  };
  const G = (x, z) => (world.coast || world.alba ? world.meshY(x, z) : world.groundY(x, z));
  const maxB = (s) => Math.max(world.barrier(s, 1), world.barrier(s, -1));
  const clearOfTrack = (x, z, rad) => {
    const n = world.nearest(x, z, 6);
    if (n.i < 0) return true;
    const s = n.i * T.ds;
    const dx = x - T.x[n.i], dz = z - T.z[n.i];
    const side = dx * T.lx[n.i] + dz * T.lz[n.i] >= 0 ? 1 : -1;
    const pitSide = between(T, s, T.wrap(T.pit.entryA - 60), T.wrap(T.pit.exitB + 60));
    if (n.d < maxB(s) + rad + 14 + (pitSide ? 40 : 0)) return false;
    if (world.stands) {
      for (const st of world.stands) {
        if (st.side === side && between(T, s, T.wrap(st.s0 - 12), T.wrap(st.s0 + st.len + 12)) && n.d < world.barrier(s, side) + st.depth + 14 + rad) return false;
      }
    }
    return true;
  };
  const free = (x, z, rad) => clearOfTrack(x, z, rad) && occFree(x, z, rad) && !(world.isSea && world.isSea(x, z, rad));
  for (const sp of world.screenSpots || []) claim(sp.x, sp.z, sp.r);
  const out = { update: () => {} };
  const night = !!world.night, urban = !!world.urban, sunset = !!world.sunset, coast = !!world.coast && !world.nature;
  const nature = world.nature;
  const ctx = { T, world, scene, G, r, quality, occ, claim, occFree, night, sunset, clearOfTrack, out };
  if (nature) nature.build(ctx);   // (primero el terreno: el paddock se apoya en él)

  // (el cielo, el sol y la bruma: js/render/sky.js)

  // -------------------------------------------------------------- paddock
  const P = [0, 0, 0];
  const pos = (s, d, dy = 0) => { T.pos(s, d, P); return new THREE.Vector3(P[0], P[1] + dy, P[2]); };
  const yawAt = (s) => Math.atan2(T.tx[T.idx(s)], T.tz[T.idx(s)]);
  {
    const s0 = T.wrap(T.pit.boxes[0].s - 70), len = T.ahead(s0, T.wrap(T.pit.boxes[T.pit.boxes.length - 1].s + 90));
    const pav = coast ? new THREE.MeshStandardMaterial({ map: TX.asphalt(), color: 0xa7abb1, roughness: 0.95 }) : world.mat.tarmac;
    if (coast) {
      // costa: el suelo no sigue a la pista; el asfalto se pega a la malla del terreno (antes iba a la altura de la pista,
      // flotando sobre la ladera, y los camiones y motorhomes, apoyados en el suelo, lo atravesaban)
      pav.polygonOffset = true; pav.polygonOffsetFactor = -2; pav.polygonOffsetUnits = -2;
      const nS = Math.ceil(len / 6), nD = Math.ceil(98 / 6), vp = [], uv = [], ix = [];
      for (let a = 0; a <= nS; a++) for (let b = 0; b <= nD; b++) {
        const s = s0 + (len * a) / nS, d = -150 + (98 * b) / nD; T.pos(T.wrap(s), d, P);
        vp.push(P[0], world.meshY(P[0], P[2]) + 0.06, P[2]); uv.push(d / 9, s / 9);
        if (a && b) { const k = a * (nD + 1) + b, k0 = k - nD - 1; ix.push(k0 - 1, k - 1, k0, k0, k - 1, k); }
      }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(ix); pg.computeVertexNormals();
      if (pg.attributes.normal.getY(0) < 0) { for (let k = 0; k < ix.length; k += 3) [ix[k + 1], ix[k + 2]] = [ix[k + 2], ix[k + 1]]; pg.setIndex(ix); pg.computeVertexNormals(); }
      const pm = new THREE.Mesh(pg, pav); pm.receiveShadow = true; scene.add(pm);
    } else world.along(s0, len, -150, -52, -0.05, pav, 9, 9);
    for (let s = 0; s < len; s += 40) { const p = pos(s0 + s, -100); claim(p.x, p.z, 60); }
    buildPaddock(ctx, { follow: coast });
  }

  // -------------------------------------------------------------- aparcamientos con coches
  const parked = [];
  const lot = (x, z, w, d, yaw) => {
    // (pegado al terreno: plano en una ladera quedaba flotando o enterrado)
    const pg = new THREE.PlaneGeometry(w, d, Math.ceil(w / 6), Math.ceil(d / 6)); pg.rotateX(-Math.PI / 2); pg.rotateY(yaw);
    const pp = pg.attributes.position; for (let k = 0; k < pp.count; k++) { const vx = x + pp.getX(k), vz = z + pp.getZ(k); pp.setXYZ(k, vx, G(vx, vz) + 0.18, vz); }
    pg.computeVertexNormals();
    const pm = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: TX.asphalt(), color: 0x9a9ea4, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 })); pm.receiveShadow = true; scene.add(pm);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let a = -w / 2 + 3; a < w / 2 - 2; a += 2.8) for (let b = -d / 2 + 4; b < d / 2 - 3; b += 7.5) {
      if (r() < 0.18) continue;
      const lx = a * c + b * s, lz = -a * s + b * c;
      parked.push([x + lx, z + lz, yaw + (r() < 0.5 ? 0 : Math.PI)]);
    }
    claim(x, z, Math.hypot(w, d) / 2);
  };
  // candidatos: puntos libres cerca de las gradas
  const tryLot = (s, side, off, w, d) => {
    for (let k = 0; k < 6; k++) {
      const p = pos(s, side * (world.barrier(s, side) + off + k * 25));
      if (free(p.x, p.z, Math.hypot(w, d) / 2)) { lot(p.x, p.z, w, d, yawAt(s)); return true; }
    }
    return false;
  };
  const cn = (i) => T.corners[i % T.corners.length];
  if (!urban && !night && !nature) {
    tryLot(T.wrap(-120), 1, 70, 180, 90);
    tryLot(T.wrap(cn(0).apex), -Math.sign(cn(0).dir) || 1, 60, 120, 80);
    tryLot(T.wrap(cn(7).sIn), -Math.sign(cn(7).dir) || 1, 60, 140, 70);
    tryLot(T.wrap(cn(11).apex), -Math.sign(cn(11).dir) || 1, 70, 120, 80);
  }
  // decorado propio del circuito (ciudad y puerto / focos y desierto / montaña al atardecer)
  if (urban) out.city = buildUrban(ctx);
  if (night) out.city = buildNight(ctx);
  if (coast) out.coast = buildCoast(ctx);
  if (nature?.mar) out.city = buildSerena(ctx);   // Punta Serena
  parkedCars(scene, parked.map(([x, z, yaw]) => [x, G(x, z) + 0.18, z, yaw]));

  // -------------------------------------------------------------- torres de TV
  out.addCameraTowers = (cams) => { nature?.clearViews(T, cams); out.city?.cams?.(cams); buildCameraTowers({ T, scene, world, G, cams: cams.filter((c) => c.tag !== 'boxes' && c.tag !== 'tunel') }); };   // (js/world/furniture.js)

  // -------------------------------------------------------------- helicóptero de la tele
  {
    const tv = tvHelicopter(), heli = tv.obj;
    heli.position.set(0, 160, 0); scene.add(heli);
    let a = 0;
    out.update = (dt, focus, camPos) => {
      if (out.coast) out.coast.update(dt, camPos);
      if (out.city) out.city.update(dt, world.camera, focus);
      a += dt * 0.12;
      if (focus) {
        const tx = focus.x + Math.cos(a) * 220, tz = focus.z + Math.sin(a) * 220;
        heli.position.x += (tx - heli.position.x) * Math.min(1, dt * 0.25);
        heli.position.z += (tz - heli.position.z) * Math.min(1, dt * 0.25);
        heli.position.y = 150 + Math.sin(a * 3) * 6;
        heli.lookAt(focus.x, 150, focus.z);
      }
      tv.spin(dt);
    };
  }
  return out;
}
