// Gomas: cuatro masas térmicas por rueda (superficie por dentro, centro y fuera, y carcasa), presión, calor del freno, desgaste por trabajo de deslizamiento,
// graining (superficie que resbala con la carcasa fría), ampollas (carcasa pasada) y planos por bloqueo.
// Se integra a 10 Hz con el calor acumulado en cada paso por las fuerzas reales de contacto.
import { COMPOUNDS } from '../teams.js';
import { wetGrip } from '../sim/const.js';
import { TYRE } from './spec.js';

// opt: temperatura de trabajo · win: medio ancho de la ventana · cook: carcasa a la que empieza a ampollarse
export const RUBBER = {
  S: { opt: 86, win: 38, cook: 106, grain: 1.35, heat: 1.10 },
  M: { opt: 86, win: 40, cook: 114, grain: 1.0, heat: 1.0 },
  H: { opt: 82, win: 40, cook: 122, grain: 0.65, heat: 0.93 },
  I: { opt: 68, win: 38, cook: 96, grain: 0, heat: 0.95 },
  W: { opt: 58, win: 38, cook: 84, grain: 0, heat: 0.92 },
};
export const BLANKET = { S: 74, M: 76, H: 78, I: 55, W: 50 };   // salida de las mantas (°C)
const SHARE = 0.62;      // reparto del desgaste: trabajo de deslizamiento frente a rodar
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const tempGrip = (R, t) => { const x = (t - R.opt) / R.win; return 1 - Math.min(0.17, 0.085 * x * x); };
// (la de agua gastada se queda casi lisa: pierde menos de golpe)
// se va perdiendo cada vez más deprisa y, a partir del 74 %, se hunde
export const CLIFF = 0.74;
export const wearGrip = (w, wet) => Math.max(wet ? 0.82 : 0.66, (1 - 0.04 * w - 0.10 * w * w) * (w > CLIFF ? 1 - (w - CLIFF) * 1.15 : 1));

// la presión sube con la temperatura del aire de dentro (gas ideal) y se pone para que sea la ideal en caliente
export const pressure = (c, t, axle) => (TYRE.psi[axle] + 14.7) * (t + 273) / (RUBBER[c].opt + 277) - 14.7;

export function mountTyre(car, c, wear = 0, temp = BLANKET[c]) {
  car.tyre = { c, wear, temp: (temp - 30) / 68, age: 0, flat: 0, used: car.tyre?.used || new Set() };
  car.tyre.used.add(c); car.fitted = car.tyre;
  car.puncture = false;
  for (const w of car.w) {
    w.temp = w.core = w.tIn = w.tMid = w.tOut = temp; w.psi = pressure(c, temp, w === car.w[0] || w === car.w[1] ? 0 : 1); w.wear = wear; w.flat = w.grain = w.blister = w.dirt = 0;
    w.slip = w.lock = w.heat = w.roll = 0; w.puncture = false;
    w.grip = w.base = tempGrip(RUBBER[c], temp) * wearGrip(wear, COMPOUNDS[c].wet);
  }
  car.gripReal = car.gripEst = COMPOUNDS[c].grip * car.w[0].base;
}

