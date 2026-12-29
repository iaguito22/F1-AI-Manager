// Temporada: constantes. Nada de aquí depende del navegador (corre en node para simular muchas temporadas).
export const CALENDAR = ['gp', 'coast', 'urban', 'duna', 'forest', 'mount', 'night', 'neon'];
export const CAL6 = ['gp', 'coast', 'urban', 'forest', 'mount', 'night'];   // el de las partidas guardadas antes de Duna Brava y Bahía Neón: siguen con él hasta acabar el año
export const CALENDAR_6 = CAL6;
export const PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const RAIN_P = { gp: 0.25, coast: 0.3, urban: 0.15, duna: 0.2, forest: 0.45, mount: 0.35, night: 0.1, neon: 0.5 };

// cada escalón de equipo: dinero con el que se empieza, ingresos, gastos y lo que la directiva espera
export const TIERS = {
  top: { label: 'Aspirante al título', money: 34, sponsor: 7, running: 5, goal: 2, goalText: 'Acabar entre los 2 primeros de constructores' },
  mid: { label: 'Zona media', money: 26, sponsor: 6, running: 4, goal: 6, goalText: 'Acabar entre los 6 primeros de constructores' },
  small: { label: 'Equipo pequeño', money: 20, sponsor: 5.5, running: 3, goal: 9, goalText: 'Acabar entre los 9 primeros de constructores' },
};
export const TEAM_TIER = { aur: 'top', ros: 'top', ste: 'top', tan: 'top', eme: 'mid', ble: 'mid', oxf: 'mid', nov: 'mid', stl: 'small', kin: 'small', lib: 'small' };

// desarrollo del coche: cada mejora tarda un gran premio en llegar
export const AREAS = {
  motor: { name: 'Motor', key: 'power', step: 3.5, cost: 9, hint: 'Punta de velocidad y salidas de curva', unit: (d) => `+${d.toFixed(1).replace('.', ',')} kW` },
  aero: { name: 'Aerodinámica', key: 'aero', step: 0.008, cost: 9, hint: 'Curvas rápidas', unit: (d) => `+${(d * 100).toFixed(1).replace('.', ',')} % carga` },
  chasis: { name: 'Chasis', key: 'grip', step: 0.006, cost: 8, hint: 'Agarre en las curvas lentas', unit: (d) => `+${(d * 100).toFixed(1).replace('.', ',')} % agarre` },
  fiab: { name: 'Fiabilidad', key: 'rel', step: 0.001, cost: 5, hint: 'Menos abandonos por avería', unit: (d) => `−${(d * 3000).toFixed(0)} % de averías` },
  boxes: { name: 'Equipo de boxes', key: 'crew', step: -0.11, cost: 4, hint: 'Paradas más rápidas', unit: (d) => `${d.toFixed(2).replace('.', ',')} s por parada` },
};
export const MAX_LEVEL = 4;
export const FAIL_P = 0.35;        // una mejora arriesgada que sale mal
export const RISK_GAIN = 1.8;      // y lo que da si sale bien

export const FOCUS = {
  ritmo: { name: 'Vuelta rápida', stat: 'pace', hint: 'Frenadas y vuelta de clasificación' },
  pelea: { name: 'Cuerpo a cuerpo', stat: 'craft', hint: 'Adelantar y defender' },
  gomas: { name: 'Tandas largas', stat: 'tyre', hint: 'Cuidar los neumáticos' },
  cabeza: { name: 'Consistencia', stat: 'cons', hint: 'Menos errores' },
};
export const STAT_NAME = { pace: 'Ritmo', craft: 'Pelea', cons: 'Consistencia', tyre: 'Gomas' };

export const LENGTHS = [CALENDAR.length, CALENDAR.length * 2];   // grandes premios por temporada (la larga, el calendario dos veces)
export const LAPS = [8, 12, 18];
