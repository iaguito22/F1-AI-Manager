// La primera carrera se aprende jugando: un globo cada vez, pegado a lo que toca, cuando toca. Se apaga solo al usar
// lo que señala, con «Vale» o entero con «Sin ayuda». Se ve una vez (queda apuntado en el navegador).
const KEY = 'ngp-coached-v1';
export const coached = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } };
const markDone = () => { try { localStorage.setItem(KEY, '1'); } catch { /* sin almacenamiento */ } };

const mine = '#dock .dc[data-k="0"] ';
export class Coach {
  constructor(app) {
    this.app = app; this.done = new Set(); this.cur = null; this.since = 0; this.acc = 0; this.off = false;
    this.el = document.createElement('div'); this.el.id = 'coach'; this.el.className = 'hidden';
    this.el.innerHTML = '<p></p><div><button data-c="ok">Vale</button><button data-c="off">Sin ayuda</button></div><i></i>';
    document.getElementById('hud').appendChild(this.el);
    this.el.addEventListener('pointerdown', (e) => {
      const k = e.target.closest('button')?.dataset.c; if (!k) return;
      e.stopPropagation();
      if (k === 'off') this.stop(); else this.close();
    });
    // lo que el jugador ha tocado de verdad (la orden de salida también mueve palancas, y eso no cuenta)
    this.used = new Set();
    document.getElementById('hud').addEventListener('pointerdown', (e) => { const a = e.target.closest?.('[data-a]')?.dataset.a; if (a === 'lev' || a === 'stopc') this.used.add(a); }, true);
    this.steps = [
      { id: 'salida', when: (s) => s.grid && s.startCards, at: '#calls .call', text: 'Antes de salir, dile a cada piloto cómo quieres las primeras curvas. Pulsa un botón (o Z, X, C).', until: (s) => !s.startCards },
      { id: 'semaforo', when: (s) => s.grid && !s.startCards, at: '#dock .start', width: 190, text: 'Cuando quieras, da la salida.', until: (s) => !s.grid },
      { id: 'palancas', when: (s) => s.green > 9, at: mine + '.levers', text: 'Ritmo, motor y pelea cambian cómo corre. Deja el ratón encima para ver lo que cuesta cada opción. Si el piloto tiene carácter, a veces no hará caso.', for: 20, until: () => this.used.has('lev') },
      { id: 'tarjeta', when: (s) => s.green > 0 && s.card, at: '#calls .call', text: 'Una decisión. La barra es el tiempo que te queda; si no contestas, todo sigue igual.', until: (s) => !s.card },
      { id: 'box', when: (s) => s.lap >= 2 && !s.card, at: mine + '.action', text: 'El botón de box te dice en qué puesto saldrías. La goma se elige al lado. Normalmente basta con parar una vez.', for: 16, until: (s) => this.used.has('stopc') || s.boxed },
      { id: 'tele', when: (s) => s.green > 45 && !s.card, at: '#bTV', text: '«Auto» va despacio cuando pasa algo y deprisa cuando no. «Avanzar» corre hasta la siguiente decisión. También puedes fijar tú la velocidad.', for: 12 },
    ];
  }

  state() {
    const M = this.app.manager, sim = M.sim, grid = M.onGrid();
    return {
      grid, green: grid || sim.raceStart == null ? -1 : sim.t - sim.raceStart,
      startCards: M.alerts.some((a) => a.tone === 'start'), card: M.alerts.some((a) => a.tone !== 'start'),
      lap: M.cars[0].lap + 1,
      boxed: M.cars.some((c) => c.mgr.stopNow || c.stops > 0),
    };
  }

  update(dt) {
    if (this.off || (this.acc += dt) < 0.25) return;
    const step = this.acc; this.acc = 0;
    const M = this.app.manager, sim = M?.sim;
    if (!sim?.session || sim.session.id !== 'RACE') return this.hide();
    if (sim.session.done || this.app.skipping) return this.stop();
    if (this.app.replay?.active || document.querySelector('.modal') || M.gOpen) return this.hide();
    const s = this.state();
    if (this.cur) {
      this.since += step;
      if (this.cur.until?.(s) || (this.cur.for && this.since > this.cur.for)) this.close(); else this.place();
      return;
    }
    const next = this.steps.find((x) => !this.done.has(x.id) && x.when(s) && !x.until?.(s));
    if (next && document.querySelector(next.at)) { this.cur = next; this.since = 0; this.el.querySelector('p').textContent = next.text; this.place(); }
    else if (this.done.size === this.steps.length) this.stop();
  }

  // encima de lo señalado; si no cabe, a su izquierda o debajo
  place() {
    const t = document.querySelector(this.cur.at);
    if (!t || !t.getClientRects().length) return this.hide();
    const el = this.el; el.classList.remove('hidden'); el.style.width = this.cur.width ? `${this.cur.width}px` : '';
    const r = t.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, W = innerWidth, H = innerHeight;
    let side = 'top', x = Math.max(8, Math.min(W - w - 8, r.left + r.width / 2 - w / 2)), y = r.top - h - 12;
    if (this.cur.at.startsWith('#calls') && r.left - w - 14 > 8) { side = 'left'; x = r.left - w - 14; y = Math.max(8, r.top); }
    else if (y < 8) { side = 'bottom'; y = Math.min(H - h - 8, r.bottom + 12); }
    el.dataset.side = side; el.style.left = `${x}px`; el.style.top = `${y}px`;
    el.style.setProperty('--ax', `${Math.max(16, Math.min(w - 16, r.left + r.width / 2 - x))}px`);
  }
  hide() { this.el.classList.add('hidden'); }
  close() { if (this.cur) this.done.add(this.cur.id); this.cur = null; this.hide(); if (this.done.size === this.steps.length) this.stop(); }
  stop() { this.off = true; this.hide(); markDone(); }
}
