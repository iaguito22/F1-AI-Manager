// Árboles del puerto. La estructura de madera, común a los dos niveles,
// determina los centros de las masas de hojas, también para los impostores.
import * as THREE from 'three';
import { Geo } from './flora.js';
import { rng, clamp, lerp } from './noise.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const polar = (a, r, h) => v(r * Math.cos(a), h, r * Math.sin(a));

export function zelkova(o, lod, seed) {
  const g = new Geo(), { H, R, trunk: width, bark } = o;
  const low = lod === 1, shadow = lod === 2, simple = low || shadow;
  const r = rng(seed), detail = rng(seed + 83);
  const reach = R / 10, fork = H * (o.y0 - r() * .075), tilt = r() * 6.28;
  const at = h => polar(tilt + Math.sin(h * .42) * .91, h * .096, h);
  const stem = [-.78, .12, .62, 1.48, fork * .6, fork, fork + .13 * H, fork + .32 * H].map(at);
  g.tube(stem.slice(0, 4), width * 1.74, width, shadow ? 4 : low ? 6 : 13, bark, 2, p => clamp(.51 + p.y * .38, .32, .94));
  g.tube(stem.slice(3), width, width * .26, shadow ? 4 : low ? 6 : 11, bark, 2, p => .92 - .43 * p.y / H);
  if (!simple) for (let k = 0; k < 10; k++) {
    const a = k * .628 + detail() * .28, l = width * (2.5 + detail() * 3);
    g.tube([at(1.7 * detail()), polar(a, width, .44), polar(a + .21, l * .62, .05),
      polar(a, l, -.28)], width * .65, .025, 6, bark, 1, .61);
  } else if (shadow) for (let k = 0; k < 30; k++) detail();
  if (!simple && seed%2 && width>.32) {
    // Tallos trepadores que se ciñen al pie del tronco.
    for (let j=0;j<3;j++) {
      const curve=[];
      for(let m=0;m<21;m++){
        const h=.14+m*.14, a=j*2.1+h*.83+.12*Math.sin(m*1.8);
        const point=at(h).add(polar(a,width*(1.09+.59*clamp(1-h)),0));
        curve.push(point);
        if(m%2) {
          const tip=point.clone().add(polar(a,.22,.21));
          g.card([point,tip],.35,o.leaf[0],.47,.24,(q,y,n)=>n.copy(q).setY(.42).normalize(),()=>.7,.32);
        }
      }
      g.tube(curve,.026,.008,3,bark,1,.42);
    }
  }
  // Cuatro guías curvas nacen a distintas alturas. Cada rama se une a la
  // guía más cercana en dirección y altura, en lugar de salir del eje central.
  const guides = [], shape = rng(seed + 787);
  for (let j = 0; j < 4; j++) {
    const a = tilt + 1.57 * j + .47 * shape();
    const base = stem[4].clone().lerp(stem[5], .37 + .21 * j);
    const p = base.clone().add(polar(a - .45, R * .084, H * (.067 + .08 * shape())));
    const q = p.clone().add(polar(a + .45, R * (.08 + .125 * shape()), H * (.09 + .095 * shape())));
    const end = q.clone().add(polar(a, R * .1, H * (.093 + .075 * shape())));
    const line = new THREE.CatmullRomCurve3([base, p, q, end]).getPoints(9);
    g.tube(shadow ? [base, p, q, end] : line, width * (.55 + .22 * shape()), width * .12, simple ? 4 : 8, bark, 1, .67, .09);
    guides.push({ a, line });
  }
  for (let i = 0; i < o.limbs; i++) {
    const f = (i + r() * .7) / o.limbs, a = tilt + i * 2.4 + r() * .51;
    const h = fork + (H - fork) * (.17 + .79 * f);
    const guide = guides.reduce((prev, item) => Math.cos(item.a - a) > Math.cos(prev.a - a) ? item : prev);
    const base = guide.line[1 + Math.floor(8 * (.67 * f + .33 * shape()))];
    const span = R * (.61 + r() * .28) * Math.sqrt(1 - f * f);
    const end = polar(a, span, h).addScaledVector(polar(tilt, R, 0), .095);
    const mid = base.clone().lerp(end, .32).add(polar(a + 1.57, (r() - .5) * reach * 2, reach * (.45 + r())));
    const knee = mid.clone().lerp(end, .61).add(polar(a - 1.32, reach * .65, -reach * .46));
    const arm = [base, mid, knee, end], w = width * (.295 - f * .17);
    g.tube(simple ? arm : new THREE.CatmullRomCurve3(arm).getPoints(o.clearStem ? 6 : 9), w, w * .11, simple ? 3 : o.clearStem ? 5 : 6, bark, 1, .62, .13);
    // Ramas bajas secas que todavía conservan las horquillas.
    const bare = i === 5;
    const sprays = Math.ceil(5 + reach * 2);
    for (let j = 0; j < sprays; j++) {
      const t = (j + .5) / sprays, q = t * 2, k = Math.floor(q) + 1;
      const start = arm[k].clone().lerp(arm[k + 1], q % 1);
      const b = a + (j % 2 ? 1 : -1) * (.49 + r() * 1.13);
      const p = start.clone().add(polar(b, R * (.12 + r() * .18), reach * (r() * 3 - .5)));
      const bend = start.clone().lerp(p, .56).add(polar(b - .7, reach * .32, reach * .55));
      if (!simple || bare) g.tube([start, bend, p], w * .29, .014, o.clearStem ? 3 : 4, bark, 1, .6, .32);
      if (bare) continue;
      const scale = .69 + .5 * r(), layer = o.leaf[Math.floor(r() * o.leaf.length)];
      const spread = Math.max(1.09, reach * 1.13) * scale;
      const light = clamp(.4 + .44 * p.y / H + .23 * span / R + .17 * (r() - .5));
      const normal = (point, plane, n) => {
        n.copy(point).sub(p).normalize().addScaledVector(point, .48 / R);
        n.y += .12 - .24 * (H - p.y) / H;
        n.addScaledVector(plane, n.dot(plane) < 0 ? -.38 : .38).normalize();
      };
      const shade = point => light * clamp(.19 + .71 * point.distanceTo(p) / spread, .2, 1);
      const count = low ? o.bunches : o.bunches * 3;
      for (let m = 0; m < count; m++) {
        const angle = b + m * 2.4, dir = polar(angle, .64 + detail() * .44, detail() * 1.66 - .88);
        const length = o.card * (.79 + detail() * .32) * (low ? 1.51 : .96);
        const root = p.clone().addScaledVector(dir, spread * (.35 + .76 * detail()) - length * .29);
        if (!simple && !o.clearStem && m % 3 === 0) {
          const node = p.clone().lerp(root,.44).addScaledVector(dir,.08);
          g.tube([p, node, root], .021 * scale, .006, 3, bark, 1, .64, .42);
        }
        const tip = root.clone().addScaledVector(dir, length);
        tip.y -= length * .22;
        const arc = root.clone().lerp(tip, .48);
        arc.y += length * .18;
        const roll = detail() * 2.9;
        g.card(simple ? [root, tip] : [root, arc, tip], length, layer, roll, .39, normal, shade, .91);
        if (!low && m % 2 === 0)
          g.card(shadow ? [root, tip] : [root, arc, tip], length * .84, layer, roll + 1.37, .31, normal, shade, .84);
      }
    }
  }
  return g.build();
}

