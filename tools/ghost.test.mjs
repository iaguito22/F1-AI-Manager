import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const hooks = registerHooks({ resolve(id, ctx, next) {
  return next(id === 'three' ? new URL('../vendor/three/build/three.module.js', import.meta.url).href : id, ctx);
} });
const { Ghost } = await import('../js/show/ghost.js');
hooks.deregister();

function visible(t, gap) {
  // Recta a 300 km/h, con meta en el segundo 60.
  const s = (t - gap) * 5000 / 60;
  const g = Object.assign(Object.create(Ghost.prototype), {
    sim: { session: { id: 'Q1' }, t, bestCP: Array.from({ length: 100 }, (_, i) => i * 0.6), fastest: { t: 60 } },
    dir: { focus: { i: 0, lapKind: 'push', lapClean: true, state: 'track', lapStart: 0, s }, vis: [{}] },
    T: { L: 5000, rel: (a, b) => (a - b + 7500) % 5000 - 2500, pos() {}, tilt: () => 0 },
    mesh: { position: { set() {} }, rotation: { set() {} } }, U: { uK: {}, uT: { value: 0 } }, P: [], Q: [],
  });
  g.update(1);
  return g.mesh.visible ? g.k : 0;
}

test('Fantasma a tres décimas antes y después de que la referencia cruce meta', () => {
  for (const t of [30, 59.9, 60, 60.1, 60.29]) assert.equal(visible(t, 0.3), 1);
});

test('El fantasma conserva el brillo a 125 m y se desvanece progresivamente', () => {
  assert.equal(visible(30, 1.5), 1);
  assert.ok(Math.abs(visible(30, 2.4) - 0.5) < 1e-6);
  assert.equal(visible(30, 3.1), 0);
  assert.equal(visible(65, 6), 0);
});
