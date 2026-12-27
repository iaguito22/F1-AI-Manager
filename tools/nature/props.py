# Rocas, troncos y tocones CC0 (Poly Haven) simplificados a dos detalles -> assets/nature/props.bin.gz y sus texturas en leaf/
#   blender --background --python tools/nature/props.py -- <descargas>
import bpy, sys, json, struct, gzip, glob, os, numpy as np
src = sys.argv[sys.argv.index('--') + 1]; LIST = [('rock_moss_set_01', 'rocaMusgoA', 700, 90), ('rock_moss_set_02', 'rocaMusgoB', 700, 90), ('dead_tree_trunk', 'troncoA', 1100, 200), ('dead_tree_trunk_02', 'troncoB', 1100, 200), ('tree_stump_01', 'toconA', 900, 160), ('tree_stump_02', 'toconB', 900, 160)]
head = []; blob = b''
for mdl, tex, hi, lo in LIST:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=f'{src}/model/{mdl}/{mdl}.gltf'); ms = [o for o in bpy.data.objects if o.type == 'MESH']
    for k, o in enumerate(sorted(ms, key=lambda o: o.name)):
        o.data = o.data.copy(); W = o.matrix_world.copy(); o.parent = None; o.matrix_world = W; bpy.context.view_layer.objects.active = o; n0 = sum(len(p.vertices) - 2 for p in o.data.polygons); ent = {'n': f'{tex}{k}', 'tex': tex, 'lod': []}; org = None
        for tgt in (hi, lo):
            md = o.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, tgt / n0); ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); me.calc_loop_triangles(); uv = me.uv_layers.active.data; V = {}; P = []; N = []; U = []; I = []
            for t in me.loop_triangles:
                for li in t.loops:
                    vi = me.loops[li].vertex_index; u = uv[li].uv; key = (vi, round(u[0], 4), round(u[1], 4)); i = V.get(key)
                    if i is None: V[key] = i = len(P); c = W @ me.vertices[vi].co; n = (W.to_3x3() @ me.vertices[vi].normal).normalized(); P.append((c.x, c.z, -c.y)); N.append((n.x, n.z, -n.y)); U.append((u[0], 1 - u[1]))
                    I.append(i)
            P = np.array(P, np.float32)
            if org is None: org = np.array([(P[:, 0].min() + P[:, 0].max()) / 2, np.percentile(P[:, 1], 4), (P[:, 2].min() + P[:, 2].max()) / 2], np.float32); ent['size'] = [round(float(v), 2) for v in P.max(0) - P.min(0)]
            P -= org; q = lambda a: np.asarray(a, np.float32).tobytes(); ent['lod'].append([len(P), len(I)]); blob += q(P) + q(N) + q(U) + np.array(I, np.uint32).tobytes(); ev.to_mesh_clear(); o.modifiers.clear()
        head.append(ent); print('HECHO', ent)
    d = f'{src}/model/{mdl}/textures'
    for key, suf in (('diff', 'a'), ('nor_gl', 'n')):
        f = [p for p in glob.glob(d + '/*') if key in p][0]; im = bpy.data.images.load(f); im.scale(512, 512); a = np.array(im.pixels[:], np.float32).reshape(512, 512, 4)
        if suf == 'n': a[..., 2] = 1
        im.pixels[:] = a.ravel(); im.update(); im.file_format = 'JPEG'; im.filepath_raw = os.path.abspath(f'assets/nature/leaf/{tex}_{suf}.jpg'); im.save(quality=90)
j = json.dumps(head).encode(); j += b' ' * (-len(j) % 4); open('assets/nature/props.bin.gz', 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + blob, 9)); print('HECHO', len(blob))
