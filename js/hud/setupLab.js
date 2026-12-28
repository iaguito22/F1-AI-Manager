import { Driving } from '../sim/driving.js';
import { AEROP, CD, G, MASS, POWER, ROLL, gearPower, isFP } from '../sim/const.js';
import { lineGeometry } from '../brain.js';
import { COMPOUNDS } from '../teams.js';
import { roadData } from '../physics/wheels.js';

const required = 3;
export function progress(cars) {
  const count = { trim: {}, susp: {} };
  // Timing solo registra lanzadas completas en libres. El tráfico altera el crono, no el aprendizaje.
  for (const car of cars) for (const lap of car.mgr.laps) {
    if (!isFP(lap.s)) continue;
    for (const key of ['trim', 'susp']) {
      const row = count[key], v = lap[key];
      row[v] = Math.min(required, (row[v] || 0) + 1);
    }
  }
  return count;
}

// Perfil de frenada del juego en un contexto aislado, sin tocar el coche ni el azar de la sesión.
function estimate(T, team, trim, susp) {
  const { N } = T, model = new Driving();
  model.T = T;
  model.track = { lineGrip: 1 };
  const car = { team, trim, susp, fuel: 20, parts: { fw: 0, rw: 0, susp: 0 },
    tyre: { c: 'M' }, gripEst: COMPOUNDS.M.grip, drv: { pace: 0.88 },
    wary: T.zones.map(() => 0), kb: { commit: T.zones.map(() => 0.97), brk: T.zones.map(() => 0.8) },
    kl: new Float64Array(N), len: new Float64Array(N), vprof: new Float64Array(N) };
  lineGeometry(T, T.ideal, car.kl, car.len);
  model.rebuildProfile(car);
  const mass = MASS + car.fuel, drag = CD * model.dragK(car) / mass, aero = AEROP * model.aeroK(car);
  const power = team.power * 1000 * POWER / mass, { grade, crest } = roadData(T);
  const dt = new Float64Array(N);
  // Primera pasada para llegar lanzado a meta. La segunda mide también la aceleración en recta.
  let v = car.vprof[0], total = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < N; i++) {
      const v2 = v * v, cap = Math.max(1, model.pMu[i] * (G + (aero + crest[i]) * v2));
      const lateral = v2 * car.kl[i] / cap;
      const traction = 0.52 * cap * Math.sqrt(Math.max(0.0144, 1 - lateral * lateral));
      const a = Math.min(traction, power * gearPower(v) / Math.max(8, v)) - drag * v2 - ROLL / mass - G * grade[i];
      const next = Math.min(car.vprof[(i + 1) % N], Math.sqrt(Math.max(1, v2 + 2 * a * car.len[i])));
      if (pass) total += dt[i] = 2 * car.len[i] / (v + next);
      v = next;
    }
  }
  const corners = T.corners.map(c => {
    let time = 0;
    for (let i = T.idx(c.sIn); i !== T.idx(c.sOut); i = (i + 1) % N) time += dt[i];
    return time;
  });
  return { total, corners };
}

const colors = ['#56d9ef', '#ffb65c', '#9fa9b4'];
const winner = d => Math.abs(d) < 0.0005 ? 2 : d < 0 ? 0 : 1;
const seconds = d => Math.abs(d).toFixed(3).replace('.', ',') + ' s';
function circuit(T, deltas) {
  const x = Math.min(...T.x), y = Math.min(...T.z);
  const w = Math.max(...T.x) - x, h = Math.max(...T.z) - y;
  const scale = Math.min(384 / w, 208 / h);
  const point = i => [210 + (T.x[i] - x - w / 2) * scale, 122 + (T.z[i] - y - h / 2) * scale];
  function path(start, length) {
    const pts = [];
    for (let j = 0; j < length; j += 6) pts.push(point(T.idx(start + j)).map(Math.round).join(','));
    pts.push(point(T.idx(start + length)).map(Math.round).join(','));
    return 'M' + pts.join('L');
  }
  let lines = `<path d="${path(0,T.L)}Z" stroke="#525961" stroke-width="4"/>`, labels = '';
  const used = [];
  T.corners.forEach((c, i) => {
    const color = colors[winner(deltas[i])], [px, py] = point(T.idx(c.apex));
    lines += `<path d="${path(c.sIn,T.ahead(c.sIn,c.sOut))}" stroke="${color}" stroke-width="7"/>`;
    let lx = px, ly = py;
    search: for (const r of [0, 18, 30, 42]) for (let a = 0; a < 6.28; a += Math.PI / 4) {
      lx = px + Math.cos(a) * r; ly = py + Math.sin(a) * r;
      if (lx > 10 && lx < 410 && ly > 10 && ly < 234 && used.every(([u,v]) => Math.hypot(u-lx,v-ly) > 19)) break search;
    }
    used.push([lx,ly]);
    labels += `<g><line x1="${px}" y1="${py}" x2="${lx}" y2="${ly}" stroke="${color}"/><circle cx="${lx}" cy="${ly}" r="9" fill="#121619" stroke="${color}"/><text x="${lx}" y="${ly+4}" text-anchor="middle" fill="${color}" font-size="11" font-weight="700">${i+1}</text></g>`;
  });
  return `<svg viewBox="0 0 420 244" role="img" aria-label="Ventaja por curva"><g fill="none" stroke-linecap="round" stroke-linejoin="round">${lines}</g>${labels}</svg>`;
}

