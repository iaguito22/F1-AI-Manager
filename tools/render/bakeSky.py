"""Prepara un cielo HDR (equirrectangular, Poly Haven «puresky») para el juego:
  python tools/render/bakeSky.py entrada.hdr salida/nombre [ancho]
Guarda solo la mitad de arriba en una curva logarítmica de 8 bits (webp) y mide con el HDR entero dónde está el sol, cuánta
luz da y cuánta da el cielo (json), sin el disco del sol: lo dibuja y lo ilumina el motor. Necesita ffmpeg, numpy y Pillow."""
import sys, json, subprocess, os
import numpy as np
from PIL import Image
src, out, W = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 4096
def read():
    # (sin filtro de escala: el de ffmpeg recorta a 1 los valores HDR)
    head = open(src, 'rb').read(4096); dim = [l for l in head.split(b'\n') if l.startswith(b'-Y')][0].split(); h, w = int(dim[1]), int(dim[3])
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-pix_fmt', 'gbrpf32le', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).reshape(3, h, w)
    return np.stack([a[2], a[0], a[1]], -1)
FULL = read()
# ---- medidas a 1024 px
q = FULL.shape[1] // 1024; m = FULL.reshape(512, q, 1024, q, 3).mean((1, 3)).astype(np.float64); h, w, _ = m.shape
el = (0.5 - (np.arange(h) + 0.5) / h) * np.pi; az = ((np.arange(w) + 0.5) / w) * 2 * np.pi
E, A = np.meshgrid(el, az, indexing='ij'); dw = (np.pi / h) * (2 * np.pi / w) * np.cos(E)
L = m @ np.array([0.2126, 0.7152, 0.0722]); up = E > 0
i = np.unravel_index(np.argmax(np.where(up, L, 0)), L.shape)
D = np.stack([np.cos(E) * np.cos(A), np.sin(E), np.cos(E) * np.sin(A)], -1)       # x = cos(az), z = sin(az)
s = D[i]; near = D @ s > np.cos(np.radians(4)); k = (L * dw * near)
s = (D * k[..., None]).sum((0, 1)); s /= np.linalg.norm(s)
c = D @ s; ring = (c > np.cos(np.radians(9))) & (c < np.cos(np.radians(5))) & up; disc = (c > np.cos(np.radians(3.5))) & up
bg = np.median(m[ring], 0); sunE = ((m - bg).clip(0) * (dw * disc)[..., None]).sum((0, 1))
med = float(np.median(L[up])); cap = float(np.percentile(L[up & (c < np.cos(np.radians(12)))], 99.7)) * 1.6
sky = np.minimum(m, cap); skyE = (sky * (dw * np.sin(E).clip(0))[..., None]).sum((0, 1))
hor = (E > np.radians(1)) & (E < np.radians(6)); sa = np.arctan2(s[2], s[0]); da = np.abs((A - sa + np.pi) % (2 * np.pi) - np.pi)
avg = lambda q: (sky * (dw * q)[..., None]).sum((0, 1)) / (dw * q).sum()
info = dict(sun=[float(x) for x in s], elev=float(np.degrees(np.arcsin(s[1]))), sunE=sunE.tolist(), skyE=skyE.tolist(), cap=cap, med=med,
            horSun=avg(hor & (da < 0.5)).tolist(), horSide=avg(hor & (da > 1.2) & (da < 1.9)).tolist(), horAnti=avg(hor & (da > 2.5)).tolist(), zenith=avg(E > np.radians(65)).tolist())
# ---- imagen: mitad de arriba con 2 grados de margen por debajo; la altura se reparte con la raíz (más detalle en el horizonte)
H, SW = FULL.shape[:2]; Ho = W // 4
v = (np.arange(Ho) + 0.5) / Ho                        # 0 arriba (cenit), 1 abajo (horizonte - 2 grados)
e = np.radians(90 - 92 * v); y = (0.5 - e / np.pi) * H - 0.5; y0 = np.clip(np.floor(y).astype(int), 0, H - 2); fy = (y - y0)[:, None, None]
img = np.minimum(FULL[y0], cap) * (1 - fy) + np.minimum(FULL[y0 + 1], cap) * fy
if SW != W: x = (np.arange(W) + 0.5) * SW / W - 0.5; x0 = np.floor(x).astype(int); fx = (x - x0)[None, :, None]; img = img[:, x0 % SW] * (1 - fx) + img[:, (x0 + 1) % SW] * fx

K = 24.0 / med; g = np.log2(1 + img * K) / np.log2(1 + cap * K); info.update(k=K, w=W, h=Ho)
rng = np.random.default_rng(1); g = g * 255 + (rng.random(g.shape) - 0.5)
os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
Image.fromarray(np.clip(g + 0.5, 0, 255).astype(np.uint8)).save(out + '.webp', quality=88, method=4)
json.dump({k: ([round(x, 5) for x in v] if isinstance(v, list) else round(v, 5) if isinstance(v, float) else v) for k, v in info.items()}, open(out + '.json', 'w'))
print(os.path.basename(out), json.dumps(info), os.path.getsize(out + '.webp') // 1024, 'KB')
