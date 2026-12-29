"""
Fast targeted Cycles bake for the upgraded `model_guitar` inside the full room lighting.

Loads room_source.glb + detailed models (including the new dreadnought guitar in models.py),
sets up the exact same room lights as bake_room.py (day, night, cozy), and bakes ONLY the guitar's
meshes into a dedicated 256x256 lightmap using the existing site/public/room/lightmaps.json scales
so its brightness matches the 4K room lightmaps seamlessly in ~20 seconds.

Outputs:
  blender/guitar_patch.glb
  site/public/room/lightmap_guitar_{day,night,cozy}.webp
"""
import bpy, bmesh, json, math, os, sys, tempfile, time
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'room_source.glb')
ROOM_OUT = os.path.join(HERE, '..', 'site', 'public', 'room')
PATCH_GLB = os.path.join(HERE, 'guitar_patch.glb')

SIZE = 1024     # 2x supersampled -> saved as crisp 512x512 WebP
SAMPLES = 160

def b(x, y, z):
    return Vector((x, -z, y))

def log(*a):
    print('[guitar-bake]', *a, flush=True)

with open(os.path.join(ROOM_OUT, 'lightmaps.json')) as f:
    SCALES = json.load(f)['scale']

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene

sys.path.insert(0, HERE)
import models, polyhaven_models  # noqa: E402
models.replace_all(scene)
polyhaven_models.replace_placeholders(scene)

def under(o, prefix):
    while o is not None:
        if o.name.startswith(prefix):
            return True
        o = o.parent
    return False

guitar_objs = [o for o in scene.objects if o.type == 'MESH' and under(o, 'clk_guitar')]
log(f'{len(guitar_objs)} guitar meshes to bake')

# Make single user and apply scale on guitar meshes
bpy.ops.object.select_all(action='DESELECT')
for o in guitar_objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = guitar_objs[0]
bpy.ops.object.make_single_user(object=True, obdata=True, material=False)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

# Pack clean dedicated lightmap UVs (TEXCOORD_1) for the guitar alone
for o in guitar_objs:
    uv = o.data.uv_layers.new(name='lightmap')
    o.data.uv_layers[0].active_render = True
    o.data.uv_layers.active = uv

bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=0.008)
bpy.ops.object.mode_set(mode='OBJECT')
log('packed guitar lightmap UVs')

# Render settings (CPU + adaptive sampling)
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'NONE'
scene.cycles.device = 'CPU'
scene.render.engine = 'CYCLES'
scene.cycles.samples = SAMPLES
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.015
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 4
scene.cycles.glossy_bounces = 2
scene.cycles.transparent_max_bounces = 8
scene.cycles.sample_clamp_indirect = 8.0
scene.render.bake.margin = 8
scene.render.bake.margin_type = 'EXTEND'

