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
    rock: [0.24, 0.34, 0.13, 0.24], snow: [620, 900, 900, 1], alt: [140, 520, 0.8, 0],
    leaves: ['spruceA', 'spruceB', 'larch', 'larchgreen', 'pine', 'bush', 'grassA', 'grassB', 'grassDry', 'flowers', 'fern', 'barkSpruce', 'barkPine'],
    species: {
      abeto: { gen: 'conifer', H: 24, R: 3.9, y0: 0.1, step: 0.62, per: 6, leaf: ['spruceA', 'spruceB'], bark: 'barkSpruce', stubs: 14, sag: 0.13, lift: 0.1 },
      abetoViejo: { gen: 'conifer', H: 30, R: 4.3, y0: 0.24, step: 0.72, per: 5, leaf: ['spruceB', 'spruceA'], bark: 'barkSpruce', stubs: 26, sag: 0.17, lift: 0.12, gap: 0.12 },
      abetoJoven: { gen: 'conifer', H: 8, R: 2.0, y0: 0.02, step: 0.42, per: 6, leaf: ['spruceA'], bark: 'barkSpruce', sag: 0.06, high: 0.9 },
      alerce: { gen: 'conifer', H: 22, R: 4.0, y0: 0.16, step: 0.75, per: 5, leaf: ['larch'], bark: 'barkPine', stubs: 12, sag: 0.05, gap: 0.12, low: 0, high: 0.6, fold: 0.4, wide: 1.05 },
      alerceVerde: { gen: 'conifer', H: 20, R: 3.8, y0: 0.14, step: 0.75, per: 5, leaf: ['larchgreen', 'larch'], bark: 'barkPine', stubs: 12, sag: 0.05, gap: 0.12, low: 0, high: 0.6, fold: 0.4, wide: 1.05 },
      cembro: { gen: 'broadleaf', H: 15, R: 3.9, y0: 0.14, limbs: 14, first: 0.16, lead: 0.92, cards: 240, card: 1.75, leaf: ['pine'], bark: 'barkPine', rise: 0.5, sag: -0.03, lump: 0.16, shape: (t) => Math.pow(1 - t, 0.6) * Math.min(1, 0.55 + t * 2.2) },
      seco: { gen: 'dead', H: 17, R: 2.6, bark: 'barkSpruce', vars: 1 },
      mugo: { gen: 'broadleaf', H: 2.4, R: 2.4, y0: 0.0, limbs: 7, first: 0.05, lead: 0.4, trunk: 0.09, cards: 80, card: 1.0, leaf: ['pine'], bark: 'barkPine', rise: 0.7, sag: -0.05, vars: 1 },
    },
    forest: { space: 6.2, steep: 1.15, treeline: 330, clear: [-0.14, 0.14], slope: 0.34, hollow: 1, canopy: 16, edge: 20,
      mix: (x, z, y, d, q) => { const up = Math.min(1, Math.max(0, (y - 60) / 260)), ed = d < 0.55 ? 1 : 0; return { abeto: (1 - up * 0.75) * (1 - ed * 0.4), abetoViejo: 0.5 * (1 - up) * (1 - ed * 0.7), abetoJoven: 0.22 + ed * 0.6, alerce: (0.12 + up * 0.8 + ed * 0.45) * (q.n > -0.1 ? 1.4 : 0.25), alerceVerde: (0.06 + up * 0.25 + ed * 0.15), cembro: up * 0.7 + ed * 0.12, seco: 0.035 + up * 0.03, mugo: ed * 0.35 + (y > 260 ? 1.4 : 0) }; } },
  },
};
