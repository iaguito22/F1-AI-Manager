import { fpsDelta } from './impact.js';
import { circuitCard } from '../circuitCard.js';
// Ventana de Ajustes: la misma en la portada y en la partida. Aquí están las opciones y cómo se dibujan; los valores, en settings.js.
import { prefs, setPref, resetPrefs, DEFAULTS } from '../settings.js';
import { Muestra, hasClip } from './muestra.js';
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
      seg('aa', 'Suavizado de bordes', [['auto', 'Según calidad'], ['off', 'No'], ['taa', 'Rápido'], ['fxaa', 'Suave'], ['2', '2×'], ['4', '4×']], 'Rápido: algo más de FPS, imagen más blanda'),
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
// Muestra de escritorio con las mismas esquinas, escala y fondos que el HUD.
// n: pasos de medio segundo; los tiempos, el avance y la velocidad van cambiando como en carrera.
function sampleRace(p, manager, n = 0) {
  const track = circuitCard('mount');
  const map = track.svg.replace('</svg>', (p.mapTurns ? track.turns.map(([x,y],i) =>
    `<text x="${x}" y="${+y+3}" text-anchor="middle" fill="white" stroke="#15171a" stroke-width="2" paint-order="stroke" font-size="10">${i+1}</text>`).join('') : '') + '</svg>');
  const kmh = Math.round(262 + 38 * Math.sin(n * .55)), gear = kmh > 285 ? 8 : kmh > 255 ? 7 : 6, bar = '━'.repeat(Math.round((kmh - 200) / 10)), ers = 74 - n % 30, delta = (-.142 - .031 * Math.sin(n * .4)).toFixed(3).replace('-', '−'), gapP = (.421 + .06 * Math.sin(n * .3)).toFixed(3);
  const names = ['VER','HAM','LEC','ANT','NOR','RUS','PIA','ALO','SAI','HUL','STR','ALB','GAS','LAW','TSU','OCO','COL','BEA','HAD','BOR','PER','BOT'];
  const times = names.map((name,i) => {
    const mv = (((n + i * 5) * 37) % 11 - 5) / 100, gap = p.towerMode === 'last' ? '1:2' + (3+i%3) + '.405' : !i ? 'Líder' : '+' + ((p.towerMode === 'leader' ? i : 1)*.421 + mv).toFixed(3);
    return `<div><span>${i+1}　${name}</span><span>${gap}</span></div>`;
  }).join('');
  return `<div class="sampleRace" style="--size:${p.scale}">
    ${p.tower ? `<div class="sTower"><b>CARRERA</b>${times}</div>` : ''}
    <div class="sTop">Vuelta 4/12　 ▶　 1×　 2×　 4×　 TV　 Dron ${p.keys ? ' [6]' : ''}　☰</div>
    ${p.map ? `<div class="sMap">${map}</div>` : ''}
    ${p.nOver ? `<div class="sNote ${manager?'sMgr':''}"><b>Adelantamiento</b>　LEC pasa a HAM</div>` : ''}
    ${manager ? '<div class="sDock"><b>1　VER</b>　 Ritmo　 Batería　 Boxes　　 1× 　　<b>4　ANT</b>　 Ritmo　 Batería　 Boxes</div>' :
    `<div class="sCard"><strong>1　VERANO</strong><br>Neumáticos　　 Delta　　 Mejor<br>96 %　　　 ${delta}　 1:23.405</div>
    <div class="sSpeed"><strong>${p.unit === 'mph' ? Math.round(kmh * .621) + ' mph' : kmh + ' km/h'}　 ${gear}</strong><br><b>${bar}</b><br>DRS　　 ERS　 ${ers} %</div>`}
    ${p.titles ? `<div class="sStory ${manager?'sMgr':''}">Lucha por P1　 VER　 +${gapP}　 HAM</div>` : ''}
  </div>`;
}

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

const LEVEL = {
  low: 'sin sombras de contacto, desenfoque ni reflejos, y con menos detalle', medium: 'con sombras de contacto y reflejos en mojado',
  high: 'con desenfoque, rayos de sol y bruma, y más detalle', ultra: 'sombras más finas y lejanas, más hierba y partículas; pide más gráfica',
};
let tab = 'gfx';   // se vuelve a abrir donde estaba

