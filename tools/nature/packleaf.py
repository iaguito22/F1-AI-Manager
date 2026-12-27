# Tarjetas de follaje y cortezas -> assets/nature/leaf/<n>_a.jpg (color, extendido más allá del borde) y _n.jpg (R,G normal; B recorte)
import sys, os, glob, numpy as np
from PIL import Image
src = sys.argv[1]; out = 'assets/nature/leaf'; os.makedirs(out, exist_ok=True); N = 512
def dilate(rgb, a):
    c = rgb * a[..., None]; acc = c.copy(); w = a.copy(); r = rgb.copy(); r[a < .02] = 0
    lv = [(c, a)]
    while lv[-1][0].shape[0] > 1: p, q = lv[-1]; f = lambda x: (x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4; lv.append((f(p), f(q)))
    p, q = lv[-1]
    for c2, a2 in lv[-2::-1]:
        up = lambda x: np.repeat(np.repeat(x, 2, 0), 2, 1); pu, qu = up(p), up(q); k = np.clip(a2 * 1.0, 0, 1)[..., None]; base = pu / np.maximum(qu, 1e-6)[..., None]; col = c2 / np.maximum(a2, 1e-6)[..., None]; m = col * k + base * (1 - k); p, q = m, np.ones_like(a2)
    return p
for f in sorted(glob.glob(src + '/leaf/*_a.png')):
    n = os.path.basename(f)[:-6]; A = np.asarray(Image.open(f).convert('RGBA').resize((N, N), Image.BOX)).astype(float) / 255; al = A[..., 3]
    col = dilate(A[..., :3], al); Image.fromarray((np.clip(col, 0, 1) * 255).astype('uint8')).save(f'{out}/{n}_a.jpg', quality=88)
    M = np.asarray(Image.open(f[:-6] + '_n.png').convert('RGBA').resize((N, N), Image.BOX)).astype(float) / 255; nm = dilate(M[..., :3], M[..., 3]); nm[..., 2] = al; Image.fromarray((np.clip(nm, 0, 1) * 255).astype('uint8')).save(f'{out}/{n}_n.jpg', quality=90, subsampling=0); print(n, round(al.mean(), 2))
if len(sys.argv) > 2 and sys.argv[2] == 'hojas': sys.exit()   # solo las tarjetas, sin las cortezas
def g(d, *k): return next(p for p in sorted(glob.glob(d + '/*')) if any(p.endswith(x) for x in k))
for n, d, gain in (('barkSpruce', 'ph/bark_brown_02', .95), ('barkPine', 'ph/pine_bark', 1), ('barkBeech', 'ph/bark_willow_02', 1), ('barkPlane', 'ph/bark_platanus', 1), ('barkBirch', 'acg/Bark007', 1)):
    d = src + '/' + d; c = Image.open(g(d, '/a.jpg', '\\a.jpg', '_Color.jpg')).convert('RGB').resize((N, N), Image.LANCZOS); c.save(f'{out}/{n}_a.jpg', quality=88); m = np.asarray(Image.open(g(d, '/n.jpg', '\\n.jpg', '_NormalGL.jpg')).convert('RGB').resize((N, N), Image.LANCZOS)).copy(); m[..., 2] = 255; Image.fromarray(m).save(f'{out}/{n}_n.jpg', quality=90, subsampling=0)
