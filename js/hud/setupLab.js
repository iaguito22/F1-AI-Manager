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
    tyre: { c: 'M' }, gripEst: COMPOUNDS.M.grip, drv: { pace: 0.88 }, line: T.ideal,
    wary: T.zones.map(() => 0), kb: { commit: T.zones.map(() => 0.97), brk: T.zones.map(() => 0.8) },
    kl: new Float64Array(N), len: new Float64Array(N), vprof: new Float64Array(N) };
  lineGeometry(T, T.ideal, car.kl, car.len);
  model.rebuildProfile(car);
  const mass = MASS + car.fuel, drag = CD * model.dragK(car) / mass, aero = AEROP * model.aeroM(car);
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
  // Los tramos consecutivos cubren cada muestra exactamente una vez, incluida la recta de meta.
  const n = Math.ceil(T.L / 25);
  const splits = Array.from({ length:n }, (_,j) => {
    const start = Math.floor(j*N/n), end = Math.floor((j+1)*N/n);
    let time = 0, distance = 0;
    for (let i=start; i<end; i++) { time += dt[i]; distance += car.len[i]; }
    return { start, end, time, speed: 3.6 * distance / time };
  });
  return { total, corners, splits };
}

const colors = ['#56d9ef', '#ffb65c', '#9fa9b4'];
const winner = d => Math.abs(d) < 0.0005 ? 2 : d < 0 ? 0 : 1;
const seconds = d => Math.abs(d).toFixed(3).replace('.', ',') + ' s';
function lapTime(t) {
  const ms = Math.round(t*1000);
  return Math.floor(ms/60000) + ':' + String(Math.floor(ms/1000)%60).padStart(2,'0') + ',' + String(ms%1000).padStart(3,'0');
}
const speedColors = ['#867bea','#588de7','#36b7d2','#46d4a3','#e2d765','#ffab52','#fa6856'];
function circuit(T, deltas, a, b, view) {
  const x = Math.min(...T.x), y = Math.min(...T.z);
  const w = Math.max(...T.x) - x, h = Math.max(...T.z) - y;
  const scale = Math.min(384 / w, 208 / h);
  const point = i => [210 + (T.x[i] - x - w / 2) * scale, 122 + (T.z[i] - y - h / 2) * scale];
  const track = Array.from({length:T.N}, (_,i) => point(i));
  const xy = i => track[i%T.N].map(v=>v.toFixed(1)).join(',');
  const segments = a.splits.map(({start,end,time},i) => {
    const diff = time-b.splits[i].time;
    const speed = (view === 'B' ? b : a).splits[i].speed;
    const k = winner(diff);
    const color = view === 'diff' ? colors[k] : speedColors[Math.max(0,Math.min(6,Math.floor((speed-60)/40)))];
    const title = view === 'diff' ? (k===2 ? 'Igualados' : 'AB'[k]+' gana '+seconds(diff)) : Math.round(speed)+' km/h';
    let d='M'+xy(start);
    for(let n=start+3;n<end;n+=3) d+='L'+xy(n);
    return `<path d="${d}L${xy(end)}" stroke="${color}" stroke-width="6"><title>${title}</title></path>`;
  }).join('');
  let labels = '', leaders = '';
  const used = [];
  T.corners.forEach((c, i) => {
    const color = view === 'diff' ? colors[winner(deltas[i])] : '#eef1f4', idx=T.idx(c.apex), [px,py]=point(idx);
    const normal = Math.atan2(T.tx[idx],-T.tz[idx]);
    let lx,ly;
    search: for (let r=19;r<490;r+=5) for(let k=0;k<24;k++) {
      const angle = normal + (k%2)*Math.PI + Math.floor(k/2)*Math.PI/12;
      const u=px+r*Math.cos(angle), v=py+r*Math.sin(angle);
      if(u<11 || u>409 || v<11 || v>233 || used.some(([x,y])=>(x-u)**2+(y-v)**2<21**2)) continue;
      if(track.some(([x,y])=>(x-u)**2+(y-v)**2<15**2)) continue;
      lx=u;ly=v;break search;
    }
    leaders += `<line x1="${px}" y1="${py}" x2="${lx}" y2="${ly}" stroke="${color}" opacity=".68"/>`;
    used.push([lx,ly]);
    labels += `<g><circle cx="${lx}" cy="${ly}" r="9" fill="#121619" stroke="${color}"/><text x="${lx}" y="${ly+4}" text-anchor="middle" fill="${color}" font-size="11" font-weight="700">${i+1}</text></g>`;
  });
  return `<svg viewBox="0 0 420 244" role="img" aria-label="${view === 'diff' ? 'Ventaja por tramo' : 'Velocidad en km/h'}">${leaders}<g fill="none" stroke-linecap="round" stroke-linejoin="round">${segments}</g>${labels}</svg>`;
}

export class SetupLab {
  key = 'trim';
  view = 'diff';
  picks = {};
  cache = new Map();
  maps = new Map();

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
    const result = v => {
      const id = key + v;
      if (!this.cache.has(id)) this.cache.set(id, estimate(T, car.team, key === 'trim' ? v : 0, key === 'susp' ? v : 0));
      return this.cache.get(id);
    };
    const [a,b] = pair.map(result);
    const names = pair.map(v => ready.find(([n]) => n === v)[1]);
    const buttons = ready.map(([v,label]) => {
      const i = pair.indexOf(v);
      return `<button data-a="labPick" data-v="${v}" ${i < 0 ? '' : `style="--accent:${colors[i]}"`}>${i < 0 ? '' : 'AB'[i] + ' · '}${label} <strong>${lapTime(result(v).total)}</strong></button>`;
    }).join('');
    const diff = a.total - b.total, win = winner(diff), deltas = a.corners.map((t,i) => t - b.corners[i]);
    const mapKey = [key,...pair,this.view].join(':');
    if (!this.maps.has(mapKey)) this.maps.set(mapKey,circuit(T,deltas,a,b,this.view));
    const cells = deltas.map((d,i) => {
      const k = winner(d);
      return `<div>T${i+1} <strong style="color:${colors[k]}">${k === 2 ? '=' : 'AB'[k] + ' · ' + seconds(d)}</strong></div>`;
    }).join('');
    return head + `<div class="labPicks">${buttons}</div>
      <p class="leg">Elige dos opciones aprendidas para comparar sin montarlas. El último clic marca A.</p>
      <div class="labBody"><div>
      <div class="row seg mini">${[['diff','Ventaja'],['A','Velocidad A'],['B','Velocidad B']].map(([v,n])=>`<button data-a="labView" data-v="${v}" class="${this.view===v?'on':''}">${n}</button>`).join('')}</div>
      ${this.maps.get(mapKey)}
      <div class="labScale">${this.view==='diff' ? colors.map((c,i)=>`<span style="color:${c}">● ${['Gana A','Gana B','Igualados'][i]}</span>`).join('') : speedColors.map((c,i)=>`<span style="border-top:4px solid ${c}">${i===0?'&lt;100':(60+i*40)+'+'}</span>`).join('')+' km/h'}</div></div><div>
      <b style="color:${colors[win]}">${win === 2 ? 'Empate por vuelta' : 'AB'[win] + ' · ' + names[win] + ' · ventaja de ' + seconds(diff) + ' por vuelta'}</b>
      <div class="labCells">${cells}</div>
      <p class="leg">El mapa mide tramos de unos 25 m, incluidas las rectas. La tabla resume cada curva completa. Estimación en seco con medios, 20 kg y ${key === 'trim' ? 'suspensión media' : 'alerón medio'}.</p></div></div>`;
  }
}
