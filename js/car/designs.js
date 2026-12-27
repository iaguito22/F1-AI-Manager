// Las formas no dependen de la potencia sorteada para el fin de semana.
// Morro: anchura de la punta, posición longitudinal y altura en el eje delantero.
// Pontón: labio (positivo por abajo), altura de entrada, profundidad del canal y anchura de la cola.
// Alas: curvatura del primer plano, caída de los flaps al exterior, cuchara trasera y número de pilones.
const spec = (nose, pod, wings, sponsor, partner, lacquer, badge) => {
  const [tip, reach, bridge] = nose;
  const [lip, aperture, trough, tail] = pod;
  const [arch, fall, spoon, pillars] = wings;
  return { tip, reach, bridge, lip, aperture, trough, tail, arch, fall, spoon, pillars, sponsor, partner, lacquer, badge };
};
export const DESIGNS = {
  aur: spec([0.104, 2.92, 0.507], [0.14, 0.116, 0.095, 0.61], [0.041, 0.82, 0.065, 2], 'VANTERA', 'NIMBUS IX', 0x233d87, 'flare'),
  ros: spec([0.129, 2.99, 0.485], [0.05, 0.158, 0.044, 0.69], [0.061, 0.48, 0.023, 1], 'ARDIVO', 'VENTO 7', 0xd91020, 'sprint'),
  ste: spec([0.085, 2.87, 0.527], [-0.135, 0.117, 0.039, 0.54], [0.024, 0.91, 0.052, 1], 'KYNEX', 'RADIUS 3', 0xb9c9d4, 'orbit'),
  tan: spec([0.114, 2.96, 0.515], [0.185, 0.125, 0.122, 0.64], [0.083, 0.59, 0.042, 2], 'KORUVA', 'OLDEXA', 0xff740a, 'cut'),
  eme: spec([0.098, 2.88, 0.542], [-0.078, 0.171, 0.15, 0.7], [0.033, 0.68, 0.094, 1], 'TEVORI', 'VELORA AERO', 0x087156, 'crest'),
  ble: spec([0.12, 3.005, 0.501], [0.105, 0.142, 0.074, 0.57], [0.095, 0.82, 0.032, 2], 'SILLON X', 'AVIONA', 0x096ede, 'wave'),
  oxf: spec([0.086, 2.965, 0.536], [0.04, 0.192, 0.06, 0.72], [0.051, 0.44, 0.079, 2], 'VECTRAIL', 'OCTAVO LAB', 0x13366e, 'rail'),
  stl: spec([0.128, 2.85, 0.474], [-0.098, 0.145, 0.087, 0.6], [0.074, 0.79, 0.012, 1], 'AXIOMAR', 'FERRION', 0xe9ebed, 'split'),
  nov: spec([0.107, 3.002, 0.508], [0.158, 0.102, 0.127, 0.66], [0.036, 0.32, 0.057, 1], 'PULSARIS', 'AZURENA', 0x4168ea, 'star'),
  kin: spec([0.093, 2.86, 0.539], [-0.12, 0.138, 0.045, 0.59], [0.076, 0.98, 0.083, 2], 'RYFTON', 'KILOVOX', 0x20232b, 'pulse'),
  lib: spec([0.117, 2.915, 0.493], [0.074, 0.187, 0.028, 0.66], [0.055, 0.58, 0.032, 1], 'ORDELLE', 'MERIDIAN 8', 0xefece2, 'pin'),
};

export function design(team) {
  const spec = DESIGNS[team.id] || DESIGNS.aur;
  const light = ['ste', 'lib', 'stl', 'tan'].includes(team.id);
  return { ...spec, id: team.id, name: team.short, a: '#' + spec.lacquer.toString(16).padStart(6, '0'),
    b: team.c2, c: team.c3, ink: light ? '#141923' : '#f6f7fa', light };
}
