// Contador de imágenes por segundo: cuenta los fotogramas dibujados de verdad en el último segundo, no los que pide la pantalla.
import { prefs, onPref } from '../settings.js';
export class Fps {
  constructor() {
    this.el = document.createElement('div'); this.el.id = 'fps'; this.T = []; this.at = 0; this.fps = 0;
    this.mode(); onPref((k) => { if (k === 'fps') this.mode(); });
  }
  mode() { this.on = prefs().fps; this.el.classList.toggle('hidden', this.on === 'no'); this.at = 0; }
  // en la barra de arriba; con la interfaz oculta, en una repetición o en el modo foto, suelto en la esquina
  place() {
    const B = document.body.classList, hud = document.getElementById('hud'), free = hud.classList.contains('hidden') || B.contains('photo') || B.contains('replay'), to = free ? document.body : document.getElementById('top');
    if (this.el.parentElement !== to) to.append(this.el); this.el.classList.toggle('free', free);
  }
  frame(now) {
    const T = this.T; T.push(now); while (T.length > 2 && now - T[0] > 1000) T.shift();
    if (this.on === 'no' || now - this.at < 250) return; this.at = now;
    const n = T.length - 1; if (n < 1) return;
    const span = now - T[0]; let worst = 0; for (let i = 1; i <= n; i++) worst = Math.max(worst, T[i] - T[i - 1]);
    this.fps = n * 1000 / span; this.place(); const f = (x) => x.toFixed(1).replace('.', ',');
    this.el.innerHTML = `<b>${Math.round(this.fps)}</b> FPS${this.on === 'full' ? `<span>${f(span / n)} ms</span><span>máx. ${f(worst)}</span>` : ''}`;
  }
}
