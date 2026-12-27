// perfil del terreno bajo la pista: node tools/nature/peek.mjs mount
import fs from 'node:fs'; import zlib from 'node:zlib'; import { buildTrack } from '../../js/track.js'; import { parseRelief, reliefSampler } from '../../js/nature/relief.js';
const id = process.argv[2], T = buildTrack(id), b = zlib.gunzipSync(fs.readFileSync(`assets/nature/${id}.bin.gz`)), R = parseRelief(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), H = reliefSampler(R);
let o = ''; for (let s = 0; s < T.L; s += 10) { const i = T.idx(s), d = H(T.x[i], T.z[i]) - T.y[i]; if (d < -4) o += `${s}:${d.toFixed(0)} `; } console.log(o);
