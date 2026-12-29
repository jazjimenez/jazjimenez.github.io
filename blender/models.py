"""
Detailed furniture, modelled procedurally in Blender, that replaces the simple shapes the site
builds in three.js. Used by bake_room.py before baking, so the new models get baked lighting too.

Each builder rebuilds one named group from the exported room (model_bed, model_chair, model_guitar):
the old simple meshes are removed and the new ones are parented to the same empty, so they sit
exactly where the site placed the original.

Local axes (Blender, Z up): the glTF importer turns three.js (x, y, z) into (x, -z, y). So:
  bed   — headboard toward +Y, width along X
  chair — office chair facing +Y (toward the desk), backrest toward -Y
"""
import bpy, bmesh, math, random
import numpy as np
from mathutils import Matrix, Quaternion, Vector

scene = None  # set by replace_all()


# ------------------------------------------------------------------ helpers

def lin(hex_color):
    """'#rrggbb' (sRGB) -> linear RGBA for Blender colour sockets."""
    h = hex_color.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


def material(name, color, rough=0.6, metal=0.0, source=None):
    """New Principled material, or a copy of `source` (keeps its image texture, e.g. the wood)."""
    if source is not None:
        m = source.copy()
        m.name = name
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    m.use_backface_culling = False  # exported as double-sided (thin leaves, cloth)
    return m


def add_box(bm, center, size, bevel=0.0, segments=2):
    verts = bmesh.ops.create_cube(bm, size=1.0)['verts']
    bmesh.ops.scale(bm, vec=Vector(size), verts=verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=verts)
    if bevel:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segments, profile=0.5, affect='EDGES', clamp_overlap=True)
    return verts


def add_rod(bm, a, b, r1, r2=None, segments=12):
    """Tapered cylinder from point a (radius r1) to point b (radius r2)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments, radius1=r1, radius2=r2 if r2 is not None else r1, depth=d.length)
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bmesh.ops.rotate(bm, verts=res['verts'], cent=(0, 0, 0), matrix=q.to_matrix())
    bmesh.ops.translate(bm, vec=(a + b) / 2, verts=res['verts'])
    return res['verts']


def box_uv(bm, scale):
    """Box-projected UVs (each face mapped from its dominant axis) — no edit-mode operators needed."""
    bm.normal_update()
    uv = bm.loops.layers.uv.get('UVMap') or bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        n = f.normal
        axis = max(range(3), key=lambda i: abs(n[i]))
        a, b2 = [i for i in range(3) if i != axis]
        for loop in f.loops:
            co = loop.vert.co
            loop[uv].uv = (co[a] / scale, co[b2] / scale)


def make_object(name, bm, mat, parent, smooth=True, uv_scale=0.5, fix_normals=True):
    if fix_normals:  # faces must point outward, or the bake lights the wrong side
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    box_uv(bm, uv_scale)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    o.parent = parent
    if smooth:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(35))
    return o


def rebuild_uv(o, scale=0.5):
    """Recompute box UVs after modifiers changed the mesh (e.g. the chair's remesh)."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for layer in list(bm.loops.layers.uv.values()):
        bm.loops.layers.uv.remove(layer)
    box_uv(bm, scale)
    bm.to_mesh(o.data)
    bm.free()


def apply_modifiers(o):
    with bpy.context.temp_override(active_object=o, object=o, selected_objects=[o], selected_editable_objects=[o]):
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)


def clear_children(empty):
    """Remove the simple meshes; return their materials (to reuse e.g. the wood)."""
    mats = []
    for c in list(empty.children_recursive):
        if c.type == 'MESH':
            mats.extend(s.material for s in c.material_slots if s.material)
    for c in list(empty.children_recursive):
        bpy.data.objects.remove(c, do_unlink=True)
    return mats


def textured(mats):
    """First material that uses an image texture (the wood)."""
    for m in mats:
        if m.use_nodes and any(n.type == 'TEX_IMAGE' and n.image for n in m.node_tree.nodes):
            return m
    return None


# ------------------------------------------------------------------ bed

def inabel_material():
    """Inabel, the hand-loomed Ilocano cloth: cream ground, rust/indigo/mustard bands, a row of
    little diamonds. Painted into a real image (glTF can't carry procedural textures to the site)."""
    W, H = 256, 256
    cream, rust, indigo, mustard = (lin(c)[:3] for c in ('#efe4cf', '#a8452a', '#2b3a5a', '#d39b2a'))
    bands = [(0, 18, rust), (18, 24, cream), (24, 30, indigo), (30, 36, cream), (36, 42, mustard),
             (42, 92, cream), (92, 98, rust), (98, 104, cream), (104, 110, indigo),
             (110, 146, cream), (146, 152, indigo), (152, 158, cream), (158, 164, rust),
             (164, 214, cream), (214, 220, mustard), (220, 226, cream), (226, 232, indigo),
             (232, 238, cream), (238, 256, rust)]
    px = np.ones((H, W, 4), dtype=np.float32)
    for y0, y1, c in bands:
        px[y0:y1, :, :3] = c
    # diamonds (binakol-ish) woven into the two wide cream fields
    for cy in (67, 189):
        for cx in range(8, W, 16):
            for dy in range(-7, 8):
                half = 7 - abs(dy)
                px[cy + dy, max(0, cx - half):cx + half + 1, :3] = rust if (cx // 16) % 2 else indigo
    # a little thread texture so it reads as cloth, not paint
    rng = np.random.default_rng(3)
    px[:, :, :3] *= (0.92 + 0.08 * rng.random((H, W, 1))).astype(np.float32)
    img = bpy.data.images.new('inabel', W, H, alpha=False)
    img.pixels.foreach_set(px.ravel())
    img.pack()
    m = material('hd_inabel', '#efe4cf', rough=1.0)
    nt = m.node_tree
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    nt.links.new(tex.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


def build_bed(empty):
    """A low Japandi platform bed: floating light-oak base with a warm LED glow underneath, oak
    headboard panel with an upholstered cushion, cream duvet, accent pillows and an inabel throw."""
    mats = clear_children(empty)
    oak = material('hd_bed_oak', '#c9a37a', rough=0.55, source=textured(mats))
    if oak.use_nodes:  # the room's wood texture, tinted lighter (oak, not narra)
        b = oak.node_tree.nodes.get('Principled BSDF')
        if b and not b.inputs['Base Color'].is_linked:
            b.inputs['Base Color'].default_value = lin('#c9a37a')
    plinth_mat = material('hd_bed_plinth', '#1d1a17', rough=0.8)
    boucle = material('hd_bed_boucle', '#d8cbb6', rough=1.0)

    # floating platform: a dark recessed plinth under a wide oak frame
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.055), (0.86, 1.78, 0.11), bevel=0.01)
    make_object('hd_bed_plinth', bm, plinth_mat, empty)
    bm = bmesh.new()
    add_box(bm, (0, -0.02, 0.19), (1.1, 2.1, 0.16), bevel=0.022, segments=4)
    frame = make_object('hd_bed_frame', bm, oak, empty)
    # the LED strip hidden under the overhang (glows at night)
    bm = bmesh.new()
    for x in (-0.425, 0.425):
        add_box(bm, (x, -0.02, 0.105), (0.012, 1.72, 0.008))
    add_box(bm, (0, -0.885, 0.105), (0.84, 0.012, 0.008))
    make_object('emit_bedglow', bm, material('hd_bedglow', '#ffd9a8', rough=0.5), empty, smooth=False)

    # headboard: a wall panel of oak with a soft bouclé cushion in front
    bm = bmesh.new()
    add_box(bm, (0, 1.08, 0.62), (1.08, 0.05, 1.0), bevel=0.012)
    make_object('hd_bed_headboard', bm, oak, empty)
    bm = bmesh.new()
    verts = bmesh.ops.create_cube(bm, size=1.0)['verts']
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=8, use_grid_fill=True)
    for v in bm.verts:
        u, w, t = v.co.x * 2, v.co.y * 2, v.co.z * 2
        puff = (1 - 0.35 * u * u) * (1 - 0.6 * t * t)
        v.co = Vector((u * 0.47, 1.02 + w * 0.045 * max(puff, 0.25), 0.74 + t * 0.2))
    bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    cushion = make_object('hd_bed_headboard_cushion', bm, boucle, empty)

    # mattress
    bm = bmesh.new()
    add_box(bm, (0, -0.01, 0.39), (0.96, 1.96, 0.24), bevel=0.05, segments=5)
    mattress = make_object('hd_bed_mattress', bm, material('hd_mattress', '#f3efe6', rough=0.9), empty)

    def pillow(name, mat, size, at, tilt_x, turn_z):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=8, use_grid_fill=True)
        hx, hy, hz = size
        for v in bm.verts:
            u, w, t = v.co.x * 2, v.co.y * 2, v.co.z * 2
            puff = (1 - 0.75 * u * u) * (1 - 0.75 * w * w)
            v.co = Vector((u * hx, w * hy, t * hz * max(puff, 0.08)))
        bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(tilt_x), 3, 'X'))
        bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(turn_z), 3, 'Z'))
        bmesh.ops.translate(bm, vec=Vector(at), verts=bm.verts[:])
        return make_object(name, bm, mat, empty)

    white = material('hd_pillow', '#fbf8f2', rough=0.95)
    pillows = [
        # two sleeping pillows lying flat-ish…
        pillow('hd_pillow_l', white, (0.21, 0.16, 0.075), (-0.23, 0.74, 0.575), -12, -4),
        pillow('hd_pillow_r', white, (0.21, 0.16, 0.075), (0.23, 0.74, 0.575), -12, 4),
        # …two square accent cushions standing against the headboard (terracotta, sage)…
        pillow('hd_cushion_terracotta', material('hd_cushion_terracotta', '#b5563a', rough=1.0), (0.2, 0.06, 0.2), (-0.22, 0.88, 0.72), -14, 3),
        pillow('hd_cushion_sage', material('hd_cushion_sage', '#8c9a7c', rough=1.0), (0.2, 0.06, 0.2), (0.22, 0.88, 0.72), -14, -5),
        # …and a small lumbar one in front, in the inabel weave
        pillow('hd_cushion_lumbar', inabel_material(), (0.2, 0.07, 0.1), (0.0, 0.62, 0.62), -20, 0),
    ]

    # duvet: cloth simulation draped over the mattress, with a turned-down fold at the top
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=44, y_segments=40, size=0.5)
    bmesh.ops.scale(bm, vec=Vector((1.34, 1.22, 1)), verts=bm.verts[:])
    bmesh.ops.translate(bm, vec=Vector((0, -0.33, 0.6)), verts=bm.verts[:])
    duvet = make_object('hd_bed_blanket', bm, material('hd_blanket', '#ece5d8', rough=1.0), empty, smooth=True)
    drape(duvet, colliders=[mattress, frame] + pillows[:2], frames=45)
    solid = duvet.modifiers.new('thickness', 'SOLIDIFY')
    solid.thickness = 0.02
    solid.offset = 1
    apply_modifiers(duvet)
    bm = bmesh.new()
    add_box(bm, (0, 0.27, 0.535), (1.0, 0.16, 0.035), bevel=0.016, segments=4)
    make_object('hd_bed_fold', bm, material('hd_blanket_fold', '#f5f1e8', rough=1.0), empty)

    # inabel throw folded across the foot, draped over the end of the bed
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=36, y_segments=16, size=0.5)
    bmesh.ops.scale(bm, vec=Vector((1.2, 0.5, 1)), verts=bm.verts[:])
    bmesh.ops.translate(bm, vec=Vector((0, -0.78, 0.68)), verts=bm.verts[:])
    throw = make_object('hd_bed_throw', bm, inabel_material(), empty, smooth=True, uv_scale=0.5)
    drape(throw, colliders=[mattress, frame, duvet], frames=40)
    solid = throw.modifiers.new('thickness', 'SOLIDIFY')
    solid.thickness = 0.01
    solid.offset = 1
    apply_modifiers(throw)


