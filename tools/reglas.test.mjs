import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { Manager } from '../js/manager.js';
import { judge } from '../js/challenges.js';
import { newSeason, failures, processRace } from '../js/season/state.js';
import { watchRace } from '../js/season/race.js';

const T = buildTrack('gp');
function carrera() {
  const sim = new Sim(T, { seed: 3, raceLaps: 8 });
  const muro = new Manager(sim, null, 'tan', { speed: 1 }, { headless: true });
  sim.startSession('RACE');
  return { sim, muro };
}

test('A9 ordena al vencer el plazo y aplica la regla de compuestos', () => {
  const { sim } = carrera();
  sim.session.phase = 'flag';
  Object.assign(sim, { t: 951, flagT: 800, finishCount: 1 });
  const [lider, lento, rapido, dsq, doblado, ...resto] = sim.cars;
  for (const c of resto) c.retired = true;
  Object.assign(lider, { finished: true, lap: 8, finishT: 800 });
  for (const [c, lap, s] of [[lento, 7, 100], [rapido, 7, 0.9 * T.L], [dsq, 7, 300], [doblado, 6, 500]]) {
    Object.assign(c, { lap, s, dist: lap * T.L + s });
    c.tyre.used = new Set(c === dsq ? 'M' : 'MH');
  }
  sim.raceControl();
  const cls = sim.events.at(-1).cls;
  assert.deepEqual(cls.slice(0, 5).map(c => c.code), [lider, rapido, lento, doblado, dsq].map(c => c.code));
  assert.equal(dsq.dsq, true);
  assert.equal(rapido.finishT, 951);
  assert.equal(rapido.finishPos, 2);
});

test('A10 la orden de batería mantiene la presión y el seguimiento', () => {
  const { sim, muro } = carrera();
  const [c, delante] = muro.cars;
  sim.flag = 'GREEN';
  c.mgr.ers = 'charge';
  const cerca = [{ o: delante, rel: 5 }, { o: sim.cars.at(-1), rel: -5 }];
  for (let i = 0; i < 2; i++) sim.energy(c, cerca, true, 250);
  assert.ok(c.pressT > 0 && c.stress > 0 && c.nerve > 1 && c.stuckT > 0);
  assert.equal(c.stuckO?.code, delante.code);
  assert.equal(c.ersMode, 'charge');
  assert.equal(c.ersWhy, 'muro');
});

test('A11 la avería ocurre al pasar por boxes sin vuelta válida', () => {
  const { sim } = carrera();
  const S = newSeason({ team: 'tan', laps: 8 });
  for (const coche of Object.values(S.cars)) coche.rel = 0.99;
  const f = failures(S)[0];
  watchRace(S, sim);
  const c = sim.cars.find(x => x.code === f.code);
  Object.assign(c, { lap: f.lap - 1, inPit: true, sector: 1, s: 1 });
  sim.lineCross(c);
  assert.equal(c.retiredWhy, 'avería');
});

test('A11 la descalificación no cobra abandono ni concede puntos', () => {
  const { sim, muro } = carrera();
  const S = newSeason({ team: 'tan', laps: 8 });
  const c = muro.cars[0];
  c.dsq = true;
  const informe = watchRace(S, sim).report([c, ...sim.cars.filter(x => x !== c)], muro);
  const D = processRace(S, informe);
  assert.equal(D.results[0].retired, false);
  assert.equal(D.results[0].pts, 0);
  assert.ok(!D.money.some(x => x.label === 'Reparaciones'));
});

test('A12 una orden durante el arrastre modifica el plan compartido', () => {
  const { muro } = carrera();
  const car = muro.cars[0];
  car.strategy.stints = [{ c: 'M', from: 0, to: 4 }, { c: 'H', from: 4, to: 8 }];
  muro.drag = { car, P: structuredClone(muro.plan(car)) };
  muro.exec({ a: 'stmove', i: car.i, x: 0, v: 5 });
  assert.equal(car.strategy.stints[0].to, 5);
  assert.equal(muro.drag.P.st[0].to, 4);
});

test('A13 reinicia los duelos al cambiar de sesión', () => {
  const { sim } = carrera();
  sim.pairsArr = [{ cur: 1 }];
  sim.startSession('FP');
  assert.equal(sim.pairsArr?.[0], undefined);
});

test('A14 un descalificado no puntúa en los retos ni en el resumen', () => {
  const { muro } = carrera();
  const [c, otro] = muro.cars;
  c.dsq = true;
  otro.retired = true;
  for (const metric of ['driver', 'points', 'best']) {
    assert.equal(judge({ metric, driver: c.code, stars: [1] }, muro.cars, 'tan').stars, 0);
  }
  assert.match(muro.summaryHTML(muro.cars), /Descalificado<[^>]+><[^>]+>[^<]*, 0 puntos/);
});

test('A15 Aprendizaje conserva la pausa y devuelve el panel anterior', async t => {
  // El director de cámaras necesita WebGL. Aquí solo se prueba el ciclo de los paneles.
  const hooks = registerHooks({ resolve(id, ctx, next) {
    return id === './director.js' ? { shortCircuit: true, url: 'data:text/javascript,export const CAM_TYPES=[],CAM_LABEL={}' } : next(id, ctx);
  } });
  t.after(() => { hooks.deregister(); delete globalThis.document; });
  const { UI } = await import('../js/ui.js');
  let actual;
  globalThis.document = {
    querySelector: () => actual, querySelectorAll: () => actual ? [actual] : [],
    createElement: () => ({ addEventListener(tipo, fn) { this[tipo] = fn; }, remove() { actual = null; }, replaceWith(m) { actual = m; } }),
    body: { appendChild(m) { actual = m; } },
  };
  const ui = Object.create(UI.prototype);
  ui.app = { speed: 0, setSpeed(v) { this.speed = v; } };
  for (const velocidad of [4, 0]) {
    ui.app.speed = velocidad;
    ui.modal('Aprendizaje', true);
    ui.modal('Mojado', true);
    ui.modal('Otro piloto', true);
    ui.closeModal();
    assert.equal(actual, null);
    assert.equal(ui.app.speed, velocidad);
  }
  for (const previa of [4, 0, null]) {
    const panel = ui.modal('Menú o resultados');
    ui.pausedSpeed = previa;
    ui.modal('Aprendizaje', true);
    ui.modal('Mojado', true);
    if (previa === null) actual.click({ target: actual });
    else ui.closeModal();
    assert.equal(ui.app.speed, 0);
    assert.equal(actual, panel);
    ui.closeModal();
    assert.equal(actual, null);
    assert.equal(ui.app.speed, previa ?? 0);
    ui.app.speed = 0;
  }
});
