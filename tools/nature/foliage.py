# Hornea ramas y matas para los mapas naturales (en segundo plano):
#   blender --background --python tools/nature/foliage.py -- <descargas> <salida temporal> [nombres…]
# Cada tarjeta: vista ortográfica de una rama modelada (agujas una a una u hojas fotográficas CC0) -> color+oclusión y normales
import bpy, sys, json, math, os, glob, random
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = argv[0], argv[1]; ONLY = argv[2:]; os.makedirs(OUT, exist_ok=True)
BOX = json.load(open(SRC + '/boxes.json')); R = random.Random(7); PX = 512
sc = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 20; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 40
sc.render.resolution_x = sc.render.resolution_y = PX * 2; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1; cam.location = (0, 0, 10); sc.collection.objects.link(cam); sc.camera = cam
def view(raw):
    vs = sc.view_settings; vs.view_transform = 'Raw' if raw else 'Standard'; vs.look = 'None'; vs.exposure = 0; vs.gamma = 1
class Geo:
    def __init__(s): s.v = []; s.f = []; s.uv = []; s.c = []; s.m = []
    def quad(s, a, b, c, d, col, uv=((0, 0), (1, 0), (1, 1), (0, 1)), m=0):
        k = len(s.v); s.v += [a, b, c, d]; s.f.append((k, k + 1, k + 2, k + 3)); s.uv += list(uv); s.c += [col] * 4; s.m.append(m)
V = lambda *a: np.array(a, float)
def nrm(a): return a / (np.linalg.norm(a) + 1e-9)
def tube(g, P, r0, r1, col, n=6):
    P = [np.array(p, float) for p in P]
    for i in range(len(P) - 1):
        d = nrm(P[i + 1] - P[i]); u = nrm(np.cross(d, V(.3, .2, 1))); w = np.cross(d, u); ra = r0 + (r1 - r0) * i / (len(P) - 1); rb = r0 + (r1 - r0) * (i + 1) / (len(P) - 1)
        for k in range(n):
            a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n; c = lambda t, r, p: p + (u * math.cos(t) + w * math.sin(t)) * r
            g.quad(c(a, ra, P[i]), c(b, ra, P[i]), c(b, rb, P[i + 1]), c(a, rb, P[i + 1]), col)
def bend(p0, d, L, n, droop, wob):
    P = [np.array(p0, float)]; d = nrm(np.array(d, float))
    for i in range(n): d = nrm(d + V(R.gauss(0, wob), R.gauss(0, wob) - droop, R.gauss(0, wob) * .6)); P.append(P[-1] + d * L / n)
    return P
def along(P, t): x = t * (len(P) - 1); i = min(len(P) - 2, int(x)); return P[i] + (P[i + 1] - P[i]) * (x - i), nrm(P[i + 1] - P[i])
def needles(g, P, L, step, ang, wid, cols, rad=5, flat=.75, t0=0):
    tot = sum(np.linalg.norm(P[i + 1] - P[i]) for i in range(len(P) - 1)); n = max(2, int(tot / step)); base = R.random() * 6
    for i in range(n):
        t = t0 + (1 - t0) * i / n; p, d = along(P, t); u = nrm(np.cross(d, V(0, 0, 1))); w = np.cross(u, d)
        for k in range(rad):
            a = base + i * 2.4 + 2 * math.pi * k / rad; o = nrm(u * math.cos(a) + w * math.sin(a) * flat); l = L * R.uniform(.75, 1.1) * (1 - .45 * max(0, t - .8) / .2); q = nrm(d * math.cos(ang) + o * math.sin(ang)); s = nrm(np.cross(q, V(0, 0, 1) + V(R.gauss(0, .4), R.gauss(0, .4), 0))) * wid; tip = p + q * l + V(0, -.1 * l, 0)
            c = cols[R.randrange(len(cols))]; f = R.uniform(.8, 1.2); c = tuple(min(1, x * f) for x in c); g.quad(p - s, p + s, tip + s * .25, tip - s * .25, c)
