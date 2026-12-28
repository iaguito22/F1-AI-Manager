// Fuerza de la goma: fórmula mágica de Pacejka en forma normalizada (pico de valor 1 en deslizamiento 1) y
// deslizamiento combinado por similitud: frenar y girar gastan del mismo agarre, y una rueda bloqueada apenas guía.
const C = 1.48, E = -0.2, BB = 1.6635;

export function magicExact(x) {
  const b = BB * x;
  return Math.sin(C * Math.atan(b - E * (b - Math.atan(b))));
}
// tabla con interpolación: el bucle la llama 52.800 veces por segundo (error < 0,0001)
const TOP = 12, STEPS = 1536, TAB = new Float64Array(STEPS + 2);
for (let k = 0; k <= STEPS + 1; k++) TAB[k] = magicExact(k * TOP / STEPS);
export function magic(x) {
  const u = x < TOP ? x * (STEPS / TOP) : STEPS, i = u | 0, a = TAB[i];
  return a + (TAB[i + 1] - a) * (u - i);
}

// Inversa de la rama creciente (0…1), la que usa el piloto para saber cuánto volante hace falta.
const INV = new Float64Array(66);
for (let k = 0; k <= 64; k++) { let lo = 0, hi = 1; for (let q = 0; q < 40; q++) { const m = (lo + hi) / 2; if (magic(m) < k / 64) lo = m; else hi = m; } INV[k] = hi; }
INV[64] = INV[65] = 1;
export function inverse(y) {
  const a = Math.abs(y);
  if (a >= 0.985) return Math.sign(y) * Math.min(1.35, 0.86 + (a - 0.985) * 1.6);   // cerca del pico ya no gana nada girando más
  const u = a * 64, i = u | 0;
  return Math.sign(y) * Math.min(0.86, INV[i] + (INV[i + 1] - INV[i]) * (u - i));
}

// doblar la carga da menos del doble de fuerza
export const loadMu = (n) => (n > 20000 ? 0.895 : 1.035 - 0.000007 * n);
