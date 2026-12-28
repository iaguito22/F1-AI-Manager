// Mide las curvas peraltadas (meta.banks) con el coche de verdad, un piloto solo y sin tráfico: cuánto tarda llevando la
// curva por dentro, por el centro y por fuera, y si se hace a fondo. Uso: node tools/peralte.mjs [circuito=duna] [piloto=SAI]
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { mountTyre } from '../js/physics/tyres.js';

const [id = 'duna', code = 'SAI'] = process.argv.slice(2), T = buildTrack(id);
// lane: null = su trazada; si no, metros desde el eje (+ = hacia fuera) durante toda la curva, entrando y saliendo por fuera
function solo(lane, c, laps = 3) {
  const sim = new Sim(T, { seed: 5, raceLaps: 30, only: code, noShuffle: true }); sim.weatherMode = 'dry';
  sim.canLearn = () => false; sim.reliability = () => {}; sim.pitDecision = () => {};
  sim.startSession('RACE'); const car = sim.cars[0]; mountTyre(car, 'M'); sim.pickKB(car);
  if (lane != null) {
    const K = car.kb.nodes, n = K.length, st = T.L / n, len = T.ahead(c.sIn, c.sOut), out = -c.dir;
    for (let j = 0; j < n; j++) {
      const u = T.rel(c.sIn, j * st); if (u < -190 || u > len + 190) continue;
      const lim = T.hwAt(j * st) - 2.2, e = (a) => { a = Math.min(1, Math.max(0, a)); return a * a * (3 - 2 * a); };
      const f = e(Math.min((u + 55) / 75, (len + 55 - u) / 75)), g = e(Math.min((u + 190) / 60, (len + 190 - u) / 60));
      K[j] = K[j] * (1 - g) + out * (lim * (1 - f) + Math.max(-lim, Math.min(lim, lane)) * f) * g;
    }
    sim.rebuildLine(car);
  }
  const a = T.wrap(c.sIn - 200), span = T.ahead(c.sIn, c.sOut) + 420, best = { t: Infinity };
  let r = null;
  for (let i = 0; i < 60 * 130 * laps && car.lap < laps; i++) {
    const p = car.s; car.fuel = 50; sim.step(); const u = T.ahead(a, car.s);
    if (T.ahead(a, p) > T.L - 50 && u < 50) r = { t: 0, v: 999, gas: 1, g: 0, load: 0, d: 0, b: 0, vIn: car.v };
    if (!r) continue; r.t += 1 / 60;
    const inC = T.ahead(c.sIn, car.s) <= T.ahead(c.sIn, c.sOut);
    if (inC) { r.gas = Math.min(r.gas, car.throttle); r.g = Math.max(r.g, Math.abs(car.v * car.v * car.kl[T.idx(car.s)]) / 9.81); r.load = Math.max(r.load, car.w.reduce((x, w) => x + w.load, 0) / 9.81); r.slip = Math.max(r.slip || 0, car.tyreSlip); }
    if (inC && car.v < r.v) { r.v = car.v; r.d = car.d; r.b = car.bank; }
    if (u > span) { r.vOut = car.v; if (car.lap >= 1 && r.t < best.t) Object.assign(best, r); r = null; }
  }
  return best;
}
const f = (x, n = 2) => x.toFixed(n).padStart(6);
for (const [cn, gi, go] of T.meta.banks) {
  const c = T.corners[cn - 1];
  console.log(`\n${id} T${cn} · radio ${c.radius.toFixed(0)} m · ${gi}° dentro, ${go}° fuera`);
  for (const [name, lane] of [['su trazada', null], ['por dentro', -6.6], ['', -3.5], ['centro', 0], ['', 3.5], ['por fuera', 6.6]]) {
    if (lane != null && c.radius > 80) break;   // en un curvón a fondo no hay otra trazada que comparar
    const r = solo(lane, c);
    console.log(`  ${name.padEnd(11)} ${lane == null ? '    ' : f(lane, 1)}  ${f(r.t)} s · mín ${f(r.v * 3.6, 0)} km/h a ${f(Math.abs(r.d) * (Math.sign(r.d) === -c.dir ? 1 : -1), 1)} m, ${f(Math.asin(Math.abs(r.b)) * 57.3, 1)}° · sale a ${f(r.vOut * 3.6, 0)} · gas mín ${f(r.gas)} · ${f(r.g, 1)} g · ${f(r.load, 0)} kg en el suelo · desliza ${f(r.slip)}`);
  }
}