# Lighting helpers (exact parity with bake_room.py)
def emission(obj_name, color, strength):
    o = scene.objects.get(obj_name)
    if not o:
        return
    for slot in o.material_slots:
        bsdf = next((n for n in slot.material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf:
            bsdf.inputs['Emission Color'].default_value = (*color, 1)
            bsdf.inputs['Emission Strength'].default_value = strength

def outside_glow(strength, tint):
    o = scene.objects.get('nobake_outside')
    if not o:
        return
    for slot in o.material_slots:
        nt = slot.material.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
        if bsdf and tex:
            nt.links.new(tex.outputs['Color'], bsdf.inputs['Emission Color'])
            bsdf.inputs['Emission Strength'].default_value = strength
            bsdf.inputs['Base Color'].default_value = (*tint, 1)

world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']

def clear_lights():
    for o in [o for o in scene.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o, do_unlink=True)

def add_light(kind, name, loc, energy, color, size=0.05, direction=None):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    if kind == 'SUN':
        data.angle = math.radians(0.8)
    elif kind == 'AREA':
        data.shape = 'DISK'
        data.size = size
    else:
        data.shadow_soft_size = size
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.location = loc
    if direction is not None:
        o.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    return o

def world_pos(name, fallback):
    o = scene.objects.get(name)
    return o.matrix_world.translation.copy() if o else fallback

def screen_lights(power):
    for name, share in (('nobake_screen_monitor', 1.0), ('nobake_screen_laptop', 0.6)):
        scr = scene.objects.get(name)
        if not scr:
            continue
        poly = scr.data.polygons[0]
        vs = [scr.matrix_world @ scr.data.vertices[i].co for i in poly.vertices]
        centre = sum(vs, Vector()) / len(vs)
        normal = (scr.matrix_world.to_3x3() @ poly.normal).normalized()
        if normal.y > 0:
            normal = -normal
        w, h = sorted(((vs[1] - vs[0]).length, (vs[2] - vs[1]).length), reverse=True)
        light = add_light('AREA', name[7:], centre + normal * 0.004, power * share, (0.78, 0.84, 1.0), direction=normal)
        light.data.shape = 'RECTANGLE'
        light.data.size, light.data.size_y = w, h

def setup_day():
    clear_lights()
    sun_from = b(-9, 6.5, 1.2)
    add_light('SUN', 'sun', sun_from, 4.2, (1.0, 0.9, 0.78), direction=-sun_from.normalized())
    bg.inputs['Color'].default_value = (0.5, 0.68, 0.95, 1)
    bg.inputs['Strength'].default_value = 1.2
    outside_glow(1.4, (1, 1, 1))
    for k in ('emit_parol', 'emit_ceiling', 'emit_bulb', 'emit_neon', 'emit_fairy', 'emit_bedglow', 'emit_readlamp', 'emit_arclamp'):
        emission(k, (1, 0.8, 0.5), 0)

def setup_night(cozy=False):
    clear_lights()
    moon_from = b(-9, 6.5, 1.2)
    add_light('SUN', 'moon', moon_from, 0.12, (0.55, 0.65, 1.0), direction=-moon_from.normalized())
    bg.inputs['Color'].default_value = (0.05, 0.07, 0.16, 1)
    bg.inputs['Strength'].default_value = 0.4
    outside_glow(0.25, (0.6, 0.65, 1.0))
    bulb = scene.objects.get('emit_bulb')
    if bulb:
        mouth = bulb.matrix_world.translation.copy()
        aim = (bulb.matrix_world.to_3x3() @ bulb.data.polygons[0].normal).normalized()
        if aim.z > 0:
            aim = -aim
    else:
        mouth, aim = b(-0.7, 1.21, -2.49), Vector((0.18, -0.28, -1)).normalized()
    lamp = add_light('AREA', 'desk_lamp', mouth + aim * 0.01, 60, (1.0, 0.74, 0.46), size=0.16, direction=aim)
    lamp.data.spread = math.radians(110)
    add_light('POINT', 'desk_lamp_glow', mouth - aim * 0.05, 1.0, (1.0, 0.74, 0.46), size=0.02)
    screen_lights(5 if cozy else 3)
    emission('emit_bulb', (1, 0.8, 0.5), 8)
    if cozy:
        for k in ('emit_parol', 'emit_ceiling', 'emit_neon', 'emit_fairy', 'emit_bedglow', 'emit_readlamp', 'emit_arclamp'):
            emission(k, (1, 0.8, 0.5), 0)
        return
    neon = world_pos('emit_neon', None)
    if neon is not None:
        add_light('POINT', 'neon', neon + Vector((-0.2, 0, 0)), 6, (1.0, 0.78, 0.3), size=0.2)
        emission('emit_neon', (1, 0.8, 0.3), 12)
    fairy = world_pos('emit_fairy', None)
    if fairy is not None:
        for x in (-2.2, -1.2, -0.2, 0.7):
            add_light('POINT', f'fairy_{x}', b(x, 2.45, -2.82), 1.6, (1.0, 0.68, 0.35), size=0.05)
        emission('emit_fairy', (1, 0.7, 0.35), 10)
    glow = world_pos('emit_bedglow', None)
    if glow is not None:
        for dx in (-0.5, 0.5):
            for dy in (-0.6, 0.6):
                add_light('POINT', f'bedglow_{dx}_{dy}', glow + Vector((dx, dy, -0.05)), 2.2, (1.0, 0.75, 0.45), size=0.05)
        emission('emit_bedglow', (1, 0.78, 0.5), 9)
    readlamp = world_pos('emit_readlamp', None)
    if readlamp is not None:
        add_light('POINT', 'readlamp', readlamp + Vector((0, 0, 0.04)), 4, (1.0, 0.76, 0.48), size=0.06)
        emission('emit_readlamp', (1, 0.8, 0.55), 5)
    arc = scene.objects.get('emit_arclamp')
    if arc:
        mouth = arc.matrix_world.translation.copy()
        light = add_light('AREA', 'arclamp', mouth + Vector((0, 0, -0.01)), 30, (1.0, 0.76, 0.48), size=0.24, direction=Vector((0, 0, -1)))
        light.data.spread = math.radians(120)
        emission('emit_arclamp', (1, 0.8, 0.55), 8)
    parol = world_pos('emit_parol', b(-2.2, 2.4, -1.9))
    add_light('POINT', 'parol', parol, 18, (1.0, 0.55, 0.2), size=0.15)
    emission('emit_parol', (1, 0.6, 0.2), 6)
    emission('emit_ceiling', (1, 0.85, 0.6), 8)

# Bake target image attached only to guitar materials
bake_img = bpy.data.images.new('guitar_lm', SIZE, SIZE, float_buffer=True, alpha=False)
bake_nodes = []
for mat in {s.material for o in guitar_objs for s in o.material_slots if s.material}:
    mat.use_nodes = True
    n = mat.node_tree.nodes.new('ShaderNodeTexImage')
    n.image = bake_img
    n.interpolation = 'Linear'
    mat.node_tree.nodes.active = n
    bake_nodes.append((mat, n))

# Merge a duplicate proxy of the guitar so Cycles bakes it in one single fast pass
bpy.ops.object.select_all(action='DESELECT')
for o in guitar_objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = guitar_objs[0]
bpy.ops.object.duplicate(linked=False)
bpy.ops.object.join()
proxy = bpy.context.view_layer.objects.active
proxy.name = 'guitar_bake_proxy'
for o in guitar_objs:
    o.hide_render = True

def srgb_encode(x):
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 1e-8), 1 / 2.4) - 0.055)