# ------------------------------------------------------------------ bed

def drape(cloth, colliders, frames=45):
    """Run Blender's cloth simulation for `frames` frames and freeze the result."""
    for c in colliders:
        col = c.modifiers.new('Collision', 'COLLISION')
        c.collision.thickness_outer = 0.006
        c.collision.cloth_friction = 8
    mod = cloth.modifiers.new('Cloth', 'CLOTH')
    s = mod.settings
    s.quality = 8
    s.mass = 0.25
    s.air_damping = 1.5
    s.tension_stiffness = s.compression_stiffness = 12
    s.shear_stiffness = 8
    s.bending_stiffness = 0.15  # soft fabric → folds
    mod.collision_settings.distance_min = 0.006
    mod.collision_settings.use_self_collision = False
    mod.point_cache.frame_start = 1
    mod.point_cache.frame_end = frames
    for f in range(1, frames + 1):
        scene.frame_set(f)
    with bpy.context.temp_override(active_object=cloth, object=cloth, selected_objects=[cloth], selected_editable_objects=[cloth]):
        bpy.ops.object.modifier_apply(modifier='Cloth')
    scene.frame_set(1)
    for c in colliders:
        for m in [m for m in c.modifiers if m.type == 'COLLISION']:
            c.modifiers.remove(m)


# ------------------------------------------------------------------ ergonomic office chair

