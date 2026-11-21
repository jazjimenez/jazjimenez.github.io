# Pass 2: the 1200x630 link-preview card: dark backdrop, the room render, the welcome-page title.
# Run through blender/og/make_og.sh.
import bpy, sys, os

d, out = sys.argv[sys.argv.index('--') + 1:][:2]
W, H = 1200, 630
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def lin(hexs, a=1.0):
    h = hexs.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (a,)

def mat(name, color=None, image=None, grad=None):
    m = bpy.data.materials.new(name)
    if m.node_tree is None:  # Blender 4.x; materials always have nodes from 5.0
        m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], o.inputs['Surface'])
    if image:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(image)
        t.interpolation = 'Closest'  # 1:1 pixels
        nt.links.new(t.outputs['Color'], em.inputs['Color'])
        nt.links.new(t.outputs['Alpha'], mix.inputs[0])
    elif grad:
        # left-to-right fade of `color`: alpha grad[0] at the left edge to 0 at grad[1] of the width
        em.inputs['Color'].default_value = color
        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = 0
        mr.inputs['From Max'].default_value = grad[1]
        mr.inputs['To Min'].default_value = grad[0]
        mr.inputs['To Max'].default_value = 0
        mr.interpolation_type = 'SMOOTHSTEP'
        nt.links.new(tc.outputs['UV'], sep.inputs[0])
        nt.links.new(sep.outputs['X'], mr.inputs['Value'])
        nt.links.new(mr.outputs['Result'], mix.inputs[0])
    else:
        em.inputs['Color'].default_value = color
        mix.inputs[0].default_value = color[3]
    if hasattr(m, 'surface_render_method'):
        m.surface_render_method = 'BLENDED'
    return m

def plane(name, x0, y0, w, h, m, z):
    # top-left (x0, y0) in pixels, y down
    bpy.ops.mesh.primitive_plane_add(size=1, location=(x0 + w / 2, -(y0 + h / 2), z))
    p = bpy.context.object
    p.name = name
    p.scale = (w, h, 1)
    p.data.materials.append(m)
    return p

def text(body, font, size, x, baseline, color, z=5, spacing=1.0):
    cu = bpy.data.curves.new(body[:12], 'FONT')
    cu.body = body
    cu.font = bpy.data.fonts.load(os.path.join(d, font))
    cu.size = size
    cu.space_character = spacing
    o = bpy.data.objects.new(body[:12], cu)
    o.location = (x, -baseline, z)
    sc.collection.objects.link(o)
    o.data.materials.append(mat('t_' + body[:8], lin(color)))
    return o

NIGHT, CREAM, TUNGSTEN, MUTED = '#0b0a09', '#f4ead8', '#f2a93b', '#a59a8d'
plane('bg', 0, 0, W, H, mat('bg', lin(NIGHT)), 0)
plane('glow', 300, 230, 900, 400, mat('glow', lin('#2a1c14', 1.0), grad=None), 0.5).hide_render = True
plane('room', 0, 0, W, H, mat('room', image=os.path.join(d, 'room.png')), 1)
plane('fade', 0, 0, W, H, mat('fade', lin(NIGHT), grad=(0.92, 0.62)), 2)

X = 64
text('MABUHAY — COME ON IN', 'JetBrainsMono.ttf', 15, X, 158, TUNGSTEN, spacing=1.25)
text('Kwarto', 'InstrumentSerif-Regular.ttf', 132, X - 4, 282, CREAM)
text('ni Jaztin', 'InstrumentSerif-Italic.ttf', 132, X + 58, 392, TUNGSTEN)
text('Jaztin Jacob Jimenez', 'Inter.ttf', 30, X, 470, CREAM)
text('Software developer: backend & databases,', 'Inter.ttf', 20, X, 508, MUTED)
text('with a research streak in Filipino NLP.', 'Inter.ttf', 20, X, 536, MUTED)
text('JAZJIMENEZ.GITHUB.IO', 'JetBrainsMono.ttf', 14, X, 590, MUTED, spacing=1.25)
# the welcome page's viewfinder corners
for (cx, cy, sx, sy) in ((24, 24, 1, 1), (W - 24, 24, -1, 1), (24, H - 24, 1, -1), (W - 24, H - 24, -1, -1)):
    plane('c1', cx if sx > 0 else cx - 22, cy if sy > 0 else cy - 2, 22, 2, mat('c', lin(CREAM, 0.35)), 6)
    plane('c2', cx if sx > 0 else cx - 2, cy if sy > 0 else cy - 22, 2, 22, mat('c', lin(CREAM, 0.35)), 6)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
sc.collection.objects.link(cam)
cam.data.type = 'ORTHO'
cam.data.ortho_scale = W
cam.data.sensor_fit = 'HORIZONTAL'
cam.location = (W / 2, -H / 2, 50)
sc.camera = cam
sc.world = bpy.data.worlds.new('w')
sc.world.color = (0, 0, 0)
sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items.keys() else 'BLENDER_EEVEE_NEXT'
sc.eevee.taa_render_samples = 32
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.view_settings.view_transform = 'Standard'
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGB'
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print('OG card ->', out)
