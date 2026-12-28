// Las teclas del juego en un solo sitio: de aquí salen la hoja de ayuda (tecla ?), lo que se escribe en los botones y los cambios del
// jugador. El resto del código escucha siempre la tecla de serie: aquí se traduce la que haya elegido.
import { prefs, setPref, onPref } from '../settings.js';
const TEAM = 'Tu equipo', GAME = 'Partida', VIEW = 'Cámara y pantalla';
export const ACTIONS = [
  ['q', 'Ritmo: cuidar', TEAM], ['w', 'Ritmo: normal', TEAM], ['e', 'Ritmo: atacar', TEAM], ['t', 'Batería: recargar', TEAM], ['y', 'Batería: normal', TEAM], ['u', 'Batería: ataque', TEAM],
  ['v', 'Cambiar la pelea', TEAM], ['b', 'Box', TEAM], ['z', 'Decisión: primera respuesta', TEAM], ['x', 'Decisión: segunda respuesta', TEAM], ['c', 'Decisión: tercera respuesta', TEAM], ['g', 'Garaje', TEAM],
  [' ', 'Pausa', GAME], ['n', 'Avanzar', GAME], ['r', 'Repetición', GAME], ['l', 'Aprendizaje', GAME], ['m', 'Sonido', GAME],
  ['a', 'Realización automática', VIEW], ['p', 'Automática en el piloto elegido', VIEW], ['f', 'Modo foto', VIEW], ['i', 'Datos de la clasificación', VIEW], ['h', 'Ocultar la interfaz', VIEW], ['k', 'Contador de FPS', VIEW],
];
// Dentro de una ventana solo se atienden los atajos de cierre y ayuda.
export function gameKey(e) {
  if (e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return null;
  const k = e.key.toLowerCase();
  if (k !== 'escape' && k !== '?' && document.querySelector('.modal')) return null;
  return k;
}

const IDS = new Set(ACTIONS.map((a) => a[0]));
export const keyOf = (id) => prefs().binds[id] ?? id;
export const keyName = (id) => { const k = keyOf(id); return k === ' ' ? 'Espacio' : k.toUpperCase(); };
export const kbd = (id) => `<kbd data-key="${id}">${keyName(id)}</kbd>`;
// false si la tecla no vale (números, signos y las que ya tienen un uso fijo)
export function bindKey(id, key) {
  const k = key.toLowerCase(); if (k !== ' ' && !/^[a-zñç,.;'¡º<]$/.test(k)) return false;
  const B = {}; for (const a of IDS) B[a] = keyOf(a);
  const other = [...IDS].find((a) => B[a] === k); if (other) B[other] = B[id]; B[id] = k;
  for (const a of IDS) if (B[a] === a) delete B[a];
  setPref('binds', B); return true;
}
export const resetKeys = () => setPref('binds', {});

if (typeof window !== 'undefined') {
  const mine = new WeakSet();
  // en el modo foto las teclas son otras y no se traducen
  window.addEventListener('keydown', (e) => {
    const B = prefs().binds; if (mine.has(e) || !Object.keys(B).length || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || document.body.classList.contains('photo') || document.querySelector('.modal, .keyBtn.wait')) return;
    const k = e.key.toLowerCase(), id = [...IDS].find((a) => keyOf(a) === k); if (id === k || (!id && !IDS.has(k))) return;
    e.stopImmediatePropagation(); e.preventDefault(); if (!id) return;
    const n = new KeyboardEvent('keydown', { key: id, bubbles: true, cancelable: true, repeat: e.repeat, shiftKey: e.shiftKey }); mine.add(n); e.target.dispatchEvent(n);
  }, true);
  onPref((k) => { if (k === 'binds') for (const el of document.querySelectorAll('kbd[data-key]')) el.textContent = keyName(el.dataset.key); });
}

const KEYS = [
  [TEAM, [
    ['Tab', 'Cambiar entre tus dos pilotos'], ['*q *w *e', 'Ritmo: cuidar, normal, atacar'], ['*t *y *u', 'Batería: recargar, normal, ataque'],
    ['*v', 'Pelea: prudente, normal, agresivo'], ['*b', 'Box esta vuelta, o cancelarlo'], ['*z *x *c', 'Responder a la primera decisión'],
    ['Ctrl+Z', 'Deshacer la última orden'], ['*g', 'Garaje: estrategia y reglaje'],
  ], 'mgr'],
  ['Tiempo', [['*space', 'Pausa'], ['*n', 'Avanzar hasta que pase algo'], ['+ −', 'Más o menos velocidad'], ['*r', 'Repetir los últimos 12 segundos']]],
  ['Cámara', [['1 a 9', 'Elegir plano'], ['*a', 'Realización automática'], ['*p', 'Automática en el piloto elegido'], ['← →', 'Piloto anterior o siguiente'], ['*f', 'Modo foto']]],
  ['Pantalla', [['*i', 'Cambiar los datos de la clasificación'], ['*l', 'Aprendizaje de los pilotos'], ['*k', 'Contador de FPS'], ['*m', 'Sonido'], ['*h', 'Ocultar o mostrar la interfaz'], ['?', 'Esta ayuda'], ['Esc', 'Cerrar o abrir el menú']]],
];
const cap = (x) => (x === 'a' ? 'a' : x[0] === '*' ? kbd(x === '*space' ? ' ' : x.slice(1)) : `<kbd>${x}</kbd>`);
export const keysHTML = (mgr) => `<div class="keySheet">${KEYS.filter(([, , only]) => !only || mgr).map(([t, L]) =>
  `<section><h3>${t}</h3><dl>${L.map(([k, d]) => `<dt>${k.split(' ').map(cap).join(' ')}</dt><dd>${d}</dd>`).join('')}</dl></section>`).join('')}</div>`;