def tube(points, radius, cyclic=False, resolution=3):
    """A round tube along a polyline (built as a bevelled curve, then converted to mesh)."""
    cu = bpy.data.curves.new('tube', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = resolution
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for p, c in zip(sp.points, points):
        p.co = (c[0], c[1], c[2], 1)
    sp.use_cyclic_u = cyclic
    ob = bpy.data.objects.new('tube_tmp', cu)
    scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.curves.remove(cu)
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    return bm


def merge(dst, src):
    """Append bmesh `src` into bmesh `dst`."""
    tmp = bpy.data.meshes.new('merge_tmp')
    src.to_mesh(tmp)
    src.free()
    dst.from_mesh(tmp)
    bpy.data.meshes.remove(tmp)


def mesh_fabric_material():
    """See-through woven mesh: a small RGBA texture (threads opaque, gaps transparent), alpha-clipped."""
    import numpy as np
    size, period, thread = 128, 16, 6
    img = bpy.data.images.new('hd_mesh_weave', size, size, alpha=True)
    x = np.arange(size)
    X, Y = np.meshgrid(x, x)
    threads = ((X % period) < thread) | ((Y % period) < thread)
    shade = 0.035 + 0.02 * (((X // period) + (Y // period)) % 2)  # over/under weave variation
    px = np.zeros((size, size, 4), dtype=np.float32)
    px[..., :3] = shade[..., None]
    px[..., 3] = threads.astype(np.float32)
    img.pixels.foreach_set(px.ravel())
    img.pack()
    m = bpy.data.materials.new('hd_mesh')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    clip = nt.nodes.new('ShaderNodeMath')
    clip.operation = 'ROUND'  # recognised by the glTF exporter as an alpha cut-off
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tex.outputs['Alpha'], clip.inputs[0])
    nt.links.new(clip.outputs[0], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = 0.8
    m.use_backface_culling = False
    return m


def back_point(u, v):
    """Point on the curved mesh backrest. u ∈ [-1, 1] across, v ∈ [0, 1] bottom → top.
    The sides wrap toward the sitter (+Y), with a lumbar bulge low down and the top leaning back."""
    half_w = 0.215 + 0.025 * math.sin(math.pi * min(v * 1.25, 1))
    x = u * half_w
    z = 0.6 + v * 0.56
    y = -0.255 + 0.075 * u * u + 0.03 * math.exp(-((v - 0.27) / 0.14) ** 2) - 0.035 * v * v
    # tilt the whole back ~8° (top moves away from the desk)
    py, pz = -0.255, 0.6
    t = math.radians(8)
    dy, dz = y - py, z - pz
    return Vector((x, py + dy * math.cos(t) - dz * math.sin(t), pz + dy * math.sin(t) + dz * math.cos(t)))


def build_office_chair(empty):
    clear_children(empty)
    alu = material('hd_aluminium', '#c9ccd1', rough=0.28, metal=1.0)
    chrome = material('hd_chrome', '#e6e8ea', rough=0.12, metal=1.0)
    black = material('hd_black_plastic', '#1d1e21', rough=0.5)
    fabric = material('hd_seat_fabric', '#3a3e44', rough=0.95)
    pad = material('hd_arm_pad', '#17181b', rough=0.65)

    # --- five-star base with casters
    base = bmesh.new()
    add_rod(base, (0, 0, 0.075), (0, 0, 0.125), 0.055, segments=24)
    wheels = bmesh.new()
    for i in range(5):
        a = math.radians(90 + i * 72)
        leg = bmesh.ops.create_cube(base, size=1.0)['verts']
        L = 0.3
        for v in leg:  # tapered arm, thinner toward the tip and sloping down
            k = v.co.x + 0.5  # 0 at hub … 1 at tip
            v.co = Vector((0.04 + k * L, v.co.y * 0.05 * (1 - 0.3 * k), 0.1 - 0.022 * k + v.co.z * 0.035 * (1 - 0.35 * k)))
        bmesh.ops.rotate(base, verts=leg, cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, 'Z'))
        d = Vector((math.cos(a), math.sin(a), 0))
        tip = d * 0.325
        side = Vector((-d.y, d.x, 0))
        add_box(base, tip + Vector((0, 0, 0.062)), (0.032, 0.032, 0.03), bevel=0.006)  # caster fork
        for sgn in (-1, 1):  # twin wheels
            c = tip + side * (sgn * 0.011) + Vector((0, 0, 0.03))
            add_rod(wheels, c - side * 0.007, c + side * 0.007, 0.028, segments=18)
    make_object('hd_chair_base', base, alu, empty)
    make_object('hd_chair_wheels', wheels, black, empty)

    # --- gas lift and tilt mechanism
    lift = bmesh.new()
    add_rod(lift, (0, 0, 0.12), (0, 0, 0.27), 0.03, segments=20)
    add_box(lift, (0, 0, 0.41), (0.2, 0.24, 0.055), bevel=0.01)
    add_rod(lift, (0.1, 0.07, 0.405), (0.235, 0.11, 0.395), 0.006, segments=8)
    knob = bmesh.ops.create_uvsphere(lift, u_segments=12, v_segments=8, radius=0.014)['verts']
    bmesh.ops.translate(lift, vec=Vector((0.24, 0.112, 0.395)), verts=knob)
    make_object('hd_chair_mechanism', lift, black, empty)
    rod = bmesh.new()
    add_rod(rod, (0, 0, 0.26), (0, 0, 0.39), 0.022, segments=20)
    make_object('hd_chair_gaslift', rod, chrome, empty)

    # --- seat: padded cushion with a waterfall front edge, on a plastic shell
    seat = bmesh.new()
    verts = bmesh.ops.create_cube(seat, size=1.0)['verts']
    bmesh.ops.subdivide_edges(seat, edges=seat.edges[:], cuts=10, use_grid_fill=True)
    for v in seat.verts:
        x, y, z = v.co.x * 0.5, v.co.y * 0.48, v.co.z * 0.075
        top = z > 0
        if top:
            z -= 0.012 * (1 - (2 * x) ** 2) * (1 - (2 * y / 0.96) ** 2)  # gentle dish
        if y > 0.12:
            z -= (y - 0.12) ** 2 * 1.4  # waterfall edge rolls down at the front
        v.co = Vector((x, y + 0.02, z + 0.5))
    edges = [e for e in seat.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(60)]
    bmesh.ops.bevel(seat, geom=edges, offset=0.03, segments=4, profile=0.5, affect='EDGES', clamp_overlap=True)
    make_object('hd_chair_seat', seat, fabric, empty)
    shell = bmesh.new()
    add_box(shell, (0, 0.01, 0.452), (0.47, 0.45, 0.022), bevel=0.009)
    make_object('hd_chair_shell', shell, black, empty)

    # --- mesh backrest: curved frame + woven mesh + lumbar bar + spine
    n = 10  # superellipse exponent for the frame outline (rounded rectangle)
    outline = []
    for i in range(96):
        t = i / 96 * 2 * math.pi
        c, s_ = math.cos(t), math.sin(t)
        u = math.copysign(abs(c) ** (2 / n), c)
        v = 0.5 + 0.5 * math.copysign(abs(s_) ** (2 / n), s_)
        outline.append(back_point(u, v))
    frame = tube(outline, 0.014, cyclic=True)
    lumbar = tube([back_point(u / 10, 0.27) + Vector((0, 0.012, 0)) for u in range(-9, 10)], 0.009)
    merge(frame, lumbar)
    bottom = back_point(0, 0)
    spine = tube([Vector((0, -0.09, 0.41)), Vector((0, -0.2, 0.43)), Vector((0, -0.27, 0.5)), bottom + Vector((0, -0.01, -0.01))], 0.017)
    merge(frame, spine)
    make_object('hd_chair_backframe', frame, black, empty)

    weave = bmesh.new()
    N = 28
    grid = [[weave.verts.new(back_point(-1 + 2 * i / N, j / N)) for i in range(N + 1)] for j in range(N + 1)]
    for j in range(N):
        for i in range(N):
            weave.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    make_object('hd_chair_mesh', weave, mesh_fabric_material(), empty, uv_scale=0.03, fix_normals=False)

    # --- armrests: bracket from under the seat, post, soft pad
    arms = bmesh.new()
    pads = bmesh.new()
    for sx in (-1, 1):
        add_box(arms, (sx * 0.2, -0.02, 0.43), (0.16, 0.05, 0.02), bevel=0.006)
        add_box(arms, (sx * 0.275, -0.02, 0.56), (0.035, 0.065, 0.26), bevel=0.012, segments=3)
        add_box(pads, (sx * 0.275, 0.0, 0.7), (0.085, 0.26, 0.032), bevel=0.014, segments=4)
    make_object('hd_chair_arms', arms, black, empty)
    make_object('hd_chair_armpads', pads, pad, empty)


# ------------------------------------------------------------------ acoustic guitar on a stand

# Smooth Catmull-Rom spline for a classic Martin D-28 dreadnought body (0.505m long)
# Control points (z_length, half_width) from bottom tail to neck block
GUITAR_CTRL = [
    (0.000, 0.000),
    (0.014, 0.095),
    (0.055, 0.168),
    (0.125, 0.199),
    (0.195, 0.188),
    (0.258, 0.145),
    (0.302, 0.131),
    (0.352, 0.145),
    (0.410, 0.151),
    (0.462, 0.126),
    (0.493, 0.072),
    (0.505, 0.000),
]


def _catmull_rom_2d(pts, samples_per_seg=8):
    """Uniform Catmull-Rom C1 spline through 2D control points (no stair-stepping)."""
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0 = pts[max(0, i - 1)]
        p1 = pts[i]
        p2 = pts[i + 1]
        p3 = pts[min(n - 1, i + 2)]
        steps = samples_per_seg if i < n - 2 else samples_per_seg + 1
        for k in range(steps):
            t = k / samples_per_seg
            t2, t3 = t * t, t * t * t
            z = 0.5 * (
                (2 * p1[0])
                + (-p0[0] + p2[0]) * t
                + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
            )
            w = 0.5 * (
                (2 * p1[1])
                + (-p0[1] + p2[1]) * t
                + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
            )
            out.append((max(0.0, w), max(0.0, min(0.505, z))))
    return out


def _resample_closed_contour(pts, n_total=96):
    """Resample a closed 2D loop to n_total evenly spaced points by arc length."""
    cum = [0.0]
    m = len(pts)
    for i in range(m):
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % m]
        cum.append(cum[-1] + math.hypot(x2 - x1, z2 - z1))
    total = cum[-1]
    res = []
    j = 0
    for i in range(n_total):
        target = (i / n_total) * total
        while j < m - 1 and cum[j + 1] < target:
            j += 1
        seg = cum[j + 1] - cum[j]
        u = (target - cum[j]) / seg if seg > 1e-9 else 0.0
        x1, z1 = pts[j]
        x2, z2 = pts[(j + 1) % m]
        res.append((x1 + (x2 - x1) * u, z1 + (z2 - z1) * u))
    return res


def guitar_contour(n_total=96):
    """Butter-smooth, arc-length-uniform closed contour (x, z) ordered CCW around the soundhole."""
    half = _catmull_rom_2d(GUITAR_CTRL, samples_per_seg=8)
    # Build full closed loop: bottom -> right (+X) -> top -> left (-X)
    raw = [(0.0, 0.0)] + [(w, z) for w, z in half[1:-1] if w > 1e-4] + [(0.0, 0.505)] + [(-w, z) for w, z in reversed(half[1:-1]) if w > 1e-4]
    pts = _resample_closed_contour(raw, n_total)
    # Order CCW around (0, hole_z) starting at angle 0 (+X) so radial bridge to soundhole never twists!
    hole_z = 0.345
    pts.sort(key=lambda p: (math.atan2(p[1] - hole_z, p[0]) % (2 * math.pi)))
    return pts


def offset_contour(pts, inset):
    """Offset a closed CCW contour inward by `inset` metres along vertex normals."""
    n = len(pts)
    out = []
    for i in range(n):
        x0, z0 = pts[(i - 1) % n]
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % n]
        tx, tz = x2 - x0, z2 - z0
        tlen = math.hypot(tx, tz) or 1.0
        # For CCW contour in (x, z), inward normal is (-tz, tx) / tlen
        nx, nz = -tz / tlen, tx / tlen
        out.append((x1 + nx * inset, z1 + nz * inset))
    return out


def add_cylinder_y(bm, center, radius, depth, segments=32, cap_front=True, cap_back=True):
    """Cylinder aligned along Y (front = -Y, back = +Y)."""
    cx, cy, cz = center
    ring_f = []
    ring_b = []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        x = cx + math.cos(a) * radius
        z = cz + math.sin(a) * radius
        ring_f.append(bm.verts.new((x, cy - depth / 2, z)))
        ring_b.append(bm.verts.new((x, cy + depth / 2, z)))
    for i in range(segments):
        j = (i + 1) % segments
        bm.faces.new((ring_f[i], ring_f[j], ring_b[j], ring_b[i]))
    if cap_front:
        bm.faces.new(ring_f)
    if cap_back:
        bm.faces.new(list(reversed(ring_b)))


def build_guitar(empty):
    clear_children(empty)
    spruce = material('hd_guitar_top', '#e4c28e', rough=0.34)
    mahogany = material('hd_guitar_body', '#6e3618', rough=0.30)
    binding = material('hd_guitar_binding', '#efe4ce', rough=0.35)
    pickguard_mat = material('hd_guitar_pickguard', '#2b140d', rough=0.22)
    dark = material('hd_guitar_dark', '#1f140d', rough=0.45)
    hole_mat = material('hd_guitar_hole', '#060403', rough=1.0)
    bone = material('hd_guitar_bone', '#f4eee0', rough=0.28)
    steel = material('hd_guitar_steel', '#d8d8d8', rough=0.18, metal=1.0)
    stand_mat = material('hd_stand', '#18181b', rough=0.45, metal=0.6)
    made = []

    body_depth = 0.112
    hole_z = 0.345
    hole_r = 0.050
    N = 96

    outer = guitar_contour(N)
    inner = offset_contour(outer, 0.0032)  # crisp 3.2mm cream binding width

    # 1. Mahogany body sides & gently tapered back (using exact shared contour -> zero gaps!)
    bm = bmesh.new()
    side_front = [bm.verts.new((x, 0.0028, z)) for x, z in outer]
    side_back = [bm.verts.new((x, body_depth - 0.015 * (z / 0.505), z)) for x, z in outer]
    for i in range(N):
        j = (i + 1) % N
        bm.faces.new((side_front[i], side_front[j], side_back[j], side_back[i]))
    back_face = bm.faces.new(list(reversed(side_back)))
    bmesh.ops.triangulate(bm, faces=[back_face])
    back_edges = [e for e in bm.edges if all(v in side_back for v in e.verts)]
    bmesh.ops.bevel(bm, geom=back_edges, offset=0.004, segments=2, profile=0.5, affect='EDGES', clamp_overlap=True)
    made.append(make_object('hd_guitar_body', bm, mahogany, empty))

    # 2. Delicate flush ivory binding along the front rim (3.2mm face x 3mm side lip)
    bm = bmesh.new()
    b_of = [bm.verts.new((x, -0.0008, z)) for x, z in outer]
    b_ob = [bm.verts.new((x, 0.0030, z)) for x, z in outer]
    b_if = [bm.verts.new((x, -0.0008, z)) for x, z in inner]
    for i in range(N):
        j = (i + 1) % N
        bm.faces.new((b_of[i], b_of[j], b_if[j], b_if[i]))
        bm.faces.new((b_ob[i], b_ob[j], b_of[j], b_of[i]))
    made.append(make_object('hd_guitar_binding', bm, binding, empty))

    # 3. Seamless spruce soundboard bridging exact `inner` contour to the circular soundhole!
    bm = bmesh.new()
    ring_outer = [bm.verts.new((x, -0.0008, z)) for x, z in inner]
    ring_hole = []
    ring_lip = []
    for x, z in inner:
        a = math.atan2(z - hole_z, x)
        hx = math.cos(a) * hole_r
        hz = hole_z + math.sin(a) * hole_r
        ring_hole.append(bm.verts.new((hx, -0.0008, hz)))
        ring_lip.append(bm.verts.new((hx, 0.006, hz)))
    for i in range(N):
        j = (i + 1) % N
        bm.faces.new((ring_outer[i], ring_outer[j], ring_hole[j], ring_hole[i]))
        bm.faces.new((ring_hole[i], ring_hole[j], ring_lip[j], ring_lip[i]))
    made.append(make_object('hd_guitar_top', bm, spruce, empty))

    # Recessed dark acoustic chamber behind the soundhole (3.5cm deep -> crisp InkEffect depth ring!)
    bm = bmesh.new()
    add_cylinder_y(bm, (0.0, 0.025, hole_z), hole_r * 1.18, 0.036, segments=48, cap_front=False, cap_back=True)
    made.append(make_object('hd_guitar_hole', bm, hole_mat, empty))

    # Concentric rosette rings around soundhole
    bm = bmesh.new()
    r_seg = 64
    for r0, r1 in ((hole_r + 0.0045, hole_r + 0.0072), (hole_r + 0.0092, hole_r + 0.0128)):
        ri = [bm.verts.new((math.cos(2 * math.pi * i / r_seg) * r0, -0.0020, hole_z + math.sin(2 * math.pi * i / r_seg) * r0)) for i in range(r_seg)]
        ro = [bm.verts.new((math.cos(2 * math.pi * i / r_seg) * r1, -0.0020, hole_z + math.sin(2 * math.pi * i / r_seg) * r1)) for i in range(r_seg)]
        for i in range(r_seg):
            j = (i + 1) % r_seg
            bm.faces.new((ri[i], ri[j], ro[j], ro[i]))
    made.append(make_object('hd_guitar_rosette', bm, dark, empty))

    # 4. Smooth spline teardrop pickguard hugging the treble side of the rosette (clean convex quad strip — zero concave overlap!)
    pg_segs = 18
    pg_inner = []
    for k in range(pg_segs + 1):
        a = math.radians(64 - (136 * k / pg_segs))
        pg_inner.append((math.cos(a) * (hole_r + 0.015), hole_z + math.sin(a) * (hole_r + 0.015)))
    pg_outer_ctrl = [
        pg_inner[0],
        (0.068, 0.398),
        (0.108, 0.366),
        (0.138, 0.322),
        (0.148, 0.276),
        (0.130, 0.238),
        (0.088, 0.230),
        (0.048, 0.258),
        pg_inner[-1],
    ]
    # Sample outer spline densely then resample to exact pg_segs + 1 points paired with pg_inner
    pg_dense = []
    m_pg = len(pg_outer_ctrl)
    for i in range(m_pg - 1):
        p0 = pg_outer_ctrl[max(0, i - 1)]
        p1 = pg_outer_ctrl[i]
        p2 = pg_outer_ctrl[i + 1]
        p3 = pg_outer_ctrl[min(m_pg - 1, i + 2)]
        for k in range(8):
            t = k / 8
            t2, t3 = t * t, t * t * t
            px = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            pz = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            pg_dense.append((px, pz))
    pg_dense.append(pg_outer_ctrl[-1])
    pg_outer = [pg_dense[round(k * (len(pg_dense) - 1) / pg_segs)] for k in range(pg_segs + 1)]
    bm = bmesh.new()
    in_f = [bm.verts.new((x, -0.0028, z)) for x, z in pg_inner]
    out_f = [bm.verts.new((x, -0.0028, z)) for x, z in pg_outer]
    in_b = [bm.verts.new((x, -0.0006, z)) for x, z in pg_inner]
    out_b = [bm.verts.new((x, -0.0006, z)) for x, z in pg_outer]
    for i in range(pg_segs):
        bm.faces.new((in_f[i], out_f[i], out_f[i + 1], in_f[i + 1]))
        bm.faces.new((in_f[i], in_f[i + 1], in_b[i + 1], in_b[i]))
        bm.faces.new((out_f[i + 1], out_f[i], out_b[i], out_b[i + 1]))
    made.append(make_object('hd_guitar_pickguard', bm, pickguard_mat, empty))

    # 5. Sculpted belly bridge + bone saddle + 6 bridge pins + bone nut
    bm = bmesh.new()
    bridge_pts = [
        (-0.078, 0.180),
        (-0.078, 0.198),
        (-0.042, 0.203),
        (0.000, 0.206),
        (0.042, 0.203),
        (0.078, 0.198),
        (0.078, 0.180),
        (0.048, 0.168),
        (0.000, 0.163),
        (-0.048, 0.168),
    ]
    br_f = [bm.verts.new((x, -0.0110, z)) for x, z in bridge_pts]
    br_b = [bm.verts.new((x, -0.0005, z)) for x, z in bridge_pts]
    for i in range(len(bridge_pts)):
        j = (i + 1) % len(bridge_pts)
        bm.faces.new((br_f[i], br_f[j], br_b[j], br_b[i]))
    bmesh.ops.triangulate(bm, faces=[bm.faces.new(br_f)])
    made.append(make_object('hd_guitar_bridge', bm, dark, empty))

    bm = bmesh.new()
    add_box(bm, (0.0, -0.0132, 0.192), (0.074, 0.006, 0.0035), bevel=0.001)
    for i in range(6):
        u = (i - 2.5) / 2.5
        add_cylinder_y(bm, (u * 0.027, -0.0126, 0.178), 0.0028, 0.006, segments=10)
    nut_z = 0.875
    add_box(bm, (0.0, -0.010, nut_z), (0.045, 0.008, 0.005), bevel=0.0012)
    made.append(make_object('hd_guitar_bone', bm, bone, empty))

    # 6. Tapered C-profile mahogany neck + sculpted Spanish heel + 14-degree tapered headstock
    bm = bmesh.new()
    neck_slices = 14
    arc_pts = 11
    rings = []
    for s in range(neck_slices + 1):
        t = s / neck_slices
        z = 0.500 + t * (nut_z - 0.500)
        half_w = 0.0285 * (1 - t) + 0.0218 * t
        heel_extra = 0.068 * ((1 - t / 0.18) ** 2.2) if t < 0.18 else 0.0
        depth = 0.024 * (1 - t) + 0.020 * t + heel_extra
        ring = []
        for k in range(arc_pts):
            a = math.pi * k / (arc_pts - 1)
            x = math.cos(a) * half_w
            y = -0.002 + math.sin(a) * depth
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for s in range(neck_slices):
        for k in range(arc_pts - 1):
            bm.faces.new((rings[s][k], rings[s][k + 1], rings[s + 1][k + 1], rings[s + 1][k]))
        bm.faces.new((rings[s][-1], rings[s][0], rings[s + 1][0], rings[s + 1][-1]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])

    hs_pts = [
        (-0.023, 0.0),
        (0.023, 0.0),
        (0.036, 0.045),
        (0.040, 0.155),
        (0.034, 0.172),
        (0.000, 0.176),
        (-0.034, 0.172),
        (-0.040, 0.155),
        (-0.036, 0.045),
    ]
    hs_xf = Matrix.Translation((0.0, 0.004, nut_z - 0.002)) @ Matrix.Rotation(math.radians(-14), 4, 'X')
    hs_f = [bm.verts.new(hs_xf @ Vector((x, -0.008, l))) for x, l in hs_pts]
    hs_b = [bm.verts.new(hs_xf @ Vector((x, 0.008, l))) for x, l in hs_pts]
    for i in range(len(hs_pts)):
        j = (i + 1) % len(hs_pts)
        bm.faces.new((hs_f[i], hs_f[j], hs_b[j], hs_b[i]))
    bmesh.ops.triangulate(bm, faces=[bm.faces.new(hs_f), bm.faces.new(list(reversed(hs_b)))])
    made.append(make_object('hd_guitar_neck', bm, mahogany, empty))

    # 7. Tapered rosewood fretboard extending over the soundboard to the soundhole
    bm = bmesh.new()
    fb_z0, fb_z1 = 0.402, nut_z
    w0, w1 = 0.0295, 0.022
    v_fb = [
        bm.verts.new((-w0, -0.0085, fb_z0)),
        bm.verts.new((w0, -0.0085, fb_z0)),
        bm.verts.new((w1, -0.0085, fb_z1)),
        bm.verts.new((-w1, -0.0085, fb_z1)),
        bm.verts.new((-w0, -0.0010, fb_z0)),
        bm.verts.new((w0, -0.0010, fb_z0)),
        bm.verts.new((w1, -0.0010, fb_z1)),
        bm.verts.new((-w1, -0.0010, fb_z1)),
    ]
    for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([v_fb[i] for i in f])
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.0012, segments=2, profile=0.5, affect='EDGES', clamp_overlap=True)
    made.append(make_object('hd_guitar_board', bm, dark, empty))

    # 8. Frets, 3+3 machine heads (capstans, gearboxes & oval tuning keys), 6 strings, endpin
    bm = bmesh.new()
    scale = nut_z - 0.192
    for n in range(1, 20):
        z = nut_z - scale * (1 - 2 ** (-n / 12))
        if z < fb_z0 + 0.004:
            continue
        t = (z - fb_z0) / (fb_z1 - fb_z0)
        fw = 2 * (w0 * (1 - t) + w1 * t)
        add_box(bm, (0.0, -0.0094, z), (fw, 0.0022, 0.0018))

    peg_tips = []
    for side in (-1, 1):
        for k in range(3):
            hl = 0.045 + k * 0.044
            px = side * 0.023
            post_base = hs_xf @ Vector((px, -0.006, hl))
            post_top = hs_xf @ Vector((px, -0.024, hl))
            add_rod(bm, post_base, post_top, 0.0032, segments=10)
            peg_tips.append((side, k, hs_xf @ Vector((px, -0.017, hl))))
            gear_c = hs_xf @ Vector((px, 0.014, hl))
            add_box(bm, gear_c, (0.015, 0.012, 0.017), bevel=0.002)
            stem_end = hs_xf @ Vector((side * 0.056, 0.014, hl))
            add_rod(bm, gear_c, stem_end, 0.0024, segments=8)
            btn_c = hs_xf @ Vector((side * 0.064, 0.014, hl))
            add_box(bm, btn_c, (0.016, 0.006, 0.012), bevel=0.0025)

    peg_order = [(-1, 0), (-1, 1), (-1, 2), (1, 2), (1, 1), (1, 0)]
    peg_map = {(s, k): pos for s, k, pos in peg_tips}
    for i in range(6):
        u = (i - 2.5) / 2.5
        p_bridge = Vector((u * 0.027, -0.0155, 0.192))
        p_nut = Vector((u * 0.0185, -0.0125, nut_z))
        p_peg = peg_map[peg_order[i]]
        r_str = 0.00125 - i * 0.00008
        add_rod(bm, p_bridge, p_nut, r_str, segments=6)
        add_rod(bm, p_nut, p_peg, r_str, segments=6)

    add_rod(bm, (0.0, body_depth * 0.5, 0.002), (0.0, body_depth * 0.5, -0.014), 0.005, segments=10)
    made.append(make_object('hd_guitar_metal', bm, steel, empty))

    # Lean the guitar BACKWARD (-14° around X: +Z tilts toward +Y) onto its A-frame stand
    lean_deg = -14.0
    lean_rad = math.radians(lean_deg)
    lean = Matrix.Translation((0.0, 0.0, 0.118)) @ Matrix.Rotation(lean_rad, 4, 'X')
    for o in made:
        o.data.transform(lean)

    # 9. Classic tubular A-frame acoustic guitar stand cradling the body flush (zero floating/clipping)
    # Exact contact points of leaned guitar at x=±0.118 (body bottom z_local≈0.024):
    #   bottom-front -> (±0.118,  0.006, 0.141)
    #   bottom-back  -> (±0.118,  0.114, 0.114)
    #   upper-back   -> (±0.100,  0.190, 0.401)
    st = bmesh.new()
    pad_mat = material('hd_stand_pad', '#121216', rough=0.85)
    pad = bmesh.new()

    apex_y = 0.210
    apex_z = 0.405
    front_foot_y = 0.065
    back_foot_y = 0.345
    foot_x = 0.168
    apex_x = 0.112
    cradle_x = 0.118

    for sx in (-1, 1):
        # Left/right A-frame side legs: front foot -> top apex -> back foot
        f_foot = Vector((sx * foot_x, front_foot_y, 0.012))
        b_foot = Vector((sx * foot_x, back_foot_y, 0.012))
        apex = Vector((sx * apex_x, apex_y, apex_z))
        merge(st, tube([f_foot, apex], 0.010))
        merge(st, tube([apex, b_foot], 0.010))
        # Rubber feet caps touching the floor cleanly at z=0
        add_rod(pad, (sx * foot_x, front_foot_y, 0.0), (sx * foot_x, front_foot_y, 0.022), 0.014, 0.013, segments=12)
        add_rod(pad, (sx * foot_x, back_foot_y, 0.0), (sx * foot_x, back_foot_y, 0.022), 0.014, 0.013, segments=12)

        # Weld point on the front leg at z=0.104 (t = (0.104 - 0.012) / (0.405 - 0.012) = 0.234)
        t_leg = (0.104 - 0.012) / (apex_z - 0.012)
        leg_joint = f_foot.lerp(apex, t_leg)
        arm_back = Vector((sx * cradle_x, 0.122, 0.100))
        arm_front = Vector((sx * cradle_x, -0.012, 0.133))
        arm_lip = Vector((sx * cradle_x, -0.028, 0.168))
        merge(st, tube([leg_joint, arm_back], 0.009))
        # Thick foam-padded cradle arm flush along the guitar's -14° bottom + upturned front stop lip
        merge(pad, tube([arm_back, arm_front, arm_lip], 0.0145))

    # Top hinge crossbar & foam backrest cushion touching the guitar's leaned back flush
    merge(st, tube([Vector((-apex_x, apex_y, apex_z)), Vector((apex_x, apex_y, apex_z))], 0.010))
    merge(pad, tube([Vector((-0.090, apex_y - 0.015, apex_z - 0.006)), Vector((0.090, apex_y - 0.015, apex_z - 0.006))], 0.016))
    # Rear lower folding brace connecting left & right back legs
    merge(st, tube([Vector((-0.146, 0.292, 0.165)), Vector((0.146, 0.292, 0.165))], 0.008))

    made.append(make_object('hd_guitar_stand', st, stand_mat, empty))
    made.append(make_object('hd_guitar_stand_pad', pad, pad_mat, empty))

    # Turn the guitar's front face (local -Y) into the room (accounting for empty's parent rotation!)
    here = empty.matrix_world.translation
    world_dir = Vector((-0.30 - here.x, -0.25 - here.y, 0.0)).normalized()
    local_dir = (empty.matrix_world.to_3x3().inverted() @ world_dir).normalized()
    yaw = math.atan2(local_dir.x, -local_dir.y)
    for o in made:
        o.data.transform(Matrix.Rotation(yaw, 4, 'Z'))


