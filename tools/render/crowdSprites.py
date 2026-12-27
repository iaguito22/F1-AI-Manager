"""Personas para las gradas: las modela con huesos y metaformas, y saca dos láminas de recortes (color + alfa, normal + máscara de ropa).
  blender --background --factory-startup --python tools/render/crowdSprites.py -- carpeta_salida
16 columnas (figura y postura) × 3 filas (vista de frente, girada a la izquierda y a la derecha). Cada celda mide 1,4 × 2,1 m."""
import bpy, sys, math, random, os
from mathutils import Vector, Matrix
out = sys.argv[sys.argv.index('--') + 1]; os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
COLS, ROWS, CW, CH, PX = 16, 3, 1.4, 2.1, 128
SKIN, SHIRT, PANTS, HAIR, SHOE, CAP = range(6)

def emi(name, nodes_fn):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); t.links.new(e.outputs[0], o.inputs[0]); nodes_fn(t, e); return m
def flat(c, ao=True):
    def f(t, e):
        if not ao: e.inputs[0].default_value = (*c, 1); return
        a = t.nodes.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = 0.35; a.samples = 16; m = t.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'
        m.inputs[6].default_value = (c[0] * .28, c[1] * .28, c[2] * .28, 1); m.inputs[7].default_value = (*c, 1); t.links.new(a.outputs['AO'], m.inputs[0]); t.links.new(m.outputs[2], e.inputs[0])
    return f
def nrm(t, e):
    g = t.nodes.new('ShaderNodeNewGeometry'); v = t.nodes.new('ShaderNodeVectorTransform'); v.vector_type = 'NORMAL'; v.convert_from = 'WORLD'; v.convert_to = 'CAMERA'; t.links.new(g.outputs['Normal'], v.inputs[0])
    k = t.nodes.new('ShaderNodeVectorMath'); k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value = (.5, .5, -.5); k.inputs[2].default_value = (.5, .5, .5); t.links.new(v.outputs[0], k.inputs[0]); t.links.new(k.outputs[0], e.inputs[0])

skins = [(.62, .38, .26), (.45, .25, .16), (.72, .48, .36), (.2, .105, .06), (.55, .33, .22), (.33, .18, .11)]
hairs = [(.03, .02, .015), (.1, .055, .025), (.3, .19, .08), (.02, .02, .02), (.38, .36, .34), (.16, .07, .03)]
def ball(bm, co, r, mat, size=None, seg=14):
    import bmesh; M = Matrix.Translation(co) @ Matrix.Diagonal((*(size or (r, r, r)), 1)); g = bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(6, seg // 2 + 2), radius=1, matrix=M)
    for v in g['verts']:
        for f in v.link_faces: f.material_index = mat; f.smooth = True
def limb(bm, a, b, ra, rb, mat):
    import bmesh; a, b = Vector(a), Vector(b); d = b - a; L = d.length; q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); g = bmesh.ops.create_cone(bm, cap_ends=False, segments=12, radius1=ra, radius2=rb, depth=L, matrix=Matrix.Translation((a + b) / 2) @ q)
    for v in g['verts']:
        for f in v.link_faces: f.material_index = mat; f.smooth = True
    ball(bm, a, ra, mat, seg=10); ball(bm, b, rb, mat, seg=10)

