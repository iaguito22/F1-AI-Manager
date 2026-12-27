// Retos: una situación ya montada, con semilla fija para poder probar otra estrategia en las mismas condiciones.
// Solo datos y lo que hay que tocar en la simulación (corre en node).
import { DRIVERS } from './teams.js';
import { mountTyre, BLANKET } from './physics/tyres.js';

// grid: puesto de salida de los que se fijan (el resto se ordena por fuerza) · tyres: compuesto y desgaste de salida
// rain: guion [t en segundos, intensidad] · metric: lo que se mide · stars: umbrales de 1, 2 y 3 estrellas
export const CHALLENGES = [
  {
    id: 'tormenta', title: 'La tormenta que viene', team: 'tan', track: 'gp', laps: 9, seed: 4021,
    text: 'Relanzada tras bandera roja. NOR sale primero con medios ya gastados y el radar anuncia lluvia. ¿Cambias a tiempo sin regalar el liderato?',
    grid: { NOR: 1, PIA: 6 }, tyres: { NOR: ['M', 0.4], PIA: ['H', 0.15] }, rain: [[0, 0], [190, 0.55], [520, 0.15]],
    metric: 'best', stars: [8, 4, 1], goal: ['Puntuar con un coche entre los 8 primeros', 'Un coche entre los 4 primeros', 'Ganar la carrera'],
  },
  {
    id: 'remontada', title: 'Desde el fondo', team: 'ros', track: 'coast', laps: 12, seed: 917,
    text: 'Los dos Rosso cambian motor y salen al final. Con coche de podio, ¿hasta dónde remontas?',
    grid: { LEC: 19, HAM: 21 }, tyres: { LEC: ['S', 0], HAM: ['H', 0] },
    metric: 'points', stars: [4, 14, 24], goal: ['Sumar 4 puntos entre los dos', 'Sumar 14 puntos', 'Sumar 24 puntos'],
  },
  {
    id: 'ordenes', title: 'Cuestión de equipo', team: 'ste', track: 'forest', laps: 10, seed: 355,
    text: 'RUS sale segundo y ANT tercero, con goma mucho más fresca. Si se pelean entre ellos, gana otro. Decide quién va delante.',
    grid: { RUS: 2, ANT: 3 }, tyres: { RUS: ['M', 0.3], ANT: ['S', 0] },
    metric: 'points', stars: [22, 30, 40], goal: ['Sumar 22 puntos', 'Sumar 30 puntos', 'Sumar 40 puntos'],
  },
  {
    id: 'gomas', title: 'Con las gomas en las últimas', team: 'aur', track: 'night', laps: 8, seed: 88,
    text: 'VER ya ha parado y lidera con blandos muy gastados y el pelotón detrás. Otra parada cuesta casi treinta segundos. ¿Aguantas, cuidas o entras?',
    grid: { VER: 1, HAD: 9 }, tyres: { VER: ['S', 0.52], HAD: ['M', 0.1] }, usado: { VER: 'M' },
    metric: 'driver', driver: 'VER', stars: [6, 3, 1], goal: ['VER entre los 6 primeros', 'VER en el podio', 'VER gana'],
  },
  {
    id: 'hazana', title: 'La hazaña de Liberty', team: 'lib', track: 'urban', laps: 10, seed: 2601,
    text: 'El peor coche de la parrilla, el circuito mojado y una oportunidad. Acierta con las gomas cuando se seque y puntúa.',
    grid: { PER: 9, BOT: 12 }, tyres: { PER: ['I', 0.05], BOT: ['I', 0.05] }, rain: [[0, 0.5], [210, 0.05]], wet: true,
    metric: 'best', stars: [10, 6, 3], goal: ['Puntuar', 'Un coche entre los 6 primeros', 'Subir al podio'],
  },
  {
    id: 'montana', title: 'Duelo en Monte Alto', team: 'eme', track: 'mount', laps: 10, seed: 1303,
    text: 'ALO contra los mejores, en el circuito que menos perdona. Sale cuarto con duros: paciencia al principio y golpe al final.',
    grid: { ALO: 4, STR: 15 }, tyres: { ALO: ['H', 0.05], STR: ['S', 0.05] },
    metric: 'driver', driver: 'ALO', stars: [8, 4, 2], goal: ['ALO puntúa (entre los 8 primeros)', 'ALO entre los 4 primeros', 'ALO entre los 2 primeros'],
  },
];
export const challengeById = (id) => CHALLENGES.find((c) => c.id === id);

const PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const strength = (c) => (c.team.power - 760) * 0.052 + (c.team.aero - 1) * 20 + (c.team.grip - 1) * 38 + (c.drv.pace - 0.8) * 7 + (c.drv.cons - 0.8) * 3;

// antes de empezar la carrera: parrilla (sim.qualiOrder) y tiempo pedido
export function gridFor(sim, ch) {
  const fixed = new Map(Object.entries(ch.grid).map(([code, p]) => [p, sim.cars.find((c) => c.code === code)]));
  const rest = sim.cars.filter((c) => !Object.hasOwn(ch.grid, c.code)).sort((a, b) => strength(b) - strength(a) + (sim.rng() - 0.5) * 0.8);
  const order = [];
  for (let p = 1; p <= sim.cars.length; p++) order.push(fixed.get(p) || rest.shift());
  sim.qualiOrder = order;
}
export const weatherModeFor = (ch) => (ch.wet ? 'wet' : ch.rain ? 'mixed' : 'dry');

// nada más montar la parrilla: gomas gastadas y el guion de la lluvia
export function applyChallenge(sim, ch) {
  if (ch.rain) {
    sim.wx.ev = ch.rain.map(([t, rain]) => ({ t, rain })); sim.wx.next = 1; sim.wx.rain = sim.wx.target = ch.rain[0][1];
  }
  for (const [code, [comp, wear]] of Object.entries(ch.tyres || {})) {
    const car = sim.cars.find((c) => c.code === code); if (!car) continue;
    // plan de una parada con la goma que toca; la parada, hacia la mitad
    const half = Math.round(sim.raceLaps * 0.55), next = comp === 'H' ? 'M' : 'H';
    car.strategy.stints = comp === 'I' || comp === 'W' ? [{ c: comp, from: 0, to: sim.raceLaps }] : [{ c: comp, from: 0, to: half }, { c: next, from: half, to: sim.raceLaps }];
    car.tyre = null; mountTyre(car, comp, wear, BLANKET[comp]); car.stint = 0; car.lapW0 = car.tyre.wear;
    if (ch.usado?.[code]) car.tyre.used.add(ch.usado[code]);   // ya cambió de compuesto antes de donde empieza el reto
    if (car.mgr) car.mgr.plan0 = car.strategy.stints.map((x) => ({ ...x }));
    sim.rebuildProfile(car);
  }
}

// estrellas conseguidas (0-3) y lo que se ha medido
export function judge(ch, cls, teamId) {
  const mine = cls.map((c, i) => ({ c, pos: i + 1 })).filter((x) => x.c.team.id === teamId);
  const best = Math.min(...mine.map((x) => (x.c.retired ? 99 : x.pos)));
  const points = mine.reduce((a, x) => a + (x.c.retired ? 0 : PTS[x.pos - 1] || 0), 0);
  const drv = ch.driver ? mine.find((x) => x.c.code === ch.driver) : null;
  const value = ch.metric === 'points' ? points : ch.metric === 'driver' ? (drv && !drv.c.retired ? drv.pos : 99) : best;
  const stars = ch.stars.filter((t) => (ch.metric === 'points' ? value >= t : value <= t)).length;
  const what = ch.metric === 'points' ? `${points} puntos` : value === 99 ? 'sin acabar' : ch.metric === 'driver' ? `${ch.driver} acaba P${value}` : `tu mejor coche acaba P${value}`;
  return { stars, what };
}
export { DRIVERS };