// dt: tiempo desde la última vez · env: { air, road, water:[izda, dcha], lane:[izda, dcha], dirt:[izda, dcha] }
// wearK: reparto del desgaste entre las vueltas de la carrera · wearDry: el de una goma de agua en seco, que va por
// kilómetros de verdad (repartido entre 30 vueltas ni se notaba)
export function updateTyres(car, env, dt, wearK, manage, wearDry = wearK) {
  const c = car.tyre.c, C = COMPOUNDS[c], R = RUBBER[c], v = car.v;
  const cool = 0.030 + 0.0017 * v;            // aire: más cuanto más deprisa
  let wear = 0, real = 0, load = 0, temp = 0, wmax = 0;
  for (let j = 0; j < 4; j++) {
    const w = car.w[j], side = j & 1, wat = env.water[side];
    const q = w.heat / dt * (j < 2 ? 1.3 : 0.86), roll = w.roll / dt;       // W de deslizamiento y N·m/s de rodadura
    w.heat = w.roll = 0;
    // superficie: ~4 s; carcasa: ~70 s. La flexión calienta por dentro; el agua enfría mucho por fuera
    const onRoad = w.load > 0 ? 1 : 0;
    // goma de agua sin agua: los tacos se mueven y se cuece por dentro en un par de vueltas (un charco la alivia)
    const arid = C.wet ? clamp((0.22 - wat) / 0.2, 0, 1) : 0;
    // el calor no entra parejo: la caída carga el hombro de dentro, y la presión alta el centro (baja, los dos hombros)
    const ax = j < 2 ? 0 : 1, in_ = clamp((side ? w.lean : -w.lean) * 2.6, -0.2, 0.2), mid = clamp((w.psi / TYRE.psi[ax] - 1) * 0.9, -0.12, 0.12);
    const gain = q * R.heat * 0.00125 * (1 + 0.5 * arid), air = cool * (1 + 3.2 * wat), road = 0.055 * onRoad * (1 + 2.5 * wat), tm = w.temp;
    const zone = (t, share) => clamp(t + dt * (gain * share - (t - env.air) * air - (t - env.road) * road - (t - w.core) * 0.16 - (t - tm) * 0.22), env.air - 5, 190);
    w.tIn = zone(w.tIn, 1 + in_ - mid); w.tMid = zone(w.tMid, 1 + 2 * mid); w.tOut = zone(w.tOut, 1 - in_ - mid);
    w.temp = (w.tIn + w.tMid + w.tOut) / 3;
    // (la llanta le pasa a la carcasa parte del calor del freno)
    w.core += dt * ((w.temp - w.core) * 0.021 + roll * 1.32e-6 * R.heat * (1 + 1.25 * arid) + (w.brakeT - 320) * 0.00022 - (w.core - env.air) * 0.0052 * (1 + 0.8 * wat));
    w.core = clamp(w.core, env.air - 5, 170); w.psi = pressure(c, w.core, ax);
    // desgaste: normalizado para que la media de una carrera sea la de antes (WEAR_K de MGR)
    const cold = clamp((R.opt - 16 - w.core) / 30, 0, 1), hot = clamp((w.core - R.cook) / 14, 0, 1.5);
    const rate = C.wet ? wearK + wearDry * (c === 'W' ? 4.4 : 2.6) * arid : wearK * (1 - 0.5 * wat);
    const dw = rate * C.wear * manage * dt * 0.5 * (SHARE * q / 9200 + (1 - SHARE) * roll / 300000) * (1 + 0.5 * w.grain + 0.8 * hot);
    w.wear = Math.min(1.3, w.wear + dw);
    // graining: aparece resbalando en frío y se limpia sola al desgastar esa capa
    if (!C.wet) w.grain = clamp(w.grain + dt * (cold * R.grain * Math.min(3, q / 9000) * 0.0042) - dw * 5.5 * w.grain, 0, 1);
    if (hot > 0) w.blister = Math.min(1, w.blister + dt * hot * 0.0035);
    // suciedad pegada (marbles, hierba, grava): se va rodando por limpio
    const st = w.surf, get = st === 1 ? 1 : st === 0 ? 0.8 : st === 2 ? 0.25 : env.dirt[side];
    w.dirt = get > w.dirt ? w.dirt + (get - w.dirt) * Math.min(1, dt * v * 0.02) : Math.max(0, w.dirt - dt * v * 0.0035);
    w.water = wat;
    w.base = (tempGrip(R, 0.42 * w.tIn + 0.58 * w.core) + tempGrip(R, 0.42 * w.tMid + 0.58 * w.core) + tempGrip(R, 0.42 * w.tOut + 0.58 * w.core)) / 3 * wearGrip(w.wear, C.wet) * (1 - 0.045 * w.grain) * (1 - 0.07 * w.blister) * (1 - 0.03 * w.flat);
    w.grip = w.base * (1 - 0.055 * w.dirt) * env.lane[side] * wetGrip(c, wat);
    real += w.base * w.load; load += w.load; temp += w.core;
    wear += w.wear; wmax = Math.max(wmax, w.wear);
  }
  car.tyre.wear = 0.5 * wmax + 0.125 * wear;     // manda la peor rueda
  car.tyre.temp = clamp((temp / 4 - 30) / 68, 0, 1.6);
  car.tyre.flat = Math.max(car.w[0].flat, car.w[1].flat);
  car.gripReal = C.grip * real / Math.max(1, load);
}
