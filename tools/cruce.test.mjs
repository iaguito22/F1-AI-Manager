import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, CIRCUITS } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { newBrain, buildLine } from '../js/brain.js';

const T = buildTrack('neon'), D = T.over;
test('Bahía Neón conserva los puntos de giro de la referencia al iniciar el aprendizaje', () => {
  const brain = newBrain(T, { know: 1 }, () => .5);
  const line = buildLine(T, brain, new Float64Array(T.N));
  for (let i = 0; i < T.N; i++) assert.ok(Math.abs(line[i] - T.ideal[i]) < .001, 's=' + i * T.ds);
  const sim = new Sim(T, { seed: 11 });
  assert.equal(sim.cars[0].brain.nodes.length, T.meta.ideal.nodes.length);
  for (const zone of T.zones) {
    const [lo, hi] = sim.zRange[zone.id], step = T.L / brain.nodes.length;
    assert.equal(lo, Math.ceil(zone.a / step));
    assert.equal(hi, Math.ceil((zone.a + zone.len) / step) - 1);
  }
});

test('solo con pista libre se reduce a la mitad la corrección que aleja del piano', () => {
  const sim = new Sim(T, { seed: 11, raceLaps: 8 });
  sim.weatherMode = 'dry';
  sim.startSession('RACE');
  sim.flag = 'GREEN'; sim.t = 125; sim.raceStart = 0;
  const [car, other] = sim.cars;
  // A 25 m/s la IA decide el carril mirando 20 m por delante.
  const i = T.ideal.findIndex((d, j) => Math.abs(d) > T.hw[j] && T.lineLim(j * T.ds, Math.sign(d)) > T.hw[j]);
  assert.ok(i >= 0);
  const s = i * T.ds - 20;
  const check = (factor, lap, rel) => {
    Object.assign(car, { s, v: 25, d: 0, targetAbs: 0, state: 'track', inPit: false, lap, nb: [] });
    if (rel != null) {
      Object.assign(other, { s: s + rel, v: 25, d: 0, state: 'track', inPit: false, nb: [] });
      car.nb.push({ o: other, rel });
    }
    car.line[i] = T.ideal[i];
    sim.think(car);
    const correction = car.targetAbs - car.line[i];
    assert.ok(correction * car.line[i] < 0);
    assert.equal(car.devTarget, correction * factor);
  };
  check(.5, 1);
  check(1, 0);
  check(1, 1, 35);
  check(1, 1, -15);
  sim.yellow.fill(1);
  check(1, 1);
});

// dónde se cruzan en planta el tramo de arriba y el de abajo
let up = 0, lo = 0, best = 1e9;
for (let i = 0; i < T.N; i++) if (D[i]) for (let j = 0; j < T.N; j++) if (!D[j]) { const d = Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j]); if (d < best) { best = d; up = i; lo = j; } }

test('el paso elevado deja sitio de sobra por debajo', () => {
  assert.ok(best < 1); assert.ok(T.y[up] - T.y[lo] - 1.7 > 6, `gálibo ${T.y[up] - T.y[lo] - 1.7}`);
  // y las barreras del cruce no se estrechan por tener otra pista encima o debajo
  for (const i of [up, lo]) for (const side of [1, -1]) for (let s = i * T.ds - 30; s < i * T.ds + 30; s += 5) assert.ok(T.barrier(s, side) > T.hwAt(s) + 1.2);
});

test('el punto de pista más cercano no salta de nivel si se da la altura', () => {
  const P = [0, 0, 0];
  for (const [i, over] of [[up, 1], [lo, 0]]) for (let k = -40; k <= 40; k += 4) for (const d of [-7, 0, 7]) for (const h of [0.5, 1.5, 3]) {
    const s = i * T.ds + k; T.pos(s, d, P); const n = T.nearest(P[0], P[2], 6, P[1] + h);
    assert.equal(T.over[n.i], over, `s ${s} d ${d} h ${h}`); assert.ok(Math.abs(T.rel(n.i * T.ds, s)) < 9);
  }
});

test('sin pasos elevados, dar la altura no cambia nada', () => {
  for (const id of Object.keys(CIRCUITS)) { const Q = buildTrack(id); if (Q.meta.over) continue; assert.ok(Q.over.every((x) => !x) && Q.yb.every((y, i) => y === Q.y[i])); for (let k = 0; k < 60; k++) assert.deepEqual(Q.nearest(k * 31 - 400, k * 17 - 100, 6, 8), Q.nearest(k * 31 - 400, k * 17 - 100)); }
});

test('dos coches, uno encima de otro, no se ven ni se tocan', () => {
  const sim = new Sim(T, { seed: 11, raceLaps: 9 }); sim.weatherMode = 'dry'; sim.startSession('RACE');
  let juntos = 0, golpes = 0; const A = [0, 0, 0], B = [0, 0, 0];
  sim.on((e) => { if (e.type === 'contact' && e.other && T.over[T.idx(e.car.s)] !== T.over[T.idx(e.other.s)] && Math.abs(T.rel(e.car.s, e.other.s)) > 60) golpes++; });
  while (!sim.session.done && sim.t < 1050 && juntos < 200) {
    sim.step(); const C = sim.cars.filter((c) => c.state === 'track' && !c.retired);
    for (const u of C) if (T.over[T.idx(u.s)]) for (const d of C) if (!T.over[T.idx(d.s)] && Math.abs(T.rel(u.s, d.s)) > 300) {
      T.pos(u.s, u.d, A); T.pos(d.s, d.d, B); if (Math.hypot(A[0] - B[0], A[2] - B[2]) > 14) continue;
      juntos++; assert.ok(!u.nb.some((x) => x.o === d) && !d.nb.some((x) => x.o === u));
    }
  }
  assert.ok(juntos > 20, `solo ${juntos} coincidencias`); assert.equal(golpes, 0);
});

test('la grúa baja a la calle el coche retirado en el viaducto', () => {
  const sim = new Sim(T, { seed: 3, raceLaps: 5 }); sim.weatherMode = 'dry'; sim.startSession('RACE'); const c = sim.cars[0];
  c.s = up * T.ds; c.d = -6; c.fly = 0; c.qx = c.qy = c.qz = 0; c.qw = 1; c.parkSide = 0; for (let k = 0; k < 60 * 60; k++) sim.hoist(c);
  assert.ok(Math.abs(T.y[T.idx(c.s)] + c.fly - T.yb[T.idx(c.s)]) < 0.05); assert.ok(Math.abs(c.d) > T.barrier(c.s, c.parkSide) + 1);
});

test('el suelo de la ciudad no asoma sobre la calzada, tampoco bajo el viaducto', async () => {
  const { neonTerrain } = await import('../js/city/neonMap.js'), G = neonTerrain(T).G, P = [0, 0, 0];
  for (let s = 0; s < T.L; s += 2) { const i = T.idx(s); if (T.over[i]) continue; for (const d of [-13, -8, -4, 0, 4, 8, 13]) { T.pos(s, d, P); assert.ok(G(P[0], P[2]) < T.yb[i] - 0.3, `s=${s} d=${d}`); } }
});
