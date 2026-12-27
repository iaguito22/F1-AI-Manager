// Lectura común del contacto para cámara, humo y mezcla. Orden DI, DD, TI, TD.
// Si no hay telemetría individual (p. ej. repeticiones antiguas), usar la geometría del circuito.
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const SURFACE = { road: 0, kerb: 1, grass: 2, gravel: 3, runoff: 4 };
export function surface(T, c, i) {
  const name = c.w?.[i]?.surf;
  if (name != null) {
    switch (name) {
      case 'asphalt': case 'asfalto': case 'road': case 'track': return SURFACE.road;
      case 'kerb': case 'curb': case 'piano': return SURFACE.kerb;
      case 'grass': case 'hierba': case 'sand': return SURFACE.grass;
      case 'gravel': case 'grava': return SURFACE.gravel;
      case 'runoff': case 'escapatoria': return SURFACE.runoff;
    }
  }
  if (c.inPit || !T) return SURFACE.road;
  const s = c.s + (i < 2 ? 1.8 : -1.8), d = c.d + (i % 2 ? -.8 : .8);
  const outside = Math.abs(d) - T.hwAt(s);
  if (outside < -.11) return SURFACE.road;
  if (outside < 1.16 && T.zoneOf[T.idx(s)] >= 0) return SURFACE.kerb;
  if (outside < .5) return SURFACE.road;
  const type = T.surface(s, Math.sign(d));
  return type === 0 ? SURFACE.grass : type === 1 ? SURFACE.gravel : SURFACE.runoff;
}

export function tyreSignals(T, c, out) {
  let kerb = 0, rough = 0, lock = 0, slip = 0, twist = 0, travel = 0, load = 0;
  let left = 0, right = 0;
  for (let i = 0; i < 4; i++) {
    const w = c.w?.[i], surf = surface(T, c, i), n = Math.max(0, w?.load ?? 2100);
    const contact = clamp(n / 1600);
    if (i % 2) right += n; else left += n;
    load += n;
    if (surf === SURFACE.kerb) kerb += .54 * contact;
    if (surf === SURFACE.grass || surf === SURFACE.gravel) rough += .45 * contact;
    lock = Math.max(lock, (w?.lock ?? (i < 2 ? c.lock : 0)) * contact);
    slip = Math.max(slip, Math.abs(w?.slip ?? 0) * contact);
    twist = Math.max(twist, Math.abs(w?.ang ?? c.beta ?? 0) * contact);
    travel = Math.max(travel, Math.abs(w?.susp ?? 0));
  }
  out.kerb = clamp(kerb); out.rough = clamp(rough); out.lock = clamp(lock || 0);
  out.slip = slip; out.twist = twist; out.travel = travel; out.load = load;
  out.transfer = (right - left) / Math.max(1, load);
  return out;
}
