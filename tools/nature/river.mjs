// Busca presas: tramos donde el lecho del río queda más de 2 m por debajo del agua que retiene algo aguas abajo. Sin salida = todo bien. Sin navegador.
//   node tools/nature/river.mjs mount|forest
import { register } from 'node:module'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
const R = process.cwd(), url = (p) => pathToFileURL(path.join(R, p)).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(url('vendor/three/build/three.module.js'))}, shortCircuit: true }; return n(s, c); }`));
const THREE = await import('three'), { fitTrack } = await import(url('js/nature/terrain.js')), { parseRelief } = await import(url('js/nature/relief.js')), { RIVERS } = await import(url('js/nature/layout.js')), { PLANS } = await import(url('js/nature/plans.js')), TR = await import(url('js/track.js'));
const id = process.argv[2]; const T = (TR.buildTrack)?.(id); if (!T) { console.log(Object.keys(TR)); process.exit(); }
const b = zlib.gunzipSync(fs.readFileSync(`assets/nature/${id}.bin.gz`)), rel = parseRelief(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), fit = fitTrack(T, rel, PLANS[id]), Y = fit.G;
const cv = new THREE.CatmullRomCurve3(RIVERS[id].pts.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal'), L = cv.getLength(), n = Math.round(L / 5), a = new THREE.Vector3(), t = new THREE.Vector3(), ys = [], st = [];
for (let k = 0; k <= n; k++) { cv.getPointAt(k / n, a); cv.getTangentAt(k / n, t); let m = 1e9; for (let d = -6; d <= 6; d += 3) m = Math.min(m, Y(a.x - t.z * d, a.z + t.x * d)); Y(a.x, a.z); st.push([Math.round(a.x), Math.round(a.z), Math.round(fit.info.s), Math.round(fit.info.e), +fit.info.v.toFixed(1)]); ys.push(m); }
const lv = ys.slice(); for (let k = n - 1; k >= 0; k--) lv[k] = Math.max(lv[k], lv[k + 1]);
for (let k = 0; k <= n; k++) if (lv[k] - ys[k] > 2 || (k && lv[k] === ys[k] && lv[k - 1] - ys[k - 1] > 2)) console.log(k, 'lecho', ys[k].toFixed(1), 'agua', lv[k].toFixed(1), st[k].join(' '));
