# Descarga materiales CC0 de Poly Haven y arma las tiras de superficies de la ciudad (js/city/surf.js):
#   assets/city/surf_a.webp  color      · assets/city/surf_b.webp  normal xy + rugosidad   (una capa de 512 px bajo otra)
#   js/city/surfInfo.js      nombre, tamaño real en metros y color medio (lineal) de cada capa
# Uso: python tools/ciudad/texturas.py <carpeta de caché>
import sys, os, json, io, urllib.request, math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
S = 512; CACHE = sys.argv[1]; os.makedirs(CACHE, exist_ok=True)
LAYERS = [('plaster', 'white_plaster_02'), ('smooth', 'painted_plaster_wall'), ('ashlar', 'stone_tile_wall'), ('brick', 'brick_wall_006'),
  ('concrete', 'concrete_wall_006'), ('tile', 'clay_roof_tiles_02'), ('gravel', 'gravel_concrete'), ('bitumen', 'bitumen'),
  ('pavers', 'concrete_pavers_02'), ('cobble', 'square_cobblestone'), ('granite', 'granite_tile_03'), ('corrugated', 'corrugated_iron'),
  ('cliff', 'marble_cliff_03'), ('rock', 'rock_face_03'), ('ripples', 'aerial_beach_01'), ('rustic', 'rustic_stone_wall_02'),
  ('wood', 'weathered_planks'), ('azulejo', None), ('calcada', None)]
def get(url, js=False):
    f = os.path.join(CACHE, url.split('//')[1].replace('/', '_').replace('?', '_'))
    if not os.path.exists(f):
        d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=60).read()
        open(f, 'wb').write(d)
    d = open(f, 'rb').read(); return json.loads(d) if js else d
def img(b): return Image.open(io.BytesIO(b)).convert('RGB').resize((S, S), Image.LANCZOS)
def load(a):
    F = get(f'https://api.polyhaven.com/files/{a}', True); I = get(f'https://api.polyhaven.com/info/{a}', True)
    pick = lambda *ks: next(F[k]['1k']['jpg']['url'] for k in ks if k in F)
    c = img(get(pick('Diffuse'))); n = np.asarray(img(get(pick('nor_gl')))); r = np.asarray(img(get(pick('Rough', 'rough'))))
    return np.asarray(c), np.dstack([n[..., 0], n[..., 1], r[..., 0]]), I['dimensions'][0] / 1000
def from_height(h, k):   # normal desde un mapa de alturas (que repite)
    gx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    l = np.sqrt(gx * gx + gy * gy + 1); return (gx / l * .5 + .5) * 255, (gy / l * .5 + .5) * 255
def azulejo():           # 4x4 azulejos de 14 cm con motivo azul de simetría cuádruple (blanco donde no hay dibujo)
    n = S // 4; y, x = np.mgrid[0:n, 0:n] / n - .5; ax, ay = np.abs(x), np.abs(y); r = np.hypot(ax, ay); a = np.arctan2(ay, ax)
    q = np.hypot(.5 - ax, .5 - ay)
    m = np.clip(1 - np.abs(r - .30 - .07 * np.cos(4 * a)) / .035, 0, 1) + np.clip((.13 * (1 + .45 * np.cos(8 * a)) - r) / .02, 0, 1)
    m += np.clip(1 - np.abs(q - .20) / .03, 0, 1) + np.clip((.09 - q) / .02, 0, 1) + np.clip(1 - (np.abs(ax - ay) + .6 * np.abs(r - .5)) / .03, 0, 1) * .6
    m = np.clip(m, 0, 1); j = np.clip((np.maximum(ax, ay) - .485) / .012, 0, 1)
    rng = np.random.default_rng(3); C = np.zeros((S, S, 3)); H = np.zeros((S, S))
    for i in range(4):
        for k in range(4):
            t = rng.uniform(.92, 1.04); c = np.array([238, 236, 226]) * t; b = np.array([38, 74, 140]) * rng.uniform(.85, 1.2)
            z = c * (1 - m[..., None]) + b * m[..., None]; z = z * (1 - j[..., None]) + np.array([150, 146, 136]) * j[..., None]
            C[i*n:(i+1)*n, k*n:(k+1)*n] = z; H[i*n:(i+1)*n, k*n:(k+1)*n] = (1 - j) + x * rng.uniform(-.25, .25) + y * rng.uniform(-.25, .25)
    nx, ny = from_height(H, 1.2); return np.clip(C, 0, 255).astype('u1'), np.dstack([nx, ny, np.full((S, S), 50) + (H < .5) * 150]).astype('u1'), .56
def calcada():           # calçada portuguesa: teselas de caliza de 6 cm con olas de basalto negro
    n = 40; c = S / n; rng = np.random.default_rng(5); y, x = np.mgrid[0:S, 0:S]
    jx = rng.uniform(-.28, .28, (n, n)); jy = rng.uniform(-.28, .28, (n, n)); best = np.full((S, S), 9.); sec = np.full((S, S), 9.); idx = np.zeros((S, S), int)
    gx, gy = (x / c).astype(int), (y / c).astype(int)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            i, k = (gx + a) % n, (gy + b) % n; d = np.maximum(np.abs(gx + a + .5 + jx[k, i] - x / c), np.abs(gy + b + .5 + jy[k, i] - y / c))
            lt = d < best; sec = np.where(lt, best, np.minimum(sec, d)); idx = np.where(lt, k * n + i, idx); best = np.where(lt, d, best)
    edge = np.clip((sec - best) / .16, 0, 1); cx, cy = (idx % n + .5) / n, (idx // n + .5) / n
    wave = np.sin((cy + .16 * np.sin(cx * 2 * math.pi)) * 2 * math.pi * 2) > 0
    t = rng.uniform(.82, 1.12, n * n)[idx]; C = np.where(wave[..., None], np.array([206, 200, 186]), np.array([62, 62, 66])) * t[..., None]
    C = C * (edge[..., None] * .55 + .45); nx, ny = from_height(edge, 1.0)
    return np.clip(C, 0, 255).astype('u1'), np.dstack([nx, ny, 190 - edge * 50]).astype('u1'), 2.4
with ThreadPoolExecutor(8) as ex: R = list(ex.map(lambda l: load(l[1]) if l[1] else {'azulejo': azulejo, 'calcada': calcada}[l[0]](), LAYERS))
os.makedirs('assets/city', exist_ok=True)
Image.fromarray(np.vstack([r[0] for r in R])).save('assets/city/surf_a.webp', quality=86, method=6)
Image.fromarray(np.vstack([r[1] for r in R])).save('assets/city/surf_b.webp', quality=88, method=6)
info = []
for (n, a), (c, _, m) in zip(LAYERS, R):
    l = ((c / 255.) ** 2.2).mean((0, 1)); info.append({'n': n, 'm': round(m, 2), 'avg': [round(float(v), 4) for v in l]}); print(n, a, round(m, 2), info[-1]['avg'])
open('js/city/surfInfo.js', 'w', encoding='utf8').write('// Generado por tools/ciudad/texturas.py: capas de assets/city/surf_*.webp (m: metros por repetición; avg: color medio lineal)\nexport const SURF = ' + json.dumps(info) + ';\n')