def spruce(g, dens=1, droop=.02, cols=((.04, .085, .03), (.055, .11, .035), (.032, .066, .032)), tipc=(.13, .21, .06), L=.92, wide=.5):
    main = bend((0, -.47, 0), (0, 1, 0), L, 10, 0, .03); bark = (.11, .075, .05); tube(g, main, .011, .004, bark); needles(g, main, .034, .006, .95, .0022, cols, 5)
    n = int(9 * dens)
    for i in range(n):
        t = .06 + .9 * i / n; p, d = along(main, t)
        for sd in (-1, 1):
            l = wide * (1 - t) ** .75 * R.uniform(.75, 1.05) * min(1, .45 + t * 3) + .05; tw = bend(p, (sd * .8, .62 + .3 * t, R.uniform(-.25, .12)), l, 6, droop, .05); tube(g, tw, .005, .002, bark, 4); needles(g, tw, .03, .0052, .95, .0019, cols, 5)
            m = int(l / .115)
            for j in range(m):
                q, e = along(tw, .2 + .75 * j / max(1, m)); ll = l * .3 * (1 - j / max(1, m) * .6) * R.uniform(.7, 1.1)
                for s2 in (-1, 1): st = bend(q, nrm(e * .75 + V(-e[1], e[0], 0) * s2 * .75 + V(0, 0, R.uniform(-.2, .1))), ll, 4, droop, .05); needles(g, st, .027, .0055, .9, .0018, cols if R.random() < .5 else cols + (tipc, tipc), 4)
def pine(g):
    bark = (.16, .1, .07); cols = ((.05, .1, .05), (.06, .12, .05), (.075, .13, .06), (.05, .09, .055)); main = bend((0, -.47, 0), (0, 1, 0), .8, 8, 0, .06); tube(g, main, .014, .006, bark)
    for i in range(13):
        t = .2 + .8 * i / 13; p, d = along(main, t); sd = -1 if i % 2 else 1; l = .34 * (1 - t * .55) * R.uniform(.8, 1.15) if i < 12 else .1; tw = bend(p, (sd * .9, .75, R.uniform(-.3, .3)), l, 5, -.05, .07); tube(g, tw, .007, .004, bark, 4)
        for (a, b) in ((.55, .8), (.9, 1)): P = tw[int(len(tw) * a * .8):]; needles(g, P if len(P) > 1 else tw[-2:], .15, .0042, .75, .0021, cols, 7, 1)
def larch(g, cols=((.42, .27, .045), (.5, .33, .06), (.36, .26, .05), (.3, .25, .06))):
    bark = (.13, .09, .06); main = bend((0, -.47, 0), (0, 1, 0), .92, 9, 0, .04); tube(g, main, .01, .003, bark)
    for i in range(26):
        t = .05 + .92 * i / 26; p, d = along(main, t); sd = -1 if i % 2 else 1; l = .46 * (1 - t) ** .7 * R.uniform(.7, 1.1) + .06; tw = bend(p, (sd * .8, .6, R.uniform(-.2, .2)), l, 7, .05, .07); tube(g, tw, .004, .0016, bark, 4)
        for P in (tw,) + ((main[max(0, int(t * 9) - 1):int(t * 9) + 2],) if i % 4 == 0 else ()):
            if len(P) < 2: continue
            for j in range(int(l / .014)):
                q, e = along(P, R.random()); c = cols[R.randrange(len(cols))]
                for k in range(16): a = R.random() * 6.28; z = R.uniform(-.3, 1); o = nrm(V(math.cos(a), math.sin(a), z)); l2 = R.uniform(.02, .036); s = nrm(np.cross(o, V(0, 0, 1))) * .0016; f = R.uniform(.75, 1.2); g.quad(q - s, q + s, q + o * l2 + s * .4, q + o * l2 - s * .4, tuple(x * f for x in c))
