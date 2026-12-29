// Constantes y funciones puras compartidas por los módulos de la simulación.
import { HALF_W, CAR_HALF } from '../track.js';

// (24/09: algo menos de agarre y bastante menos carga aerodinámica: en las curvas rápidas iban a 6,5-7 g; ahora ~6)
export const G = 9.81, MU = 1.78, AERO = 0.0038, MASS = 798, CD = 0.96, ROLL = 160, POWER = 0.96;
// carga aerodinámica con la que cuenta el piloto: algo menos que la real, porque a alta velocidad la goma cargada rinde
// menos y las traseras gastan parte del agarre en empujar contra el aire
export const AEROP = AERO * 0.89;
// aceleración en 5ª, 6ª y 7ª (≈200-305 km/h): un 8 % menos de empuje (transiciones suaves)
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// (desde 3.ª, a partir de ~130 km/h, un 7 % menos: empujaba demasiado en las marchas largas)
const gearPowerX = (v) => (1 - 0.08 * sstep(52, 57, v) * (1 - sstep(82, 87, v))) * (1 - 0.07 * sstep(34, 38, v));
// (atajos para los tramos planos: mismos números exactos, sin las tres sstep en cada muestra del modelo del piloto)
const GP_HI = gearPowerX(45), GP_MID = gearPowerX(70);
export const gearPower = (v) => (v <= 34 ? 1 : v >= 38 && v <= 52 ? GP_HI : v >= 57 && v <= 82 ? GP_MID : v >= 87 ? GP_HI : gearPowerX(v));
export const LIMN = HALF_W - CAR_HALF - 0.25; // límite lateral de los nodos de trazada (donde la pista es estrecha, menos: clampN)
export const CP_STEP = 50;         // checkpoints de cronometraje
export const LEN = 5.6;            // largo del coche
export const SEP = 2.15;           // separación lateral mínima entre ejes de coches
export const EXEC_SD = 0.026;      // variación de una entrada a otra (se multiplica por 1,3 − consistencia)
export let DT = 1 / 60;
// paso de simulación: 1/60 s viendo la sesión; al saltarla se puede usar uno más largo
export function setDT(dt) { DT = dt; }

export function mulberry(seed) {
  // (el estado va en f.s y no escondido en el cierre: así se puede copiar al resincronizar el multijugador)
  const f = () => { let a = f.s | 0; a = (a + 0x6D2B79F5) | 0; f.s = a; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.s = seed >>> 0;
  return f;
}

// Elipse de agarre: fracción del agarre longitudinal que queda libre cuando la curva ya usa r del lateral
export const ellipse = (r) => (r >= 0.993 ? 0.12 : Math.max(0.12, Math.sqrt(1 - r * r)));

// tilt: pendiente lateral hacia dentro de la curva (tangente; solo en las peraltadas de verdad)
export function vCorner(k, mu, aero, tilt = 0) {
  const kk = Math.abs(k); const den = kk - mu * (aero + kk * tilt);
  if (den <= 1e-6) return 110; return Math.min(110, Math.sqrt((mu + tilt) * G / den));
}

// Agarre de cada compuesto según el agua en pista (0 seco … 1 empapado). Lisos: se hunden en cuanto hay agua.
// Intermedio: el mejor con pista húmeda; lluvia extrema: el único que evacúa con mucha agua.
export function wetGrip(c, w) {
  if (c === 'I') return 0.875 - 0.26 * Math.pow(Math.max(0, w - 0.5), 1.15) - 0.06 * Math.max(0, 0.18 - w) / 0.18;
  if (c === 'W') return 0.805 - 0.03 * Math.max(0, 0.3 - w);
  // (curva suave al principio: con cuatro gotas apenas se pierde; empapado, igual que antes)
  return 1 - 0.64 * Math.pow(w, 1.05);
}
// neumático que conviene con esa cantidad de agua
export const CROSS = 0.16;   // agua en la trazada a la que lisos e intermedios dan la misma vuelta (tools/gomas.mjs agua)
export const idealTyre = (w) => (w < CROSS ? null : w < 0.78 ? 'I' : 'W');

// Palancas del mánager. Ritmo: g = agarre que saca de la goma (atacar la lleva más caliente y con más deslizamiento:
// agarra más pero se gasta mucho más), k = límite que se pone, wear = desgaste, sd = variación de una curva a otra (errores).
// (solo subir el límite, sin más agarre, hacía que atacar fuese más lento: se pasaba en las frenadas) Motor: pw = potencia; ers = batería por vuelta (− gasta, + recarga). Pelea: ganas de atacar y de defender.
export const MGR = {
  pace: { push: { g: 1.018, k: 1, wear: 1.3, sd: 1.45 }, normal: { g: 1, k: 1, wear: 1, sd: 1 }, save: { g: 0.99, k: 0.99, wear: 0.6, sd: 0.75 } },
  ers: { boost: { pw: 1.06, ers: -0.5 }, normal: { pw: 1, ers: 0.04 }, charge: { pw: 0.955, ers: 0.4 } },
  fight: { calm: { will: -0.35, dive: 0.4, def: false }, normal: { will: 0, dive: 1, def: true }, hard: { will: 0.3, dive: 1.6, def: true } },
  WEAR_K: 1,      // desgaste medio por vuelta en carrera = compuesto.wear × WEAR_K / vueltas (tools/wearlap.mjs)
};

// Vueltas entre las que se reparte el desgaste: igual en libres, clasificación y carrera, para que lo que se siente y se
// mide durante el fin de semana coincida con la carrera. En carreras cortas la goma dura una fracción; a partir de 17 ya
// se gasta por vuelta rodada y entran las dos paradas.
export const WEAR_LAPS = (laps) => Math.min(laps, 17.4);

export const isFP = (id) => id === 'FP' || id === 'FP2' || id === 'FP3';
export const SESSIONS = {
  FP: { label: 'Entrenamientos 1', short: 'FP', dur: 60 * 60 },
  FP2: { label: 'Entrenamientos 2', short: 'FP2', dur: 60 * 60 },
  FP3: { label: 'Entrenamientos 3', short: 'FP3', dur: 60 * 60 },
  Q1: { label: 'Clasificación · Q1', short: 'Q1', dur: 12 * 60, cut: 16 },
  Q2: { label: 'Clasificación · Q2', short: 'Q2', dur: 10 * 60, cut: 10 },
  Q3: { label: 'Clasificación · Q3', short: 'Q3', dur: 9 * 60, cut: 0 },
  RACE: { label: 'Carrera', short: 'RACE', dur: 0 },
};

export const T0 = (s, L) => s / L;
// ¿participa en el tráfico? (aparcados tras abandonar y coches en el garaje no)
export const live = (o) => !o.out && o.state !== 'garage' && !o.parked;