export class SetupLab {
  key = 'trim';
  picks = {};
  cache = new Map();

  select(key, value) {
    this.key = key;
    this.picks[key] = [value, ...(this.picks[key] || []).filter(v => v !== value)].slice(0, 2);
  }

  html(T, car, count, opts) {
    const key = this.key, ready = opts.filter(([v]) => count[key][v] >= required);
    const tabs = [['trim','Alerón'],['susp','Suspensión']].map(([k,label]) =>
      `<button data-a="labTab" data-v="${k}" class="${key === k ? 'on' : ''}">${label}</button>`).join('');
    const head = `<div class="labHead"><b>Mapa de reglajes</b><div class="row seg mini">${tabs}</div></div>`;
    if (ready.length < 2) return head + `<p class="leg">Completa 3 vueltas lanzadas en libres con cada opción. Suman los dos pilotos, incluso con tráfico. Cada vuelta cuenta para ambos ajustes. Falta aprender ${2-ready.length === 1 ? 'una opción más' : 'dos opciones'} de ${key === 'trim' ? 'alerón' : 'suspensión'} para comparar.</p>`;
    const available = ready.map(([v]) => v);
    const pair = [...new Set([...(this.picks[key] || []), car[key], ...available])].filter(v => available.includes(v)).slice(0,2);
    const [a,b] = pair.map(v => {
      const id = key + v;
      if (!this.cache.has(id)) this.cache.set(id, estimate(T, car.team, key === 'trim' ? v : 0, key === 'susp' ? v : 0));
      return this.cache.get(id);
    });
    const names = pair.map(v => ready.find(([n]) => n === v)[1]);
    const buttons = ready.map(([v,label]) => {
      const i = pair.indexOf(v);
      return `<button data-a="labPick" data-v="${v}" ${i < 0 ? '' : `style="--accent:${colors[i]}"`}>${i < 0 ? '' : 'AB'[i] + ' · '}${label}</button>`;
    }).join('');
    const diff = a.total - b.total, win = winner(diff), deltas = a.corners.map((t,i) => t - b.corners[i]);
    const cells = deltas.map((d,i) => {
      const k = winner(d);
      return `<div>T${i+1} <strong style="color:${colors[k]}">${k === 2 ? '=' : 'AB'[k] + ' · ' + seconds(d)}</strong></div>`;
    }).join('');
    return head + `<div class="labPicks">${buttons}</div>
      <p class="leg">Elige dos opciones aprendidas para comparar sin montarlas. El último clic marca A.</p>
      <div class="labBody">${circuit(T,deltas)}<div>
      <b style="color:${colors[win]}">${win === 2 ? 'Empate por vuelta' : 'AB'[win] + ' · ' + names[win] + ' · ventaja de ' + seconds(diff) + ' por vuelta'}</b>
      <div class="labCells">${cells}</div>
      <p class="leg">Ventaja de entrada a salida de cada curva. La vuelta incluye las rectas. Estimación en seco con medios, 20 kg y ${key === 'trim' ? 'suspensión media' : 'alerón medio'}.</p></div></div>`;
  }
}