def leafy(g, sets, size, n=70, ntw=9, spread=.42, curl=.35, droop=.05, tints=((1, 1, 1),)):
    bark = (.12, .09, .065); main = bend((0, -.48, 0), (R.uniform(-.1, .1), 1, 0), .82, 9, 0, .06); tube(g, main, .009, .003, bark); tws = [(main, 1)]
    for i in range(ntw):
        t = .15 + .8 * i / ntw; p, d = along(main, t); sd = -1 if i % 2 else 1; tw = bend(p, (sd * .85, .6, R.uniform(-.35, .35)), spread * (1 - t * .55) * R.uniform(.8, 1.15), 6, droop, .08); tube(g, tw, .004, .0015, bark, 4); tws.append((tw, .8))
        if R.random() < .8: q, e = along(tw, .45); t2 = bend(q, (e[0] * .5 + sd * .1, e[1] + .5, R.uniform(-.3, .3)), spread * .4, 4, droop, .08); tube(g, t2, .003, .001, bark, 4); tws.append((t2, .6))
    for k in range(n):
        tw, w = tws[R.randrange(len(tws))]; p, d = along(tw, min(1, .12 + R.random() ** .7 * .9)); si = R.randrange(len(sets)); b = BOX[sets[si]]; bx = b[R.randrange(len(b))]; s = size * R.uniform(.7, 1.15); asp = (bx[2] - bx[0]) / (bx[3] - bx[1]); hz = asp > 1.25
        a = R.uniform(-1.3, 1.3); y = nrm(V(d[0] * math.cos(a) - d[1] * math.sin(a), d[0] * math.sin(a) + d[1] * math.cos(a) - droop * 3, R.uniform(-.55, .45))); x = nrm(np.cross(y, V(R.uniform(-curl, curl), R.uniform(-curl, curl), 1))); ln = s; wd = s * (1 / asp if hz else asp)
        u0, v0, u1, v1 = bx; uv = ((u0, v0), (u1, v0), (u1, v1), (u0, v1)) if not hz else ((u1, v0), (u1, v1), (u0, v1), (u0, v0)); c = tints[R.randrange(len(tints))]; f = R.uniform(.8, 1.15); c = tuple(q * f for q in c); z = V(0, 0, R.uniform(-.02, .02)); m = p + y * ln * .5 + np.cross(x, y) * -.06 * s
        va, vb = v0 + (v1 - v0) * .5, 0
        lo = [p - x * wd / 2 + z, p + x * wd / 2 + z, m + x * wd / 2 + z, m - x * wd / 2 + z]; tip = p + y * ln * .97 + V(0, 0, -.12 * s)
        mid = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        g.quad(*lo, c, (uv[0], uv[1], mid(uv[1], uv[2]), mid(uv[0], uv[3])), 1 + si); g.quad(lo[3], lo[2], tip + x * wd / 2 + z, tip - x * wd / 2 + z, c, (mid(uv[0], uv[3]), mid(uv[1], uv[2]), uv[2], uv[3]), 1 + si)
def grass(g, n=150, h=.85, cols=((.12, .19, .04), (.16, .22, .05), (.1, .15, .04)), dry=((.38, .3, .14), (.3, .25, .12)), pdry=.25, wid=.007, seed=0, lean=.35, flowers=None):
    for k in range(n):
        x = R.gauss(0, .16); l = h * R.uniform(.35, 1) * (1 - .8 * abs(x)); a = R.gauss(0, lean) + x * 1.1; P = bend((x, -.495, R.uniform(-.05, .05)), (math.sin(a), math.cos(a), R.uniform(-.3, .3)), l, 7, .035, .05); isd = R.random() < pdry; c0 = (dry if isd else cols)[R.randrange(len(dry if isd else cols))]; f = R.uniform(.8, 1.25)
        for i in range(7):
            w0, w1 = wid * (1 - (i / 7) ** 2), wid * (1 - ((i + 1) / 7) ** 2); d = nrm(P[i + 1] - P[i]); s = nrm(np.cross(d, V(R.uniform(-.2, .2), 0, 1))); sh = .45 + .75 * (i / 7); g.quad(P[i] - s * w0, P[i] + s * w0, P[i + 1] + s * w1, P[i + 1] - s * w1, tuple(min(1, q * f * sh) for q in c0))
        if seed and R.random() < seed:   # espiga
            for j in range(26): q, e = along(P[-3:], j / 26); o = nrm(V(R.gauss(0, 1), R.gauss(.6, .5), R.gauss(0, 1))); s = nrm(np.cross(o, V(0, 0, 1))) * .003; g.quad(q - s, q + s, q + o * .022 + s * .3, q + o * .022 - s * .3, (.42, .33, .17))
        if flowers and R.random() < flowers[0]:
            c = flowers[1][R.randrange(len(flowers[1]))]; q = P[-1]; r = R.uniform(.013, .024)
            for j in range(7): a2 = j * .9; o = V(math.cos(a2), math.sin(a2) * .8, .3); s = nrm(np.cross(o, V(0, 0, 1))) * r * .5; g.quad(q - s * .3, q + s * .3, q + o * r + s, q + o * r - s, c)
            for j in range(5): a2 = j * 1.25; g.quad(q + V(math.cos(a2), math.sin(a2), .5) * .004, q + V(math.cos(a2 + 1.25), math.sin(a2 + 1.25), .5) * .004, q + V(0, 0, .006), q + V(0, 0, .006), (.6, .45, .05))
