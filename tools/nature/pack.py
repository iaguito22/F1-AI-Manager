# Empaqueta texturas CC0 descargadas (Poly Haven / ambientCG) para los mapas naturales.
#   python tools/nature/pack.py <carpeta de descargas> [kit | solo capa capa…]   ->  assets/nature/tex/<capa>_a.jpg (color) y _n.jpg (normal xy + altura)
# Quita la variación de baja frecuencia (la que delata la repetición de lejos) y deja la media de color en tono neutro.
import sys, os, glob, numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '../../assets/nature/tex'); os.makedirs(OUT, exist_ok=True)
L = {  # capa: (origen, desaturar 0..1, aplanar 0..1)
 'grass': ('acg/Grass004', 0, .9), 'meadow': ('acg/Ground037', .1, .75), 'dirt': ('ph/forest_ground_04', .1, .9), 'strata': ('acg/Rock051', .15, .7),
 'cliff': ('ph/rock_face_03', .55, .8), 'scree': ('ph/rocks_ground_01', .25, .95), 'snow': ('ph/snow_02', .3, .9), 'needles': ('ph/forest_leaves_04', .25, .9),
 'litter': ('ph/leaves_forest_ground', .1, .9), 'beech': ('ph/dry_decay_leaves', .15, .9), 'pebbles': ('ph/ganges_river_pebbles', .2, .95), 'crag': ('ph/aerial_rocks_04', .1, .8),
 'soil': ('ph/mud_forest', .1, .9), 'path': ('ph/rocky_trail', .2, .95), 'lawn': ('acg/Grass005', .15, .9), 'forestgreen': ('ph/forrest_ground_01', .1, .85),
 'caliza': ('ph/marble_cliff_01', .25, .7), 'arena': ('ph/coast_sand_01', .1, .9), 'secano': ('ph/dry_ground_rocks', .1, .9) }   # (Punta Serena)
# materiales de construcción (kit.js): carpeta kit/
K = {'silleria': ('ph/medieval_blocks_03', .35, .5), 'mamposteria': ('ph/stacked_stone_wall', .75, .5), 'piedra': ('ph/stone_wall_04', .3, .5), 'enlucido': ('ph/beige_wall_001', .6, .6), 'tabla': ('ph/weathered_brown_planks', .1, .5), 'tablaClara': ('ph/brown_planks_09', .1, .6), 'tablaOscura': ('ph/dark_wooden_planks', .1, .6), 'lajas': ('ph/roof_slates_02', .2, .5), 'teja': ('ph/clay_roof_tiles_02', .25, .4), 'hormigon': ('ph/concrete_wall_006', .7, .6), 'chapa': ('ph/corrugated_iron_02', .6, .7), 'adoquin': ('ph/cobblestone_floor_08', .2, .7), 'grava': ('ph/gravel_floor_02', .1, .8)}
if len(sys.argv) > 2 and sys.argv[2] == 'kit': L = K; OUT = os.path.join(os.path.dirname(__file__), '../../assets/nature/kit'); os.makedirs(OUT, exist_ok=True)
if len(sys.argv) > 3 and sys.argv[2] == 'solo': L = {k: L[k] for k in sys.argv[3:]}
def blur(a, r):
    f = np.fft.rfft2(a, axes=(0, 1)); h, w = a.shape[:2]; y = np.fft.fftfreq(h)[:, None]; x = np.fft.rfftfreq(w)[None]; g = np.exp(-2 * (np.pi * r) ** 2 * (x * x + y * y)); return np.fft.irfft2(f * g[..., None], (h, w), axes=(0, 1))
def one(kv):
    n, (src, des, flat) = kv; d = os.path.join(SRC, src)
    if src.startswith('ph'): f = {k: f'{d}/{k}.jpg' for k in 'anho'}
    else: b = glob.glob(d + '/*_Color.jpg')[0][:-10]; f = {'a': b + '_Color.jpg', 'n': b + '_NormalGL.jpg', 'h': b + '_Displacement.jpg', 'o': b + '_AmbientOcclusion.jpg'}
    rd = lambda p, m: np.asarray(Image.open(p).convert(m).resize((1024, 1024), Image.LANCZOS), np.float64) / 255
    a = rd(f['a'], 'RGB') ** 2.2; m = a.mean((0, 1)); a = a - (blur(a, 90) - m) * flat; a = np.clip(a, 0, 1)
    if os.path.exists(f['o']): a *= (0.55 + 0.45 * rd(f['o'], 'L')[..., None])
    l = a @ [.21, .72, .07]; a = a * (1 - des) + l[..., None] * des
    Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f'{OUT}/{n}_a.jpg', quality=84, subsampling=1)
    im = Image.open(f['h']); h = np.asarray(im.convert('I') if im.mode.startswith('I') else im.convert('L'), np.float64); h = np.asarray(Image.fromarray(h.astype(np.float32)).resize((1024, 1024), Image.BILINEAR)); h = h - blur(h[..., None], 120)[..., 0]; lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / (hi - lo + 1e-6), 0, 1)
    nn = rd(f['n'], 'RGB'); Image.fromarray((np.stack([nn[..., 0], nn[..., 1], h], -1) * 255).astype(np.uint8)).save(f'{OUT}/{n}_n.jpg', quality=88, subsampling=0)
    return n, (m ** (1 / 2.2) * 255).astype(int)
for r in ThreadPoolExecutor(3).map(one, L.items()): print(*r)
