// Capturas del visor de piezas: node tools/ciudad/ver.mjs e=mods out=shots/x "v=nombre:x,y,z>x,y,z>fov" … [noche=1] [lod=0]
import fs from 'node:fs'; import { acquireGPU, releaseGPU, serve, launch } from '../lib/gpu.mjs';
const V = process.argv.slice(2).filter((a) => a.startsWith('v=')).map((a) => a.slice(2)), o = Object.fromEntries(process.argv.slice(2).filter((a) => !a.startsWith('v=')).map((a) => a.split('=')));
const out = o.out || 'shots/ver', [W, H] = (o.size || '1600x900').split('x').map(Number); fs.mkdirSync(out, { recursive: true }); await acquireGPU(); const srv = await serve(), b = await launch(); let code = 0;
try {
  const p = await b.newPage({ viewport: { width: W, height: H } }); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 1500)); });
  await p.goto(`${srv.url}tools/ciudad/ver.html?e=${o.e || 'mods'}&noche=${o.noche || 0}${o.sol ? '&sol=' + o.sol : ''}`); const ok = await p.waitForFunction(() => window.listo, null, { timeout: 40000 }).catch(() => null);
  if (ok) for (const v of V) { const [n, r] = v.split(':'), [a, l, f] = r.split('>'); const st = await p.evaluate(([a, l, f, lod]) => { window.LOD = lod; return vista(a, l, f); }, [a.split(',').map(Number), l.split(',').map(Number), +(f || 50), +(o.lod ?? 1)]); await p.screenshot({ path: `${out}/${n}.png` }); console.log(n, JSON.stringify(st)); }
  if (errs.length) { code = 1; console.log([...new Set(errs)].slice(0, 6).join('\n---\n')); }
} finally { await b.close(); srv.close(); releaseGPU(); }
process.exit(code);
