// Ajustes del jugador: se guardan en el navegador y se cambian en el mismo panel desde la portada y desde la pausa.
// No depende del DOM al importarse (el muro corre también en node). Aquí no hay nada que afecte a la simulación.
const KEY = 'ngp-ui-v1';
export const DEFAULTS = {
  scale: '1', keys: true, sound: true, voice: true, replays: true, undo: true,
  pauseOn: 'no', slow: true,
  nOver: true, nPits: true, nFast: true, nErr: true,
};
let P = { ...DEFAULTS };
try { P = { ...P, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* sin almacenamiento: valen los de serie */ }
const subs = new Set();
export const prefs = () => P;
export function setPref(k, v) {
  P = { ...P, [k]: v };
  try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* sin almacenamiento */ }
  applyPrefs(); for (const f of subs) f(k, v);
}
export const onPref = (f) => { subs.add(f); return () => subs.delete(f); };
export function applyPrefs() {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--ui', P.scale);
  document.body.classList.toggle('noKeys', !P.keys);
}

// copiar texto también por http en la red de casa, donde el navegador no da acceso al portapapeles moderno
export async function copyText(t) {
  try { if (navigator.clipboard) { await navigator.clipboard.writeText(t); return true; } } catch { /* se prueba a la antigua */ }
  const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;left:0;top:0;opacity:0'; document.body.append(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* no hay manera: se deja el texto a la vista */ }
  a.remove(); return ok;
}

// color del equipo para rellenar botones y marcas, con la tinta que se lee encima
const lum = (h) => { const n = parseInt(h.slice(1), 16), f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
export function teamColor(t) { return lum(t.c1) > 0.1 ? t.c1 : lum(t.c2) > 0.1 ? t.c2 : '#e9e9e4'; }
export function paintTeam(t, el = document.body) {
  const c = t ? teamColor(t) : '#f3f3ef';
  el.style.setProperty('--acc', c); el.style.setProperty('--on-acc', lum(c) > 0.2 ? '#111213' : '#ffffff');
}

const yn = [[true, 'Sí'], [false, 'No']];
const ROWS = [
  ['Pantalla', [
    ['quality', 'Calidad gráfica', '', [['high', 'Alta'], ['low', 'Baja']]],
    ['scale', 'Tamaño de la interfaz', '', [['0.88', 'Pequeña'], ['1', 'Normal'], ['1.12', 'Grande'], ['1.25', 'Enorme']]],
    ['keys', 'Mostrar las teclas en los botones', '', yn],
  ]],
  ['Carrera', [
    ['pauseOn', 'Pausar cuando haya que decidir', '', [['no', 'Nunca'], ['urgent', 'Si es urgente'], ['all', 'Siempre']]],
    ['slow', 'Bajar a 1× cuando haya que decidir', 'Con el ritmo automático', yn],
    ['undo', 'Ofrecer deshacer tras cada orden', '', yn],
    ['replays', 'Repeticiones automáticas', '', yn],
  ]],
  ['Avisos de los rivales', [
    ['nOver', 'Adelantamientos', '', yn], ['nPits', 'Paradas en boxes', '', yn], ['nFast', 'Vueltas rápidas', '', yn], ['nErr', 'Errores y toques', '', yn],
  ]],
  ['Sonido', [['sound', 'Sonido', '', yn], ['voice', 'Voz en la radio', '', yn]]],
];
// host: { quality, setQuality(v), note } — la calidad la guarda la portada porque decide cómo se construye el circuito
export function settingsHTML(host) {
  const val = (k) => (k === 'quality' ? host.quality : P[k]);
  return `<div class="prefs">${ROWS.map(([t, rows]) => `<section><h3>${t}</h3>${rows.map(([k, l, s, o]) =>
    `<div class="pref"><span>${l}${k === 'quality' && host.note ? `<small>${host.note}</small>` : s ? `<small>${s}</small>` : ''}</span><div class="seg" data-pref="${k}" role="group" aria-label="${l}">${o.map(([v, n], i) =>
      `<button data-o="${i}" class="${v === val(k) ? 'on' : ''}" aria-pressed="${v === val(k)}">${n}</button>`).join('')}</div></div>`).join('')}</section>`).join('')}</div>`;
}
export function bindSettings(el, host) {
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pref] button'); if (!b) return; e.stopPropagation();
    const k = b.parentElement.dataset.pref, v = ROWS.flatMap(([, r]) => r).find((r) => r[0] === k)[3][+b.dataset.o][0];
    if (k === 'quality') { host.quality = v; host.setQuality(v); } else setPref(k, v);
    for (const x of b.parentElement.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }
  });
}
