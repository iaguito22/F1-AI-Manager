// Ajustes de cada mapa natural: capas del terreno, umbrales, viaductos, especies…
// orden de capas: hierba, hierba seca/alta, suelo de bosque, tierra, roca, pedrera, nieve, peñas con hierba
import { RIVERS } from './layout.js';
import { noise2 } from './noise.js';
export const PLANS = {
  mount: {
    viaducts: [[1868, 2002], [4712, 4884]], cut: 0.6, fill: 0.5, water: { lake: -226 }, river: RIVERS.mount,
    layers: [
      { tex: 'grass', scale: 2.6, tint: [0.92, 1.02, 0.72], rough: 0.95 }, { tex: 'meadow', scale: 3.4, tint: [0.62, 0.62, 0.42], rough: 0.96 },
      { tex: 'needles', scale: 2.4, tint: [0.52, 0.5, 0.42], rough: 0.97 }, { tex: 'path', scale: 2.6, tint: [0.62, 0.58, 0.52], rough: 0.95 },
      { tex: 'strata', scale: 7, tint: [0.52, 0.55, 0.6], rough: 0.88, nrm: 1.3 }, { tex: 'scree', scale: 3.6, tint: [0.72, 0.7, 0.68], rough: 0.92 },
      { tex: 'snow', scale: 6, tint: [1.45, 1.48, 1.55], rough: 0.7, nrm: 0.5 }, { tex: 'crag', scale: 9, tint: [0.75, 0.84, 0.76], rough: 0.93, nrm: 1.2 }],
    rock: [0.26, 0.38, 0.13, 0.24], snow: [420, 700, 620, 1], alt: [140, 520, 0.8, 0],
    leaves: ['spruceA', 'spruceB', 'larch', 'larchgreen', 'pine', 'bush', 'grassA', 'grassB', 'grassDry', 'flowers', 'fern', 'barkSpruce', 'barkPine', 'rocaMusgoA', 'rocaMusgoB', 'troncoA', 'troncoB', 'toconA', 'toconB'],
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
    cover: {
      dens: 3.4, tufts: [{ leaf: 'grassA', w: 0.95, h: 0.42 }, { leaf: 'grassB', w: 1.0, h: 0.7 }, { leaf: 'grassDry', w: 1.0, h: 0.6 }, { leaf: 'flowers', w: 0.9, h: 0.62 }],
      mix: (o) => { const op = 1 - Math.min(1, o.d * 1.5), k = op * (0.75 + 0.5 * o.n) + 0.05; return [k * (1 - o.dry * 0.6) * 0.95, k * (0.05 + 0.12 * o.dry), k * o.dry * 0.3, k * (o.n > 0.12 ? 0.16 : 0.02) * (1 - o.dry * 0.5)]; },
      bushes: [{ leaf: ['bush'], bark: 'barkSpruce' }, { leaf: ['pine'], bark: 'barkPine', H: 1.5, R: 1.7, cards: 50, card: 0.85, rise: 0.7 }], ferns: ['fern'],
      big: (o) => { const f = Math.min(1, o.d * 1.6), ed = 1 - Math.abs(f - 0.4) * 1.6; return { roca: 0.012 + 0.10 * o.talus + 0.05 * (o.sl > 0.4) + 0.05 * (o.flow > 0.6) + (o.n > 0.25 ? 0.03 : 0), rs: 1 + o.talus * 0.6 + (o.sl > 0.4 ? 0.4 : 0), mata: 0.02 + 0.10 * Math.max(0, ed) * (o.n > -0.1 ? 1 : 0.2), helecho: f * (o.n > 0 ? 0.35 : 0.06), tronco: f * 0.018, tocon: f * 0.02 }; },
    },
  },
  // Val d'Ambre: hayedo viejo en otoño, robles, arces, abedules y chopos junto al río, prados de vega y viñas
  forest: {
    viaducts: [[1318, 1392], [3548, 3624]], cut: 0.55, fill: 0.5, water: { lake: -400 }, river: RIVERS.forest,
    layers: [
      { tex: 'grass', scale: 2.6, tint: [0.84, 0.72, 0.62], rough: 0.95 }, { tex: 'meadow', scale: 3.4, tint: [0.86, 0.74, 0.5], rough: 0.96 },
      { tex: 'beech', scale: 2.2, tint: [1.0, 0.72, 0.5], rough: 0.95 }, { tex: 'soil', scale: 2.6, tint: [0.72, 0.62, 0.52], rough: 0.9 },
      { tex: 'strata', scale: 6, tint: [0.36, 0.38, 0.42], rough: 0.8, nrm: 1.3 }, { tex: 'scree', scale: 3.6, tint: [0.5, 0.5, 0.52], rough: 0.9 },
      { tex: 'snow', scale: 6, tint: [1.4, 1.4, 1.4], rough: 0.7, nrm: 0.5 }, { tex: 'forestgreen', scale: 3.2, tint: [0.8, 0.82, 0.6], rough: 0.94, nrm: 1.1 }],
    rock: [0.26, 0.36, 0.14, 0.24], snow: [5000, 6000, 620, 0], alt: [700, 1200, 0.85, 0], litter: 0.75,
    leaves: ['beechA', 'beechR', 'beechG', 'oakA', 'oakG', 'birch', 'maple', 'spruceA', 'spruceB', 'bush', 'grassA', 'grassB', 'grassDry', 'flowers', 'fernDry', 'fern', 'barkBeech', 'barkPine', 'barkBirch', 'barkSpruce', 'rocaMusgoA', 'rocaMusgoB', 'troncoA', 'troncoB', 'toconA', 'toconB'],
    species: {
      haya: { gen: 'broadleaf', H: 27, R: 7.0, y0: 0.2, limbs: 17, first: 0.26, lead: 0.72, cards: 430, card: 2.5, leaf: ['beechA'], bark: 'barkBeech', trunk: 0.5, rise: 0.12, sag: 0.1, lump: 0.12 },
      hayaRoja: { gen: 'broadleaf', H: 25, R: 6.8, y0: 0.18, limbs: 16, first: 0.24, lead: 0.7, cards: 400, card: 2.5, leaf: ['beechR', 'beechA'], bark: 'barkBeech', trunk: 0.48, rise: 0.12, sag: 0.1, lump: 0.14 },
      hayaVerde: { gen: 'broadleaf', H: 26, R: 6.8, y0: 0.2, limbs: 16, first: 0.26, lead: 0.7, cards: 400, card: 2.5, leaf: ['beechG', 'beechA', 'beechG'], bark: 'barkBeech', trunk: 0.46, rise: 0.12, sag: 0.1, lump: 0.12 },
      hayaJoven: { gen: 'broadleaf', H: 9, R: 2.9, y0: 0.08, limbs: 9, first: 0.12, lead: 0.8, cards: 130, card: 1.7, leaf: ['beechA', 'beechR'], bark: 'barkBeech', trunk: 0.11, rise: 0.3, sag: 0.04 },
      roble: { gen: 'broadleaf', H: 21, R: 8.0, y0: 0.16, limbs: 15, first: 0.2, lead: 0.55, cards: 420, card: 2.5, leaf: ['oakA', 'oakG'], bark: 'barkPine', trunk: 0.6, rise: 0.1, sag: 0.06, lump: 0.22, wob: 0.24 },
      abedul: { gen: 'broadleaf', H: 19, R: 3.6, y0: 0.2, limbs: 13, first: 0.24, lead: 0.92, cards: 230, card: 1.8, leaf: ['birch'], bark: 'barkBirch', trunk: 0.2, rise: -0.1, sag: 0.24 },
      arce: { gen: 'broadleaf', H: 17, R: 5.4, y0: 0.14, limbs: 13, first: 0.2, lead: 0.6, cards: 330, card: 2.1, leaf: ['maple'], bark: 'barkBeech', trunk: 0.32, rise: 0.2, sag: 0.05, lump: 0.1 },
      chopo: { gen: 'broadleaf', H: 27, R: 2.5, y0: 0.07, limbs: 20, first: 0.1, lead: 0.84, cards: 300, card: 1.7, leaf: ['birch'], bark: 'barkPine', trunk: 0.36, rise: 1.1, sag: -0.08, shape: (t) => Math.pow(Math.sin(Math.min(1, t * 0.9 + 0.12) * 3.0), 0.6) },
      abeto: { gen: 'conifer', H: 26, R: 4.2, y0: 0.08, step: 0.66, per: 6, leaf: ['spruceA', 'spruceB'], bark: 'barkSpruce', stubs: 14, sag: 0.14, lift: 0.1 },
    },
    forest: { space: 7.6, steep: 1.3, treeline: 2000, clear: [-0.2, 0.1], slope: 0.4, hollow: 0, canopy: 18, edge: 18,
      mix: (x, z, y, d, q) => { const ed = d < 0.55 ? 1 : 0, riv = q.flow > 150 || y < -8 ? 1 : 0, n = q.n, m = noise2(x / 210 + 7, z / 210, 33), ab = Math.max(0, n - 0.18) * 3.2 + Math.max(0, noise2(x / 420, z / 420, 34) - 0.25) * 2.5; return { haya: (0.75 + n * 0.5) * (1 - riv * 0.6), hayaRoja: 0.25 + Math.max(0, -n) * 0.9, hayaVerde: (0.34 + Math.max(0, m) * 0.9) * (1 - ed * 0.4), hayaJoven: 0.2 + ed * 0.7, roble: 0.32 + ed * 0.35, abedul: 0.14 + ed * 0.45 + ab * 0.6, arce: 0.1 + ed * 0.5, chopo: riv * 0.8, abeto: ab * 1.1 }; } },
    cover: {
      dens: 3.2, tufts: [{ leaf: 'grassA', w: 0.95, h: 0.42 }, { leaf: 'grassB', w: 1.0, h: 0.72 }, { leaf: 'grassDry', w: 1.0, h: 0.66 }, { leaf: 'fernDry', w: 1.1, h: 0.7, flat: 0.25, n: 3 }],
      mix: (o) => { const op = 1 - Math.min(1, o.d * 1.5), k = op * (0.72 + 0.5 * o.n) + 0.05; return [k * (1 - o.dry * 0.6) * 0.95, k * (0.08 + 0.14 * o.dry), k * (0.06 + o.dry * 0.34), (1 - op) * 0.035 * (o.n > 0 ? 1 : 0.2) + 0.004]; },
      bushes: [{ leaf: ['bush'], bark: 'barkBeech' }, { leaf: ['beechR', 'maple'], bark: 'barkBeech', H: 2.4, R: 1.5, cards: 40, card: 1.0 }], ferns: ['fernDry', 'fern'],
      big: (o) => { const f = Math.min(1, o.d * 1.6), ed = 1 - Math.abs(f - 0.4) * 1.6; return { roca: 0.008 + 0.09 * o.talus + 0.05 * (o.sl > 0.4) + (o.n > 0.3 ? 0.025 : 0), rs: 0.9 + o.talus * 0.6, mata: 0.015 + 0.10 * Math.max(0, ed) * (o.n > -0.1 ? 1 : 0.2), helecho: f * (o.n > 0 ? 0.42 : 0.05), tronco: f * 0.03, tocon: f * 0.024 }; },
    },
  },
};
