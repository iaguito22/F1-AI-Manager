"""Empaqueta un material PBR ajeno para el juego (assets/surf): color (sRGB) y normal + rugosidad en una sola imagen.
  python tools/render/bakeSurf.py color normal_gl rugosidad salida/nombre [lado] [desaturar 0..1]
nombre.webp = color; nombre_n.webp = R,G normal (OpenGL), B rugosidad. Imprime el color medio lineal (para materials.js)."""
import sys, os
import numpy as np
from PIL import Image
c, n, r, out = sys.argv[1:5]; S = int(sys.argv[5]) if len(sys.argv) > 5 else 1024; ds = float(sys.argv[6]) if len(sys.argv) > 6 else 0
C = Image.open(c).convert('RGB').resize((S, S), Image.LANCZOS)
if ds: a = np.asarray(C, float); g = a @ [0.3, 0.59, 0.11]; C = Image.fromarray((a * (1 - ds) + g[..., None] * ds).clip(0, 255).astype(np.uint8))
N = np.asarray(Image.open(n).convert('RGB').resize((S, S), Image.LANCZOS)); im = Image.open(r); R = np.asarray(im if im.mode in ('L', 'I;16') else im.convert('L'), float); R = R / (257 if R.max() > 255 else 1)
R = np.asarray(Image.fromarray(R.astype(np.uint8)).resize((S, S), Image.LANCZOS))
os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
C.save(out + '.webp', quality=86, method=5); Image.fromarray(np.dstack([N[..., 0], N[..., 1], R])).save(out + '_n.webp', quality=90, method=5, use_sharp_yuv=True)
m = ((np.asarray(C, float) / 255) ** 2.2).mean((0, 1)); print(f"  {os.path.basename(out)}: [{m[0]:.3f}, {m[1]:.3f}, {m[2]:.3f}],  // rug {R.mean()/255:.2f}, {(os.path.getsize(out+'.webp')+os.path.getsize(out+'_n.webp'))//1024} KB")