def person(k):
    """Pose en metros: x a su izquierda en la imagen, -y hacia la cámara, z arriba."""
    import bmesh; R = random.Random(k * 7 + 3); bm = bmesh.new(); sit = k < 7; w = R.choice([.92, 1, 1.08]); fem = k % 3 == 1
    lean = R.uniform(-.03, .12); hz = .46 if sit else .93; sh = hz + .5; hip = Vector((0, 0, hz)); che = Vector((0, -lean, sh))
    # tronco
    ball(bm, hip + Vector((0, 0, .02)), 0, PANTS, (.175 * w, .125, .13)); ball(bm, hip.lerp(che, .45), 0, SHIRT, (.158 * w, .118, .25)); ball(bm, che + Vector((0, 0, -.06)), 0, SHIRT, (.195 * w * (.93 if fem else 1), .125, .2)); limb(bm, che + Vector((-.13 * w, 0, .03)), che + Vector((.13 * w, 0, .03)), .075, .075, SHIRT)
    limb(bm, che + Vector((0, 0, .05)), che + Vector((0, -.02, .15)), .055, .05, SKIN); head = che + Vector((R.uniform(-.02, .02), -.035, .27)); ball(bm, head, 0, SKIN, (.082, .1, .118), 18)
    ball(bm, head + Vector((0, -.1, -.005)), 0, SKIN, (.016, .02, .022), 8)
    hs = k % 5
    if hs in (0, 2): ball(bm, head + Vector((0, .018, .035)), 0, CAP, (.09, .1, .095), 18); ball(bm, head + Vector((0, -.1, .045)), 0, CAP, (.075, .075, .012), 12)
    else: ball(bm, head + Vector((0, .024, .024)), 0, HAIR, (.091, .1, .112), 18)
    if fem: ball(bm, head + Vector((0, .055, -.07)), 0, HAIR, (.085, .06, .14), 14)
    # piernas
    for s in (-1, 1):
        h = hip + Vector((s * .09 * w, 0, 0))
        if sit: kn = h + Vector((s * R.uniform(.02, .09), -.42, .03)); an = kn + Vector((R.uniform(-.03, .03), R.uniform(-.04, .1), -.42))
        else: kn = h + Vector((s * .02, -.02, -.42)); an = kn + Vector((s * .02, .03, -.42))
        short = k % 4 == 3; limb(bm, h, kn, .088, .062, PANTS); limb(bm, kn, an, .055, .04, SKIN if short else PANTS); ball(bm, an + Vector((0, -.07, -.045)), 0, SHOE, (.045, .125, .04), 10)
    # brazos: 0 en las rodillas o caídos, 1 arriba, 2 móvil, 3 aplauden, 4 un brazo en alto, 5 cruzados
    act = [0, 2, 0, 3, 5, 0, 4, 0, 1, 2, 4, 3, 1, 5, 0, 1][k]
    for s in (-1, 1):
        a = che + Vector((s * .185 * w, 0, .02))
        if act == 1 or (act == 4 and s == 1): e = a + Vector((s * .12, -.06, .25)); hnd = e + Vector((s * R.uniform(-.1, .1), -.05, .25))
        elif act == 2: e = a + Vector((s * .05, -.17, -.17)); hnd = head + Vector((s * .055, -.24, -.03))
        elif act == 3: e = a + Vector((s * .08, -.14, -.2)); hnd = che + Vector((s * .03, -.33, -.04))
        elif act == 5: e = a + Vector((s * .05, -.08, -.25)); hnd = che + Vector((-s * .1, -.19, -.17))
        elif sit: e = a + Vector((s * .06, -.1, -.25)); hnd = hip + Vector((s * .11, -.34, .12))
        else: e = a + Vector((s * .07, .02, -.27)); hnd = e + Vector((-s * .01, -.08, -.25))
        limb(bm, a, a.lerp(e, .62), .058, .053, SHIRT); limb(bm, a.lerp(e, .6), e, .043, .04, SKIN if k % 3 else SHIRT); limb(bm, e, hnd, .039, .03, SKIN if k % 3 else SHIRT); ball(bm, hnd, 0, SKIN, (.036, .036, .046), 10)
    if act == 2: ball(bm, head + Vector((0, -.27, 0)), 0, SHOE, (.04, .008, .075), 8)
    me = bpy.data.meshes.new('p%d' % k); [me.materials.append(bpy.data.materials.new('x')) for _ in range(6)]; bm.to_mesh(me); bm.free(); return me

mats = {}
def mset(kind, k):
    sk, ha = skins[k % 6], hairs[(k * 5 + 1) % 6]
    if kind == 'c': cols = [sk, (.75, .75, .75), (.55, .55, .55), ha, (.05, .05, .055), (.75, .75, .75)]; return [emi(f'c{k}{i}', flat(c)) for i, c in enumerate(cols)]
    if kind == 'm': return [emi(f'm{i}', flat(c, False)) if ('m', i) not in mats else mats[('m', i)] for i, c in enumerate([(0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 0), (0, 0, 0), (0, 0, 1)])]
    return [NM] * 6
NM = emi('n', nrm); objs = []
for k in range(COLS):
    me = person(k)
    for r in range(ROWS):
        o = bpy.data.objects.new(f'o{k}_{r}', me.copy()); o.location = ((k - COLS / 2 + .5) * CW, 0, (ROWS / 2 - 1 - r) * CH + .04); o.rotation_euler = (0, 0, [0, -.75, .75][r]); sc.collection.objects.link(o); objs.append((o, k))
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = COLS * CW; co = bpy.data.objects.new('c', cam); co.location = (0, -20, 0); co.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(co); sc.camera = co
sc.render.resolution_x = COLS * PX; sc.render.resolution_y = int(ROWS * PX * CH / CW); sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.file_format = 'PNG'
sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = False; sc.cycles.device = 'CPU'; sc.world = bpy.data.worlds.new('w'); sc.render.threads_mode = 'FIXED'; sc.render.threads = 6
for kind in 'cmn':
    for o, k in objs:
        for i, m in enumerate(mset(kind, k)):   # (vaciar la lista pondría a cero el material de cada cara)
            if len(o.data.materials) > i: o.data.materials[i] = m
            else: o.data.materials.append(m)
    sc.view_settings.view_transform = 'Standard' if kind == 'c' else 'Raw'; sc.render.filepath = os.path.join(out, kind + '.png'); bpy.ops.render.render(write_still=True)
