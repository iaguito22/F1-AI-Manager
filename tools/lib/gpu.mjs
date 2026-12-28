// Turnos de GPU entre procesos (varios agentes en la misma máquina, 4 GB de VRAM) y navegador de pruebas.
// 2 plazas para capturas; medir FPS ocupa las dos. Una plaza de un proceso muerto se libera sola.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';

const HOME = process.env.F1_TOOLS || path.join(os.homedir(), '.t3', 'f1-tools');
const SLOTS = 2, MAX_MS = 15 * 60e3;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const held = new Set();
const file = (i) => path.join(HOME, `gpu-${i}.lock`);
function tryLock(i) {
  try { fs.writeFileSync(file(i), JSON.stringify({ pid: process.pid, t: Date.now(), cwd: process.cwd() }), { flag: 'wx' }); held.add(i); return true; }
  catch (e) { if (!['EEXIST', 'EPERM', 'EBUSY'].includes(e.code)) throw e; }
  try {
    const age = Date.now() - fs.statSync(file(i)).mtimeMs; let o = null;
    try { o = JSON.parse(fs.readFileSync(file(i), 'utf8')); } catch { /* a medio escribir */ }
    if (o ? !alive(o.pid) || age > MAX_MS : age > 5000) fs.unlinkSync(file(i));
  } catch { /* se acaba de soltar */ }
  return false;
}
export function releaseGPU() { for (const i of held) { try { fs.unlinkSync(file(i)); } catch { /* ya no está */ } } held.clear(); }
process.on('exit', releaseGPU);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
export async function acquireGPU({ exclusive = false } = {}) {
  fs.mkdirSync(HOME, { recursive: true });
  const t0 = Date.now(); let told = false;
  const need = async (list) => { for (;;) { for (const i of list) if (tryLock(i)) return; if (!told && Date.now() - t0 > 3000) { told = true; console.error('esperando turno de GPU…'); } await wait(400 + Math.random() * 400); } };
  if (exclusive) for (let i = 0; i < SLOTS; i++) await need([i]); else await need([...Array(SLOTS).keys()].reverse());
}

// servidor estático del árbol de trabajo desde el que se ejecuta, en un puerto libre
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { webm: 'video/webm', html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', glb: 'model/gltf-binary', woff2: 'font/woff2' };
export async function serve() {
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT)) { r.writeHead(403).end(); return; }
    fs.readFile(f, (e, d) => { if (e) r.writeHead(404).end(); else r.writeHead(200, { 'content-type': MIME[path.extname(f).slice(1)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(d); });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/`, close: () => { srv.closeAllConnections?.(); srv.close(); } };
}
export function playwright() {
  try { return createRequire(path.join(HOME, 'package.json'))('playwright'); } catch { return createRequire(import.meta.url)('playwright'); }
}
export async function launch(opts = {}) {
  return playwright().chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], ...opts });
}
