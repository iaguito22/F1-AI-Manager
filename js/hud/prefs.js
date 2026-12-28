// Ventana de Ajustes: la misma en la portada y en la partida. Aquí están las opciones y cómo se dibujan; los valores, en settings.js.
import { prefs, setPref, resetPrefs, DEFAULTS } from '../settings.js';
import { ACTIONS, keyOf, keyName, bindKey, resetKeys } from './keys.js';

const yn = [[true, 'Sí'], [false, 'No']], pc = (v) => `${Math.round(v * 100)} %`, nf = (v, n) => v.toFixed(n).replace('.', ',');
const seg = (k, l, o, s = '', need) => ({ k, l, o, s, need }), yes = (k, l, s, need) => seg(k, l, yn, s, need), range = (k, l, min, max, step, f = pc, s = '') => ({ k, l, min, max, step, f, s });
export const CATS = [
  ['gfx', 'Gráficos', [
    ['Rendimiento', [
      seg('quality', 'Calidad gráfica', [['low', 'Baja'], ['medium', 'Media'], ['high', 'Alta'], ['ultra', 'Ultra']], 'Detalle del circuito, los coches y la luz'),
      seg('res', 'Resolución del 3D', [['0.5', '50 %'], ['0.65', '65 %'], ['0.8', '80 %'], ['1', '100 %'], ['1.25', '125 %']], 'Bájala si va a tirones'),
      seg('cap', 'Límite de imágenes por segundo', [[0, 'Sin límite'], [30, '30'], [60, '60'], [90, '90'], [120, '120']]),
      seg('fps', 'Contador de FPS', [['no', 'No'], ['fps', 'FPS'], ['full', 'FPS y tiempos']], () => `Tecla ${keyName('k')} durante la partida`),
    ]],
    ['Efectos', [
      seg('aa', 'Suavizado de bordes', [['auto', 'Según calidad'], ['off', 'No'], ['fxaa', 'Suave'], ['2', '2×'], ['4', '4×']]),
      seg('shadows', 'Sombras', [['auto', 'Según calidad'], ['1024', 'Baja'], ['2048', 'Alta'], ['3072', 'Muy alta']]),
      yes('ao', 'Sombras de contacto', '', 'ao'), yes('mb', 'Desenfoque de movimiento', '', 'mb'), yes('ssr', 'Reflejos en el asfalto mojado', '', 'ssr'), yes('rays', 'Rayos de sol y bruma', '', 'rays'),
      yes('lens', 'Gotas en la cámara con lluvia'), range('bloom', 'Resplandor de las luces', 0, 1.5, .1), yes('vig', 'Esquinas oscurecidas'),
    ]],
    ['Imagen', [range('bright', 'Brillo', .6, 1.5, .05), range('contrast', 'Contraste', .8, 1.2, .02), range('sat', 'Color', 0, 1.5, .05)]],
  ]],
  ['audio', 'Sonido', [
    ['Volumen', [yes('sound', 'Sonido'), range('vol', 'General', 0, 1, .05), range('volCar', 'Coches', 0, 1.5, .05), range('volAmb', 'Público, viento y lluvia', 0, 1.5, .05), range('volRadio', 'Radio', 0, 1.5, .05), range('volMus', 'Música', 0, 1.5, .05)]],
    ['Radio y fondo', [yes('voice', 'Voz en la radio', 'Usa las voces instaladas en el sistema'), seg('voiceRate', 'Velocidad de la voz', [[.85, 'Lenta'], [1, 'Normal'], [1.2, 'Rápida']]), yes('bgMute', 'Silenciar al cambiar de ventana')]],
  ]],
  ['hud', 'Interfaz', [
    ['Tamaño', [seg('scale', 'Tamaño de la interfaz', [['0.88', 'Pequeña'], ['1', 'Normal'], ['1.12', 'Grande'], ['1.25', 'Enorme']]), range('alpha', 'Fondo de los paneles', .5, 1, .05)]],
    ['En pantalla', [
      yes('tower', 'Clasificación'), seg('towerMode', 'Datos de la clasificación', [['interval', 'Intervalo'], ['leader', 'Al líder'], ['last', 'Última vuelta']]), yes('map', 'Mapa'), yes('mapTurns', 'Números de curva en el minimapa'),
      seg('mapSize', 'Tamaño del minimapa', [['small', 'Pequeño'], ['normal', 'Medio'], ['large', 'Grande']]),
      seg('mapBg', 'Fondo del minimapa', [['none', 'Sin fondo'], ['soft', 'Suave'], ['panel', 'Panel']]),
      yes('titles', 'Rótulos de la realización'), seg('unit', 'Velocidad', [['kmh', 'km/h'], ['mph', 'mph']]), yes('keys', 'Teclas en los botones'),
    ]],
    ['Avisos de los rivales', [yes('nOver', 'Adelantamientos'), yes('nPits', 'Paradas en boxes'), yes('nFast', 'Vueltas rápidas'), yes('nErr', 'Errores y toques'), seg('noteT', 'Duración de los avisos', [[.6, 'Corta'], [1, 'Normal'], [1.8, 'Larga']])]],
  ]],
  ['race', 'Carrera', [
    ['Decisiones', [
      seg('pauseOn', 'Pausar cuando haya que decidir', [['no', 'Nunca'], ['urgent', 'Si es urgente'], ['all', 'Siempre']]), yes('slow', 'Bajar a 1× cuando haya que decidir', 'Con el ritmo automático'), yes('undo', 'Ofrecer deshacer tras cada orden'),
    ]],
  ]],
  ['cam', 'Cámaras', [
    ['Realización', [
      seg('camStart', 'Cámara al empezar', [['auto', 'Automática'], ['mine', 'En mi piloto'], ['chase', 'Exterior'], ['tcam', 'T-Cam']]),
      range('hold', 'Duración de los planos', .75, 2, .05, (v) => `${nf(v, 2)}×`), yes('replays', 'Repeticiones automáticas'),
    ]],
    ['Imagen', [range('shake', 'Vibración', 0, 2, .1, (v) => (v ? pc(v) : 'Sin vibración')), range('wide', 'Amplitud de las cámaras exteriores', 0, 20, 1, (v) => (v ? `+${v}°` : 'De serie'))]],
    ['Cámara libre', [range('rot', 'Velocidad al girar', .3, 2, .1), range('zoom', 'Velocidad del zoom', .3, 2, .1)]],
  ]],
  ['acc', 'Accesibilidad', [
    ['Lectura', [
      seg('scale', 'Tamaño de la interfaz', [['0.88', 'Pequeña'], ['1', 'Normal'], ['1.12', 'Grande'], ['1.25', 'Enorme']]), yes('high', 'Más contraste', 'Paneles opacos y textos secundarios más claros'),
      yes('cvd', 'Colores para daltonismo', 'Azul y naranja en lugar de verde y rojo'),
    ]],
    ['Movimiento y luz', [yes('calm', 'Reducir las animaciones de la interfaz'), yes('noFlash', 'Quitar los relámpagos'), range('shake', 'Vibración de las cámaras', 0, 2, .1, (v) => (v ? pc(v) : 'Sin vibración')), yes('mb', 'Desenfoque de movimiento', '', 'mb')]],
  ]],
  ['keys', 'Controles', []],
];
const all = CATS.flatMap(([, , g]) => g.flatMap(([, r]) => r)), rowOf = (k) => all.find((r) => r.k === k);
const symbols = {
  gfx: 'M2 4H22V17H2Z M12 17V21 M7 21H17',
  audio: 'M3 9H7L12 4V20L7 15H3Z M16 8Q20 12 16 16 M19 5Q26 12 19 19',
  hud: 'M2 3H22V21H2Z M2 9H22 M9 9V21',
  race: 'M5 22V3 M5 4Q9 1 13 4T21 4V14Q17 17 13 14T5 14',
  cam: 'M2 6H15V18H2Z M15 10L22 6V18L15 14',
  acc: 'M10 4A2 2 0 1 0 14 4A2 2 0 1 0 10 4 M3 8L12 10L21 8 M12 10V14L7 22 M12 14L17 22',
  keys: 'M1 5H23V19H1Z M5 9H6 M9 9H10 M13 9H14 M17 9H18 M6 13H7 M11 13H12 M16 13H17 M8 16H16',
};
const symbol = id => `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${symbols[id]}"/></svg>`;

