# Hoja de contactos: python tools/nature/sheet.py salida.jpg ancho columnas img…
import sys
from PIL import Image, ImageDraw
import os
out, W, c, *f = sys.argv[1:]; W = int(W); c = int(c); im = [Image.open(p).convert('RGB') for p in f]; h = [round(W * i.height / i.width) for i in im]; H = max(h); r = (len(f) + c - 1) // c; S = Image.new('RGB', (c * W, r * H))
for k, i in enumerate(im): S.paste(i.resize((W, h[k]), Image.LANCZOS), ((k % c) * W, (k // c) * H)); ImageDraw.Draw(S).text(((k % c) * W + 6, (k // c) * H + 4), os.path.basename(f[k])[:-4], fill=(255, 255, 0))
S.save(out, quality=88)