def fern(g, cols=((.09, .17, .035), (.12, .2, .04))):
    for k in range(9):
        a = -1.25 + 2.5 * k / 8 + R.gauss(0, .08); P = bend((R.gauss(0, .02), -.49, 0), (math.sin(a) * .9, math.cos(a) + .3, R.uniform(-.2, .3)), R.uniform(.62, .85), 12, .05 + .05 * abs(a), .02); tube(g, P, .004, .0015, (.12, .13, .04), 4); c0 = cols[k % 2]
        for i in range(24):
            t = .12 + .87 * i / 24; p, d = along(P, t); l = .17 * math.sin(math.pi * min(1, t * .85 + .18)) ** .8
            for sd in (-1, 1):
                x = nrm(np.cross(d, V(0, 0, 1))) * sd; e = nrm(x + d * .35 + V(0, -.12, 0)); 
                for j in range(7): q = p + e * l * (j + .3) / 7; r = l * .15 * (1 - j / 8); w = np.cross(e, V(0, 0, 1)); f = R.uniform(.8, 1.15); g.quad(q - w * r, q + e * r * .7 - w * r * .6, q + e * r * .7 + w * r * .6, q + w * r, tuple(x2 * f for x2 in c0))
# mediterráneas: hojas en punta de lanza a lo largo de ramitas; extra: flores o frutos en las puntas
def lanza(g, cols, L=.06, W=.011, ntw=12, spread=.42, step=.012, up=.55, droop=.03, extra=None, bark=(.2, .17, .13), main_l=.86):
    main = bend((0, -.48, 0), (R.uniform(-.08, .08), 1, 0), main_l, 9, 0, .05); tube(g, main, .009, .003, bark); tws = [main]
    for i in range(ntw):
        t = .08 + .9 * i / ntw; p, d = along(main, t); sd = -1 if i % 2 else 1; tw = bend(p, (sd * .8, up, R.uniform(-.4, .4)), spread * (1 - t * .6) * R.uniform(.75, 1.15), 6, droop, .08); tube(g, tw, .004, .0015, bark, 4); tws.append(tw)
        for a in (.35, .65):
            if R.random() < .75: q, e = along(tw, a); t2 = bend(q, (e[0] * .4 + sd * R.uniform(-.5, .5), e[1] + .4, R.uniform(-.4, .4)), spread * .38, 4, droop, .08); tube(g, t2, .003, .001, bark, 4); tws.append(t2)
    for P in tws:
        tot = sum(np.linalg.norm(P[i + 1] - P[i]) for i in range(len(P) - 1)); n = max(3, int(tot / step))
        for i in range(n):
            t = (i + .5) / n
            if P is main and t < .2: continue
            p, d = along(P, t); a0 = R.random() * 6.28
            for k in range(2):
                a = a0 + k * 3.14; u = nrm(np.cross(d, V(.1, .2, 1))); w = np.cross(u, d); o = u * math.cos(a) + w * math.sin(a) * .7; y = nrm(d * R.uniform(.5, 1.1) + o); x = nrm(np.cross(y, V(R.uniform(-.7, .7), R.uniform(-.7, .7), 1))); l = L * R.uniform(.7, 1.15); wd = W * R.uniform(.8, 1.15); c = cols[R.randrange(len(cols))]; f = R.uniform(.8, 1.2); c = tuple(min(1, v * f) for v in c); m = p + y * l * .5; tip = p + y * l + V(0, 0, -.1 * l)
                g.quad(p, p + y * l * .3 + x * wd * .8, m + x * wd, m, c); g.quad(p, m, m - x * wd, p + y * l * .3 - x * wd * .8, tuple(v * .86 for v in c)); g.quad(m, m + x * wd, tip, tip, c); g.quad(m, tip, tip, m - x * wd, tuple(v * .86 for v in c))
        if extra: extra(g, P)
def petalos(cols, r=.018, n=3, dens=.5, t0=.45):   # ramilletes de brácteas o flores
    def f(g, P):
        tot = sum(np.linalg.norm(P[i + 1] - P[i]) for i in range(len(P) - 1))
        for i in range(int(tot / .02 * dens * 3)):
            p, d = along(P, t0 + (1 - t0) * R.random()); p = p + V(R.gauss(0, .018), R.gauss(0, .018), R.uniform(0, .05)); c = cols[R.randrange(len(cols))]; f2 = R.uniform(.75, 1.2); a0 = R.random() * 6.28
            for k in range(n): a = a0 + 6.283 * k / n; y = nrm(V(math.cos(a), math.sin(a), R.uniform(.1, .9))); x = nrm(np.cross(y, V(0, 0, 1))) * r * .75; q = p + y * r * R.uniform(.8, 1.3); g.quad(p, p + y * r * .5 + x * .8, q, p + y * r * .5 - x * .8, tuple(min(1, v * f2 * (1 if k % 2 else .88)) for v in c))
    return f
