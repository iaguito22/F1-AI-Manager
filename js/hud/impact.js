import { DEFAULTS } from '../settings.js';

// Medianas de tres pasadas de tools/impact.mjs, una sola opción modificada cada vez.
// AMD Radeon integrada, 1920 × 1080, T-Cam en Punta Serena. SSR y gotas con lluvia.
const fps = {
  res: {"1": 32.5, "0.5": 65.1, "0.65": 49, "0.8": 44.7, "1.25": 22.4},
  aa: {"2": 35.8, "4": 31.6, "auto": 32.2, "off": 40.6, "taa": 40.8, "fxaa": 41.6},
  shadows: {"1024": 31.7, "2048": 31.6, "3072": 31.6, "auto": 31.1},
  ao: {"true": 30.8, "false": 33},
  mb: {"true": 32.4, "false": 32.5},
  rays: {"true": 31.1, "false": 32.5},
  fps: {"no": 32.2, "fps": 33, "full": 33},
  bloom: {"0": 33.9, "1": 33.3, "1.5": 32.8},
  vig: {"true": 33.3, "false": 32.5},
  bright: {"1": 34.1, "0.6": 31.6, "1.5": 32.3},
  contrast: {"1": 33.3, "0.8": 33.1, "1.2": 33.9},
  sat: {"0": 33.3, "1": 33.2, "2": 33.3},
  cap: {"0": 32.5, "30": 30, "60": 32.5, "90": 33.8, "120": 33.3},
  quality: {"high": 33.3, "low": 58.1, "medium": 38.3, "ultra": 30.5},
  ssr: {"true": 29.9, "false": 31.1},
  lens: {"true": 29, "false": 28.9},
};

export function fpsDelta(key, value) {
  const row = fps[key];
  if (!row) return '';
  const base = key === 'quality' ? 'high' : DEFAULTS[key];
  const pct = n => 100 * (n / row[base] - 1);
  // Los deslizadores cambian uniformes del mismo shader. Se muestra el intervalo
  // medido en sus extremos, sin inventar mediciones para los pasos intermedios.
  if (['bloom', 'bright', 'contrast', 'sat'].includes(key)) {
    const changes = Object.values(row).map(pct);
    const lo = Math.min(...changes), hi = Math.max(...changes);
    const text = Math.max(-lo, hi) < 5 ? '≈0 %' : Math.round(lo) + ' a ' + Math.round(hi) + ' %';
    return `<span class="fpsDelta" title="Variación medida en todo el recorrido">${text}</span>`;
  }
  if (value === base) return '<span class="fpsDelta">Base</span>';
  const delta = pct(row[value]);
  if (!Number.isFinite(delta)) return '';
  const change = Math.abs(delta) < 5 ? 0 : Math.round(delta);
  const css = change > 0 ? 'gain' : change < 0 ? 'loss' : '';
  return `<span class="fpsDelta ${css}">${change > 0 ? '+' : change ? '' : '≈'}${change} %</span>`;
}
