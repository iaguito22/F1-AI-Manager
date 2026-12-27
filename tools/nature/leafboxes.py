# Recuadros de cada hoja en los LeafSet de ambientCG -> boxes.json (para foliage.py)
import sys, glob, json, os, numpy as np
from PIL import Image
src = sys.argv[1]; out = {}
for d in sorted(glob.glob(src + '/acg/LeafSet*')):
    a = np.asarray(Image.open(glob.glob(d + '/*_Opacity.jpg')[0]).convert('L').resize((256, 256))) > 90; lab = np.zeros(a.shape, int); n = 0; B = []
    for y, x in zip(*np.nonzero(a)):
        if lab[y, x]: continue
        n += 1; st = [(y, x)]; lab[y, x] = n; ys = []; xs = []
        while st:
            j, i = st.pop(); ys.append(j); xs.append(i)
            for dj, di in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                q, r = j + dj, i + di
                if 0 <= q < 256 and 0 <= r < 256 and a[q, r] and not lab[q, r]: lab[q, r] = n; st.append((q, r))
        if len(ys) > 250: B.append([(min(xs) - 1) / 256, 1 - (max(ys) + 2) / 256, (max(xs) + 2) / 256, 1 - (min(ys) - 1) / 256])
    out[os.path.basename(d)] = B; print(os.path.basename(d), len(B), [round((b[2] - b[0]) / (b[3] - b[1]), 2) for b in B][:6])
json.dump(out, open(src + '/boxes.json', 'w'))
