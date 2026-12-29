// Los 22 coches suman unos 1.900 nodos, pero casi todo sale por las reservas instanciadas (createCarPool): sueltas quedan unas
// 70 mallas. three recorre el árbol entero en cada sombra, en el espejo del agua y en la escena; mientras se dibuja, aquí se le da
// una lista plana con lo que de verdad hay que pintar. Las matrices se ponen al día una vez, y solo las de lo visible.
const POOL = (1 << 31) >>> 0;
const draws = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;

// matrices de lo visible de un coche (lo escondido se pone al día cuando vuelve a verse)
function visibles(o, p) {
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldAutoUpdate) { if (p) o.matrixWorld.multiplyMatrices(p.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); }
  o.matrixWorldNeedsUpdate = false; const c = o.children; for (let i = 0; i < c.length; i++) if (c[i].visible) visibles(c[i], o);
}

export class Planos {
  constructor(scene) { this.scene = scene; this.cars = new Map(); this.out = []; this.fresh = false; this.quick = false; }
  add(root) {
    const E = { list: null }, me = this, reset = () => { E.list = null; }; this.cars.set(root, E);
    const watch = (o) => { o.addEventListener('childadded', reset); o.addEventListener('childremoved', reset); }; root.traverse(watch);
    // fresh: ya están puestas para este fotograma · quick: carPool.update() solo necesita lo visible
    const up = root.updateMatrixWorld; root.updateMatrixWorld = function (force) { if (me.fresh) return; if (me.quick) visibles(root, null); else up.call(this, force); };
  }
  // antes de carPool.update() y después
  begin() { this.fresh = false; this.quick = true; }
  end() { this.quick = false; this.fresh = true; }
  matrices() { for (const o of this.scene.children) if (!o.userData.staticTree && (o.children.length || o.matrixAutoUpdate || o.matrixWorldNeedsUpdate)) o.updateMatrixWorld(); }
  list(root, E) {
    E.list = []; const walk = (o, way) => { if (draws(o)) { if (o.layers.mask !== POOL) { E.list.push({ o, way }); return; } } for (const c of o.children) walk(c, [...way, c]); }; walk(root, [root]); return E.list;
  }
  // f dibuja con la escena aplanada
  draw(f) {
    const S = this.scene, all = S.children, out = this.out; out.length = 0;
    for (let i = 0; i < all.length; i++) { const o = all[i], E = this.cars.get(o); if (!E) { out.push(o); continue; } if (!o.visible) continue; const L = E.list || this.list(o, E); for (let k = 0; k < L.length; k++) { const w = L[k].way; let v = true; for (let q = 0; v && q < w.length; q++) v = w[q].visible; if (v) out.push(L[k].o); } }
    S.children = out; S.matrixWorldAutoUpdate = false; try { f(); } finally { S.children = all; S.matrixWorldAutoUpdate = true; this.fresh = false; }
  }
}