# ------------------------------------------------------------------ Crocs (replaces Tsinelas)

def tb(x, y, z):
    """three.js (x, y, z) -> Blender (x, -z, y)."""
    return Vector((x, -z, y))


def add_cylinder_z(bm, center, radius, height, segments=20):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments, radius1=radius, radius2=radius, depth=height)
    bmesh.ops.translate(bm, vec=Vector(center), verts=res['verts'])
    return res['verts']


def add_taper_z(bm, center, r_bot, r_top, height, segments=24):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments, radius1=r_bot, radius2=r_top, depth=height)
    bmesh.ops.translate(bm, vec=Vector(center), verts=res['verts'])
    return res['verts']


def build_single_croc(name_prefix, parent, mirror_x=1.0):
    """Detailed Classic Crocs clog: wide rounded toe box, hollow footbed cavity, midsole groove,
    13 recessed vamp ventilation holes, side vents, sport-mode heel strap + pivot rivets, star charm."""
    foam = material('hd_crocs_foam', '#dfe3e8', rough=0.72)      # clean chalk/bone Crocs (crisp in Ink!)
    sole_band = material('hd_crocs_band', '#3b4a6b', rough=0.75) # subtle dark midsole accent stripe
    hole_dark = material('hd_crocs_hole', '#151822', rough=0.95) # dark interior cavity & vent holes
    charm_mat = material('hd_crocs_charm', '#26348b', rough=0.45)

    # Clog footprint along Y: heel at y = -0.135, toe tip at y = +0.135 (total length 27 cm)
    def clog_half_w(t):
        """t in [0, 1] from heel (0) to toe (1) -> half width in meters."""
        if t < 0.22:
            u = t / 0.22
            return 0.036 + 0.011 * math.sin(u * math.pi / 2)
        if t < 0.55:
            u = (t - 0.22) / 0.33
            return 0.047 - 0.004 * math.sin(u * math.pi)
        u = (t - 0.55) / 0.45
        # Classic chunky rounded Crocs toe box
        return 0.047 + 0.011 * math.sin(min(1.0, u * 1.15) * math.pi) * (1 - 0.15 * u)

    def clog_contour(n=48):
        pts = []
        for i in range(n):
            a = 2 * math.pi * i / n  # 0 = toe (+Y), pi = heel (-Y)
            ca, sa = math.cos(a), math.sin(a)
            y = ca * 0.135
            t = (y + 0.135) / 0.270
            # Slight anatomical curve + full wide rounded Crocs toe box
            arch = 0.005 * math.sin(t * math.pi) * mirror_x
            w = clog_half_w(t) * (abs(sa) ** 0.56) * (1 if sa >= 0 else -1)
            pts.append((w + arch, y))
        return pts

    N = 48
    outline = clog_contour(N)

    # 1. Main sculpted Crocs clog shell (chunky sole + midsole + smooth rounded vamp dome + open heel collar)
    bm = bmesh.new()
    # Vertical rings from bottom tread (z=0.000) up to clean uniform collar/bumper rim (z=0.038)
    r_bot = [bm.verts.new((x * 0.94, y * 0.97, 0.000)) for x, y in outline]
    r_mid1 = [bm.verts.new((x * 1.03, y * 1.01, 0.014)) for x, y in outline]
    r_mid2 = [bm.verts.new((x * 1.01, y * 1.00, 0.028)) for x, y in outline]
    r_rim = [bm.verts.new((x * 0.97, y * 0.985, 0.038 + 0.006 * max(0.0, (y + 0.02) / 0.15))) for x, y in outline]

    # Connect side walls
    for r0, r1 in ((r_bot, r_mid1), (r_mid1, r_mid2), (r_mid2, r_rim)):
        for i in range(N):
            j = (i + 1) % N
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    # Sole bottom cap
    bmesh.ops.triangulate(bm, faces=[bm.faces.new(list(reversed(r_bot)))])

    # Build smooth rounded upper toe vamp seamlessly covering the front half (y = -0.018 to +0.132)
    vamp_rows = 12
    vamp_cols = 15
    v_grid = []
    for r in range(vamp_rows + 1):
        u = r / vamp_rows  # 0 = instep collar, 1 = toe tip
        y = -0.018 + u * 0.150
        t = (y + 0.135) / 0.270
        ca = max(-1.0, min(1.0, y / 0.135))
        sa = math.sqrt(max(0.0, 1.0 - ca * ca))
        hw = clog_half_w(min(0.99, t)) * (sa ** 0.56) * 0.985
        arch = 0.005 * math.sin(t * math.pi) * mirror_x
        row = []
        for c in range(vamp_cols):
            s = (c / (vamp_cols - 1)) * 2 - 1  # -1..+1 across width
            x = arch + s * hw
            base_z = 0.036 + 0.005 * max(0.0, (y + 0.02) / 0.15)
            peak_z = 0.090 * (1.0 - 0.44 * (u ** 1.6))
            dome = math.sqrt(max(0.0, 1.0 - s * s))
            z = base_z + max(0.0, peak_z - base_z) * (dome ** 0.65)
            if u > 0.90:
                blend = (u - 0.90) / 0.10
                z = z * (1.0 - blend) + (base_z + 0.002) * blend
            row.append(bm.verts.new((x, y, z)))
        v_grid.append(row)
    for r in range(vamp_rows):
        for c in range(vamp_cols - 1):
            bm.faces.new((v_grid[r][c], v_grid[r][c + 1], v_grid[r + 1][c + 1], v_grid[r + 1][c]))

    # Footbed top surface (recessed inside the heel opening)
    r_inner = [bm.verts.new((x * 0.84, y * 0.90, 0.024)) for x, y in outline]
    for i in range(N):
        j = (i + 1) % N
        bm.faces.new((r_rim[i], r_rim[j], r_inner[j], r_inner[i]))
    bmesh.ops.triangulate(bm, faces=[bm.faces.new(r_inner)])

    shell = make_object(f'{name_prefix}_shell', bm, foam, parent)

    # 2. Classic midsole accent racing stripe around the perimeter
    bm = bmesh.new()
    s0 = [bm.verts.new((x * 1.035, y * 1.015, 0.015)) for x, y in outline]
    s1 = [bm.verts.new((x * 1.030, y * 1.010, 0.021)) for x, y in outline]
    for i in range(N):
        j = (i + 1) % N
        bm.faces.new((s0[i], s0[j], s1[j], s1[i]))
    band = make_object(f'{name_prefix}_band', bm, sole_band, parent)

    # 3. Signature 13 round toe ventilation holes + side vent slots + dark inner shadow cavity
    bm = bmesh.new()
    def vamp_surface_pt(u, s):
        y = -0.018 + u * 0.150
        t = (y + 0.135) / 0.270
        ca = max(-1.0, min(1.0, y / 0.135))
        sa = math.sqrt(max(0.0, 1.0 - ca * ca))
        hw = clog_half_w(min(0.99, t)) * (sa ** 0.56) * 0.985
        arch = 0.005 * math.sin(t * math.pi) * mirror_x
        x = arch + s * hw
        base_z = 0.036 + 0.005 * max(0.0, (y + 0.02) / 0.15)
        peak_z = 0.090 * (1.0 - 0.44 * (u ** 1.6))
        dome = math.sqrt(max(0.0, 1.0 - s * s))
        z = base_z + max(0.0, peak_z - base_z) * (dome ** 0.65)
        return Vector((x, y, z))

    # Classic Crocs staggered 3-4-4-2 hole pattern on top of the toe box
    hole_specs = [
        (0.24, (-0.42, 0.0, 0.42)),
        (0.42, (-0.56, -0.19, 0.19, 0.56)),
        (0.60, (-0.54, -0.18, 0.18, 0.54)),
        (0.76, (-0.28, 0.28)),
    ]
    for u, s_list in hole_specs:
        for s in s_list:
            p = vamp_surface_pt(u, s)
            # Estimate local outward normal from finite differences
            pu = vamp_surface_pt(min(0.95, u + 0.02), s) - p
            ps = vamp_surface_pt(u, min(0.9, s + 0.04)) - p
            n = ps.cross(pu)
            if n.z < 0:
                n = -n
            n.normalize()
            add_rod(bm, p - n * 0.003, p + n * 0.0022, 0.0058, 0.0058, segments=12)

    # Classic oval side vent ports flush along the curved front midsole/upper edge
    for side in (-1, 1):
        for yv in (0.015, 0.048, 0.080):
            t = (yv + 0.135) / 0.270
            ca = max(-1.0, min(1.0, yv / 0.135))
            sa = math.sqrt(max(0.0, 1.0 - ca * ca))
            arch = 0.005 * math.sin(t * math.pi) * mirror_x
            xv = arch + side * (clog_half_w(t) * (sa ** 0.56) * 0.96)
            add_box(bm, (xv, yv, 0.032), (0.005, 0.015, 0.007), bevel=0.002)

    # Dark recessed heel interior shadow pad
    add_box(bm, (0.0, -0.055, 0.0255), (0.068, 0.12, 0.002), bevel=0.001)
    holes = make_object(f'{name_prefix}_holes', bm, hole_dark, parent)

    # 4. Iconic pivoted Crocs heel strap ("sport mode") + circular side pivot buttons
    bm = bmesh.new()
    strap_pts = []
    for k in range(15):
        a = -math.pi * 0.5 + math.pi * (k / 14)  # left pivot -> around back heel -> right pivot
        x = math.sin(a) * 0.051
        y = -0.026 - math.cos(a) * 0.118
        z = 0.050 + math.cos(a) * 0.015
        strap_pts.append(Vector((x, y, z)))
    # Build flat curved ribbon strap
    s_top, s_bot, s_in_t, s_in_b = [], [], [], []
    for p in strap_pts:
        rad = Vector((p.x, p.y + 0.026, 0.0))
        if rad.length > 1e-4:
            rad.normalize()
        else:
            rad = Vector((0, -1, 0))
        s_top.append(bm.verts.new(p + rad * 0.004 + Vector((0, 0, 0.010))))
        s_bot.append(bm.verts.new(p + rad * 0.004 + Vector((0, 0, -0.010))))
        s_in_t.append(bm.verts.new(p - rad * 0.003 + Vector((0, 0, 0.010))))
        s_in_b.append(bm.verts.new(p - rad * 0.003 + Vector((0, 0, -0.010))))
    for k in range(len(strap_pts) - 1):
        bm.faces.new((s_bot[k], s_bot[k + 1], s_top[k + 1], s_top[k]))
        bm.faces.new((s_in_t[k], s_in_t[k + 1], s_in_b[k + 1], s_in_b[k]))
        bm.faces.new((s_top[k], s_top[k + 1], s_in_t[k + 1], s_in_t[k]))
        bm.faces.new((s_in_b[k], s_in_b[k + 1], s_bot[k + 1], s_bot[k]))
    strap = make_object(f'{name_prefix}_strap', bm, foam, parent)

    # Side rivet buttons + tiny 4-point star Jibbitz charm on toe vamp
    bm = bmesh.new()
    for sx in (-1, 1):
        add_rod(bm, (sx * 0.048, -0.026, 0.050), (sx * 0.057, -0.026, 0.050), 0.0095, 0.0095, segments=16)
    # 4-point sparkle Jibbitz charm snapped into one of the front vamp holes
    cp = vamp_surface_pt(0.42, 0.19 * mirror_x) + Vector((0, 0, 0.004))
    add_box(bm, cp, (0.018, 0.007, 0.0045), bevel=0.001)
    add_box(bm, cp, (0.007, 0.018, 0.0045), bevel=0.001)
    charm = make_object(f'{name_prefix}_rivets', bm, charm_mat, parent)

    return [shell, band, holes, strap, charm]