let tab = 'gfx';   // se vuelve a abrir donde estaba

// host: { quality, setQuality(v), note, lacks(k) }. La calidad la guarda la portada porque decide cómo se construye el circuito.
export function openPrefs(el, host) {
  let wait = null, sure = null;
  const val = (k) => (k === 'quality' ? host.quality : prefs()[k]);
  const row = (r) => {
    const v = val(r.k), off = r.need && host.lacks?.(r.need), s = off ? 'No está en la calidad con la que se ha cargado el circuito' : r.k === 'quality' && host.note ? host.note : typeof r.s === 'function' ? r.s() : r.s;
    return `<div class="pref ${off ? 'off' : ''}"><span>${r.l}${s ? `<small>${s}</small>` : ''}</span>${r.o
      ? `<div class="seg" data-pref="${r.k}" role="group" aria-label="${r.l}">${r.o.map(([x, n], i) => `<button data-o="${i}" ${off ? 'disabled' : ''} class="${x === v ? 'on' : ''}" aria-pressed="${x === v}">${n}</button>`).join('')}</div>`
      : `<label class="rng"><input type="range" data-pref="${r.k}" min="${r.min}" max="${r.max}" step="${r.step}" value="${v}" aria-label="${r.l}"><output>${r.f(v)}</output></label>`}</div>`;
  };
  const keyRows = () => {
    const groups = [...new Set(ACTIONS.map((a) => a[2]))];
    return `${groups.map((g) => `<section><h3>${g}</h3>${ACTIONS.filter((a) => a[2] === g).map(([k, l]) => `<div class="pref"><span>${l}</span><button class="keyBtn ${wait === k ? 'wait' : ''}" data-bind="${k}">${wait === k ? 'Pulsa una tecla' : keyName(k)}</button></div>`).join('')}</section>`).join('')}
      <section><h3>Fijas</h3><p class="hint">Tab cambia de piloto, Ctrl+Z deshace, 1 a 9 eligen cámara, + y − la velocidad, las flechas el piloto enfocado, ? abre la ayuda y Esc el menú.</p><p class="hint">Si eliges una tecla que ya se usa, las dos acciones se la cambian. Esc cancela.</p></section>`;
  };
  const preview = () => {
    const box = el.querySelector('.prefSample');
    if (!box) return;
    const p = prefs(), hud = tab === 'hud' || tab === 'acc', cam = tab === 'cam';
    const img = box.querySelector('img');
    img.classList.toggle('moving', (cam || tab === 'acc') && !p.calm && p.shake > 0);
    img.style.filter = `brightness(${p.bright}) contrast(${p.contrast}) saturate(${p.sat}) blur(${Math.max(0, 1 - Number(p.res)) * 2}px)`;
    img.style.scale = cam ? 1.4 - p.wide * .017 : 1;
    img.style.setProperty('--jolt', (cam || tab === 'acc') && !p.calm ? p.shake * 1.8 + 'px' : '0px');
    box.querySelector('.sampleShade').hidden = !p.vig;
    box.querySelector('.sampleHud').innerHTML = hud ? `
      <div style="font-size:${12 * p.scale}px;background:rgba(9,14,22,${p.high ? 1 : p.alpha})">
      ${p.tower ? 'P1 &nbsp; ' + ({interval:'+0.421',leader:'+1.862',last:'1:23.405'}[p.towerMode]) + '<br>' : ''}
      <b style="color:${p.cvd ? '#75beff' : '#67efa7'}">${p.unit === 'mph' ? '162 mph' : '260 km/h'}</b></div>
      ${p.map ? `<svg viewBox="0 0 64 54" width="${({small:35,normal:46,large:59})[p.mapSize]}" style="background:rgba(7,12,20,${({none:0,soft:.4,panel:.9})[p.mapBg]})"><path d="M7 39L22 10Q25 6 30 10L55 24Q60 28 54 32L38 32L25 44Q5 51 7 39Z" fill="none" stroke="white" stroke-width="3"/><circle cx="38" cy="32" r="4" fill="#ffb132"/>${p.mapTurns ? '<text x="21" y="24" fill="white" font-size="12">2</text>' : ''}</svg>` : ''}` : '';
    box.querySelector('small').textContent = 'Ejemplo · ' + (cam ? 'Amplitud y vibración' : hud ? 'Interfaz' : 'Color, luz y resolución');
  };
  const draw = () => {
    const [, name, groups] = CATS.find((c) => c[0] === tab);
    el.innerHTML = `<nav class="prefTabs" aria-label="Categorías">${CATS.map(([id, n]) => `<button data-tab="${id}" class="${id === tab ? 'on' : ''}" aria-current="${id === tab}">${symbol(id)}${n}</button>`).join('')}${['gfx','cam','hud','acc'].includes(tab) ? `<div class="prefSample"><div><img alt="" src="assets/menu/mount.webp"><i class="sampleShade"></i><div class="sampleHud"></div></div><small></small></div>` : ''}</nav>
      <div class="prefMain"><div class="prefs">${tab === 'keys' ? keyRows() : groups.map(([t, rows]) => `<section><h3>${t}</h3>${rows.map(row).join('')}</section>`).join('')}</div>
      <footer class="prefFoot"><button class="btn ghost" data-reset="${tab}">${sure === tab ? 'Pulsa otra vez para confirmar' : `Restaurar ${name.toLowerCase()}`}</button><button class="btn ghost" data-reset="all">${sure === 'all' ? 'Pulsa otra vez para confirmar' : 'Restaurar todo'}</button></footer></div>`;
    if (window.innerWidth <= 720 && el.querySelector('.prefSample')) el.querySelector('.prefMain').prepend(el.querySelector('.prefSample'));
    preview();
  };
  const put = (k, v) => { if (k === 'quality') { host.quality = v; host.setQuality(v); } else setPref(k, v); preview(); };
  const reset = (id) => {
    if (id === 'all' || id === 'keys') resetKeys();
    const ks = [...new Set((id === 'all' ? all : CATS.find((c) => c[0] === id)[2].flatMap(([, r]) => r)).map((r) => r.k))];
    if (ks.includes('quality')) put('quality', 'high');
    resetPrefs(ks.filter((k) => k in DEFAULTS));
  };
  el.classList.add('prefBox'); draw();
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); const d = b.dataset;
    if (!('reset' in d)) sure = null;
    if (d.tab) { tab = d.tab; wait = null; draw(); el.querySelector('.prefTabs .on').focus(); }
    else if (d.bind) { wait = wait === d.bind ? null : d.bind; draw(); }
    else if (d.reset) { if (sure === d.reset) { sure = null; reset(d.reset); } else sure = d.reset; wait = null; draw(); }
    else if (d.o) {
      const k = b.parentElement.dataset.pref; put(k, rowOf(k).o[+d.o][0]);
      for (const x of b.parentElement.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }
    }
  });
  el.addEventListener('input', (e) => { const k = e.target.dataset?.pref; if (!k) return; const v = +e.target.value; put(k, v); e.target.nextElementSibling.textContent = rowOf(k).f(v); });
  // la tecla nueva se recoge antes que nadie para que no dispare nada más
  const onKey = (e) => {
    if (!el.isConnected) { window.removeEventListener('keydown', onKey, true); return; }
    if (!wait) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key === 'Escape' || bindKey(wait, e.key)) { wait = null; draw(); }
  };
  window.addEventListener('keydown', onKey, true);
}
