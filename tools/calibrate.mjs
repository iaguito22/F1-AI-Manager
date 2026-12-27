// Cuánto pesa cada atributo (y el azar) en la simulación de verdad, para calibrar js/season/quick.js. Corre carreras
// sin gráficos repartiendo mejoras al azar entre los coches y ajusta una recta: puesto = f(coche, piloto).
//   node tools/calibrate.mjs [carreras=48] [vueltas=8]
import { buildTrack } from '../js/track.js';
import { Sim } from '../js/sim.js';
import { CALENDAR, AREAS } from '../js/season/data.js';
import { TEAMS } from '../js/teams.js';

const [N = 48, LAPS = 8] = process.argv.slice(2).map(Number);
const BASE = TEAMS.map((t) => ({ ...t }));
const FEAT = ['power', 'aero', 'grip', 'drag', 'pace', 'craft', 'agg', 'cons', 'tyre', 'grid'];
const X = [], Y = [], tracks = {};
let h = 12345; const rnd = () => ((h = (Math.imul(h, 1103515245) + 12345) >>> 0) / 4294967296);
for (let i = 0; i < N; i++) {
  // mejoras al azar (0 a 4 niveles por área) para separar el efecto de cada cosa
  TEAMS.forEach((t, k) => { Object.assign(t, BASE[k]); for (const A of Object.values(AREAS)) if (A.key !== 'rel' && A.key !== 'crew') t[A.key] += A.step * Math.floor(rnd() * 5); });
  const id = CALENDAR[i % CALENDAR.length], T = tracks[id] || (tracks[id] = buildTrack(id));
  const sim = new Sim(T, { seed: 100 + i * 17, raceLaps: LAPS, noShuffle: true });
  sim.weatherMode = 'dry';
  // parrilla sin mirar el coche: así el efecto del coche se mide en carrera y la parrilla aparte
  sim.qualiOrder = sim.cars.map((car) => ({ car, l: rnd() })).sort((a, b) => b.l - a.l).map((x) => x.car);
  let cls = null;
  sim.on((e) => { if (e.type === 'sessionEnd') cls = e.cls; });
  sim.startSession('RACE');
  while (!cls && sim.t < 3000) sim.step();
  if (!cls) continue;
  cls.forEach((c, p) => { if (c.retired) return; X.push([c.team.power - 760, (c.team.aero - 1) * 100, (c.team.grip - 1) * 100, (c.team.drag - 1) * 100, c.drv.pace - 0.85, c.drv.craft - 0.83, c.drv.agg - 0.78, c.drv.cons - 0.85, c.drv.tyre - 0.84, c.gridPos]); Y.push(p + 1); });
  if (i % 6 === 5) console.log(`${i + 1}/${N}`);
}
// mínimos cuadrados (ecuaciones normales con una pizca de regularización)
const n = FEAT.length + 1, A = Array.from({ length: n }, () => new Array(n + 1).fill(0));
X.forEach((row, k) => { const v = [1, ...row]; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += v[i] * v[j]; A[i][n] += v[i] * Y[k]; } });
for (let i = 1; i < n; i++) A[i][i] += 1e-3;
for (let i = 0; i < n; i++) { const p = A[i][i]; for (let j = i; j <= n; j++) A[i][j] /= p; for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i]; for (let j = i; j <= n; j++) A[r][j] -= f * A[i][j]; } }
const w = A.map((r) => r[n]);
const res = Math.sqrt(X.reduce((a, row, k) => a + (Y[k] - w[0] - row.reduce((s, x, j) => s + x * w[j + 1], 0)) ** 2, 0) / X.length);
console.log(`\n${X.length} datos · error típico ${res.toFixed(2)} puestos`);
console.log('pesos (puestos ganados = negativo):', Object.fromEntries(FEAT.map((f, j) => [f, +w[j + 1].toFixed(3)])), 'base', +w[0].toFixed(2));
