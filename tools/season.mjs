// Muchas temporadas sin gráficos: comprueba que la economía no se rompe, que un equipo pequeño puede subir pero cuesta
// y que ninguna forma de gastar gana siempre.
//   node tools/season.mjs [temporadas=200] [carreras=6] [años=3]
import * as G from '../js/season/state.js';
import { quickReport } from '../js/season/quick.js';
import { AREAS, TEAM_TIER } from '../js/season/data.js';

const [N = 200, races = 7, years = 3] = process.argv.slice(2).map(Number);

// cómo gasta el jugador cada gran premio
const POLICIES = {
  nada: () => {},
  segura: (S) => buy(S, false),
  apuesta: (S) => buy(S, true),
  motor: (S) => G.canDevelop(S, 'motor', false) && G.develop(S, 'motor', false),
  barata: (S) => ['boxes', 'fiab'].forEach((a) => G.canDevelop(S, a, false) && G.develop(S, a, false)),
};
function buy(S, risky) {
  // lo que más pesa primero, mientras haya dinero de sobra
  for (const a of ['chasis', 'aero', 'motor', 'fiab', 'boxes']) if (S.money - G.devCost(S, a, risky) > 4 && G.canDevelop(S, a, risky)) G.develop(S, a, risky);
}

const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))];
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

console.log(`${N} temporadas de ${races} carreras, ${years} años seguidos\n`);
console.log('equipo  gasto     | puesto año1 (media, mejor10%) | puesto último año | cumple % | cese % | caja fin (p10/p50/p90) | victorias/año');
for (const team of ['lib', 'ble', 'tan']) {
  for (const [name, pol] of Object.entries(POLICIES)) {
    const first = [], last = [], cash = [], wins = [];
    let ok = 0, seasons = 0, fired = 0;
    for (let i = 0; i < N; i++) {
      const S = G.newSeason({ team, seed: 1000 + i * 7919, races, laps: 12 });
      for (let y = 0; y < years && !S.fired; y++) {
        while (!G.over(S)) { pol(S); G.processRace(S, quickReport(S)); }
        const V = G.seasonVerdict(S);
        if (y === 0) first.push(V.pos);
        if (y === years - 1 || S.fired) { last.push(V.pos); cash.push(S.money); }
        ok += V.ok ? 1 : 0; seasons++; wins.push(S.teams[team].wins);
        if (S.fired) { fired++; break; }
        G.nextSeason(S);
      }
    }
    console.log(`${team} ${TEAM_TIER[team].padEnd(5)} ${name.padEnd(8)} | ${mean(first).toFixed(1).padStart(5)}  p10=${q(first, 0.1)}`.padEnd(58)
      + `| ${mean(last).toFixed(1).padStart(5)}`.padEnd(20) + `| ${Math.round((ok / seasons) * 100)} %`.padEnd(11) + `| ${Math.round((fired / N) * 100)} %`.padEnd(9)
      + `| ${q(cash, 0.1).toFixed(0)}/${q(cash, 0.5).toFixed(0)}/${q(cash, 0.9).toFixed(0)}`.padEnd(25) + `| ${mean(wins).toFixed(2)}`);
  }
}
// quién gana el campeonato cuando nadie juega (la IA sola): que no sea siempre el mismo
const champ = {};
for (let i = 0; i < N; i++) {
  const S = G.newSeason({ team: 'kin', seed: 5 + i * 104729, races, laps: 12 });
  while (!G.over(S)) G.processRace(S, quickReport(S));
  const c = G.seasonVerdict(S).champion; champ[c] = (champ[c] || 0) + 1;
}
// cuánto se mueve un resultado frente a lo que dicen las cifras (la simulación real, unos 5 puestos)
{ let se = 0, n = 0; for (let i = 0; i < 100; i++) { const S = G.newSeason({ team: 'kin', seed: 77 + i, races, laps: 12 }); const exp = G.expectedOrder(S); for (const x of quickReport(S).results) if (!x.retired) { se += (x.pos - 1 - exp.indexOf(x.code)) ** 2; n++; } } console.log(`\nerror típico frente a lo esperado: ${Math.sqrt(se / n).toFixed(1)} puestos`); }
console.log('\ncampeones (% de temporadas):', Object.entries(champ).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c, n]) => `${c} ${Math.round((n / N) * 100)}`).join('  '));
void AREAS;
