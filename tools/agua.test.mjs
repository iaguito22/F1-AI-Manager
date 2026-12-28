import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';

const T = buildTrack('gp');
function entrada(c, sim, agua) {
  Object.assign(sim.wx, { line: agua, wet: agua, rain: agua, target: agua });
  Object.assign(c, { wetEst: agua, s: T.wrap(T.pit.decide - 79), wxBias: 0, wxRead: 0.3 });
  c.idx = T.idx(c.s);
  sim.timing(c, T.wrap(c.s - 2), c.dist - 2, c.idx);
  return c.wxC;
}

test('revisa el agua antes de la entrada, en ambos sentidos, sin dar órdenes al muro', () => {
  const sim = new Sim(T, { seed: 1, raceLaps: 8 });
  sim.weatherMode = 'dry';
  sim.startSession('RACE'); sim.session.phase = 'green';
  const [a, b, muro, fin, reciente] = sim.cars;
  for (const c of sim.cars) Object.assign(c, { lap: 2, pitReq: false, tyre: { ...c.tyre, c: 'M' } });
  b.tyre.c = reciente.tyre.c = 'I';
  reciente.stops = 1;
  reciente.tyre.age = 0;
  muro.mgr = {};
  fin.lap = 7;
  assert.equal(entrada(a, sim, 0.65), 'I');
  assert.equal(a.pitReq, true);
  assert.equal(entrada(b, sim, 0), 'slick');
  for (const c of [muro, fin]) assert.equal(entrada(c, sim, 0.7), null);
  assert.equal(entrada(reciente, sim, 0.12), null);
});

const night = buildTrack('night');
function clasificacion(left, agua) {
  const sim = new Sim(night, { seed: 3, raceLaps: 8 });
  sim.weatherMode = 'dry';
  sim.startSession('Q2');
  sim.t = sim.session.dur - left;
  Object.assign(sim.wx, { line: agua, wet: agua, rain: agua, target: agua });
  const c = sim.cars.find(c => c.code === 'HAD');
  c.plan.idx = 1;
  c.plan.runs[1].go = 1;
  sim.practiceControl();
  return { sim, c };
}

test('descarta la salida imposible en lluvia y conserva la salida en seco', () => {
  assert.equal(clasificacion(130, 0.8).c.state, 'garage');
  assert.equal(clasificacion(130, 0).c.state, 'track');
});

test('aprieta en la salida mojada sin contarla como lanzada', () => {
  const { sim, c } = clasificacion(160, 0.55);
  assert.equal(c.state, 'track');
  c.inPit = false;
  sim.t += 34;
  c.s = night.pit.exitB;
  sim.practiceControl();
  assert.equal(c.lapKind, 'outFast');
  sim.practiceLap(c);
  assert.equal(c.lapKind, 'push');
  assert.equal(c.laps.length, 0);
});

test('conserva la última lanzada si ya no hay margen para cambiar de goma', () => {
  const { sim, c } = clasificacion(230, 0);
  c.inPit = false;
  c.wetEst = sim.wx.line = sim.wx.wet = 0.55;
  sim.practiceLap(c);
  assert.equal(c.lapKind, 'push');
  assert.equal(c.pitReq, false);
});

test('Night s3, HAD llega a iniciar la lanzada con 160 s y agua en pista', () => {
  for (const id of ['Q2', 'Q3']) {
    const sim = new Sim(night, { seed: 3, raceLaps: 8 });
    sim.weatherMode = 'wet';
    sim.startSession(id);
    sim.t = sim.session.dur - 160;
    sim.track.wat.fill(0.55);
    sim.track.lineWat.fill(0.55);
    Object.assign(sim.wx, { line: 0.55, wet: 0.55, rain: 0.55, target: 0.55 });
    sim.wx.ev.length = 1;
    const had = sim.cars.find(c => c.code === 'HAD');
    for (const c of sim.cars) c.out = c !== had;
    had.plan.idx = 1;
    had.plan.runs[1].go = 1;
    while (!sim.session.done && sim.t < sim.session.dur + 300) sim.step();
    assert.ok(Number.isFinite(had.best), id);
    assert.equal(had.laps.length, 1);
  }
});
