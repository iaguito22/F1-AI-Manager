// Nada del decorado dentro de las vallas: node tools/nature/tour.mjs track=forest "eval=$(cat tools/nature/audit.js)" views=...
(() => {
  const T = __app.T, w = __world, n = w.nature, C = 20, grid = new Map(), P = [0, 0, 0], out = {}, V = n.group.position.clone(), M = n.group.matrixWorld.clone(), I = M.clone();
  for (let s = 0; s < T.L; s += 3) { T.pos(s, 0, P); const i = T.idx(s), q = [P[0], P[2], P[1], T.lx[i], T.lz[i], s, T.barrier(s, 1), T.barrier(s, -1)]; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const k = (Math.floor(P[0] / C) + a) * 100003 + Math.floor(P[2] / C) + b; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(q); } }
  const test = (name) => { const l = grid.get(Math.floor(V.x / C) * 100003 + Math.floor(V.z / C)); if (!l) return; let m = 1e9, b = null; for (const q of l) { const d = (V.x - q[0]) ** 2 + (V.z - q[1]) ** 2; if (d < m) { m = d; b = q; } } if (m > 3600) return; const lat = (V.x - b[0]) * b[3] + (V.z - b[1]) * b[4], in_ = lat > 0 ? b[6] - lat : b[7] + lat, h = V.y - b[2]; if (in_ < 0.6 || Math.sqrt(m) - Math.abs(lat) > 3 || h < 0.25 || h > 5) return; const o = out[name] ||= { n: 0, ej: [] }; if (o.n++ % 40 === 0 && o.ej.length < 6) o.ej.push([Math.round(b[5]), Math.round(lat), +h.toFixed(1)]); };
  let id = 0; n.group.updateMatrixWorld(true);
  n.group.traverse((o) => { id++; const A = o.geometry?.attributes.position; if (!A || !o.visible) return; const nm = (o.name || o.type) + '#' + id + ' ' + (o.parent.name || ''); if (o.isInstancedMesh) { for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, I); V.setFromMatrixPosition(I).applyMatrix4(o.matrixWorld); V.y += 0.5; test(nm); } return; } for (let k = 0; k < A.count; k++) { V.fromBufferAttribute(A, k).applyMatrix4(o.matrixWorld); test(nm); } });
  let trees = 0; for (let s = 0; s < T.L; s += 6) for (const d of [-T.barrier(s, -1) + 1, -4, 4, T.barrier(s, 1) - 1]) { T.pos(s, d, P); n.trees.near(P[0], P[2], 2.5, () => trees++); }
  return { trees, out };
})()
