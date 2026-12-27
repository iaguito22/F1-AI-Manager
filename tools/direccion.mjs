// Telemetría de dirección: qué hace la simulación con el volante y el chasis, y qué llega al dibujo.
//   node tools/direccion.mjs track=gp warm=300 t=120 [csv=shots/dir.csv car=3 from=0 n=600]
import { writeFileSync } from 'node:fs';
import { buildTrack } from '../js/track.js';
import { Sim, DT } from '../js/sim.js';
const args = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const T = buildTrack(args.track || 'gp'), sim = new Sim(T, { seed: +(args.seed || 7), raceLaps: 12 });
sim.startSession(args.ses || 'FP');
const warm = +(args.warm || 300), dur = +(args.t || 120), deg = 180 / Math.PI;
for (let n = warm / DT; n-- > 0;) sim.step();
const S = sim.cars.map(() => []);
for (let n = dur / DT; n-- > 0;) {
  sim.step();
  for (const c of sim.cars) {
    const i = T.idx(c.s);
    S[c.i].push(c.inPit || c.out || c.mistake || c.retired || c.state !== 'track' || c.v < 15 ? null
      : { t: sim.t, s: c.s, d: c.d, v: c.v, k: c.kl[i], del: c.deltaSteer, r: c.yawRate, b: c.beta, psi: c.psi, ay: c.ay, slip: c.tyreSlip, thr: c.throttle, br: c.brake, af: c.w[0].ang });
  }
}
// por tipo de tramo: amplitud, velocidad del volante, tirones e inversiones del sentido de giro (con umbral, para no contar ruido numérico)
const kinds = { recta: [], rapida: [], lenta: [] };
for (const a of S) for (let q = 2; q < a.length; q++) {
  const x = a[q], y = a[q - 1], z = a[q - 2]; if (!x || !y || !z) continue;
  const kind = Math.abs(x.k) < 1 / 1500 ? 'recta' : x.v > 50 ? 'rapida' : 'lenta';
  const w = (x.del - y.del) / DT, w0 = (y.del - z.del) / DT;
  kinds[kind].push([x.del, w, (w - w0) / DT, w * w0 < 0 && Math.abs(w - w0) > 0.1 ? 1 : 0, x.b, (x.r - y.r) / DT, Math.abs(w) > 1.9 ? 1 : 0, x.del * x.r < 0 && Math.abs(x.del) > 0.01 ? 1 : 0]);
}
const rms = (a, j) => Math.sqrt(a.reduce((q, x) => q + x[j] * x[j], 0) / a.length), avg = (a, j) => a.reduce((q, x) => q + x[j], 0) / a.length;
const p = (a, j, u) => { const b = a.map(x => Math.abs(x[j])).sort((x, y) => x - y); return b[Math.floor(u * (b.length - 1))]; };
for (const [k, a] of Object.entries(kinds)) if (a.length) console.log(k.padEnd(7), `n ${a.length}  rueda° rms ${(rms(a, 0) * deg).toFixed(2)} p99 ${(p(a, 0, .99) * deg).toFixed(1)}  °/s rms ${(rms(a, 1) * deg).toFixed(1)} p95 ${(p(a, 1, .95) * deg).toFixed(1)} p99 ${(p(a, 1, .99) * deg).toFixed(1)}  °/s² rms ${(rms(a, 2) * deg).toFixed(0)}  inversiones/s ${(avg(a, 3) / DT).toFixed(2)}  al tope ${(100 * avg(a, 6)).toFixed(2)}%  deriva° p50 ${(p(a, 4, .5) * deg).toFixed(2)} p99 ${(p(a, 4, .99) * deg).toFixed(2)}  guiñada °/s² rms ${(rms(a, 5) * deg).toFixed(0)}  contravolante ${(100 * avg(a, 7)).toFixed(2)}%`);
if (args.csv) {
  const a = S[+(args.car || 3)].slice(+(args.from || 0), +(args.from || 0) + +(args.n || 600)).filter(Boolean);
  writeFileSync(args.csv, 't,s,d,v,k,del,yawrate,beta,psi,ay,slip,thr,br,af\n' + a.map(x => Object.values(x).map(y => +y.toFixed(5)).join(',')).join('\n'));
}
