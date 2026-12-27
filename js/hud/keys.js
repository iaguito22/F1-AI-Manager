// Las teclas del juego en un solo sitio: de aquí salen la hoja de ayuda (tecla ?) y lo que se escribe en los botones.
export const KEYS = [
  ['Tu equipo', [
    ['Tab', 'Cambiar entre tus dos pilotos'], ['Q W E', 'Ritmo: cuidar, normal, atacar'], ['T Y U', 'Motor: recargar, normal, ataque'],
    ['V', 'Pelea: prudente, normal, agresivo'], ['B', 'Box esta vuelta, o cancelarlo'], ['Z X C', 'Responder a la primera decisión'],
    ['Ctrl+Z', 'Deshacer la última orden'], ['G', 'Garaje: estrategia y reglaje'],
  ], 'mgr'],
  ['Tiempo', [['Espacio', 'Pausa'], ['N', 'Avanzar hasta que pase algo'], ['+ −', 'Más o menos velocidad'], ['R', 'Repetir los últimos 12 segundos']]],
  ['Cámara', [['1 a 9', 'Elegir plano'], ['A', 'Realización automática'], ['P', 'Automática en el piloto elegido'], ['← →', 'Piloto anterior o siguiente'], ['F', 'Modo foto']]],
  ['Pantalla', [['I', 'Cambiar los datos de la clasificación'], ['L', 'Aprendizaje de los pilotos'], ['M', 'Sonido'], ['H', 'Ocultar o mostrar la interfaz'], ['?', 'Esta ayuda'], ['Esc', 'Cerrar o abrir el menú']]],
];
export const keysHTML = (mgr) => `<div class="keySheet">${KEYS.filter(([, , only]) => !only || mgr).map(([t, L]) =>
  `<section><h3>${t}</h3><dl>${L.map(([k, d]) => `<dt>${k.split(' ').map((x) => (x === 'a' ? 'a' : `<kbd>${x}</kbd>`)).join(' ')}</dt><dd>${d}</dd>`).join('')}</dl></section>`).join('')}</div>`;
