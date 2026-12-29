// Huella de cada circuito (geometría y simulación) para comprobar que un cambio no altera los demás.
//   node tools/huella.mjs > antes.txt ; …cambios… ; node tools/huella.mjs > despues.txt ; diff antes.txt despues.txt
//   node tools/huella.mjs gp,coast vueltas=2 raiz=C:/otra/copia
import { pathToFileURL } from 'url'; import path from 'path';
const a = Object.fromEntries(process.argv.slice(2).filter((x) => x.includes('=')).map((x) => x.split('='))), ids = process.argv.slice(2).find((x) => !x.includes('='));
const raiz = path.resolve(a.raiz || path.join(import.meta.dirname, '..')), mod = (f) => import(pathToFileURL(path.join(raiz, f)));
const { buildTrack, CIRCUITS } = await mod('js/track.js'), { Sim } = await mod('js/sim.js');
const F = new Float64Array(1), U = new Uint32Array(F.buffer);
const hash = () => { let h = 2166136261; const one = (v) => { F[0] = typeof v === 'number' ? v : v ? 1 : 0; h = Math.imul(h ^ U[0], 16777619); h = Math.imul(h ^ U[1], 16777619); }; return { one, all: (arr) => { for (const v of arr) one(v); }, get: () => (h >>> 0).toString(16).padStart(8, '0') }; };
for (const id of ids ? ids.split(',') : Object.keys(CIRCUITS)) {
  const T = buildTrack(id), g = hash(), P = [0, 0, 0];
  for (const k of ['x', 'y', 'z', 'k', 'bank', 'hw', 'ideal', 'inDRS']) g.all(T[k]);
  for (const k of ['BL', 'BR', 'typeL', 'typeR']) g.all(T.runoff[k]);
  for (let s = 0; s < T.L; s += 7) for (const d of [-20, -9.3, -4, 0, 5, 9.3, 20]) g.all(T.pos(s, d, P));
  const out = [`${id} pista ${g.get()}`];
  for (const [ses, wx, pasos] of [['FP', 'dry', 60 * 60 * 6], ['Q1', 'mixed', 60 * 60 * 5], ['RACE', 'dry', 1e9], ['RACE', 'wet', 1e9]]) {
    const sim = new Sim(T, { seed: 7, raceLaps: +(a.vueltas || 3) }); sim.weatherMode = wx; const h = hash(); let n = 0;
    sim.startSession(ses); while (!sim.session.done && n++ < pasos) { sim.step(); if (n % 60 === 0) for (const c of sim.cars) { h.one(c.s); h.one(c.d); h.one(c.v); h.one(c.psi); h.one(c.w[2].wear); } }
    out.push(`${ses}/${wx} ${h.get()} (${n})`);
  }
  console.log(out.join(' · '));
}
