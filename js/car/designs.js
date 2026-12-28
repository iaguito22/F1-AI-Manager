import { SCHEMES } from './liveries.js';
// Las formas no dependen de la potencia sorteada para el fin de semana.
// Morro: anchura de la punta, posición longitudinal y altura en el eje delantero.
// Pontón: labio (positivo por abajo), altura de entrada, profundidad del canal y anchura de la cola.
// Alas: curvatura del primer plano, caída de los flaps al exterior, cuchara trasera y número de pilones.
const spec = (nose, pod, wings, sponsor, partner, badge) => {
  const [tip, reach, bridge] = nose;
  const [lip, aperture, trough, tail] = pod;
  const [arch, fall, spoon, pillars] = wings;
  return { tip, reach, bridge, lip, aperture, trough, tail, arch, fall, spoon, pillars, sponsor, partner, badge };
};
export const DESIGNS = {
  aur: spec([0.104, 2.92, 0.507], [0.14, 0.116, 0.095, 0.61], [0.041, 0.82, 0.065, 2], 'VANTERA', 'NIMBUS IX', 'flare'),
  ros: spec([0.129, 2.99, 0.485], [0.05, 0.158, 0.044, 0.69], [0.061, 0.48, 0.023, 1], 'ARDIVO', 'VENTO 7', 'sprint'),
  ste: spec([0.085, 2.87, 0.527], [-0.135, 0.117, 0.039, 0.54], [0.024, 0.91, 0.052, 1], 'KYNEX', 'RADIUS 3', 'orbit'),
  tan: spec([0.114, 2.96, 0.515], [0.185, 0.125, 0.122, 0.64], [0.083, 0.59, 0.042, 2], 'KORUVA', 'OLDEXA', 'cut'),
  eme: spec([0.098, 2.88, 0.542], [-0.078, 0.171, 0.15, 0.7], [0.033, 0.68, 0.094, 1], 'TEVORI', 'VELORA AERO', 'crest'),
  ble: spec([0.12, 3.005, 0.501], [0.105, 0.142, 0.074, 0.57], [0.095, 0.82, 0.032, 2], 'SILLON X', 'AVIONA', 'wave'),
  oxf: spec([0.086, 2.965, 0.536], [0.04, 0.192, 0.06, 0.72], [0.051, 0.44, 0.079, 2], 'VECTRAIL', 'OCTAVO LAB', 'rail'),
  stl: spec([0.128, 2.85, 0.474], [-0.098, 0.145, 0.087, 0.6], [0.074, 0.79, 0.012, 1], 'AXIOMAR', 'FERRION', 'split'),
  nov: spec([0.107, 3.002, 0.508], [0.158, 0.102, 0.127, 0.66], [0.036, 0.32, 0.057, 1], 'PULSARIS', 'AZURENA', 'star'),
  kin: spec([0.093, 2.86, 0.539], [-0.12, 0.138, 0.045, 0.59], [0.076, 0.98, 0.083, 2], 'RYFTON', 'KILOVOX', 'pulse'),
  lib: spec([0.117, 2.915, 0.493], [0.074, 0.187, 0.028, 0.66], [0.055, 0.58, 0.032, 1], 'ORDELLE', 'MERIDIAN 8', 'pin'),
};

// Secciones de la carrocería: [z, semiancho, base, techo, hueco]. Las usan la malla y la librea.
export const noseRows = d => [
  [d.reach,0.008,0.19,0.2], [d.reach-0.012,d.tip*0.82,0.165,0.224],
  [d.reach-0.058,d.tip,0.14,0.25], [2.67,d.tip+0.009,0.137,0.303],
  [2.32,0.141,0.175,0.397], [1.8,0.184,0.185,d.bridge], [1.32,0.233,0.125,0.6],
  [0.89,0.278,0.087,0.642], [0.705,0.298,0.075,0.649], [0.59,0.305,0.07,0.642,0.202],
  [0.37,0.312,0.066,0.632,0.236], [0.07,0.32,0.066,0.645,0.231],
  [-0.172,0.326,0.07,0.692,0.21], [-0.289,0.301,0.073,0.73], [-0.46,0.26,0.075,0.65],
  [-0.79,0.202,0.085,0.45], [-1.22,0.148,0.093,0.3],
];
// [z, semiancho, base, techo, canal, labio]
export const podRows = d => [
  [0.827,0.736,0.574-d.aperture,0.574,0,1],[0.794,0.766,0.558-d.aperture,0.59,0,1],
  [0.681,0.803,0.34,0.61,0.01,0.51],[0.37,0.825,0.271,0.632,0.04,0],
  [0.09,0.831,0.193,0.622,d.trough,0],[-0.27,0.812,0.142,0.583,d.trough,0],
  [-0.62,0.735,0.108,0.468,d.trough*0.85,0],[-0.93,d.tail,0.091,0.309,0.041,0],
  [-1.29,d.tail*0.72,0.091,0.19,0.016,0],[-1.53,0.327,0.106,0.166,0,0],[-1.76,0.19,0.131,0.152,0,0]
];

// El casco conserva la paleta original incluso si cambia la pintura del chasis.
const original = {
  aur: '#233d87',
  ros: '#d91020',
  ste: '#b9c9d4',
  tan: '#ff740a',
  eme: '#087156',
  ble: '#096ede',
  oxf: '#13366e',
  stl: '#e9ebed',
  nov: '#4168ea',
  kin: '#20232b',
  lib: '#efece2',
};

export function design(team) {
  const id = DESIGNS[team.id] ? team.id : 'aur';
  const base = { ...DESIGNS[id], id, name: team.short, helmetA: original[id], helmetB: team.c2 };
  if (SCHEMES[id]) return { ...base, ...SCHEMES[id] };
  const light = id === 'ste' || id === 'tan';
  const a = original[id], b = id === 'kin' ? '#189d41' : team.c2;
  return { ...base, classic: true, a, b, c: team.c3, light, ink: light ? '#141923' : '#f6f7fa',
    flaps: [a, b], fin: a, slant: 0.15 };
}