def oidn(img):
    w, h = img.size
    sc = bpy.data.scenes.new('denoise')
    cam = bpy.data.objects.new('denoise_cam', bpy.data.cameras.new('denoise_cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.view_settings.view_transform = 'Standard'
    ng = bpy.data.node_groups.new('denoise', 'CompositorNodeTree')
    ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    src = ng.nodes.new('CompositorNodeImage')
    src.image = img
    dn = ng.nodes.new('CompositorNodeDenoise')
    dn.inputs['HDR'].default_value = True
    out = ng.nodes.new('NodeGroupOutput')
    ng.links.new(src.outputs['Image'], dn.inputs['Image'])
    ng.links.new(dn.outputs[0], out.inputs[0])
    sc.compositing_node_group = ng
    sc.render.use_compositing = True
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_depth = '32'
    path = os.path.join(tempfile.gettempdir(), f'guitar_lm_{os.getpid()}.exr')
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True, scene=sc.name)
    res = bpy.data.images.load(path)
    res.colorspace_settings.name = 'Linear Rec.709'
    px = np.empty(w * h * 4, dtype=np.float32)
    res.pixels.foreach_get(px)
    bpy.data.images.remove(res)
    bpy.data.scenes.remove(sc)
    os.remove(path)
    return px.reshape(h, w, 4)[:, :, :3]

def bake_pass(label):
    t0 = time.time()
    bpy.ops.object.select_all(action='DESELECT')
    proxy.select_set(True)
    bpy.context.view_layer.objects.active = proxy
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8, use_clear=True)
    rgb = oidn(bake_img)
    half = SIZE // 2
    rgb = rgb.reshape(half, 2, half, 2, 3).mean(axis=(1, 3))
    # Convert to grayscale luminance & normalize with the EXACT room lightmaps.json scale!
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    enc = srgb_encode(np.clip(lum / SCALES[label], 0, 1))
    out = np.ones((half, half, 4), dtype=np.float32)
    out[:, :, 0] = enc
    out[:, :, 1] = enc
    out[:, :, 2] = enc
    img = bpy.data.images.new(f'guitar_lm_{label}', half, half, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(out.ravel())
    out_path = os.path.join(ROOM_OUT, f'lightmap_guitar_{label}.webp')
    img.filepath_raw = out_path
    img.file_format = 'WEBP'
    scene.render.image_settings.quality = 85
    img.save()
    log(f'{label}: baked & saved {out_path} in {time.time() - t0:.1f}s')

setup_day()
bake_pass('day')
setup_night()
bake_pass('night')
setup_night(cozy=True)
bake_pass('cozy')

# Clean up and export ONLY clk_guitar hierarchy into blender/guitar_patch.glb
bpy.data.objects.remove(proxy, do_unlink=True)
for o in guitar_objs:
    o.hide_render = False
for mat, n in bake_nodes:
    mat.node_tree.nodes.remove(n)

clk = scene.objects.get('clk_guitar')
bpy.ops.object.select_all(action='DESELECT')
for o in [clk] + list(clk.children_recursive):
    o.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=PATCH_GLB,
    use_selection=True,
    export_format='GLB',
    export_texcoords=True,
    export_normals=False,
    export_materials='EXPORT',
    export_lights=False,
    export_cameras=False,
    export_yup=True,
    export_apply=False,
)
log('exported', PATCH_GLB)
