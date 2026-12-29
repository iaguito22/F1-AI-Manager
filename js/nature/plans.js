// Ajustes de cada mapa natural: capas del terreno, umbrales, viaductos, especies…
// orden de capas: hierba, hierba seca/alta, suelo de bosque, tierra, roca, pedrera, nieve, peñas con hierba
import { costa, MAR as DUNA_MAR } from './dunaMap.js';
import { RIVERS, PARK, fieldEdge, FUJI, FALL } from './layout.js';
import { noise2, sstep } from './noise.js';
import { fitByways } from './byways.js';
import { MAR, GALERIA } from '../city/serena.js';
export const PLANS = {
  mount: {
    viaducts: [[1822, 2030], [4712, 4884]], cut: 0.6, fill: 0.5, water: { lake: -226 }, river: RIVERS.mount,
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
      big: (o) => { const f = Math.min(1, o.d * 1.6), ed = 1 - Math.abs(f - 0.4) * 1.6; return { roca: 0.008 + 0.09 * o.talus + 0.05 * (o.sl > 0.4) + (o.n > 0.3 ? 0.025 : 0), rs: 0.9 + o.talus * 0.6, mata: 0.002 + 0.11 * Math.max(0, ed) * (o.n > -0.1 ? 1 : 0.2), helecho: f * (o.n > 0 ? 0.42 : 0.05), tronco: f * 0.03, tocon: f * 0.024 }; },
    },
  },
  // Neural Park: parque de robles, tilos y hayas, arboledas sueltas, praderas con flores y campiña de cultivos con setos
  gp: {
    fields: true, cut: 0.5, fill: 0.42, water: { lake: PARK.level },
    layers: [
      { tex: 'grass', scale: 2.6, tint: [0.78, 0.86, 0.60], rough: 0.95 }, { tex: 'meadow', scale: 3.4, tint: [0.78, 0.76, 0.46], rough: 0.96 },
      { tex: 'litter', scale: 2.3, tint: [0.7, 0.7, 0.5], rough: 0.96 }, { tex: 'path', scale: 2.6, tint: [0.9, 0.82, 0.68], rough: 0.95 },
      { tex: 'strata', scale: 6, tint: [0.6, 0.58, 0.5], rough: 0.88, nrm: 1.2 }, { tex: 'scree', scale: 3.6, tint: [0.72, 0.7, 0.64], rough: 0.92 },
      { tex: 'snow', scale: 6, tint: [1.4, 1.4, 1.4], rough: 0.7, nrm: 0.5 }, { tex: 'forestgreen', scale: 3.2, tint: [0.72, 0.86, 0.5], rough: 0.94, nrm: 1.0 }],
    rock: [0.42, 0.6, 0.24, 0.4], snow: [5000, 6000, 620, 0], alt: [700, 1200, 0.6, 0], litter: 0.6,
    leaves: ['oakG', 'beechG', 'birchG', 'beechR', 'pine', 'spruceA', 'bush', 'grassA', 'grassB', 'grassDry', 'flowers', 'fern', 'barkBeech', 'barkPine', 'barkBirch', 'barkPlane', 'barkSpruce', 'rocaMusgoA', 'rocaMusgoB', 'troncoA', 'troncoB', 'toconA', 'toconB'],
    species: {
      roble: { gen: 'broadleaf', H: 20, R: 8.2, y0: 0.15, limbs: 15, first: 0.2, lead: 0.55, cards: 430, card: 2.5, leaf: ['oakG'], bark: 'barkPine', trunk: 0.6, rise: 0.1, sag: 0.06, lump: 0.22, wob: 0.24 },
      haya: { gen: 'broadleaf', H: 24, R: 7.0, y0: 0.14, limbs: 16, first: 0.2, lead: 0.7, cards: 420, card: 2.5, leaf: ['beechG'], bark: 'barkBeech', trunk: 0.5, rise: 0.12, sag: 0.1, lump: 0.14 },
      tilo: { gen: 'broadleaf', H: 17, R: 4.6, y0: 0.15, limbs: 14, first: 0.18, lead: 0.8, cards: 330, card: 2.0, leaf: ['beechG', 'birchG'], bark: 'barkPlane', trunk: 0.3, rise: 0.25, sag: 0.05, lump: 0.06 },
      hayaRoja: { gen: 'broadleaf', H: 20, R: 6.4, y0: 0.12, limbs: 14, first: 0.18, lead: 0.68, cards: 380, card: 2.4, leaf: ['beechR'], bark: 'barkBeech', trunk: 0.45, rise: 0.14, sag: 0.08, lump: 0.12, vars: 1 },
      abedul: { gen: 'broadleaf', H: 18, R: 3.6, y0: 0.18, limbs: 13, first: 0.22, lead: 0.92, cards: 240, card: 1.8, leaf: ['birchG'], bark: 'barkBirch', trunk: 0.2, rise: -0.1, sag: 0.24 },
      sauce: { gen: 'broadleaf', H: 13, R: 6.2, y0: 0.05, limbs: 14, first: 0.22, lead: 0.5, cards: 330, card: 2.4, leaf: ['birchG'], bark: 'barkPine', trunk: 0.42, rise: 0.05, sag: 0.42, lump: 0.1, vars: 1 },
      chopo: { gen: 'broadleaf', H: 26, R: 2.5, y0: 0.07, limbs: 20, first: 0.1, lead: 0.84, cards: 300, card: 1.7, leaf: ['birchG'], bark: 'barkPine', trunk: 0.36, rise: 1.1, sag: -0.08, vars: 1, shape: (t) => Math.pow(Math.sin(Math.min(1, t * 0.9 + 0.12) * 3.0), 0.6) },
      pino: { gen: 'broadleaf', H: 21, R: 4.8, y0: 0.42, limbs: 12, first: 0.45, lead: 0.85, cards: 230, card: 2.1, leaf: ['pine'], bark: 'barkPine', trunk: 0.36, rise: 0.3, sag: 0.0, lump: 0.22 },
      abeto: { gen: 'conifer', H: 22, R: 4.0, y0: 0.06, step: 0.66, per: 6, leaf: ['spruceA'], bark: 'barkSpruce', stubs: 10, sag: 0.12, lift: 0.1, vars: 1 },
      espino: { gen: 'broadleaf', H: 4.4, R: 2.7, y0: 0.0, limbs: 8, first: 0.05, lead: 0.5, cards: 110, card: 1.35, leaf: ['bush', 'oakG'], bark: 'barkPine', trunk: 0.09, rise: 0.4, sag: 0.02, lump: 0.2 },
    },
    forest: { space: 7.8, steep: 1.3, treeline: 2000, clear: [0.02, 0.26], slope: 0.5, hollow: 0, canopy: 15, edge: 16,
      bias: (x, z) => { const [a, b, r] = PARK.isle; return Math.hypot(x - a, z - b) < r + 6 ? -9 : 0.10 * noise2(x / 150, z / 150, 71); },
      hedge: (x, z) => (Math.max(Math.max(-470 - x, x - 1660), Math.max(-190 - z, z - 1010)) > 20 && fieldEdge(x, z) < 3.4 && noise2(x / 90, z / 90, 72) > -0.42 ? 0.9 : 0),
      mix: (x, z, y, d, q) => { const far = Math.max(Math.max(-470 - x, x - 1660), Math.max(-190 - z, z - 1010)) > 20; if (far && fieldEdge(x, z) < 6 && q.n < 0.3) return { espino: 1, roble: 0.13, haya: 0.03 }; const ed = d < 0.55 ? 1 : 0, wet = y < PARK.level + 5 ? 1 : 0, pn = Math.max(0, noise2(x / 330, z / 330, 34) - 0.12) * 3; return { roble: 0.55 + ed * 0.3, haya: 0.7 * (1 - wet * 0.6), tilo: 0.22, hayaRoja: 0.006, abedul: 0.18 + ed * 0.35 + wet * 0.4, sauce: wet * 0.9, chopo: wet * 0.35 + 0.015, pino: pn * 0.8, abeto: pn * 0.35, espino: ed * 0.55 }; } },
    cover: {
      dens: 3.2, tufts: [{ leaf: 'grassA', w: 0.95, h: 0.38 }, { leaf: 'grassB', w: 1.0, h: 0.6 }, { leaf: 'grassDry', w: 1.0, h: 0.55 }, { leaf: 'flowers', w: 0.9, h: 0.55 }],
      mix: (o) => { const op = 1 - Math.min(1, o.d * 1.5), wild = Math.min(1, Math.max(0, o.n * 1.6 + 0.35)), k = op * (0.35 + 0.65 * wild) + 0.05; return [k * 0.95, k * (0.05 + 0.18 * wild), k * (0.02 + o.dry * 0.16), k * (o.n > 0.05 ? 0.26 : 0.05)]; },
      bushes: [{ leaf: ['bush'], bark: 'barkPine' }, { leaf: ['oakG', 'bush'], bark: 'barkPine', H: 2.6, R: 1.6, cards: 44, card: 1.0 }], ferns: ['fern'],
      big: (o) => { const f = Math.min(1, o.d * 1.6), ed = 1 - Math.abs(f - 0.4) * 1.6; return { roca: 0.004 + (o.n > 0.3 ? 0.012 : 0), rs: 0.8, mata: 0.004 + 0.12 * Math.max(0, ed) * (o.n > -0.1 ? 1 : 0.2), helecho: f * (o.n > 0 ? 0.4 : 0.06), tronco: f * 0.018, tocon: f * 0.016 }; },
    },
  },
  // Duna Brava: arena, barrón y hierba corta; matas bajas y pinos torcidos por el viento en los valles de dentro
  duna: {
    dunas: true, wind: [0.84, -0.54, 1.35, 0], cut: 0.55, fill: 0.5, ditch: 0.35, water: { lake: DUNA_MAR },
    layers: [
      { tex: 'meadow', scale: 3.0, tint: [0.86, 0.98, 0.70], rough: 0.96 }, { tex: 'secano', scale: 3.4, tint: [0.84, 1.12, 1.0], rough: 0.96 },
      { tex: 'needles', scale: 2.4, tint: [0.80, 0.74, 0.58], rough: 0.97 }, { tex: 'arena', scale: 3.2, tint: [2.9, 3.0, 3.0], rough: 0.94 },
      { tex: 'caliza', scale: 13, tint: [0.80, 0.74, 0.64], rough: 0.9, nrm: 1.4 }, { tex: 'scree', scale: 3.6, tint: [0.92, 0.86, 0.74], rough: 0.93 },
      { tex: 'arena', scale: 4.5, tint: [3.1, 3.25, 3.25], rough: 0.92, nrm: 0.9 }, { tex: 'crag', scale: 9, tint: [0.86, 0.82, 0.66], rough: 0.94, nrm: 1.2 }],
    rock: [4, 5, 4, 5], snow: [5000, 6000, 620, 0], alt: [900, 1500, 0.9, DUNA_MAR], litter: 0.4,
    leaves: ['pine', 'maquia', 'retama', 'olivo', 'grassA', 'grassB', 'grassDry', 'flowers', 'barkPine', 'barkBeech', 'rocaMusgoA', 'rocaMusgoB', 'troncoA', 'troncoB', 'toconA', 'toconB'],
    species: {
      pino: { gen: 'broadleaf', H: 8.5, R: 3.9, y0: 0.34, limbs: 12, first: 0.36, lead: 0.7, cards: 230, card: 1.6, leaf: ['pine'], bark: 'barkPine', trunk: 0.24, rise: 0.5, sag: -0.02, lump: 0.2, wob: 0.5 },
      espino: { gen: 'broadleaf', H: 2.6, R: 2.0, y0: 0.0, limbs: 8, first: 0.03, lead: 0.4, cards: 100, card: 0.9, leaf: ['olivo', 'maquia'], bark: 'barkPine', trunk: 0.05, rise: 0.4, sag: 0.02, lump: 0.22 },
    },
    forest: { space: 7.4, steep: 0.7, treeline: 900, clear: [0.16, 0.42], slope: 0, hollow: 0, canopy: 4, edge: 22, seed: 13,
      bias: (x, z) => 0.5 * sstep(300, 900, costa(x, z)) - 0.42, mix: (x, z, y, d) => ({ pino: d > 0.45 ? 0.9 : 0.25, espino: d > 0.45 ? 0.35 : 1 }) },
    cover: {
      dens: 3.6, ice: 235, tufts: [{ leaf: 'grassDry', w: 1.1, h: 0.72 }, { leaf: 'grassB', w: 1.15, h: 0.8 }, { leaf: 'grassA', w: 0.95, h: 0.34 }, { leaf: 'flowers', w: 0.9, h: 0.45 }],
      // en la arena, barrón a manchas; en el resto, hierba alta y seca
      mix: (o) => { const op = 1 - Math.min(1, o.d * 1.3), a = o.ice / 255, k = op * (0.62 + 0.45 * o.n) * (1 - a), m = a > 0.2 ? Math.max(0, o.n * 1.5 - 0.05) * (1 - 0.55 * a) : 0; return [k * (0.2 + 0.3 * o.dry) + m * 0.4, k * 0.62 * (1 - o.dry * 0.4) + m * 0.55, k * 0.34 * (1 - o.dry * 0.7), k * (o.n > 0.15 ? 0.1 : 0.01)]; },
      bushes: [{ leaf: ['maquia'], bark: 'barkPine', H: 0.8, R: 0.95, cards: 44, card: 0.6 }, { leaf: ['retama'], bark: 'barkPine', H: 1.2, R: 0.8, cards: 34, card: 0.8, rise: 1.3 }, { leaf: ['olivo'], bark: 'barkPine', H: 1.0, R: 1.1, cards: 44, card: 0.6 }], ferns: [], rocks: [],
      big: (o) => ({ roca: 0, rs: 1, mata: 0.035 + 0.13 * Math.max(0, o.n) , helecho: 0, tronco: 0.0006, tocon: 0 }),
    },
  },
  // Punta Serena: pinar de copa ancha, cipreses, olivar en bancales, maquia y retama; caliza y arena a la orilla del mar
  coast: {
    mar: true, tunnel: [2040, 2460], galeria: GALERIA, muelle: [1795, 2040], llanos: [[1780, 2040, 0, 15], [2462, 2560, 4, 6]],
    cut: 0.66, fill: 0.6, ditch: 0.5, water: { lake: MAR },
    layers: [
      { tex: 'meadow', scale: 3.0, tint: [0.68, 0.54, 0.48], rough: 0.96 }, { tex: 'secano', scale: 3.6, tint: [0.80, 0.80, 0.70], rough: 0.96 },
      { tex: 'needles', scale: 2.4, tint: [0.74, 0.60, 0.44], rough: 0.97 }, { tex: 'path', scale: 2.6, tint: [0.98, 0.86, 0.68], rough: 0.95 },
      { tex: 'caliza', scale: 13, tint: [0.80, 0.74, 0.64], rough: 0.9, nrm: 1.4 }, { tex: 'scree', scale: 3.6, tint: [0.92, 0.86, 0.74], rough: 0.93 },
      { tex: 'arena', scale: 4.5, tint: [2.2, 2.25, 2.2], rough: 0.92, nrm: 0.8 }, { tex: 'crag', scale: 9, tint: [0.86, 0.82, 0.66], rough: 0.94, nrm: 1.2 }],
    rock: [0.24, 0.36, 0.12, 0.22], snow: [5000, 6000, 620, 0], alt: [900, 1500, 0.95, MAR], litter: 0.8,
    leaves: ['pine', 'cipres', 'olivo', 'maquia', 'retama', 'adelfa', 'limonero', 'buganvilla', 'oakG', 'grassA', 'grassB', 'grassDry', 'flowers', 'barkPine', 'barkBeech', 'barkPlane', 'barkSpruce', 'rocaMusgoA', 'rocaMusgoB', 'troncoA', 'troncoB', 'toconA', 'toconB'],
    species: {
      pino: { gen: 'broadleaf', H: 14, R: 6.2, y0: 0.62, limbs: 15, first: 0.62, lead: 0.72, cards: 330, card: 1.9, leaf: ['pine'], bark: 'barkPine', trunk: 0.34, rise: 0.75, sag: -0.04, lump: 0.12, wob: 0.24, shape: (t) => Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, t - 0.12) / 0.88, 2.4)), 0.5) * Math.min(1, 0.55 + t * 3) },
      pinoJoven: { gen: 'broadleaf', H: 6.5, R: 2.9, y0: 0.24, limbs: 10, first: 0.28, lead: 0.8, cards: 150, card: 1.35, leaf: ['pine'], bark: 'barkPine', trunk: 0.14, rise: 0.6, sag: -0.03, lump: 0.16 },
      cipres: { gen: 'broadleaf', H: 13, R: 1.15, y0: 0.05, limbs: 18, first: 0.08, lead: 0.95, cards: 300, card: 1.5, leaf: ['cipres'], bark: 'barkSpruce', trunk: 0.16, rise: 2.6, sag: -0.06, shape: (t) => Math.pow(Math.sin(Math.min(1, t * 0.9 + 0.12) * 3.05), 0.7) },
      olivo: { gen: 'broadleaf', H: 5.4, R: 3.0, y0: 0.26, limbs: 11, first: 0.3, lead: 0.55, cards: 230, card: 1.15, leaf: ['olivo'], bark: 'barkPlane', trunk: 0.3, rise: 0.2, sag: 0.08, lump: 0.22, wob: 0.55 },
      encina: { gen: 'broadleaf', H: 8.5, R: 4.4, y0: 0.16, limbs: 13, first: 0.2, lead: 0.55, cards: 280, card: 1.6, leaf: ['maquia', 'oakG', 'maquia'], bark: 'barkPine', trunk: 0.3, rise: 0.15, sag: 0.03, lump: 0.2 },
      limonero: { gen: 'broadleaf', H: 3.8, R: 1.9, y0: 0.2, limbs: 8, first: 0.24, lead: 0.6, cards: 110, card: 1.0, leaf: ['limonero'], bark: 'barkBeech', trunk: 0.1, rise: 0.2, sag: 0.06, vars: 1 },
      adelfa: { gen: 'broadleaf', H: 3.0, R: 1.7, y0: 0.0, limbs: 7, first: 0.04, lead: 0.5, cards: 80, card: 1.05, leaf: ['adelfa'], bark: 'barkBeech', trunk: 0.05, rise: 0.7, sag: 0.04, vars: 1 },
      buganvilla: { gen: 'broadleaf', H: 3.2, R: 2.0, y0: 0.0, limbs: 7, first: 0.04, lead: 0.5, cards: 95, card: 1.0, leaf: ['buganvilla'], bark: 'barkBeech', trunk: 0.05, rise: 0.4, sag: 0.1, vars: 1 },
      lentisco: { gen: 'broadleaf', H: 2.3, R: 1.9, y0: 0.0, limbs: 8, first: 0.03, lead: 0.4, cards: 95, card: 0.85, leaf: ['maquia'], bark: 'barkPine', trunk: 0.05, rise: 0.4, sag: 0.02, lump: 0.2 },
    },
    forest: { space: 5.6, steep: 1.25, treeline: 900, clear: [0.0, 0.3], slope: 0.55, hollow: 0, canopy: 7, edge: 12, seed: 9,
      mix: (x, z, y, d, q) => { const ed = d < 0.5 ? 1 : 0, w = 1 - Math.min(1, Math.max(0, (y - 8) / 30)), c = Math.max(0, noise2(x / 170, z / 170, 61) - 0.18) * 2.2; return { pino: 0.85 * (1 - ed * 0.55) + w * 0.4, pinoJoven: 0.18 + ed * 0.2, cipres: 0.03 + c * 0.6, encina: 0.34 + Math.max(0, q.n) * 0.7, olivo: 0.05 + ed * 0.12, lentisco: 0.35 + ed * 0.9 }; } },
    cover: {
      dens: 3.0, tufts: [{ leaf: 'grassDry', w: 1.0, h: 0.55 }, { leaf: 'grassB', w: 1.0, h: 0.55 }, { leaf: 'grassA', w: 0.95, h: 0.34 }, { leaf: 'flowers', w: 0.9, h: 0.5 }],
      mix: (o) => { const op = 1 - Math.min(1, o.d * 1.3), k = op * (0.42 + 0.55 * o.n) + 0.06; return [k * (0.35 + 0.65 * o.dry), k * 0.34 * (1 - o.dry * 0.6), k * 0.5 * (1 - o.dry * 0.8), k * (o.n > 0.05 ? 0.2 : 0.03)]; },
      bushes: [{ leaf: ['maquia'], bark: 'barkPine', H: 1.1, R: 0.95, cards: 44, card: 0.7 }, { leaf: ['retama'], bark: 'barkPine', H: 1.5, R: 0.9, cards: 34, card: 0.95, rise: 1.3 }, { leaf: ['maquia'], bark: 'barkPine', H: 0.8, R: 1.1, cards: 44, card: 0.6 }, { leaf: ['maquia', 'olivo'], bark: 'barkPine', H: 1.3, R: 0.9, cards: 44, card: 0.65 }], ferns: [],
      big: (o) => { const f = Math.min(1, o.d * 1.6), ed = 1 - Math.abs(f - 0.3) * 1.4; return { roca: 0.014 + 0.10 * o.talus + 0.07 * (o.sl > 0.4) + (o.n > 0.25 ? 0.03 : 0), rs: 0.9 + o.talus * 0.6 + (o.sl > 0.4 ? 0.4 : 0), mata: 0.09 + 0.16 * Math.max(0, ed) * (o.n > -0.15 ? 1 : 0.25) + (o.sl > 0.35 ? 0.08 : 0), helecho: 0, tronco: f * 0.006, tocon: f * 0.006 }; },
    },
  },
};