// host: { quality, setQuality(v), note, lacks(k) }. La calidad la guarda la portada porque decide cómo se construye el circuito.
export function openPrefs(el, host) {
  let stillMode = null, wait = null, sure = null, manager = document.body.classList.contains('mgr'), touched = 'quality', last = 'quality', step = 0;
  const film = new Muestra(), quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const val = (k) => (k === 'quality' ? host.quality : prefs()[k]);
  const row = (r) => {
    const v = val(r.k), off = r.need && host.lacks?.(r.need), s = off ? 'No está en la calidad con la que se ha cargado el circuito' : r.k === 'quality' && host.note ? host.note : typeof r.s === 'function' ? r.s() : r.s;
    return `<div class="pref ${off ? 'off' : ''}"><span>${r.l}${s ? `<small>${s}</small>` : ''}</span>${r.o
      ? `<div class="seg" data-pref="${r.k}" role="group" aria-label="${r.l}">${r.o.map(([x, n], i) => `<button data-o="${i}" ${off ? 'disabled' : ''} class="${x === v ? 'on' : ''}" aria-pressed="${x === v}">${n}${fpsDelta(r.k, x)}</button>`).join('')}</div>`
      : `<label class="rng">${fpsDelta(r.k, v)}<input type="range" data-pref="${r.k}" min="${r.min}" max="${r.max}" step="${r.step}" value="${v}" aria-label="${r.l}"><output>${r.f(v)}</output></label>`}</div>`;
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
    const img = film.canvas, key = tab === 'gfx' || (tab === 'acc' && touched === 'mb') ? touched : 'quality', r = rowOf(key), v = val(key), still = tab === 'gfx' ? (stillMode ?? (p.calm || quiet.matches)) : p.calm || quiet.matches;
    const toggle = box.querySelector('[data-still]');
    if (toggle) {
      toggle.textContent = still ? 'Ver vídeo' : 'Foto sin pérdida';
      toggle.setAttribute('aria-pressed', String(still));
    }
    film.set({ res: +p.res, cap: +p.cap, bloom: p.bloom, still }); film.show(key, v); film.resume();
    img.classList.toggle('moving', (cam || tab === 'acc') && !p.calm && p.shake > 0);
    img.style.filter = `brightness(${p.bright}) contrast(${p.contrast}) saturate(${p.sat})`;
    img.style.scale = cam ? 1.4 - p.wide * .017 : 1;
    img.style.setProperty('--jolt', (cam || tab === 'acc') && !p.calm ? p.shake * 1.8 + 'px' : '0px');
    box.querySelector('.sampleShade').hidden = !p.vig;
    box.querySelector('.sampleHud').innerHTML = hud ? sampleRace(p, manager, step) : '';
    const bar = box.querySelector('.bigSeg'), big = box.classList.contains('big'); bar.innerHTML = big && tab === 'gfx' ? row(rowOf(last)) : '';
    box.querySelector('small').textContent = cam ? 'Amplitud y vibración' : hud && key !== 'mb' ? 'Interfaz' : key === 'quality' ? `${r.o.find(([x]) => x === v)[1]}: ${LEVEL[v]}` : `${r.l}: ${r.o ? r.o.find(([x]) => x === v)[1] : r.f(v)}`;
  };
  const draw = () => {
    const [, name, groups] = CATS.find((c) => c[0] === tab);
    el.innerHTML = `<nav class="prefTabs" aria-label="Categorías">${CATS.map(([id, n]) => `<button data-tab="${id}" class="${id === tab ? 'on' : ''}" aria-current="${id === tab}">${symbol(id)}${n}</button>`).join('')}</nav>${['gfx','cam','hud','acc'].includes(tab) ? `<div class="prefSample"><div><i class="sampleShade"></i><div class="sampleHud"></div>${tab === 'gfx' ? '<button class="sampleBig sampleStill" data-still>Foto sin pérdida</button>' : ''}<button class="sampleBig" data-big aria-pressed="false">Ampliar</button></div><small></small>${tab === 'gfx' ? `<div class="fpsGuide"><b>FPS estimados frente a la opción de serie (Base)</b><span>AMD Radeon integrada · 1080p · calidad alta · sin límite. Reflejos y gotas con lluvia. ≈0 % indica un cambio menor del 5 %. Los porcentajes no se suman.</span></div>` : ''}<div class="bigSeg"></div>${['hud','acc'].includes(tab) ? `<div class="seg sampleModes">${['Espectador','Mánager'].map((name,i)=>`<button data-sample="${i}" class="${i === +manager ? 'on' : ''}">${name}</button>`).join('')}</div>` : ''}</div>` : ''}
      <div class="prefMain"><div class="prefs">${tab === 'keys' ? keyRows() : groups.map(([t, rows]) => `<section><h3>${t}</h3>${rows.map(row).join('')}</section>`).join('')}</div>
      <footer class="prefFoot"><button class="btn ghost" data-reset="${tab}">${sure === tab ? 'Pulsa otra vez para confirmar' : `Restaurar ${name.toLowerCase()}`}</button><button class="btn ghost" data-reset="all">${sure === 'all' ? 'Pulsa otra vez para confirmar' : 'Restaurar todo'}</button></footer></div>`;
    el.querySelector('.prefSample > div')?.prepend(film.canvas); preview();
  };
  const put = (k, v) => { last = k; touched = hasClip(k) ? k : 'quality'; if (k === 'quality') { host.quality = v; host.setQuality(v); } else setPref(k, v); preview(); };
  const reset = (id) => {
    if (id === 'all' || id === 'keys') resetKeys();
    const ks = [...new Set((id === 'all' ? all : CATS.find((c) => c[0] === id)[2].flatMap(([, r]) => r)).map((r) => r.k))];
    if (ks.includes('quality')) put('quality', 'high');
    resetPrefs(ks.filter((k) => k in DEFAULTS));
  };
  el.classList.add('prefBox'); draw();
  const beat = setInterval(() => {
    if (!el.isConnected || !el.classList.contains('prefBox')) return clearInterval(beat);
    const box = el.querySelector('.sampleHud'); if (box?.firstChild && !prefs().calm && !quiet.matches) { step++; box.innerHTML = sampleRace(prefs(), manager, step); }
  }, 500);
  // la imagen a toda la ventana, con los botones de la opción que se está tocando debajo
  const grow = (on) => {
    const box = el.querySelector('.prefSample'), b = box?.querySelector('.sampleBig'); if (!box) return; box.classList.toggle('big', on); b.textContent = on ? 'Reducir' : 'Ampliar'; b.setAttribute('aria-pressed', on); preview();
  };
  el.addEventListener('click', (e) => {
    if (e.target.closest('.prefSample > div:first-child') && !e.target.closest('button')) { grow(!el.querySelector('.prefSample').classList.contains('big')); return; }
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); const d = b.dataset;
    if (!('reset' in d)) sure = null;
    if ('still' in d) { stillMode = !film.still; preview(); return; }
    if ('big' in d) { grow(!b.closest('.prefSample').classList.contains('big')); return; }
    if (d.sample != null) {
      manager = d.sample === '1';
      for (const x of b.parentElement.children) x.classList.toggle('on', x === b);
      preview(); return;
    }
    if (d.tab) { tab = d.tab; if (tab === 'gfx') last = touched = 'quality'; wait = null; draw(); el.querySelector('.prefTabs .on').focus(); }
    else if (d.bind) { wait = wait === d.bind ? null : d.bind; draw(); }
    else if (d.reset) { if (sure === d.reset) { sure = null; reset(d.reset); } else sure = d.reset; wait = null; draw(); }
    else if (d.o) {
      const k = b.parentElement.dataset.pref; put(k, rowOf(k).o[+d.o][0]);
      for (const x of el.querySelectorAll(`.seg[data-pref="${k}"] button`)) { const on = x.dataset.o === d.o; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }
      if (!b.isConnected) el.querySelector(`.bigSeg [data-o="${d.o}"]`)?.focus();
    }
  });
  el.addEventListener('input', (e) => { const k = e.target.dataset?.pref; if (!k) return; const v = +e.target.value; put(k, v); e.target.nextElementSibling.textContent = rowOf(k).f(v); });
  // la tecla nueva se recoge antes que nadie para que no dispare nada más
  const onKey = (e) => {
    if (!el.isConnected) { window.removeEventListener('keydown', onKey, true); return; }
    if (e.key === 'Escape' && !wait && el.querySelector('.prefSample.big')) { e.preventDefault(); e.stopImmediatePropagation(); grow(false); return; }
    if (!wait) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key === 'Escape' || bindKey(wait, e.key)) { wait = null; draw(); }
  };
  window.addEventListener('keydown', onKey, true);
}
