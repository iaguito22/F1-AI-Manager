// La autopista elevada de Bahía Neón: tablero, tiras de luz en los cantos, pilares y rampas macizas. La pista, los muros y
// las vallas los dibuja world.js como en cualquier tramo; aquí va lo que los sostiene.
import { Geo, M } from './geo.js';
import { led } from './landNoor.js';

export const CANTO = 1.7;                                 // del asfalto a la cara de abajo del tablero
/** ¿Cae (x, z) sobre la calzada de abajo o su acera? (para no plantar pilares en ella) */
export const sobrePista = (T, x, z, m = 1.8) => {
  for (let i = 0; i < T.N; i += 3) { if (T.over[i]) continue; const dx = x - T.x[i], dz = z - T.z[i]; if (dx * dx + dz * dz > 900) continue; const d = dx * T.lx[i] + dz * T.lz[i], u = dx * T.tx[i] + dz * T.tz[i]; if (Math.abs(u) < 3 && Math.abs(d) < T.barrier(i * T.ds, d) + m) return true; }
  return false;
};
export function viaducto(T, world, L) {
  const [a, b] = T.meta.over, parts = [], P = [0, 0, 0], at = (s, d, h) => { T.pos(s, d, P); return [P[0], P[1] + h, P[2]]; }, pilares = [];
  const con = M('#8d9096', { l: 'concrete', r: 0.9 }), con2 = M('#767a80', { l: 'concrete', r: 0.9 }), muro = M('#7f7a72', { l: 'ashlar', r: 0.92 }), junta = M('#2c2f33', { r: 0.8 }), cian = led('#27d8ff', 0), mag = led('#ff2f8e', 0), tubo = led('#ffd9a0', 0);
  const W = (s, side) => side * (T.barrier(s, side) + 0.75), suelo = (s, d) => { T.pos(s, d, P); return L.G(P[0], P[2]) - 0.6; };
  let G = new Geo().pal(0, 1), last = a - 99; const paso = 4;
  for (let s = a - 8; s < b + 8; s += paso) {
    const e = s + paso, hs = T.lerp(T.y, s) - T.lerp(T.yb, s), he = T.lerp(T.y, e) - T.lerp(T.yb, e), alto = Math.max(hs, he), macizo = alto < 4.6;
    for (const side of [1, -1]) {
      const d0 = W(s, side), d1 = W(e, side), q = (p1, p2, p3, p4) => (side > 0 ? G.quad(p2, p1, p4, p3) : G.quad(p1, p2, p3, p4));
      if (alto > 0.25) {                                  // canto con su tira de luz: cian por fuera de la bahía, magenta hacia el barrio
        G.use(con); q(at(s, d0, -0.75), at(e, d1, -0.75), at(e, d1, 0.55), at(s, d0, 0.55)); G.quad(...(side > 0 ? [at(s, d0, 0.55), at(e, d1, 0.55), at(e, d1 - 0.35, 0.55), at(s, d0 - 0.35, 0.55)] : [at(e, d1, 0.55), at(s, d0, 0.55), at(s, d0 + 0.35, 0.55), at(e, d1 + 0.35, 0.55)]));
        G.use(side > 0 ? cian : mag).bar(at(s, d0 + side * 0.06, -0.42), at(e, d1 + side * 0.06, -0.42), 0.075, 4);
      }
      if (macizo) { if (alto > 0.25) { G.use(muro); const g0 = suelo(s, d0), g1 = suelo(e, d1), p = at(s, d0, -0.75), r = at(e, d1, -0.75); q([p[0], Math.min(g0, p[1]), p[2]], [r[0], Math.min(g1, r[1]), r[2]], r, p); } continue; }
      // voladizo y costado del cajón
      const k0 = side * 5, u0 = at(s, d0, -0.75), u1 = at(e, d1, -0.75), v0 = at(s, k0, -1.05), v1 = at(e, k0, -1.05), w0 = at(s, side * 4.2, -CANTO), w1 = at(e, side * 4.2, -CANTO);
      G.use(con); q(v0, v1, u1, u0); G.use(con2); q(w0, w1, v1, v0);
    }
    if (macizo) continue;
    G.use(con2).quad(at(s, 4.2, -CANTO), at(e, 4.2, -CANTO), at(e, -4.2, -CANTO), at(s, -4.2, -CANTO)); if (Math.round((s - a) / paso) % 9 === 0) for (const side of [1, -1]) G.use(junta).bar(at(s, side * 5.1, -1.04), at(s, W(s, side) - side * 0.2, -0.76), 0.06, 4);
    if (Math.round((s - a) / paso) % 5 === 2) G.use(tubo).bar(at(s, -1.4, -CANTO - 0.07), at(s, 1.4, -CANTO - 0.07), 0.06, 4);   // luz bajo el tablero
    // pilares: un fuste con cabeza en ménsula, cada ~30 m, nunca sobre la calle de abajo
    if (s - last >= 30 && alto > 5) {
      const p = at(s, 0, -CANTO), i = T.idx(s); if ([[0, 0], [2.4, 0], [-2.4, 0], [0, 2], [0, -2]].some(([u, w]) => sobrePista(T, p[0] + u, p[2] + w))) continue;
      const g = L.G(p[0], p[2]) - 0.8, yaw = Math.atan2(-T.lz[i], T.lx[i]); G.at(p[0], 0, p[2], yaw); G.use(con2).box(-1.7, g, -1.05, 1.7, p[1] - 1.7, 1.05, 'FBLR'); G.use(con).box(-2.3, g, -1.6, 2.3, g + 1.3, 1.6);
      G.use(con2); for (const f of [1, -1]) { const z = 1.05 * f, A = [[-1.7, p[1] - 1.7, z], [1.7, p[1] - 1.7, z], [4.2, p[1] + 0.05, z], [-4.2, p[1] + 0.05, z]]; G.poly(f > 0 ? A : A.slice().reverse()); G.quad(...(f > 0 ? [[1.7, p[1] - 1.7, 1.05], [1.7, p[1] - 1.7, -1.05], [4.2, p[1] + 0.05, -1.05], [4.2, p[1] + 0.05, 1.05]] : [[-1.7, p[1] - 1.7, -1.05], [-1.7, p[1] - 1.7, 1.05], [-4.2, p[1] + 0.05, 1.05], [-4.2, p[1] + 0.05, -1.05]])); }
      for (const u of [-1.74, 1.74]) for (const z of [-0.7, 0.7]) G.use(pilares.length % 2 ? mag : cian).bar([u, g + 1.6, z], [u, p[1] - 2.0, z], 0.05, 4); G.reset();
      world.addOccluder(p[0], p[2], 1.8, 1.2, yaw, g, p[1]); pilares.push([p[0], g + 0.8, p[2], yaw]); last = s;
    }
    if (G.v > 24000) { parts.push(G); G = new Geo().pal(0, 1); }
  }
  parts.push(G); return { parts, pilares };
}