def frutos(col, r=.02, dens=.5):
    def f(g, P):
        if R.random() > dens: return
        p, d = along(P, R.uniform(.5, 1)); p = p + V(0, -r, .05)
        for i in range(5):
            for j in range(10):
                s = lambda a, b: p + V(math.sin(a) * math.cos(b), math.cos(a) * 1.2, math.sin(a) * math.sin(b)) * r; a, b = math.pi * i / 5, 2 * math.pi * j / 10; g.quad(s(a, b), s(a, b + .63), s(a + .63, b + .63), s(a + .63, b), col)
    return f
CARDS = {
 'spruceA': lambda g: spruce(g), 'spruceB': lambda g: spruce(g, 1.15, .035, wide=.44), 'pine': pine, 'larch': larch, 'larchgreen': lambda g: larch(g, ((.16, .24, .06), (.2, .27, .07), (.24, .27, .07))),
 'beechG': lambda g: leafy(g, ['LeafSet024', 'LeafSet014'], .1, 270, 16, tints=((.55, .62, .4), (.5, .55, .3), (.6, .6, .35))),
 'beechA': lambda g: leafy(g, ['LeafSet008', 'LeafSet011', 'LeafSet007'], .1, 270, 16, tints=((1, .72, .5), (.95, .6, .35), (.8, .5, .35), (1, .8, .45))),
 'beechR': lambda g: leafy(g, ['LeafSet015', 'LeafSet030'], .105, 250, 16, tints=((.9, .5, .35), (.8, .4, .3), (1, .62, .35))),
 'oakG': lambda g: leafy(g, ['LeafSet016'], .12, 210, 15, tints=((.5, .55, .32), (.6, .6, .3), (.55, .5, .25))), 'oakA': lambda g: leafy(g, ['LeafSet012', 'LeafSet030'], .12, 210, 15, tints=((.8, .62, .45), (.9, .7, .5), (.65, .5, .35))),
 'birch': lambda g: leafy(g, ['LeafSet007', 'LeafSet024'], .058, 420, 18, .4, .4, .12, ((1.15, .95, .4), (1.6, .98, .22), (1.35, .9, .2))), 'birchG': lambda g: leafy(g, ['LeafSet024', 'LeafSet014'], .058, 420, 18, .4, .4, .12, ((.55, .62, .35), (.65, .7, .4))),
 'maple': lambda g: leafy(g, ['LeafSet027', 'LeafSet028'], .145, 150, 13, tints=((1, .8, .6), (1, .65, .4))), 'bush': lambda g: leafy(g, ['LeafSet024', 'LeafSet014'], .07, 330, 14, .5, .5, -.03, ((.5, .55, .33), (.42, .48, .28))),
 'grassA': lambda g: grass(g), 'grassB': lambda g: grass(g, 110, .95, pdry=.45, seed=.35), 'grassDry': lambda g: grass(g, 130, .95, pdry=.9, seed=.4), 'flowers': lambda g: grass(g, 90, .7, pdry=.1, flowers=(.3, ((.75, .7, .62), (.75, .5, .05), (.35, .2, .55)))),
 'olivo': lambda g: lanza(g, ((.17, .2, .115), (.2, .235, .14), (.27, .3, .2), (.13, .16, .085)), .062, .0085, 14, .44, .011),
 'cipres': lambda g: spruce(g, 1.7, -.03, ((.03, .062, .026), (.04, .08, .03), (.05, .092, .036)), (.085, .13, .05), .95, .3),
 'buganvilla': lambda g: lanza(g, ((.1, .17, .045), (.13, .21, .06)), .05, .017, 11, .5, .03, .35, .07, petalos(((.62, .03, .23), (.7, .05, .3), (.52, .02, .25)), .022, 3, .95, .15)),
 'adelfa': lambda g: lanza(g, ((.07, .125, .04), (.095, .15, .05), (.06, .1, .035)), .1, .012, 11, .4, .017, .9, 0, petalos(((.72, .26, .34), (.75, .42, .46), (.7, .2, .3)), .024, 5, .3, .82)),
 'limonero': lambda g: lanza(g, ((.06, .125, .03), (.085, .16, .038), (.11, .19, .045)), .075, .019, 12, .42, .02, .5, .04, frutos((.75, .55, .04), .026, .4)),
 'maquia': lambda g: lanza(g, ((.1, .125, .055), (.13, .15, .07), (.085, .11, .05), (.17, .175, .09)), .036, .0075, 17, .46, .0085, .7, 0),
 'retama': lambda g: lanza(g, ((.09, .13, .045), (.115, .16, .055)), .03, .004, 16, .5, .012, 1.3, -.02, petalos(((.75, .52, .03), (.8, .6, .06)), .012, 3, .9, .35)),
 'fern': fern, 'fernDry': lambda g: fern(g, ((.33, .19, .06), (.27, .17, .06))),
}
def mats(g, sets, mode):
    out = []
    for s in [None] + sets:
        m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; k = nt.links.new; o = N('ShaderNodeOutputMaterial'); em = N('ShaderNodeEmission')
        if mode == 'n':
            ge = N('ShaderNodeNewGeometry'); vm = N('ShaderNodeVectorMath'); vm.operation = 'MULTIPLY_ADD'; vm.inputs[1].default_value = (.5,) * 3; vm.inputs[2].default_value = (.5,) * 3; k(ge.outputs['Normal'], vm.inputs[0]); k(vm.outputs[0], em.inputs[0])
        else:
            at = N('ShaderNodeAttribute'); at.attribute_name = 'Col'; col = at.outputs['Color']; ao = N('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .16; ao.samples = 6; mr = N('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = .22; k(ao.outputs['AO'], mr.inputs[0]); mx = N('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'; k(col, mx.inputs[0])
        if s:
            f = glob.glob(f'{SRC}/acg/{s}/*_Color.jpg')[0]; ti = N('ShaderNodeTexImage'); ti.image = bpy.data.images.load(f, check_existing=True); tm = N('ShaderNodeTexImage'); tm.image = bpy.data.images.load(f.replace('_Color', '_Opacity'), check_existing=True); tm.image.colorspace_settings.name = 'Non-Color'
        if mode != 'n':
            if s: k(ti.outputs[0], mx.inputs[1])
            else: mx.inputs[1].default_value = (1, 1, 1)
            m2 = N('ShaderNodeVectorMath'); m2.operation = 'SCALE'; k(mx.outputs[0], m2.inputs[0]); k(mr.outputs[0], m2.inputs['Scale']); k(m2.outputs[0], em.inputs[0])
        if s: tr = N('ShaderNodeBsdfTransparent'); ms = N('ShaderNodeMixShader'); gt = N('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .5; k(tm.outputs[0], gt.inputs[0]); k(gt.outputs[0], ms.inputs[0]); k(tr.outputs[0], ms.inputs[1]); k(em.outputs[0], ms.inputs[2]); k(ms.outputs[0], o.inputs[0])
        else: k(em.outputs[0], o.inputs[0])
        out.append(m)
    return out
SETS = {'beechG': ['LeafSet024', 'LeafSet014'], 'beechA': ['LeafSet008', 'LeafSet011', 'LeafSet007'], 'beechR': ['LeafSet015', 'LeafSet030'], 'oakG': ['LeafSet016'], 'oakA': ['LeafSet012', 'LeafSet030'], 'birch': ['LeafSet007', 'LeafSet024'], 'birchG': ['LeafSet024', 'LeafSet014'], 'maple': ['LeafSet027', 'LeafSet028'], 'bush': ['LeafSet024', 'LeafSet014']}
for name, fn in CARDS.items():
    if ONLY and name not in ONLY: continue
    R.seed(name); g = Geo(); fn(g); me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in g.v], [], g.f); uv = me.uv_layers.new(name='UV'); uv.data.foreach_set('uv', np.array(g.uv, np.float32).ravel()); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.hstack([np.array(g.c, np.float32), np.ones((len(g.c), 1), np.float32)]).ravel()); me.polygons.foreach_set('material_index', g.m)
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    for mode in 'an':
        me.materials.clear()
        for m in mats(g, SETS.get(name, []), mode): me.materials.append(m)
        me.polygons.foreach_set('material_index', g.m); view(mode == 'n'); sc.cycles.samples = 20 if mode == 'a' else 12; sc.render.filepath = f'{OUT}/{name}_{mode}.png'; bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(ob); print('HECHO', name, len(g.f), flush=True)
