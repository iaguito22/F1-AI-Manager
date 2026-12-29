// Bahía Neón: quien llega a una curva fuera de su trazada (por defender o ir en paralelo) no puede acabar en el muro.
import test from 'node:test'; import assert from 'node:assert/strict';
import { buildTrack } from '../js/track.js'; import { Sim, DT } from '../js/sim.js';

const T = buildTrack('neon');
test('desde el otro lado de la calle se pasan las curvas sin tocar el muro', () => {
  const golpes = [];
  for (const z of [0, 1, 2, 3, 4, 5, 7, 8, 9]) for (const lado of [1, -1]) {
    const sim = new Sim(T, { seed: 11, raceLaps: 8 }); sim.weatherMode = 'dry'; sim.startSession('RACE');
    sim.flag = 'GREEN'; sim.t = 125; sim.raceStart = 0;
    const car = sim.cars[0]; sim.cars.slice(1).forEach((c) => { c.retired = c.out = true; c.state = 'out'; c.nb = []; });
    const s = T.wrap(T.corners[z].apex - 45), i = T.idx(s);
    Object.assign(car, { s, d: lado * (T.hw[i] - 1.6), v: Math.min(30, car.vprof[i]), psi: 0, yaw: 0, state: 'track', inPit: false, lap: 2, nb: [] });
    sim.on((e) => { if (e.type === 'barrier' && e.car === car) golpes.push(`T${z + 1} lado ${lado}`); });
    for (let n = 0; n < 5 / DT; n++) sim.step();
  }
  assert.deepEqual([...new Set(golpes)], []);
});

test('el pelotón pasa las primeras chicanes sin una cadena de roces', () => {
  let laterales = 0, fuertes = 0, adelantamientos = 0;
  for (const seed of [11, 108, 205]) {
    const sim = new Sim(T, { seed, raceLaps: 5 });
    sim.weatherMode = 'dry';
    sim.startSession('RACE');
    sim.on(e => {
      if (e.type === 'contact' && !e.wall) {
        if (e.side) laterales++;
        if (e.sev > 5) fuertes++;
      }
      if (e.type === 'overtake' && e.how !== 'pit') adelantamientos++;
    });
    for (let n = 0; n < 54 / DT; n++) sim.step();
  }
  // Antes sumaban 41 roces laterales y 18 golpes fuertes en las tres salidas.
  assert.ok(laterales < 25, `${laterales} roces laterales`);
  assert.ok(fuertes < 10, `${fuertes} golpes fuertes`);
  assert.ok(adelantamientos > 60, `solo ${adelantamientos} adelantamientos`);
});
