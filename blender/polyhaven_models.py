"""
Swap the room's stand-ins for real CC0 models from Poly Haven (fetched by fetch_assets.py into
blender/assets/models/<id>/).

The site marks each stand-in as a group named `ph_<poly haven id>` (see site/src/room/props3.tsx).
Its origin sits on the floor (or on whatever the object stands on), and its +z faces the room. Here
the stand-in's children are removed and the model is imported in its place, at its real size:

  - a file with several variants (the money tree, the suitcases) keeps only the biggest, centred
  - glass parts are dropped (the site draws baked surfaces opaque; a clock's glass would hide its face)
  - each model is decimated to a triangle budget, so the room stays light on the page
  - only the colour texture is kept (texture × lightmap is all the site draws), scaled to 512 px,
    1024 for leaves; leaves get an alpha cut-out so the site can draw them without sorting

The group's glTF extras (userData on the site) can carry `scale` (default 1) and `budget` (triangles).
"""
import glob, math, os
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(HERE, 'assets', 'models')

# Triangles to keep per model (default 3500). Plants keep more: their silhouettes are the point.
BUDGET = {
    'chess_set': 9000,
    'pachira_aquatica_01': 9000,
    'potted_plant_02': 9000,
    'filmstrip_projector_8mm': 5000,
}


def log(*a):
    print('[models]', *a, flush=True)


def tri_count(objs):
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == 'MESH')


def clear_children(empty):
    for c in list(empty.children_recursive):
        bpy.data.objects.remove(c, do_unlink=True)


def import_model(mid):
    files = glob.glob(os.path.join(MODEL_DIR, mid, '*.gltf'))
    if not files:
        return []
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=files[0])
    return [o for o in bpy.data.objects if o not in before]


def keep_one_variant(objs):
    """Files with several variants side by side (the money tree from sapling to full tree, a pair of
    suitcases): group the top-level objects by where they stand (a tree's bark and leaves are separate
    objects), keep the tallest group, and centre it on the stand-in."""
    roots = [o for o in objs if (o.parent is None or o.parent not in objs) and (o.type == 'MESH' or o.children)]
    if len(roots) <= 1:
        return objs

    def pts(o):
        ms = [o] + list(o.children_recursive)
        return [m.matrix_world @ v.co for m in ms if m.type == 'MESH' for v in list(m.data.vertices)[::25]]

    info = {}
    for r in roots:
        p = pts(r)
        if p:
            info[r] = ((min(q.x for q in p) + max(q.x for q in p)) / 2, (min(q.y for q in p) + max(q.y for q in p)) / 2, max(q.z for q in p) - min(q.z for q in p))
    groups = []
    for r, (x, y, _) in info.items():
        g = next((g for g in groups if math.hypot(info[g[0]][0] - x, info[g[0]][1] - y) < 0.6), None)
        if g:
            g.append(r)
        else:
            groups.append([r])
    if len(groups) <= 1:
        return objs
    keep_roots = max(groups, key=lambda g: (round(max(info[r][2] for r in g), 1), -min(math.hypot(info[r][0], info[r][1]) for r in g)))
    keepers = set()
    for r in keep_roots:
        keepers |= {r, *r.children_recursive}
    for o in objs:
        if o not in keepers:
            bpy.data.objects.remove(o, do_unlink=True)
    p = [q for r in keep_roots for q in pts(r)]
    cx = (min(q.x for q in p) + max(q.x for q in p)) / 2
    cy = (min(q.y for q in p) + max(q.y for q in p)) / 2
    for r in keep_roots:
        r.location.x -= cx
        r.location.y -= cy
    bpy.context.view_layer.update()
    return list(keepers)


def drop_glass(objs):
    """Remove glass faces (or whole glass objects). Returns the surviving objects."""
    names = [o.name for o in objs]
    gone = set()
    for o in [o for o in objs if o.type == 'MESH']:
        slots = [i for i, s in enumerate(o.material_slots) if s.material and 'glass' in s.material.name.lower()]
        if not slots:
            continue
        if len(slots) == len(o.material_slots) and not o.children:
            gone.add(o.name)
            bpy.data.objects.remove(o, do_unlink=True)
            continue
        me = o.data
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in slots], context='FACES')
        bm.to_mesh(me)
        bm.free()
    return [bpy.data.objects[n] for n in names if n not in gone and n in bpy.data.objects]


