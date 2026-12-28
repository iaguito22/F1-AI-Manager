import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';


const T = buildTrack('forest');
function carrera() {
  const sim = new Sim(T, { seed: 12, raceLaps: 8 });
  sim.startSession('RACE');
  sim.session.phase = 'green';
  sim.t = 100;
  sim.raceStart = 0;
  for (const c of sim.cars) c.state = 'track';
  return sim;
}

test('A1: SAI rodea a los retirados de la escapatoria y vuelve a pista', () => {
  // Reproduce el atasco de forest s12 aunque la frenada del pelotón cambie.
  const sim = carrera(), sai = sim.cars.find(c => c.code === 'SAI');
  const law = sim.cars.find(c => c.code === 'LAW'), per = sim.cars.find(c => c.code === 'PER');
  for (const c of sim.cars) c.out = ![sai, law, per].includes(c);
  for (const [c, s, d] of [[sai, 600, 17.4], [law, 603, 15.35], [per, 594, 16.5]]) {
    Object.assign(c, { s, d, dist: s, lap: 0, dev: d - c.line[T.idx(s)], devTarget: 0, targetAbs: 5, v: 0, retired: c !== sai });
  }
  per.parked = true;
  let pasa = false;
  for (let n = 0; n < 1200; n++) {
    sim.buildNeighbors();
    sim.physics(sai);
    sim.collide();
    for (const c of [law, per]) if (Math.abs(T.rel(sai.s, c.s)) < 1)
      assert.ok(Math.abs(sai.d - c.d) >= 2, c.code);
    if (sai.s > 610 && Math.abs(sai.d) <= T.hwAt(sai.s)) { pasa = true; break; }
  }
  assert.ok(pasa);
});
test('A3: el DRS abierto se cierra con SC, VSC, lluvia o amarilla local', () => {
  const sim = carrera(), c = sim.cars[0], i = T.inDRS.findIndex(Boolean);
  Object.assign(c, { s: i * T.ds, v: 20, lap: 3, drsOk: true, brake: 0 });
  const paso = () => sim.drsStep(c, i, 0, 1, c.s, true);
  for (const causa of ['SC', 'VSC', 'lluvia', 'amarilla']) {
    sim.flag = 'GREEN'; sim.wx.noDRS = false; sim.yellow.fill(0);
    paso();
    assert.ok(c.drs);
    if (causa === 'lluvia') sim.wx.noDRS = true;
    else if (causa === 'amarilla') sim.yellow.fill(1);
    else sim.flag = causa;
    paso();
    assert.equal(c.drs, false, causa);
  }
});

test('A5: con agua y SC frena antes de alcanzar al de delante por otro carril', () => {
  const sim = carrera(), [o, c] = sim.raceOrder;
  sim.flag = 'SC'; sim.sc = { phase: 'pista' }; sim.wx.wet = 1;
  Object.assign(o, { v: 30, d: -5 });
  Object.assign(c, { v: 38, d: 5, dev: 0, nb: [{ o, rel: 16 }] });
  c.vprof.fill(70);
  sim.speedTarget(c, T.idx(c.s), -1);
  assert.ok(c.I.target < o.v);
});

test('A7: un accidente cancela la entrada del SC incluso si ya está en boxes', () => {
  for (const off of [false, true]) {
    const sim = carrera(), L = sim.raceOrder[0];
    sim.flag = 'SC';
    sim.sc = { phase: 'entra', s: T.wrap(T.pit.decide - 200), off, lights: false, crane: 0, lineLap: 1 };
    L.lap = 2;
    sim.neutralize(L, 'accidente');
    assert.notEqual(sim.sc.phase, 'entra');
    assert.ok(sim.sc.lights && sim.sc.crane >= sim.t + 45);
    sim.safetyCar();
    assert.equal(sim.flag, 'SC');
  }
});

test('A8: los rezagados siguen neutralizados y pueden avanzar hasta meta', () => {
  const sim = carrera(), [L, c] = sim.raceOrder;
  sim.flag = 'SC'; sim.sc = { phase: 'pista', s: c.s, v: 0 };
  L.finished = true;
  sim.session.phase = 'flag';
  sim.safetyCar();
  assert.equal(sim.flag, 'SC');
  const i = T.idx(c.s), v = sim.neutralSpeed(c, i);
  assert.ok(v > 0 && v < c.vprof[i]);
  sim.session.done = true;
  sim.safetyCar();
  assert.equal(sim.flag, 'SC');
});

test('C1: al salir de boxes con SC o VSC ajusta el ritmo a la fila sin detenerse', () => {
  for (const flag of ['SC', 'VSC']) {
    const sim = carrera(), [o, c] = sim.raceOrder;
    sim.flag = flag; sim.sc = { phase: 'pista' };
    Object.assign(c, { s: T.wrap(T.pit.exitB - 60), inPit: true, pitPhase: 'out', v: 22, d: -9, nb: [] });
    c.vprof.fill(90);
    const objetivo = () => {
      sim.speedTarget(c, T.idx(c.s), -1);
      return c.I.target;
    };
    assert.ok(objetivo() <= 45, flag);
    Object.assign(o, { v: 15, d: 4 });
    c.nb.push({ o, rel: 12 });
    const v = objetivo();
    assert.ok(v > 0 && v <= o.v, flag);
  }
});
