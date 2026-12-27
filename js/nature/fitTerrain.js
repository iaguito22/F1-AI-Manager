// Encaja la malla de terreno del mundo con la pista. La usan los circuitos que no tienen relieve propio (los naturales: terrain.js).
import * as THREE from 'three';
// Terreno siempre por debajo del asfalto y de los pianos en todo el circuito (rehace la malla de world.js).
// extra(x, z, n): altura que se suma (taludes del público en el bosque); n = punto de pista más cercano.
// cone > 0: cada punto de pista solo limita el suelo en un cono de esa pendiente (con desniveles fuertes, el mínimo
// en 130 m a la redonda dejaba la pista flotando varios metros sobre el terreno en las rampas)
export function fitTerrain(ctx, extra = null, cone = 0) {
  const { T, world, scene } = ctx;
  const nearest = world.nearest || T.nearest;
  const tCell = 40, tGrid = new Map(), _P = [0, 0, 0];
  for (let i = 0; i < T.N; i += 2) {
    const s = i * T.ds, hw = T.hw[i];
    T.pos(s, hw + 1.8, _P); const pLx = _P[0], pLy = _P[1], pLz = _P[2];
    T.pos(s, -hw - 1.8, _P); const pRx = _P[0], pRy = _P[1], pRz = _P[2];
    const ey = Math.min(pLy, pRy, T.y[i]);
    const bMax = Math.max(world.barrier(s, 1), world.barrier(s, -1));
    const k = Math.floor(T.x[i] / tCell) * 100003 + Math.floor(T.z[i] / tCell);
    let lst = tGrid.get(k); if (!lst) tGrid.set(k, (lst = []));
    lst.push({ x: T.x[i], z: T.z[i], y: T.y[i], hw, pLx, pLy, pLz, pRx, pRy, pRz, ey, bMax });
  }

  const robustGroundY = (x, z) => {
    const n = nearest(x, z, 6);
    if (n.i < 0) return world.hills(x, z) + 2;

    let minTy = 1e9, capY = 1e9, nearY = 1e9, nearD = 1e9;
    let maxB = 0;
    const cx = Math.floor(x / tCell), cz = Math.floor(z / tCell);

    for (let a = -3; a <= 3; a++) {
      for (let b = -3; b <= 3; b++) {
        const lst = tGrid.get((cx + a) * 100003 + cz + b);
        if (!lst) continue;
        for (let m = 0; m < lst.length; m++) {
          const e = lst[m], dx = e.x - x, dz = e.z - z, d2 = dx * dx + dz * dz;
          if (d2 < 16900) {
            if (e.ey < minTy) minTy = e.ey;
            if (cone) {   // techo: ningún punto de pista (eje o bordes) puede quedar enterrado; el suelo base es la pista más cercana
              const dist = Math.sqrt(d2);
              const c0 = e.y + cone * Math.max(0, dist - e.hw);
              const c1 = e.pLy + cone * Math.hypot(e.pLx - x, e.pLz - z);
              const c2 = e.pRy + cone * Math.hypot(e.pRx - x, e.pRz - z);
              if (c0 < capY) capY = c0;
              if (c1 < capY) capY = c1;
              if (c2 < capY) capY = c2;
              if (dist < nearD) { nearD = dist; nearY = e.ey; }
            }
            if (e.bMax > maxB) maxB = e.bMax;
          }
        }
      }
    }
    if (minTy > 1e8) minTy = T.y[n.i] - 0.45;

    const blendStart = Math.max(maxB + 16, 50);
    const blendEnd = blendStart + 200;
    const d = n.d;

    const t = Math.min(1, Math.max(0, (d - blendStart) / (blendEnd - blendStart)));
    const e = t * t * (3 - 2 * t);

    const hillY = world.hills(x, z) + 2, add = extra ? extra(x, z, n) : 0;
    if (cone) {
      const baseY = (nearY < 1e8 ? nearY : T.y[n.i]) - 0.85;
      return Math.min(baseY * (1 - e) + hillY * e, capY - 0.85) + add;
    }
    const baseY = minTy - 0.85;
    return baseY * (1 - e) + hillY * e + add;
  };

  world.groundY = robustGroundY;
  ctx.G = robustGroundY;

  // Actualizar la malla de terreno creada en world.js
  let terrainMesh = null;
  scene.traverse((o) => {
    if (o.isMesh && o.geometry?.type === 'PlaneGeometry' && o.geometry?.parameters?.width > 1000) {
      terrainMesh = o;
    }
  });
  if (terrainMesh) {
    const posAttr = terrainMesh.geometry.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i), vz = posAttr.getZ(i);
      posAttr.setY(i, robustGroundY(vx, vz));
    }
    posAttr.needsUpdate = true;
    terrainMesh.geometry.computeVertexNormals();
    if (world.meshY) { ctx.G = world.meshY; return world.meshY; }
  }
  return robustGroundY;
}
