// Rótulo de la historia: en cuanto la realización cambia de historia, una frase con por qué merece la pena mirar. Sale pocos segundos y
// solo con datos de la simulación. No aparece en repeticiones, en el modo foto ni con la realización manual.
import { SHOW } from './signals.js';

const NAME = { S: 'blandas', M: 'medias', H: 'duras', I: 'intermedias', W: 'de lluvia' }, RANK = { H: 0, M: 1, S: 2 };
const n1 = (x) => Math.abs(x).toFixed(1).replace('.', ','), plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

export class StoryTitle {
  constructor(app, sim, dir) {
    this.app = app; this.sim = sim; this.dir = dir; this.S = null; this.last = -1e9; this.at = 0; this.told = new Map();
    const el = this.el = document.createElement('div'); el.id = 'story'; el.innerHTML = '<i></i><div><b></b><span></span></div>'; document.getElementById('hud').appendChild(el);
    SHOW.on((t, d) => { if (t === 'story') { this.S = d; this.at = sim.t + 0.9; } else if (t === 'cut' && d.replay || t === 'replay') this.hide(); });
  }
  text(S) {
    const { sim } = this, a = S.a, b = S.b, A = a.drv.last, B = b?.drv.last, P = a.parts || {}, age = b ? b.tyre.age - a.tyre.age : 0, wet = (c) => c.tyre.c === 'I' || c.tyre.c === 'W';
    const goma = !b ? '' : wet(a) !== wet(b) ? `${wet(a) ? 'Gomas de agua' : 'Lisos'} contra ${wet(b) ? 'gomas de agua' : 'lisos'}` : RANK[a.tyre.c] > RANK[b.tyre.c] ? `Gomas ${NAME[a.tyre.c]} contra ${NAME[b.tyre.c]}` : age >= 4 ? `Gomas ${plural(age, 'vuelta', 'vueltas')} más nuevas` : '';
    const ritmo = S.dp > 0.25 ? `${n1(S.dp)} s por vuelta más rápido` : '';
    switch (S.kind) {
      case 'duel': return S.gap > 1.6 ? null : [`${A} busca el ${b.pos}.º puesto de ${B}`, [ritmo, goma].filter(Boolean).join(', ') || (a.drs ? 'Tiene DRS' : a.team === b.team ? 'Son compañeros de equipo' : `A ${n1(S.gap)} s`)];
      case 'hunt': return [`${A} recorta a ${B}`, [`A ${n1(S.gap)} s, por el ${b.pos}.º puesto`, ritmo || goma].filter(Boolean).join(', ')];
      case 'climb': return [`Remontada de ${A}`, `Salió ${a.gridPos}.º y ya es ${a.pos}.º`];
      case 'trouble': return [`${A}, con problemas`, a.w?.some((w) => w.puncture) ? 'Pinchazo' : P.susp >= 0.5 ? 'Suspensión tocada' : P.fw >= 0.5 ? 'Alerón delantero dañado' : 'Alerón trasero dañado'];
      case 'pit': return S.phase === 'out' ? null : [`Parada de ${A}`, `${plural((a.stops || 0) + (S.phase === 'in' ? 1 : 0), 'parada', 'paradas')}, iba ${a.pos}.º`];
      case 'safety': return ['Coche de seguridad', S.out ? 'Sale a pista' : `${A} manda en la fila`];
      case 'restart': return ['Relanzamiento', `${A} decide cuándo acelerar`];
      case 'gamble': return [`La apuesta de ${A}`, `Con gomas ${NAME[a.tyre.c]} mientras casi todos llevan otra cosa`];
      case 'leader': { const left = sim.raceLaps - a.lap; return left <= 1 ? [`Última vuelta para ${A}`, 'Líder de la carrera'] : null; }
    }
    return null;
  }
  hide() { this.el.classList.remove('on'); this.until = 0; }
  update() {
    const { sim, S, dir } = this, t = sim.t; const f = dir.focus, o = this.shown; if (this.until && (t > this.until || o && dir.race.story?.id !== o.id && f !== o.a && f !== o.b)) this.hide();      // la imagen ya va con otros: fuera el rótulo
    if (t < this.last - 5) { this.last = -1e9; this.told.clear(); this.S = null; this.hide(); }                          // sesión nueva
    if (!S || t < this.at || !dir.auto || SHOW.now.replay || SHOW.now.photo || sim.session?.id !== 'RACE' || this.app.speed > 4) return;
    if (dir.race.story?.id !== S.id) { this.S = null; return; }
    if (t - this.last < 14 || t - (this.told.get(S.id) ?? -1e9) < 75) return;
    const x = this.text(dir.race.story); if (!x) return; this.S = null;
    this.last = t; this.shown = S; this.told.set(S.id, t); this.until = t + 6; const [i, b, s] = ['i', 'b', 'span'].map((q) => this.el.querySelector(q)); i.style.background = S.a.team.c1; b.textContent = x[0]; s.textContent = x[1]; this.el.classList.add('on');
  }
}
