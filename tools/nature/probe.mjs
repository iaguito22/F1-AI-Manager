// Alturas del relieve en una cuadrícula: node tools/nature/probe.mjs mount x0 x1 z0 z1 paso
import fs from 'node:fs'; import zlib from 'node:zlib'; import { parseRelief, reliefSampler } from '../../js/nature/relief.js';
const [id, x0, x1, z0, z1, st] = process.argv.slice(2), b = zlib.gunzipSync(fs.readFileSync(`assets/nature/${id}.bin.gz`)), R = parseRelief(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), H = reliefSampler(R);
console.log('z\\x'.padStart(6), Array.from({ length: Math.floor((x1 - x0) / st) + 1 }, (_, i) => String(+x0 + i * st).padStart(5)).join('')); for (let z = +z0; z <= +z1; z += +st) console.log(String(z).padStart(6), Array.from({ length: Math.floor((x1 - x0) / st) + 1 }, (_, i) => H(+x0 + i * st, z).toFixed(0).padStart(5)).join(''));
