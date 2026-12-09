# Pass 1: the welcome page's night "dollhouse" view of the baked room, 1200x630, transparent background.
# Rebuilds the site's look (BakedScene.tsx): every surface = base colour x night lightmap x exposure,
# glowing lamps, cutaway trim hidden, AgX tone mapping, landing camera + lens shift (FirstPersonRig.tsx).
# Run through blender/og/make_og.sh (it fetches the fonts and posters first).
import bpy, sys, math, os
from mathutils import Vector

site, out = sys.argv[sys.argv.index('--') + 1:][:2]
room = os.path.join(site, 'public', 'room')
W, H = 1200, 630

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(room, 'room_baked.glb'))

def t2b(x, y, z):  # three.js (Y up) -> Blender (Z up)
    return Vector((x, -z, y))

def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

lm = bpy.data.images.load(os.path.join(room, 'lightmap_night.webp'))
lm.colorspace_settings.name = 'sRGB'
posters = {}
for i in range(4):
    p = os.path.join(out, f'poster_{i}.jpg')
    if os.path.exists(p):
        posters[i] = bpy.data.images.load(p)

EXPOSURE = 1.25
HOT = {'emit_parol': (3.2, 1.7, 0.5), 'emit_bulb': (6, 4.2, 2.2), 'emit_ceiling': (2.4, 2.05, 1.6),
       'emit_readlamp': (3.0, 2.3, 1.4), 'emit_arclamp': (4.0, 3.0, 1.7)}

def tagged(o, prefix):
    return o.name.startswith(prefix) or (o.parent is not None and o.parent.name.startswith(prefix))

def hide(o):
    o.hide_render = True

meshes = [o for o in sc.objects if o.type == 'MESH']
done_mats = {}
for o in meshes:
    # cutaway: hide the outside backdrop, trim along the (invisible) front/right walls, things against the front wall
    if tagged(o, 'nobake_outside') or tagged(o, 'cup_day') or o.name.startswith('cup_day'):
        hide(o); continue
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
    mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
    d = mx - mn
    # three: x=x, z=-y(blender)
    tz_min, tz_max = -mx.y, -mn.y
    alongX = d.x > 5 and d.y < 0.08 and tz_min > 2.9
    alongZ = d.y > 5 and d.x < 0.08 and mn.x > 2.9
    front = (tz_min + tz_max) / 2 > 2.35
    if alongX or alongZ or front:
        hide(o); continue

    uv2 = o.data.uv_layers[1].name if len(o.data.uv_layers) > 1 else None
    uv1 = o.data.uv_layers[0].name if len(o.data.uv_layers) > 0 else None
    hot = next((HOT[k] for k in HOT if tagged(o, k)), None)
    poster = None
    if o.name.startswith('live_poster_'):
        try:
            poster = posters.get(int(o.name.split('_')[2].split('.')[0]))
        except ValueError:
            pass
    for slot in o.material_slots:
        src = slot.material
        if src is None:
            continue
        key = (src.name, uv2, hot is not None, o.name if poster or o.name.startswith('nobake_screen') else None)
        if key in done_mats:
            slot.material = done_mats[key]; continue
        m = src.copy()
        m.name = 'og_' + src.name
        nt = m.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        outn = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if bsdf is None or outn is None:
            continue
        em = nt.nodes.new('ShaderNodeEmission')
        if hot is not None:
            em.inputs['Color'].default_value = (*hot, 1)
        elif o.name.startswith('nobake_screen'):
            em.inputs['Color'].default_value = (0.09, 0.11, 0.16, 1)
            em.inputs['Strength'].default_value = 1.4
        else:
            # base colour (texture/factor as imported, or the poster picture)
            if poster is not None:
                pt = nt.nodes.new('ShaderNodeTexImage'); pt.image = poster
                uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = uv1 or ''
                nt.links.new(uvn.outputs['UV'], pt.inputs['Vector'])
                base = pt.outputs['Color']
            elif bsdf.inputs['Base Color'].is_linked:
                base = bsdf.inputs['Base Color'].links[0].from_socket
            else:
                rgb = nt.nodes.new('ShaderNodeRGB'); rgb.outputs[0].default_value = bsdf.inputs['Base Color'].default_value
                base = rgb.outputs[0]
            mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
            mul.inputs['Factor'].default_value = 1
            nt.links.new(base, mul.inputs[6])
            if uv2:
                lt = nt.nodes.new('ShaderNodeTexImage'); lt.image = lm; lt.interpolation = 'Linear'
                uvn2 = nt.nodes.new('ShaderNodeUVMap'); uvn2.uv_map = uv2
                nt.links.new(uvn2.outputs['UV'], lt.inputs['Vector'])
                nt.links.new(lt.outputs['Color'], mul.inputs[7])
            else:
                mul.inputs[7].default_value = (0.15, 0.13, 0.12, 1)
            em.inputs['Strength'].default_value = EXPOSURE
            nt.links.new(mul.outputs[2], em.inputs['Color'])
        shader = em.outputs[0]
        # cut-outs (chair mesh back) and glass
        alpha_linked = bsdf.inputs['Alpha'].is_linked
        if alpha_linked or src.name.startswith('glass') or bsdf.inputs['Alpha'].default_value < 0.99:
            tr = nt.nodes.new('ShaderNodeBsdfTransparent')
            mix = nt.nodes.new('ShaderNodeMixShader')
            if alpha_linked:
                gt = nt.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.5
                nt.links.new(bsdf.inputs['Alpha'].links[0].from_socket, gt.inputs[0])
                nt.links.new(gt.outputs[0], mix.inputs[0])
            else:
                mix.inputs[0].default_value = 0.25 if src.name.startswith('glass') else bsdf.inputs['Alpha'].default_value
            nt.links.new(tr.outputs[0], mix.inputs[1])
            nt.links.new(shader, mix.inputs[2])
            shader = mix.outputs[0]
        nt.links.new(shader, outn.inputs['Surface'])
        done_mats[key] = m
        slot.material = m

# camera: landing pose, vertical fov 62, room shifted right by 17% of the width
target = t2b(-0.4, 0.9, -0.7)
pos = target + t2b(6.2, 4.4, 6.6) * 0.84  # a little closer than the site: the card is small
cam = bpy.data.objects.new('og_cam', bpy.data.cameras.new('og_cam'))
sc.collection.objects.link(cam)
cam.location = pos
cam.rotation_euler = (target - pos).to_track_quat('-Z', 'Y').to_euler()
cam.data.sensor_fit = 'VERTICAL'
cam.data.angle_y = math.radians(62)
cam.data.shift_x = -0.2
cam.data.shift_y = -0.05
cam.data.clip_end = 60
sc.camera = cam

world = bpy.data.worlds.new('og_world'); sc.world = world
world.color = (0, 0, 0)
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items.keys() else 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.render.film_transparent = True
sc.eevee.taa_render_samples = 64
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'None'
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.filepath = os.path.join(out, 'room.png')
bpy.ops.render.render(write_still=True)
print('OG room render ->', sc.render.filepath)
