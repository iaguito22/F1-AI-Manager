// «Avanzar»: la carrera corre deprisa y se para sola en cuanto pasa algo que le importa al jugador, y dice qué ha sido.
// El muro sigue siendo tuyo (al contrario que al simular hasta el final). Solo en solitario: en red la velocidad se vota.
const FAST = 32;
const last = (c) => c.drv.last;

export class Advance {
  constructor(app) {
    this.app = app; this.on = false; this.hit = null; this.from = 1;
    app.sim.on((e) => { if (this.on && !this.hit) this.event(e); });
  }
  get mine() { const M = this.app.manager; return M ? M.cars : [this.app.director.focus]; }
  get able() {
    const { app } = this, ss = app.sim.session;
    return !app.mp && !!ss && !ss.done && !app.skipping && !app.replay?.active && !app.photo?.on && !app.manager?.onGrid();
  }
  toggle() { if (this.on) this.end('Parado'); else this.start(); }
  start() {
    if (!this.able) return;
    const { app } = this, M = app.manager;
    if (M?.gOpen) M.toggleGarage(false);
    this.on = true; this.hit = null; this.t0 = app.sim.t; this.from = Math.min(2, app.speed || app.lastSpeed || 1);
    this.seen = new Set((M?.alerts || []).map((a) => a.id)); this.wasLast = this.lastLap();
    this.cars = this.mine.map((c) => ({ c, garage: c.state === 'garage' }));
    if (app.replay) app.replay.pending = null;
    app.setSpeed(FAST); app.ui.syncButtons();
  }
  lastLap() { const s = this.app.sim; return s.session?.id === 'RACE' && s.raceLaps - Math.max(0, ...this.mine.map((c) => c.lap)) <= 1; }
  stopFor(txt) { if (this.on && !this.hit) this.hit = txt; }
  event(e) {
    const sim = this.app.sim, race = sim.session?.id === 'RACE', c = e.car, M = this.app.manager, me = c && this.mine.includes(c), him = e.other && this.mine.includes(e.other);
    switch (e.type) {
      case 'sessionEnd': this.hit = 'Fin de la sesión'; break;
      case 'flag': this.hit = { GREEN: 'Bandera verde', SC: 'Coche de seguridad', VSC: 'Coche de seguridad virtual' }[e.flag] || 'Cambio de bandera'; break;
      case 'weather': if (e.what === 'rainStart' || e.what === 'rainStop') this.hit = e.what === 'rainStart' ? 'Empieza a llover' : 'Deja de llover'; break;
      case 'retire': case 'puncture': if (me || (!M && c?.pos <= 3)) this.hit = `${last(c)}: ${e.type === 'retire' ? 'abandono' : 'pinchazo'}`; break;
      case 'mistake': if (me && e.kind !== 'wide') this.hit = `${last(c)}: ${e.kind === 'spin' ? 'trompo' : 'salida de pista'}`; break;
      case 'overtake':
        if (!race || e.how !== 'pista') break;
        if (him) this.hit = `${last(c)} pasa a ${last(e.other)}`; else if (me) this.hit = `${last(c)} pasa a ${last(e.other)} y es ${e.pos}.º`; else if (!M && e.pos <= 3) this.hit = `${last(c)} pasa a ${last(e.other)} y es ${e.pos}.º`;
        break;
      case 'pitdone': if (me) this.hit = `Parada de ${last(c)}: ${e.time.toFixed(1).replace('.', ',')} s`; break;
      case 'lap': if (me && !race && e.best) this.hit = `${last(c)} mejora su tiempo`; break;
    }
  }
  // tras cada paso de la simulación; true = hay que parar ya
  step() {
    if (!this.on) return false;
    if (!this.hit) {
      const M = this.app.manager;
      if (M?.alerts.some((a) => !this.seen.has(a.id))) this.hit = 'Hay una decisión pendiente';
      else if (!this.wasLast && this.lastLap()) this.hit = 'Última vuelta';
      else for (const s of this.cars) if (!s.garage && s.c.state === 'garage' && M) { this.hit = `${last(s.c)} está en el garaje`; break; }
    }
    return !!this.hit;
  }
  update() {
    if (!this.on) return;
    if (this.app.speed !== FAST || this.app.replay?.active) { this.on = false; this.app.ui.syncButtons(); return; }   // el jugador ha tocado la velocidad
    if (this.hit) this.end(this.hit);
  }
  end(why) {
    this.on = false; this.hit = null; const { app } = this;
    app.setSpeed(this.from); app.ui.tvT = -3; app.ui.syncButtons();
    if (why && why !== 'Parado') app.ui.note('plain', 'Avanzar', why, 6000);
  }
}