def simplify_material(mat, leaves):
    """Keep only base colour (+ alpha as a cut-out); drop normal/roughness/metal maps."""
    if not mat or not mat.use_nodes:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        return
    for name in ('Normal', 'Roughness', 'Metallic', 'Specular IOR Level', 'Emission Color'):
        if name in bsdf.inputs:
            for l in list(bsdf.inputs[name].links):
                nt.links.remove(l)
    bsdf.inputs['Roughness'].default_value = 0.65
    bsdf.inputs['Metallic'].default_value = 0.0
    for n in [n for n in nt.nodes if n.type == 'NORMAL_MAP' or (n.type == 'TEX_IMAGE' and not n.outputs['Color'].links and not n.outputs['Alpha'].links)]:
        nt.nodes.remove(n)
    # resize the remaining (colour) images
    for n in nt.nodes:
        if n.type == 'TEX_IMAGE' and n.image and not n.image.get('_scaled'):
            size = 1024 if leaves else 512
            if n.image.size[0] > size:
                n.image.scale(size, size)
                n.image.pack()
            n.image['_scaled'] = True
    # alpha → clip (glTF alphaMode MASK): the site draws cut-outs, never sorted transparency
    alpha = bsdf.inputs['Alpha']
    if alpha.is_linked:
        src = alpha.links[0].from_socket
        if src.node.type != 'MATH':
            nt.links.remove(alpha.links[0])
            gt = nt.nodes.new('ShaderNodeMath')
            gt.operation = 'GREATER_THAN'
            gt.inputs[1].default_value = 0.5
            nt.links.new(src, gt.inputs[0])
            nt.links.new(gt.outputs[0], alpha)
    else:
        alpha.default_value = 1.0
    if hasattr(mat, 'blend_method'):
        mat.blend_method = 'CLIP' if alpha.is_linked else 'OPAQUE'


def decimate(objs, budget):
    meshes = [o for o in objs if o.type == 'MESH']
    tris = tri_count(meshes)
    if tris <= budget:
        return tris
    ratio = budget / tris
    for o in meshes:
        if o.data.users > 1:
            o.data = o.data.copy()  # instanced parts (chess pieces) need their own mesh to decimate
        m = o.modifiers.new('decimate', 'DECIMATE')
        m.ratio = ratio
        m.use_collapse_triangulate = True
        with bpy.context.temp_override(object=o, active_object=o):
            bpy.ops.object.modifier_apply(modifier=m.name)
    return tri_count(meshes)


def replace_placeholders(scene):
    """Returns the names of the new objects (bake_room.py leaves their geometry alone)."""
    new = set()
    phs = [o for o in scene.objects if o.name.startswith('ph_')]
    if not phs:
        return new
    if not os.path.isdir(MODEL_DIR):
        log('no models: run `python3 blender/fetch_assets.py`; keeping the stand-ins')
        return new
    for ph in phs:
        mid = ph.name[3:].split('.')[0]
        objs = import_model(mid)
        if not objs:
            log(f'{mid}: not downloaded; keeping the stand-in')
            continue
        clear_children(ph)
        objs = keep_one_variant(objs)
        objs = drop_glass(objs)
        leaves = 'plant' in mid or 'pachira' in mid
        for o in objs:
            for s in getattr(o, 'material_slots', []):
                simplify_material(s.material, leaves)
        before = tri_count(objs)
        after = decimate(objs, int(ph.get('budget', BUDGET.get(mid, 3500))))
        scale = float(ph.get('scale', 1.0))
        for o in objs:
            if o.parent is None or o.parent not in objs:
                mw = o.matrix_world.copy()
                o.parent = ph
                o.matrix_parent_inverse.identity()
                o.matrix_basis = mw
                o.scale = [c * scale for c in o.scale]
                o.location = o.location * scale
        new.update(o.name for o in objs)
        log(f'{mid}: {len(objs)} objects, {before} → {after} triangles')
    return new