def replace_tsinelas_with_crocs(sc):
    """Remove the old flip-flops near three (-0.6, 0, 2.3) and place a pair of detailed Crocs."""
    target_xy = tb(-0.6, 0.0, 2.3).xy
    removed = 0
    for o in list(sc.objects):
        if o.type != 'MESH':
            continue
        mw = o.matrix_world
        # Compute world bbox center quickly
        verts = [mw @ v.co for v in o.data.vertices]
        if not verts:
            continue
        cx = sum(v.x for v in verts) / len(verts)
        cy = sum(v.y for v in verts) / len(verts)
        max_z = max(v.z for v in verts)
        if math.hypot(cx - target_xy.x, cy - target_xy.y) < 0.34 and max_z < 0.12:
            bpy.data.objects.remove(o, do_unlink=True)
            removed += 1

    root = bpy.data.objects.new('model_crocs', None)
    sc.collection.objects.link(root)
    root.location = tb(-0.60, 0.0, 2.30)

    # Left & right Crocs kicked off naturally beside the foot of the bed
    for idx, (dx, dy, yaw_deg, mir) in enumerate(((-0.075, 0.015, 16, 1.0), (0.080, -0.040, -18, -1.0))):
        sub = bpy.data.objects.new(f'hd_croc_{idx}', None)
        sc.collection.objects.link(sub)
        sub.parent = root
        sub.location = (dx, dy, 0.0)
        sub.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
        build_single_croc(f'hd_croc_{idx}', sub, mirror_x=mir)
    print(f'[models] replaced {removed} slipper meshes with Crocs', flush=True)


