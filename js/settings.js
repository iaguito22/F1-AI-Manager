// Ajustes del jugador: se guardan en el navegador y se cambian en el mismo panel desde la portada y desde la pausa.
// No depende del DOM al importarse (el muro corre también en node). Aquí no hay nada que afecte a la simulación.
const KEY = 'ngp-ui-v1';
export const DEFAULTS = {
  // gráficos (js/display.js)
  res: '1', cap: 0, fps: 'no', aa: 'auto', shadows: 'auto', ao: true, mb: true, ssr: true, rays: true, lens: true, bloom: 1, vig: true, bright: 1, contrast: 1, sat: 1,
  // sonido
  sound: true, vol: 1, volCar: 1, volAmb: 1, volRadio: 1, volMus: 1, voice: true, voiceRate: 1, bgMute: true,
  // interfaz
  scale: '1', alpha: 1, tower: true, towerMode: 'interval', map: true, mapTurns: true, mapSize: 'large', mapBg: 'none', titles: true, unit: 'kmh', keys: true,
  nOver: true, nPits: true, nFast: true, nErr: true, noteT: 1,
  // carrera
  pauseOn: 'urgent', slow: true, undo: true,
  // cámaras
  camStart: 'auto', replays: true, shake: 1, wide: 0, hold: 1, rot: 1, zoom: 1,
  // accesibilidad y teclas (binds: tecla de serie -> la elegida)
  high: false, cvd: false, calm: false, noFlash: false, binds: {},
};
const LIM = { shake: [0, 2], wide: [0, 20], hold: [.75, 2], vol: [0, 1], volCar: [0, 1.5], volAmb: [0, 1.5], volRadio: [0, 1.5], volMus: [0, 1.5], alpha: [.5, 1], bright: [.6, 1.5], contrast: [.8, 1.2], sat: [0, 1.5], bloom: [0, 1.5], rot: [.3, 2], zoom: [.3, 2] };
let P = { ...DEFAULTS };
// lo guardado por una versión anterior o estropeado no entra
try {
  for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}'))) {
    if (!(k in DEFAULTS) || typeof v !== typeof DEFAULTS[k] || v === null) continue;
    P[k] = LIM[k] ? Math.min(LIM[k][1], Math.max(LIM[k][0], v)) : v;
  }
} catch { /* sin almacenamiento: valen los de serie */ }
const subs = new Set();
export const prefs = () => P;
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch { /* sin almacenamiento */ } applyPrefs(); };
export function setPref(k, v) { P = { ...P, [k]: v }; keep(); for (const f of subs) f(k, v); }
export function resetPrefs(ks) { const ch = ks.filter((k) => P[k] !== DEFAULTS[k]); P = { ...P }; for (const k of ch) P[k] = DEFAULTS[k]; keep(); for (const k of ch) for (const f of subs) f(k, P[k]); }
export const onPref = (f) => { subs.add(f); return () => subs.delete(f); };
export function applyPrefs() {
  if (typeof document === 'undefined') return;
  window.f1CameraPrefs = { shake: P.shake, wide: P.wide, hold: P.hold };   // lo lee la realización (js/show)
  const S = document.documentElement.style, C = document.body.classList;
  S.setProperty('--mapScale', P.mapSize === 'small' ? '1' : P.mapSize === 'large' ? '1.55' : '1.25');
  S.setProperty('--mapBg', P.high || P.mapBg === 'panel' ? 'var(--panel)' : P.mapBg === 'none' ? 'transparent' : 'rgba(10,14,20,.46)');
  S.setProperty('--ui', P.scale); S.setProperty('--panel', `rgba(18, 19, 20, ${P.high ? 1 : +(.93 * P.alpha).toFixed(3)})`);
  for (const [c, on] of [['noKeys', !P.keys], ['noTower', !P.tower], ['noMap', !P.map], ['noTitles', !P.titles], ['high', P.high], ['cvd', P.cvd], ['calm', P.calm]]) C.toggle(c, on);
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
