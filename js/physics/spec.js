// Ficha técnica del coche. Los equipos no publican estos datos: son estimaciones razonables, ajustadas en
// tools/fisica.test.mjs a lo que se ve en la telemetría pública (frenadas, tracción, g laterales, puntas).
// Unidades SI salvo que se diga. Por eje: [delante, detrás].
export const G = 9.81, RADIUS = 0.36, WHEELBASE = 3.6, FRONT = 0.46;
export const A = (1 - FRONT) * WHEELBASE, B = FRONT * WHEELBASE;
export const TRACK = [0.8, 0.78];              // media vía
export const H = 0.295;                        // altura del centro de masas
export const YAW_I = 1.7, ROLL_I = 0.14, PITCH_I = 1.15;   // inercias / masa (m²): guiñada del coche; balanceo y cabeceo de lo suspendido

export const SUSP = {
  unsprung: [22, 26],                          // rueda, buje y freno (kg)
  corner: [95000, 85000],                      // muelle de cada rueda, medido en la rueda (N/m)
  heave: [130000, 115000],                     // tercer elemento: solo trabaja cuando suben las dos ruedas del eje
  heaveProg: 14,                               // y se endurece al comprimirse (1/m)
  bar: [112000, 88000],                        // barra estabilizadora
  bump: [5200, 5000], rebound: [6600, 6200],   // amortiguador a baja velocidad (N·s/m)
  knee: 0.09, fast: 0.42,                      // a partir de esta velocidad (m/s) se ablanda: baches y pianos
  heaveDamp: [2600, 2400],
  travel: 0.042, stop: 650000, droop: 0.03,    // topes
  rollCentre: [0.018, 0.045],                  // altura del centro de balanceo: esa parte de la fuerza lateral no pasa por los muelles
  anti: [0.045, 0.07],                         // antihundimiento al frenar / al acelerar (tangente de los brazos)
  camber: [0.056, 0.031], camberGain: 0.55,    // caída estática (rad) y la que gana al comprimir (rad/m)
  toe: [-0.0014, 0.0020],                      // convergencia: abierta delante, cerrada detrás (rad)
  ackermann: 0.10,
};

export const TYRE = {
  k: [285000, 300000], c: 750,                 // muelle y amortiguación verticales de la goma
  slipX: 0.105, slipY: [0.079, 0.084],         // deslizamiento del pico: longitudinal y deriva (rad)
  relaxX: 0.20, relaxY: 0.34,                  // metros que rueda hasta dar toda la fuerza
  J: [1.36, 1.70],                             // inercia de giro
  psi: [23.5, 21.5],                           // presión ideal en caliente
};

// Vueltas del motor en cada marcha = velocidad × relación. Marca cada marcha a 12.000 rpm (km/h).
export const GEAR_TOP = [0, 95, 130, 165, 200, 240, 275, 310, 358];
export const RATIO = GEAR_TOP.map((k) => (k ? (12000 * Math.PI / 30) / (k / 3.6 / RADIUS) : 0));
export const ENGINE = {
  J: 0.042, idle: 4200, up: 11850, limit: 12900,
  friction: 62,                                // par de retención con el pie levantado (N·m)
  cut: 0.028, gap: 0.085,                      // corte al subir y tiempo mínimo entre reducciones (s)
  preload: 90, ramp: [0.34, 0.26],             // diferencial: precarga (N·m) y rampas en aceleración y retención
};
// potencia disponible según vueltas: plana arriba (caudal de gasolina limitado) y cae por debajo de 10.500
export const powerAt = (rpm) => rpm >= ENGINE.limit ? 0 : rpm > 12200 ? 1 - (rpm - 12200) * 0.0002 : rpm >= 10500 ? 1 : Math.max(0.3, 1 - (10500 - rpm) * 0.000075);

export const BRAKE = {
  heatCap: [1150, 900],                        // J/K de cada disco
  air: [16, 9], speed: [1.15, 0.5],          // refrigeración parado y por m/s (W/K)
  lag: 0.022, regen: 120000,                   // presión que tarda en subir (s) y lo que se lleva el híbrido (W, eje trasero)
};
// mordiente del carbono: poco en frío, pleno entre 350 y 800 °C, se desvanece pasado de temperatura
export const padMu = (t) => t < 350 ? 0.68 + 0.32 * Math.max(0, (t - 60) / 290) : t < 800 ? 1 : Math.max(0.7, 1 - (t - 800) * 0.00075);

export const AERO_MAP = {
  h0: [0.050, 0.074],                          // altura libre estática en cada eje (m)
  balance: 0.447,                              // reparto delantero en la altura de diseño
  wing: [0.27, 0.23], floor: 0.50,             // quién hace la carga: alerones y suelo
  best: 0.021,                                 // altura en la que el suelo da lo máximo; por debajo se ahoga
  norm: 1.115,                                 // el mapa vale 1 a la altura de una curva rápida
  plank: 1400000,                              // la tabla contra el asfalto (N/m)
};
