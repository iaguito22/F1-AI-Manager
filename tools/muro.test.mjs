import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';

import { snapshot, restore } from '../js/snapshot.js';

import { Calls } from '../js/wall/calls.js';
import { WEAR_LAPS } from '../js/sim/const.js';

const track = buildTrack('gp');
function muro(id = 'RACE') {
  const sim = new Sim(track, { seed: 21, raceLaps: 8 });
  const M = new Manager(sim, null, 'tan', { speed: 1 }, { headless: true });
  sim.startSession(id);
  sim.autoMgr = true;
  const c = M.cars[0];
  return { sim, M, c, i: c.i };
}

test('descarta coches inexistentes y gomas desconocidas sin pedir box', () => {
  const { M, c, i } = muro();
  const antes = M.wallState(c);
  for (const j of [-1, 99, 'length']) M.exec({ a: 'stop', i: j });
  M.exec({ a: 'stop', i, v: 'X' });
  assert.deepEqual(M.wallState(c), antes);
  M.exec({ a: 'op', i, op: ['stopNow', i, 'X'] });
  M.exec({ a: 'op', i, op: ['multi', i, [['set', i, 'pace', 'push'], ['stopNow', i, 'X']]] });
  assert.deepEqual(M.wallState(c), antes);
  assert.ok(!c.pitReq);
});

test('box sin parada prevista se puede cancelar incluso tras deshacer y recargar', () => {
  const { M, c, i, sim } = muro();
  c.lap = 2;
  const original = [{ c: c.tyre.c, from: 0, to: 8 }];
  c.strategy.stints = structuredClone(original);
  M.exec({ a: 'stop', i, v: 'H' });
  assert.deepEqual(c.strategy.stints, [{ ...original[0], to: 3 }, { c: 'H', from: 3, to: 8 }]);
  const pedido = M.wallState(c);
  M.exec({ a: 'stop', i });
  assert.deepEqual(c.strategy.stints, original);
  M.exec({ a: 'undo', i, v: pedido });
  restore(sim, JSON.parse(JSON.stringify(snapshot(sim))));
  M.exec({ a: 'stop', i });
  assert.deepEqual(c.strategy.stints, original);
});

test('cancelar restaura la goma previa y respeta las ediciones posteriores', () => {
  const { M, c, i } = muro();
  const st = c.strategy.stints = [{ c: c.tyre.c, from: 0, to: 4 }, { c: 'H', from: 4, to: 8 }];
  M.runOp(['stopNow', i, 'I']);
  M.exec({ a: 'stmove', i, x: 0, v: 5 });
  M.exec({ a: 'stop', i });
  assert.deepEqual(st[1], { c: 'H', from: 5, to: 8 });
  M.runOp(['stopNow', i, 'I']);
  M.exec({ a: 'stc', i, x: 1, v: 'S' });
  M.exec({ a: 'stop', i });
  assert.equal(st[1].c, 'S');
});

for (const orden of ['start', 'restart']) test(orden + ' respeta las palancas retocadas incluso al repetir el valor', () => {
  const { M, c, i } = muro();
  c.lap = 0;
  M.runOp([orden, i, 'attack']);
  M.exec({ a: 'lev', i, x: 'pace', v: 'save' });
  M.exec({ a: 'lev', i, x: 'fight', v: 'hard' });
  c.lap = 2;
  M.tickLogic();
  assert.equal(c.mgr.pace, 'save');
  assert.equal(c.mgr.fight, 'hard');
  assert.equal(c.mgr.ers, 'normal');
});

test('salida limpia y relanzamiento prudente solo afectan a la pelea', () => {
  const { M, c, i } = muro();
  c.lap = 0;
  M.setLever(c, 'pace', 'push');
  M.setLever(c, 'ers', 'charge');
  M.runOp(['start', i, 'clean']);
  M.runOp(['restart', i, 'safe']);
  c.lap = 1;
  M.tickLogic();
  assert.equal(c.mgr.fight, 'calm');
  c.lap++;
  M.tickLogic();
  assert.equal(c.mgr.fight, 'normal');
  assert.equal(c.mgr.pace, 'push');
  assert.equal(c.mgr.ers, 'charge');
});

