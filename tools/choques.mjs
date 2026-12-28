// Accidentes sueltos, sin carrera: cómo acaba un coche según velocidad, ángulo y golpe.   node tools/choques.mjs [pista]
import { buildTrack } from '../js/track.js';
import { Sim, DT } from '../js/sim.js';
const T = buildTrack(process.argv[2] || 'gp');
const recta = (() => { let b = 0, n = 0, at = 0; for (let i = 0; i < T.N * 2; i++) { n = Math.abs(T.k[i % T.N]) < 1e-3 ? n + 1 : 0; if (n > b) { b = n; at = i; } } return T.wrap((at - b * 0.8) * T.ds); })();
for (const [name, v, psi, beta, w, kick] of [['muro 60 m/s 15º', 60, 0.26, 0, 0], ['muro 50 m/s 45º', 50, 0.8, 0, 0], ['de lado', 45, 0.4, 1.4, 2], ['de culo', 45, 0.5, 2.7, 1], ['rueda con rueda', 65, 0.02, 0, 0, { wheel: 0, up: 3, roll: 2.4 }], ['frenada recta', 70, 0, 0, 0], ['roce', 70, 0.08, 0, 0]]) {
  const sim = new Sim(T, { seed: 3, raceLaps: 5 }); sim.startSession('RACE'); const c = sim.cars[0], ev = {};
  sim.on((e) => { ev[e.type] = (ev[e.type] || 0) + 1; });
  Object.assign(c, { state: 'track', inPit: false, s: recta, d: 2, v, psi, beta, yawRate: w }); sim.retire(c, 'accidente', kick);
  let t = 0, top = 0, up = 1, g = 0, s0 = c.dist; while (!c.parked && t < 30) { const v0 = c.v; sim.physics(c); t += DT; top = Math.max(top, c.fly); up = Math.min(up, 1 - 2 * (c.qx ** 2 + c.qy ** 2)); g = Math.max(g, (v0 - c.v) / DT / 9.81); if (!Number.isFinite(c.s + c.d + c.fly)) throw Error('NaN'); }
  console.log(name.padEnd(17), `para en ${t.toFixed(1)} s y ${(c.dist - s0).toFixed(0)} m · d ${c.d.toFixed(1)} (muro ${T.wallIn(c.s, Math.sign(c.d)).toFixed(1)}) · altura ${top.toFixed(2)} m, inclinación mín. ${up.toFixed(2)}, final ${(1 - 2 * (c.qx ** 2 + c.qy ** 2)).toFixed(2)}/${c.fly.toFixed(2)} · ${g.toFixed(0)} g · ruedas fuera ${c.lost.toString(2)} · dent ${[c.dentF, c.dentB, c.dentL, c.dentR].map((x) => x.toFixed(1))} · ${JSON.stringify(c.parts)}`);
}
