// VÃ­deos de la vista previa de Ajustes (assets/ajustes): la misma toma del juego con cada opciÃ³n, para que al cambiarla se vea solo eso.
//   node tools/clips.mjs [solo=q-,agua] [foto=1] [out=carpeta]      foto=1: solo un fotograma de cada uno, en la carpeta temporal
// Hace falta ffmpeg. El reloj y el azar van fijos: todos los vÃ­deos de una toma coinciden fotograma a fotograma.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { acquireGPU, releaseGPU, serve, launch } from './lib/gpu.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
const W = 2560, H = 1440, N = 120, OUT = a.out || 'assets/ajustes', seco = { track: 'coast', cam: 'chase', t: 35 }, recta = { track: 'mount', cam: 'chase', t: 30 }, agua = { track: 'night', cam: 'tcam', t: 20, wx: 'wet', pos: 0 }, noche = { track: 'night', cam: 'chase', t: 14 };
const CLIPS = {
  'q-low': [seco, {}, 'low'], 'q-medium': [seco, {}, 'medium'], 'q-high': [seco], 'q-ultra': [seco, {}, 'ultra'],
  'aa-taa': [seco, { aa: 'taa' }], 'aa-off': [seco, { aa: 'off' }], 'aa-fxaa': [seco, { aa: 'fxaa' }], 'aa-2': [seco, { aa: '2' }], 'aa-4': [seco, { aa: '4' }],
  'sombras-1024': [seco, { shadows: '1024' }], 'sombras-3072': [seco, { shadows: '3072' }], 'ao-no': [seco, { ao: false }], 'recta': [recta], 'mb-no': [recta, { mb: false }], 'rays-no': [recta, { rays: false }],
  'agua': [agua], 'ssr-no': [agua, { ssr: false }], 'lens-no': [agua, { lens: false }], 'brillo': [noche, { bloom: 0 }, 'high', { bloom: 1.5 }],   // (los dos en el mismo vÃ­deo, uno encima de otro)
};
const list = Object.keys(CLIPS).filter((k) => !a.solo || a.solo.split(',').some((s) => k.startsWith(s))), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clips-'));
await acquireGPU(); const srv = await serve(), b = await launch(); fs.mkdirSync(OUT, { recursive: true });
try {
  for (const name of list) {
    if (a.resume && fs.existsSync(path.join(OUT,name + '.webm')) && fs.statSync(path.join(OUT,name + '.webm')).size > 0) continue;
    const D0 = path.join(tmp, name), [S, pr0 = {}, q = 'high', pr1] = CLIPS[name]; for (const pr of pr1 ? [pr0, pr1] : [pr0]) {
    const p = await b.newPage({ viewport: { width: W, height: H } }), D = D0 + (pr === pr1 ? '-b' : ''); fs.mkdirSync(D); p.on('pageerror', (e) => console.log(name, 'ERROR', e.message));
    await p.addInitScript((v) => {
      localStorage.setItem('ngp-ui-v1', JSON.stringify({ vig: false, ...v })); let s = 12345; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; window.__seed = (n) => { s = n; };
      const raf = requestAnimationFrame.bind(window), now = performance.now.bind(performance); window.requestAnimationFrame = (f) => (f.name === 'loop' ? (window.__loop = f, 0) : raf(f)); performance.now = () => window.__vt ?? now();
    }, pr);
    await p.goto(srv.url + '?' + new URLSearchParams({ track: S.track, autostart: 'RACE', laps: '10', seed: '5', wx: S.wx || 'dry', q })); await p.waitForFunction(() => window.__app && window.__sim?.session && window.__loop, null, { timeout: 90000 });
    await p.evaluate(({ t, cam, pos = 2 }) => {
      window.__vt = 1e6; __render.busy = () => false; __render.sent = () => {}; __seed(777); for (let i = 0; i < t * 60; i++) __app.stepOnce();
      __dir.setAuto(false); __dir.focus = __sim.raceOrder[pos]; __dir.type = cam; __dir.first = true; for (let i = 0; i < 40; i++) { __vt += 1000 / 60; __loop(__vt); }
    }, S);
    console.log(name, await p.evaluate(() => [__renderer.domElement.width, __renderer.domElement.height]));
    const n = a.foto ? 1 : N; for (let i = 0; i < n; i += 4) {
      const f = await p.evaluate(({ m, w, h }) => { const c = document.createElement('canvas'), g = c.getContext('2d'), o = []; c.width = w; c.height = h; g.imageSmoothingQuality = 'high'; for (let k = 0; k < m; k++) { __vt += 1000 / 60; __loop(__vt); g.drawImage(__renderer.domElement, 0, 0, w, h); o.push(c.toDataURL('image/png').split(',')[1]); } return o; }, { m: Math.min(4, n - i), w: W, h: H });
      f.forEach((x, k) => fs.writeFileSync(path.join(D, String(i + k).padStart(3, '0') + '.png'), Buffer.from(x, 'base64')));
    }
    await p.close(); if (a.foto) console.log(path.join(D, '000.png')); }
    if (a.foto) continue;
    const out = path.join(OUT, name + '.webm');
    const still = path.join(D0, 'still.png');
    if (pr1) execFileSync('ffmpeg', ['-y','-loglevel','error','-i',path.join(D0,'060.png'),'-i',path.join(D0+'-b','060.png'),'-filter_complex','vstack',still]);
    else fs.copyFileSync(path.join(D0, '060.png'), still);
    execFileSync('ffmpeg', ['-y','-loglevel','error','-i',still,'-c:v','libwebp','-lossless','1','-compression_level','3',path.join(OUT,name + '.webp')]);
    for (let crf = +(a.crf || 12); ; crf += 3) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '60', '-i', path.join(D0, '%03d.png'), ...(pr1 ? ['-framerate', '60', '-i', path.join(D0 + '-b', '%03d.png')] : []), pr1 ? '-filter_complex' : '-vf', (pr1 ? 'vstack,' : '') + 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libsvtav1', '-svtav1-params', 'lp=8', '-crf', String(crf), '-preset', '7', '-g', '60', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', out], { stdio: 'ignore' });
    if (fs.statSync(out).size < 90e6 || crf >= 27) { console.log('CRF',crf); break; }
    }
    for (const d of [D0, D0 + '-b']) fs.rmSync(d, { recursive: true, force: true }); console.log(out, (fs.statSync(out).size / 1e6).toFixed(2), 'MB');
  }
} finally { await b.close(); srv.close(); releaseGPU(); if (!a.foto) fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit(0);