export function bamboo(o, lod, seed) {
  const g = new Geo(), r = rng(seed), leaf = rng(seed + 18);
  for (let k = 0; k < (lod ? 10 : 16); k++) {
    const a = k * 2.4, h = o.H * (.68 + .36 * r()), b = r() * 1.5;
    const first = g.t.length;
    const cane = t => polar(a, b + t * t * 1.65, h * t);
    g.tube([cane(-.09), cane(.38), cane(.71), cane(1)], .072, .023, lod ? 3 : 6, o.bark, 1, .8, .26);
    const nodes = g.t.length;
    if (!lod) for (let j = 1; j < 17; j++)
      g.tube([cane(j / 20), cane(j / 20 + .002)], .083 - .0026 * j, .077 - .0026 * j, 6, o.bark, 1, .43);
    // Identificar entrenudos y anillos en el canal de flexión de la madera.
    for(let i=first+2;i<g.t.length;i+=4) g.t[i] = i<nodes ? 2 : 3;
    for (let j = 0; j < (lod ? 7 : 16); j++) {
      const t = lerp(.38, 1, j / (lod ? 7 : 16)), x = cane(t);
      const y = x.clone().add(polar(j * 2.4 + a, .65 + leaf() * 1.1, leaf() * .86));
      const z = y.clone().add(polar(j * 2.4 + a, .45, -.39));
      if (!lod) g.tube([x,y], .017, .004, 3, o.bark, 1, .74, .41);
      g.card([x, y, z], lod ? 1.37 : 1.08, o.leaf[0], leaf() * 2, .37,
        (p, plane, n) => n.copy(p).setY(1).add(plane).normalize(), () => .48 + t * .48, 1.21);
    }
  }
  return g.build();
}