// Los grandes ejemplares de copa alta se plantan a mano en las eses.
const green = PLANS.gp;
PLANS.cascade = {
  ...green, fields: false, viaducts: [[3400, 3508]], water: { lake: FALL.pool }, gorge: true, fitByways,
  layers: green.layers.map((l, i) => i === 4
    ? { tex: 'crag', scale: 8, tint: [0.37, 0.43, 0.42], rough: 0.61, nrm: 1.65 }
    : i < 2 ? { ...l, tint: [0.46, 0.64, 0.46] } : l),
  volcano: FUJI, snow: [1130, 1420, 340, 1], rock: [0.36, 0.55, 0.2, 0.33], alt: [700, 1200, 0.6, FALL.pool],
  cover: { ...green.cover, dens: 3.65,
    // La explanada del paddock reserva también el prado tras los boxes.
    // Mantener libres el asfalto, el pie de la torre y el vial de servicio.
    meadow: (x, z) => x > 283 && x < 475 && z > 34 && z < 78
      ? Math.min(x - 283, z - 34, 78 - z, Math.max(Math.abs(x - 312), Math.abs(z - 44)) - 4)
      : 0,
    tufts: [green.cover.tufts[0],green.cover.tufts[1],{ leaf: 'fern', w: .77, h: .51, n: 3, flat: .24 }],
    mix: o => {
      const w=green.cover.mix(o);
      const grass = Math.max(0,1-o.sl*2.7-o.d*.85);
      return [w[0]*grass,w[1]*grass,(w[2]+.062*o.d)*grass];
    },
    bushes: [{ leaf:['keyaki'], bark:'barkPine', y0:.1, card:.69, H:1.55, R:1.1 }],
    big: o => {
    const b = green.cover.big(o);
    return { ...b, mata: b.mata * 1.8, helecho: .026 + o.d * .082, roca: b.roca + o.sl * 0.07 };
  } },
  leaves: [...green.leaves, 'keyaki', 'keyakiL', 'momiji', 'spruceB', 'take'],
  species: {
    roble: { ...green.species.roble, gen: 'zelkova', y0: .26, limbs: 16, card: 1.27, bunches: 3, leaf: ['keyaki'] },
    haya: { ...green.species.haya, card: 1.59, cards: 510, leaf: ['keyaki'] },
    tilo: { ...green.species.tilo, card: 1.37, cards: 352, leaf: ['keyaki'] },
    abedul: { ...green.species.abedul, leaf: ['keyaki'] }, pino: green.species.pino, sauce: { ...green.species.sauce, leaf: ['keyakiL'] },
    espino: { ...green.species.espino, card: .89, cards: 129, leaf: ['keyaki'] },
    arce: { gen: 'zelkova', H: 9.5, R: 5.2, y0: .3, trunk: .19, limbs: 11,
      leaf: ['momiji'], bark: 'barkBeech', card: 1.1, bunches: 4, vars: 1 },
    bambu: { gen: 'bamboo', H: 12, R: 4.7, leaf: ['take'], bark: 'barkPlane', vars: 1 },
    hinoki: { ...green.species.abeto, H: 23, R: 4.7, y0: .13, leaf: ['spruceB'], step: .72, low: .095, sag: .26, lift: .24, gap: .13, wide: 1.25, fold: .21, prof: t => Math.pow(1-t,.56) * (.79 + .18*Math.sin(t*21)) },
    sugi: { ...green.species.abeto, H: 32, R: 4.12, step: .66, y0: .25, vars: 2, sag: .29, low: -.15, high: 1.14, stubs: 23, gap: .052, lift: .14, wide: 1.23, prof: t => Math.pow(1-t,.64) * (.93 + .22*Math.sin(3*t)) },
    dosel: { gen: 'zelkova', H: 31, R: 23, clearStem: { height: 10, radius: 2.4 }, y0: .41, limbs: 27,
      leaf: ['keyakiL'], bark: 'barkBeech', trunk: .78, bunches: 4, card: 1.65, fineShadow: true } },
  forest: { grove: true, space: 7.4, steep: 2.3, treeline: 1170, clear: [-0.6, -0.19], slope: 0.55,
    hollow: 1, canopy: 24, edge: 9, seed: 98,
    mix: (x, z, y, d) => ({ roble: 0.5, haya: 0.55, tilo: 0.26, abedul: 0.09,
      hinoki: .24 + Math.max(0, noise2(x / 83, z / 83, 87)) * 1.7,
      sugi: .41 + Math.max(0, noise2(x / 130, z / 130, 23)) * 3.2,
      sauce: y < 25 ? 0.65 : 0, espino: d < 0.6 ? 0.55 : 0.08, pino: y > 115 ? 0.8 : 0.11 }) },
};
