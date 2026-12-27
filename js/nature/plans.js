// Ajustes de cada mapa natural: capas del terreno, umbrales, viaductos, especies…
// orden de capas: hierba, hierba seca/alta, suelo de bosque, tierra, roca, pedrera, nieve, peñas con hierba
export const PLANS = {
  mount: {
    viaducts: [[1868, 2002], [4712, 4884]], cut: 0.6, fill: 0.5, water: { lake: -226 },
    layers: [
      { tex: 'grass', scale: 2.6, tint: [0.92, 1.02, 0.72], rough: 0.95 }, { tex: 'meadow', scale: 3.4, tint: [0.62, 0.62, 0.42], rough: 0.96 },
      { tex: 'needles', scale: 2.4, tint: [0.52, 0.5, 0.42], rough: 0.97 }, { tex: 'path', scale: 2.6, tint: [0.62, 0.58, 0.52], rough: 0.95 },
      { tex: 'strata', scale: 7, tint: [0.86, 0.84, 0.84], rough: 0.88, nrm: 1.3 }, { tex: 'scree', scale: 3.6, tint: [0.72, 0.7, 0.68], rough: 0.92 },
      { tex: 'snow', scale: 6, tint: [2.0, 2.04, 2.12], rough: 0.7, nrm: 0.5 }, { tex: 'crag', scale: 9, tint: [1.15, 1.18, 1.1], rough: 0.93, nrm: 1.2 }],
    rock: [0.24, 0.34, 0.13, 0.24], snow: [620, 900, 900, 1], alt: [140, 520, 0.8, 0], treeline: 430,
  },
};
