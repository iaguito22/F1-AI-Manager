// Lee un caso del banco y cuenta la carrera: por vuelta, tipo de adelantamiento, tandas, remontadas e incidentes.
//   node tools/lee.mjs shots/banco/gp-7-dry-10-weekend-3600.json [diario=1]
import fs from 'node:fs';
const a = Object.fromEntries(process.argv.slice(3).map(x => x.split('=')));
const r = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), R = r.race, S = r.sessions;
console.log(`\n=== ${r.track} ${r.seed} ${r.wx} · ${r.laps} vueltas`);
for (const id in S) console.log(id.padEnd(4), 'mejor', S[id].best.min, 'mediana', S[id].best.med, 'rango', S[id].spread, 'cpu', S[id].cpu, JSON.stringify(Object.fromEntries(Object.entries(S[id].events).filter(([k]) => ['lockup', 'wide', 'off', 'spin', 'contact', 'barrier', 'retire', 'puncture', 'trial'].includes(k)))));
if (!R) process.exit();
console.log('pasadas', JSON.stringify(R.how), 'dónde', JSON.stringify(R.where), 'plan', JSON.stringify(R.plan), 'por vuelta', JSON.stringify(R.byLap), 'réplicas', R.reversals);
console.log('tren más largo', R.longestTrain, 's · mayor grupo', R.biggestTrain, '· g', R.peakG, 'vmax', R.vmax, 'drs_s', R.drs, 'neutral_s', R.neutral, 'banderas', JSON.stringify(R.flags), 'abandonos', JSON.stringify(R.dnf), 'toques', R.contacts, 'muros', R.walls);
console.log('estrategias', JSON.stringify(R.strategies));
for (const d of [...r.drivers].sort((x, y) => x.end - y.end)) console.log(String(d.end).padStart(2), d.code, 'sale', String(d.start).padStart(2), (d.gain >= 0 ? '+' : '') + d.gain, 'Q', d.qual, 'mejor', d.best, d.retired || '', d.stints.map(s => s.c + '@' + s.lap).join(' '), 'desgaste', d.peakWear, 'meta', d.finish);
for (const i of r.issues) console.log('  aviso:', i.what, i.car || '', 't', i.t, 'v', i.lap);
if (a.diario) for (const j of r.journal) if (!a.solo || a.solo.split(',').includes(j[1])) console.log(j.filter(x => x != null).join(' '));