for (const id of ['RACE', 'FP', 'Q1']) test(id + ' ofrece parar tras un pinchazo hasta entrar en boxes', () => {
  const { M, c, sim } = muro(id);
  M.calls = new Calls(M);
  let card;
  M.alert = (car, key, title, text, acts, opts) => { card = { car, acts, opts }; };
  Object.assign(c, { state: 'track', inPit: false, puncture: true });
  sim.emit({ type: 'puncture', car: c, wheel: 0 });
  assert.ok(card?.car === c);
  assert.ok(card.opts.urgent && card.opts.valid());
  M.runOp(card.acts[0].op);
  assert.ok(c.pitReq && (id === 'RACE' ? c.mgr.stopNow : c.mgr.boxReq));
  c.inPit = true;
  assert.ok(!card.opts.valid());
});

test('parar antes de meta en la última vuelta cuenta para la regla de dos compuestos', () => {
  const sim = new Sim(track, { seed: 4, raceLaps: 3 });
  sim.weatherMode = 'dry';
  const M = new Manager(sim, null, 'aur', { speed: 1 }, { headless: true });
  sim.startSession('RACE');
  const c = M.car, i = c.i;
  const original = [{ c: 'H', from: 0, to: 3 }];
  M.exec({ a: 'stset', i, v: original });
  assert.equal(c.tyre.c, 'H');
  M.exec({ a: 'start' });
  let pedido = false;
  for (let n = 0; n < 60 * 900 && !c.finished && !c.retired; n++) {
    sim.step();
    M.tickLogic();
    if (c.lap !== 2 || pedido) continue;
    M.exec({ a: 'stop', i });
    assert.deepEqual(c.strategy.stints, [...original, { c: 'H', from: 3, to: 3 }]);
    M.exec({ a: 'stop', i });
    assert.deepEqual(c.strategy.stints, original);
    M.exec({ a: 'stop', i, v: 'M' });
    M.exec({ a: 'stop', i });
    assert.deepEqual(c.strategy.stints, original);
    M.exec({ a: 'stop', i, v: 'M' });
    pedido = true;
  }
  assert.ok(pedido && c.finished && !c.timedOut);
  assert.equal(c.tyre.c, 'M');
  assert.equal(c.dsq, false);
  assert.deepEqual(c.strategy.stints, [...original, { c: 'M', from: 3, to: 3 }]);
});

test('aviso sin compuesto (SC) y botón de estrategia respetan la goma elegida en el dock', () => {
  const { M, c, i } = muro();
  c.lap = 3;
  c.tyre.c = 'W';
  c.strategy.stints = [{ c: 'W', from: 0, to: 8 }];
  M.dock = { comp: { [i]: 'S' } };
  M.render = () => {};
  M.renderGarage = () => {};
  M.say = (_car, lines) => { M.lastSay = lines; };
  M.alerts = [{
    id: 1,
    car: c,
    title: 'Coche de seguridad',
    acts: [M.stopAct(c, null, 'Box ahora')],
  }];
  const btn = { dataset: { a: 'al', v: '1', k: '0' } };
  M.onAct({ target: { closest: () => btn }, preventDefault() {} });
  assert.equal(c.mgr.stopNow, true);
  assert.equal(c.strategy.stints[1].c, 'S');
  assert.match(M.lastSay[0][1], /blando/);

  // Si un aviso pide compuesto explícito (p. ej. lluvia → intermedios), no lo pisa el dock
  M.exec({ a: 'stop', i });
  assert.equal(c.mgr.stopNow, false);
  M.alerts = [{
    id: 2,
    car: c,
    title: 'Lluvia',
    acts: [M.stopAct(c, 'I', 'Intermedios')],
  }];
  btn.dataset.v = '2';
  M.onAct({ target: { closest: () => btn }, preventDefault() {} });
  assert.equal(c.strategy.stints[1].c, 'I');

  // Botón "Parar en esta vuelta" de la pestaña Estrategia
  M.exec({ a: 'stop', i });
  assert.match(M.stopBtn(c), /data-v="S"/);
  M.exec({ a: 'stop', i, v: 'S' });
  assert.doesNotMatch(M.stopBtn(c), /data-v=/);
});

test('desgaste en libres y clasificación coincide con el de la carrera', () => {
  assert.equal(WEAR_LAPS(15, false), WEAR_LAPS(15, true));
  assert.equal(WEAR_LAPS(15, false), 15);
  assert.equal(WEAR_LAPS(25, false), 17.4);
});

test('en seco la parrilla sale con neumáticos nuevos (100 %)', () => {
  const sim = new Sim(track, { seed: 4, raceLaps: 15 });
  sim.weatherMode = 'dry';
  const M = new Manager(sim, null, 'aur', { speed: 1 }, { headless: true });
  sim.startSession('RACE');
  assert.equal(M.car.tyre.wear, 0);
  assert.equal(M.planState(M.car, false).initial, 0);
});
