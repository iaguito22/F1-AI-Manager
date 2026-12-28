// Niveles de calidad. Quien construye el mundo recibe la cadena ('low' | 'medium' | 'high' | 'ultra'); lo del render, aquí.
//  dpr máximo de píxeles por punto · msaa muestras · fxaa · ao muestras · mb muestras de desenfoque de movimiento
//  shadow téxeles de cada cascada · far alcance de la última (m) · aniso · env lado del entorno · ssr pasos de los reflejos en mojado · vol pasos de los haces de sol
//  taa lado de la escena respecto a la imagen cuando se reconstruye con los fotogramas anteriores (temporal.js); 0, sin reconstruir y con msaa.
//  Ninguna lo lleva de serie, porque en marcha se ve más blando: lo elige el jugador en Suavizado de bordes («Rápido», aa: 'taa')
export const QUALITY = {
  low: { dpr: 0.85, taa: 0, msaa: 0, fxaa: true, ao: 0, mb: 0, shadow: [1024, 1024, 1024], far: 260, aniso: 4, env: 128, bloom: 4, ssr: 0, vol: 0 },
  medium: { dpr: 1, taa: 0, msaa: 2, fxaa: true, ao: 8, mb: 0, shadow: [1536, 1536, 1536], far: 340, aniso: 8, env: 256, bloom: 5, ssr: 14, vol: 0 },
  high: { dpr: 1.25, taa: 0, msaa: 4, fxaa: true, ao: 10, mb: 8, shadow: [2048, 2048, 2048], far: 420, aniso: 8, env: 256, bloom: 6, ssr: 24, vol: 14 },
  ultra: { dpr: 2, taa: 0, msaa: 4, fxaa: true, ao: 18, mb: 14, shadow: [3072, 3072, 4096], far: 620, aniso: 16, env: 256, bloom: 6, ssr: 34, vol: 24 },
};
export const TAA = 0.8;
export const taaOf = (Q, aa) => (aa === 'auto' ? Q.taa : aa === 'taa' ? TAA : 0);
export const isHigh = (q) => q === 'high' || q === 'ultra';
