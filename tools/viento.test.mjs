// Viento y arena de Duna Brava (js/sim/viento.js) y las órdenes del muro para salir ya o esperar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';
import { snapshot, restore } from '../js/snapshot.js';
import { windInfo } from '../js/wall/intel.js';
import { layRubber, LANES, sandSummary } from '../js/physics/trackstate.js';

const duna = buildTrack('duna');
const nuevo = (id = 'Q1', seed = 3) => { const s = new Sim(duna, { seed, raceLaps: 8 }); s.weatherMode = 'dry'; s.startSession(id); return s; };
const racha = (s, dur = 20) => { const e = { t: s.t, dur, k: 1, ph: 0 }; s.wind.ev = [e]; s.wind.next = 0; s.wind.on = null; };

test('los demás circuitos no tienen viento ni arena', () => {
  const s = new Sim(buildTrack('gp'), { seed: 3, raceLaps: 8 }); s.startSession('Q1');
  assert.equal(s.track.sand, null); assert.equal(s.wind, undefined); assert.equal(windInfo(s), null);
});

test('la racha deja arena, más fuera de la trazada, y los coches limpian la trazada', () => {
  const s = nuevo('RACE'), g = s.track, antes = g.sandOn; racha(s);
  for (let k = 0; k < 22 * 60; k++) { s.updateWind(); s.t += 1 / 60; }
  assert.ok(g.sandOn > antes + 0.3, `arena ${antes} -> ${g.sandOn}`); assert.ok(g.sandOff > g.sandOn);
  const cost = g.sandCost, off = g.sandOff;
  for (let n = 0; n < 30; n++) for (let c = 0; c < g.n; c++) layRubber(g, c, g.lineLane[c], Math.max(0, g.lineLane[c] - 1), 1, 0);
  for (let k = 0; k < 60; k++) s.updateWind();
  assert.ok(g.sandCost < cost * 0.6, `coste ${cost} -> ${g.sandCost}`); assert.ok(g.sandOff > off * 0.8);
});

test('mojada, la arena se lava y no cuesta', () => {
  const s = nuevo('RACE'), g = s.track; g.sand.fill(0.8); g.wat.fill(0.6); s.wind.ev = [];
  for (let k = 0; k < 120 * 60; k++) s.updateWind();
  assert.ok(g.sand.every((x) => x < 0.45));
});

test('«que limpien otros»: espera con arena, sale al limpiarse o cuando se acaba el tiempo', () => {
  for (const limpia of [true, false]) {
    const s = nuevo(), M = new Manager(s, null, 'tan', { speed: 1 }, { headless: true }), c = M.cars[0]; s.startSession('Q1');
    s.wind.ev = []; s.wind.next = 0;
    // sin nadie más: la arena se queda como está
    for (const o of s.cars) if (o !== c) o.out = true;
    const sucia = (x) => { for (let k = 0; k < s.track.sand.length; k++) s.track.sand[k] = x; };
    sucia(0.8); for (let k = 0; k < 120; k++) s.step();
    M.runOp(['qwait', c.i]); assert.ok(c.mgr.wait); assert.equal(c.mgr.go, null);
    for (let k = 0; k < 60 * 60; k++) s.step();
    assert.equal(c.state, 'garage');
    if (limpia) { sucia(0); for (let k = 0; k < 30 * 60; k++) s.step(); assert.notEqual(c.state, 'garage'); assert.ok(s.t < 120); }
    else { while (c.state === 'garage' && !s.session.done && s.t < 720) s.step(); assert.notEqual(c.state, 'garage'); assert.ok(s.t > 400 && s.t < 620, `sale en ${s.t}`); while (!s.session.done && s.t < 900) s.step(); assert.ok(isFinite(c.best), 'le da tiempo a marcar vuelta'); }
  }
});

test('la copia del estado lleva el viento: a mitad de una racha siguen iguales', () => {
  const A = nuevo('RACE'); A.gridHold = false; for (let k = 0; k < 40 * 60; k++) A.step(); racha(A); for (let k = 0; k < 300; k++) A.step();
  const B = new Sim(buildTrack('duna'), { seed: 99, raceLaps: 8 }); restore(B, JSON.parse(JSON.stringify(snapshot(A))));
  for (let k = 0; k < 40 * 60; k++) { A.step(); B.step(); }
  assert.deepEqual(A.cars.map((c) => [c.s, c.d, c.v]), B.cars.map((c) => [c.s, c.d, c.v])); assert.deepEqual(A.track.sand, B.track.sand); assert.ok(A.track.sandOn > 0);
  assert.equal(LANES * A.track.n, A.track.sand.length);
});

test('racha sostenida con la pista cargada de arena: menos de medio segundo por vuelta', () => {
  function vuelta(code, conViento) {
    const s = new Sim(duna, { only: code, seed: 5, noShuffle: true, raceLaps: 8 });
    s.weatherMode = 'dry'; s.noWind = true; s.canLearn = () => false;
    s.startSession('RACE');
    const c = s.cars[0], g = s.track;
    while (c.lap < 1 && s.t < 180) s.step();
    assert.equal(c.lap, 1);
    if (conViento) {
      // Forzar una racha al máximo durante toda la lanzada, incluso en las eses.
      racha(s, 200);
      for (let k = 0; k < g.n; k++) for (let l = 0; l < LANES; l++)
        g.sand[k * LANES + l] = duna.aire.exp[k] * (Math.abs(l - g.lineLane[k]) < 2 ? .78 : 1);
      sandSummary(g, duna.aire.exp);
      s.rebuildProfile(c);
    }
    const start = s.t;
    while (c.lap < 2 && s.t - start < 140) s.step();
    assert.equal(c.lap, 2);
    return s.t - start;
  }
  for (const code of ['VER', 'HAD', 'ALO']) {
    const delta = vuelta(code, true) - vuelta(code, false);
    assert.ok(delta > 0 && delta <= .5, code + ' pierde ' + delta + ' s');
  }
});