# ------------------------------------------------------------------ Room population props

def populate_room(sc):
    """Add authentic, lived-in details to sparse corners of the kwarto (all baked into the room atlas)."""
    oak = material('pop_oak', '#caa57c', rough=0.52)
    walnut = material('pop_walnut', '#6e4528', rough=0.50)
    steel = material('pop_steel', '#202226', rough=0.40, metal=0.65)
    cream = material('pop_cream', '#eee8dc', rough=0.85)
    ceramic = material('pop_ceramic', '#e6dfd1', rough=0.35)
    navy_fab = material('pop_navy', '#334268', rough=0.92)
    sage_fab = material('pop_sage', '#7f937a', rough=0.88)
    terracotta = material('pop_terra', '#b86244', rough=0.82)
    weave = material('pop_weave', '#c9b28a', rough=0.95)
    grille = material('pop_grille', '#2a2622', rough=0.90)
    brass = material('pop_brass', '#cfa85c', rough=0.28, metal=0.85)
    leaf_m = material('pop_leaf', '#3c613d', rough=0.55)
    book_mats = [
        material('pop_book_0', '#384b78', rough=0.75),
        material('pop_book_1', '#c75a42', rough=0.78),
        material('pop_book_2', '#e5dcc8', rough=0.82),
        material('pop_book_3', '#4e6e58', rough=0.75),
        material('pop_book_4', '#2c2f38', rough=0.72),
    ]

    def grp(name, three_pos, yaw_deg=0.0):
        e = bpy.data.objects.new(name, None)
        sc.collection.objects.link(e)
        e.location = tb(*three_pos)
        e.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
        return e

    # 1. Mid-century slatted oak Window Bench under the Capiz window + books + 35mm SLR camera + basket + planter
    bench = grp('pop_window_bench', (-2.74, 0.0, -0.72), yaw_deg=0.0)
    bm = bmesh.new()
    # Top bench plank (X depth 0.38m, Y length 1.12m, top at Z=0.43m)
    add_box(bm, (0, 0, 0.415), (0.38, 1.12, 0.032), bevel=0.006)
    # 4 splayed tapered legs
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_rod(bm, (sx * 0.155, sy * 0.50, 0.0), (sx * 0.135, sy * 0.46, 0.40), 0.014, 0.019, segments=12)
    # Lower slatted shelf at Z=0.14m
    for ix in (-0.11, -0.04, 0.04, 0.11):
        add_box(bm, (ix, 0, 0.14), (0.045, 0.94, 0.014), bevel=0.002)
    make_object('pop_bench_wood', bm, oak, bench)

    # Woven seagrass basket tucked on lower bench shelf
    bm = bmesh.new()
    add_box(bm, (0.0, -0.22, 0.255), (0.30, 0.36, 0.21), bevel=0.025, segments=3)
    make_object('pop_bench_basket', bm, weave, bench)

    # Stack of 3 large art/film books on the bench + vintage 35mm SLR camera resting on top
    for i, (bw, bl, bh, ang, m) in enumerate((
        (0.24, 0.31, 0.032, 4, book_mats[0]),
        (0.22, 0.29, 0.028, -6, book_mats[2]),
        (0.20, 0.26, 0.024, 2, book_mats[1]),
    )):
        bm = bmesh.new()
        add_box(bm, (0, 0, 0), (bw, bl, bh), bevel=0.003)
        bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(ang), 3, 'Z'))
        bmesh.ops.translate(bm, vec=Vector((0.0, -0.18, 0.431 + i * 0.029 + bh / 2)), verts=bm.verts[:])
        make_object(f'pop_bench_book_{i}', bm, m, bench)

    # Vintage 35mm SLR camera resting on top of the book stack (Z ≈ 0.515, lens pointing +X into room)
    cam_z = 0.515
    bm = bmesh.new()
    add_box(bm, (0.0, -0.18, cam_z + 0.038), (0.042, 0.135, 0.072), bevel=0.005)
    # Pentaprism viewfinder hump
    add_box(bm, (0.0, -0.18, cam_z + 0.084), (0.038, 0.044, 0.024), bevel=0.005)
    make_object('pop_slr_body', bm, steel, bench)
    bm = bmesh.new()
    add_box(bm, (0.0, -0.18, cam_z + 0.068), (0.043, 0.136, 0.016), bevel=0.003)
    # Lens barrel protruding toward +X
    add_rod(bm, (0.020, -0.18, cam_z + 0.038), (0.074, -0.18, cam_z + 0.038), 0.027, 0.025, segments=20)
    add_cylinder_z(bm, (0.0, -0.128, cam_z + 0.080), 0.009, 0.010, segments=12)  # shutter dial
    add_cylinder_z(bm, (0.0, -0.232, cam_z + 0.080), 0.010, 0.010, segments=12)  # rewind crank
    make_object('pop_slr_metal', bm, ceramic, bench)

    # Small ceramic planter on the sunlit north end of the window bench
    bm = bmesh.new()
    add_taper_z(bm, (0.0, 0.34, 0.431 + 0.068), 0.058, 0.074, 0.136, segments=24)
    make_object('pop_bench_pot', bm, ceramic, bench)
    bm = bmesh.new()
    for k in range(11):
        a = k * 2.399
        r_dist = 0.022 + 0.048 * ((k % 4) / 3)
        h = 0.60 + 0.08 * math.sin(k * 1.1)
        p0 = Vector((0.0, 0.34, 0.56))
        p1 = Vector((math.cos(a) * r_dist, 0.34 + math.sin(a) * r_dist, h))
        add_rod(bm, p0, p1, 0.003, 0.002, segments=6)
        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.024)
        bmesh.ops.scale(bm, vec=Vector((1.0, 1.0, 0.18)), verts=res['verts'])
        bmesh.ops.rotate(bm, verts=res['verts'], cent=(0, 0, 0), matrix=Matrix.Rotation(0.35, 3, 'X') @ Matrix.Rotation(a, 3, 'Z'))
        bmesh.ops.translate(bm, vec=p1, verts=res['verts'])
    make_object('pop_bench_leaves', bm, leaf_m, bench)

    # 2. Vintage Guitar Practice Amp + Coiled Cable beside the guitar (three x=-2.74, z=0.22)
    amp = grp('pop_guitar_amp', (-2.74, 0.0, 0.22), yaw_deg=-10.0)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.185), (0.21, 0.35, 0.34), bevel=0.014, segments=3)
    make_object('pop_amp_cab', bm, walnut, amp)
    bm = bmesh.new()
    # Front speaker grille facing +X into the room
    add_box(bm, (0.102, 0, 0.170), (0.014, 0.30, 0.24), bevel=0.004)
    # 4 rubber feet + leather carry handle on top
    for sx in (-0.075, 0.075):
        for sy in (-0.135, 0.135):
            add_cylinder_z(bm, (sx, sy, 0.008), 0.014, 0.016, segments=10)
    merge(bm, tube([Vector((0, -0.075, 0.355)), Vector((0, -0.055, 0.382)), Vector((0, 0.055, 0.382)), Vector((0, 0.075, 0.355))], 0.009))
    # Neat coiled instrument cable resting on the floor beside the amp
    for turn in range(3):
        r_c = 0.072 + turn * 0.011
        pts = [Vector((0.02 + math.cos(2 * math.pi * i / 24) * r_c, -0.25 + math.sin(2 * math.pi * i / 24) * r_c, 0.006 + turn * 0.004)) for i in range(25)]
        merge(bm, tube(pts, 0.0045))
    make_object('pop_amp_grille', bm, grille, amp)
    bm = bmesh.new()
    # Brass top control plate + 5 rotary knobs
    add_box(bm, (0.095, 0, 0.320), (0.018, 0.30, 0.042), bevel=0.003)
    for k in range(5):
        ky = -0.10 + k * 0.05
        add_rod(bm, (0.104, ky, 0.320), (0.118, ky, 0.320), 0.009, 0.008, segments=12)
    make_object('pop_amp_plate', bm, brass, amp)

    # 3. Two framed minimalist prints on the left wall above the guitar amp (three x=-2.98, z=0.22)
    for idx, zy in enumerate((1.58, 2.02)):
        fr = grp(f'pop_wall_print_{idx}', (-2.975, zy, 0.22), yaw_deg=0.0)
        bm = bmesh.new()
        add_box(bm, (0.010, 0, 0), (0.020, 0.30, 0.38), bevel=0.003)
        make_object(f'pop_print_frame_{idx}', bm, walnut, fr)
        bm = bmesh.new()
        add_box(bm, (0.021, 0, 0), (0.004, 0.25, 0.33))
        make_object(f'pop_print_mat_{idx}', bm, cream, fr)
        bm = bmesh.new()
        # Graphic relief shape inside the print so it reads cleanly in Ink mode
        if idx == 0:
            add_rod(bm, (0.024, 0.0, 0.03), (0.027, 0.0, 0.03), 0.068, 0.068, segments=28)
            add_box(bm, (0.025, 0.0, -0.09), (0.003, 0.16, 0.022))
        else:
            add_box(bm, (0.025, -0.04, 0.03), (0.003, 0.075, 0.16))
            add_box(bm, (0.025, 0.055, -0.02), (0.003, 0.065, 0.11))
        make_object(f'pop_print_art_{idx}', bm, book_mats[idx], fr)

    # 4. Slim 3-tier open bookcase beneath the corkboard (three x=-1.72, z=-2.76)
    shelf = grp('pop_cork_bookcase', (-1.72, 0.0, -2.76), yaw_deg=0.0)
    bm = bmesh.new()
    # Steel side frames (W=0.68m along X, D=0.32m along Y, H=1.06m along Z)
    for sx in (-0.33, 0.33):
        for sy in (-0.15, 0.15):
            add_box(bm, (sx, sy, 0.53), (0.018, 0.018, 1.06), bevel=0.002)
        for sz in (0.08, 0.48, 0.86, 1.05):
            add_box(bm, (sx, 0, sz), (0.016, 0.30, 0.016), bevel=0.002)
    make_object('pop_bc_frame', bm, steel, shelf)
    bm = bmesh.new()
    for sz in (0.09, 0.49, 0.87, 1.05):
        add_box(bm, (0, 0, sz), (0.66, 0.30, 0.022), bevel=0.003)
    make_object('pop_bc_wood', bm, oak, shelf)

    # Bottom tier (Z=0.101): storage box + leaning vinyl sleeves
    bm = bmesh.new()
    add_box(bm, (-0.16, 0.0, 0.22), (0.26, 0.26, 0.23), bevel=0.012)
    make_object('pop_bc_box', bm, weave, shelf)
    for i in range(8):
        bm = bmesh.new()
        add_box(bm, (0, 0, 0), (0.010, 0.28, 0.30), bevel=0.001)
        tilt = math.radians(-12 if i >= 6 else 0)
        bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(tilt, 3, 'Y'))
        bmesh.ops.translate(bm, vec=Vector((0.05 + i * 0.026, 0.0, 0.252)), verts=bm.verts[:])
        make_object(f'pop_bc_lp_{i}', bm, book_mats[i % len(book_mats)], shelf)

    # Middle tier (Z=0.501): row of CS & film books of varied heights
    bx = -0.29
    for i, (bw, bd, bh) in enumerate((
        (0.036, 0.21, 0.25), (0.028, 0.20, 0.22), (0.042, 0.22, 0.26), (0.024, 0.19, 0.21),
        (0.034, 0.21, 0.24), (0.030, 0.20, 0.23), (0.038, 0.22, 0.26), (0.026, 0.19, 0.20),
        (0.032, 0.21, 0.24), (0.028, 0.20, 0.22),
    )):
        bm = bmesh.new()
        add_box(bm, (bx + bw / 2, -0.01, 0.501 + bh / 2), (bw - 0.003, bd, bh), bevel=0.002)
        make_object(f'pop_bc_book_{i}', bm, book_mats[i % len(book_mats)], shelf)
        bx += bw + 0.003
    # Leaning book at end of row
    bm = bmesh.new()
    add_box(bm, (0, 0, 0), (0.032, 0.20, 0.23), bevel=0.002)
    bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(-22), 3, 'Y'))
    bmesh.ops.translate(bm, vec=Vector((0.12, -0.01, 0.61)), verts=bm.verts[:])
    make_object('pop_bc_book_lean', bm, book_mats[1], shelf)

    # Upper tier (Z=0.881) & top surface (Z=1.061): notebooks + mini globe on stand
    for i in range(3):
        bm = bmesh.new()
        add_box(bm, (-0.14, 0.0, 0.896 + i * 0.022), (0.24, 0.18, 0.019), bevel=0.002)
        make_object(f'pop_bc_nb_{i}', bm, book_mats[(i + 2) % len(book_mats)], shelf)
    # Mini globe on top shelf
    bm = bmesh.new()
    add_taper_z(bm, (0.14, 0.0, 1.072), 0.052, 0.040, 0.022, segments=20)
    add_rod(bm, (0.14, 0.0, 1.080), (0.14, 0.0, 1.135), 0.008, 0.006, segments=10)
    arc_pts = [Vector((0.14 + math.sin(a) * 0.105, 0.0, 1.225 - math.cos(a) * 0.105)) for a in (math.radians(-25 + 15 * k) for k in range(15))]
    merge(bm, tube(arc_pts, 0.005))
    make_object('pop_globe_stand', bm, brass, shelf)
    bm = bmesh.new()
    res = bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=0.092)
    bmesh.ops.translate(bm, vec=Vector((0.14, 0.0, 1.225)), verts=res['verts'])
    make_object('pop_globe_sphere', bm, ceramic, shelf)

    # 5. Rectangular Woven Floor Rug under the desk & office chair (three x=0.0, z=-1.75)
    rug = grp('pop_desk_rug', (0.0, 0.0, -1.75), yaw_deg=0.0)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.0045), (1.72, 1.20, 0.009), bevel=0.003)
    make_object('pop_desk_rug_base', bm, cream, rug)
    bm = bmesh.new()
    # Clean woven border frame
    for sy in (-0.52, 0.52):
        add_box(bm, (0, sy, 0.0095), (1.54, 0.042, 0.002))
    for sx in (-0.77, 0.77):
        add_box(bm, (sx, 0, 0.0095), (0.042, 1.08, 0.002))
    make_object('pop_desk_rug_border', bm, navy_fab, rug)

    # 6. Desktop Headphone Stand + Over-Ear Studio Headphones (three x=-0.90, y=0.75, z=-2.42)
    hp = grp('pop_headphones', (-0.90, 0.75, -2.42), yaw_deg=24.0)
    bm = bmesh.new()
    add_cylinder_z(bm, (0, 0, 0.007), 0.056, 0.014, segments=24)
    add_rod(bm, (0, 0, 0.014), (0, 0, 0.255), 0.0075, 0.0065, segments=12)
    add_box(bm, (0, 0, 0.258), (0.044, 0.022, 0.010), bevel=0.003)
    make_object('pop_hp_stand', bm, steel, hp)
    bm = bmesh.new()
    # Curved padded headband arching over the stand
    hb_pts = [Vector((math.sin(a) * 0.076, 0.0, 0.165 + math.cos(a) * 0.095)) for a in (math.radians(-85 + 170 * k / 16) for k in range(17))]
    merge(bm, tube(hb_pts, 0.010))
    # Left & right over-ear cups + earpads
    for sx in (-1, 1):
        add_rod(bm, (sx * 0.075, 0.0, 0.165), (sx * 0.072, 0.0, 0.120), 0.004, 0.004, segments=8)
        add_rod(bm, (sx * 0.082, 0.0, 0.112), (sx * 0.054, 0.0, 0.112), 0.038, 0.041, segments=20)
    make_object('pop_hp_cans', bm, grille, hp)

    # 7. Ceramic Pen & Highlighter Cup on desk (three x=-0.76, y=0.75, z=-2.62)
    cup = grp('pop_pen_cup', (-0.76, 0.75, -2.62), yaw_deg=0.0)
    bm = bmesh.new()
    add_taper_z(bm, (0, 0, 0.048), 0.034, 0.039, 0.096, segments=20)
    make_object('pop_pen_cup_body', bm, terracotta, cup)
    bm = bmesh.new()
    for px, py, tx, ty, h in (
        (-0.012, 0.008, -0.032, 0.018, 0.155),
        (0.014, 0.010, 0.034, 0.022, 0.148),
        (0.002, -0.014, 0.008, -0.034, 0.160),
        (-0.010, -0.008, -0.024, -0.026, 0.138),
        (0.012, -0.004, 0.028, -0.014, 0.144),
    ):
        add_rod(bm, (px, py, 0.020), (tx, ty, h), 0.0045, 0.004, segments=8)
    make_object('pop_pens', bm, steel, cup)

    # 8. Tapered Mesh Wastebasket beside the desk right leg (three x=1.16, y=0, z=-2.62)
    bin_g = grp('pop_wastebasket', (1.16, 0.0, -2.62), yaw_deg=0.0)
    bm = bmesh.new()
    add_taper_z(bm, (0, 0, 0.155), 0.105, 0.142, 0.31, segments=24)
    make_object('pop_bin_body', bm, steel, bin_g)

    # 9. Wooden Vinyl Record Crate packed with LPs beside the record cabinet (three x=2.74, y=0, z=-2.55)
    crate = grp('pop_vinyl_crate', (2.74, 0.0, -2.55), yaw_deg=-8.0)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.012), (0.35, 0.38, 0.020), bevel=0.003)
    for sx in (-0.168, 0.168):
        for sz in (0.075, 0.165, 0.255):
            add_box(bm, (sx, 0, sz), (0.016, 0.38, 0.064), bevel=0.002)
    for sy in (-0.182, 0.182):
        for sz in (0.075, 0.165, 0.255):
            add_box(bm, (0, sy, sz), (0.35, 0.016, 0.064), bevel=0.002)
    make_object('pop_crate_wood', bm, oak, crate)
    for i in range(13):
        bm = bmesh.new()
        add_box(bm, (0, 0, 0), (0.315, 0.010, 0.315), bevel=0.001)
        tilt = math.radians(10 if i >= 10 else 2)
        bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(tilt, 3, 'X'))
        bmesh.ops.translate(bm, vec=Vector((0.0, -0.14 + i * 0.023, 0.182)), verts=bm.verts[:])
        make_object(f'pop_crate_lp_{i}', bm, book_mats[i % len(book_mats)], crate)

    # 10. Ceramic Teapot + Two Teacups on Wooden Tray on the Low Card Table (three x=2.08, y=0.40, z=0.88)
    tea = grp('pop_tea_set', (2.08, 0.40, 0.88), yaw_deg=30.0)
    bm = bmesh.new()
    add_cylinder_z(bm, (0, 0, 0.006), 0.115, 0.012, segments=28)
    make_object('pop_tea_tray', bm, walnut, tea)
    bm = bmesh.new()
    # Teapot body + lid + knob + spout + handle
    res = bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=0.052)
    bmesh.ops.scale(bm, vec=Vector((1.0, 1.0, 0.82)), verts=res['verts'])
    bmesh.ops.translate(bm, vec=Vector((-0.025, 0.0, 0.052)), verts=res['verts'])
    add_cylinder_z(bm, (-0.025, 0.0, 0.095), 0.024, 0.010, segments=16)
    add_cylinder_z(bm, (-0.025, 0.0, 0.106), 0.009, 0.012, segments=12)
    merge(bm, tube([Vector((0.020, 0.0, 0.052)), Vector((0.048, 0.0, 0.068)), Vector((0.058, 0.0, 0.088))], 0.008))
    merge(bm, tube([Vector((-0.068, 0.0, 0.072)), Vector((-0.095, 0.0, 0.064)), Vector((-0.092, 0.0, 0.040)), Vector((-0.066, 0.0, 0.036))], 0.0065))
    # Two handleless teacups
    for cx, cy in ((0.050, 0.050), (0.052, -0.048)):
        add_taper_z(bm, (cx, cy, 0.034), 0.018, 0.024, 0.044, segments=18)
    make_object('pop_tea_ceramic', bm, ceramic, tea)

    # 11. Wall Hook Rail with Canvas Tote Bag & Cap by the door (front wall z=2.97 -> auto-cutaway on landing!)
    hooks = grp('pop_door_hooks', (1.48, 1.66, 2.97), yaw_deg=0.0)
    bm = bmesh.new()
    add_box(bm, (0, 0.012, 0), (0.52, 0.024, 0.072), bevel=0.005)
    for hx in (-0.19, -0.06, 0.06, 0.19):
        add_rod(bm, (hx, 0.024, 0.0), (hx, 0.062, 0.012), 0.008, 0.009, segments=10)
    make_object('pop_hooks_wood', bm, oak, hooks)
    # Canvas tote bag hanging from left peg
    bm = bmesh.new()
    add_box(bm, (-0.19, 0.052, -0.34), (0.28, 0.065, 0.34), bevel=0.020, segments=3)
    merge(bm, tube([Vector((-0.24, 0.052, -0.17)), Vector((-0.22, 0.055, -0.04)), Vector((-0.19, 0.054, 0.010)), Vector((-0.16, 0.055, -0.04)), Vector((-0.14, 0.052, -0.17))], 0.007))
    make_object('pop_hooks_tote', bm, cream, hooks)
    # Baseball cap hanging from right peg
    bm = bmesh.new()
    res = bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=0.088)
    bmesh.ops.scale(bm, vec=Vector((1.0, 0.65, 1.0)), verts=res['verts'])
    bmesh.ops.translate(bm, vec=Vector((0.19, 0.072, -0.07)), verts=res['verts'])
    add_box(bm, (0.19, 0.095, -0.165), (0.14, 0.014, 0.085), bevel=0.006)
    make_object('pop_hooks_cap', bm, sage_fab, hooks)

    print('[models] populated room with 11 lived-in props', flush=True)


# ------------------------------------------------------------------ entry point

def replace_all(sc):
    """Swap the simple bed/chair/guitar/slippers for detailed models and populate the room."""
    global scene
    scene = sc
    before = set(o.name for o in sc.objects)
    for name, build in (('model_bed', build_bed), ('model_chair', build_office_chair), ('model_guitar', build_guitar)):
        empty = sc.objects.get(name)
        if empty is None:
            print(f'[models] {name} not found; keeping the simple version', flush=True)
            continue
        build(empty)
        print(f'[models] built {name}', flush=True)
    replace_tsinelas_with_crocs(sc)
    populate_room(sc)
    return set(o.name for o in sc.objects) - before
