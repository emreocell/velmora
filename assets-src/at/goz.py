"""Kil denetimi: blender -b -P assets-src/at/goz.py -- ag.npz cikti.png [bak,bak..] [boy]. Ağ piksel uzayında (olcu.py) ya da metredir."""
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index('--')+1:]
data = np.load(args[0])
looks = (args[1+1] if len(args) > 2 else 'yan,on,arka,ucg').split(',')
size = int(args[3]) if len(args) > 3 else 700
# ad: (kamera yönü x,y,z) metre uzayında, merkez, çerçeve yüksekliği
VIEW = dict(yan=((1, 0, 0), (0, 1.08, -.1), 2.4), sol=((-1, 0, 0), (0, 1.08, -.1), 2.4), on=((0, .02, -1), (0, 1.1, 0), 2.3), arka=((0, .02, 1), (0, 1.1, 0), 2.3),
            ucg=((.75, .25, -.75), (0, 1.1, -.1), 2.3), ucar=((.7, .3, .75), (0, 1.05, 0), 2.3), alt=((.5, -.7, -.3), (0, .9, 0), 1.9),
            kasik=((.25, -.8, .35), (0, 1.0, .35), .9), kasik2=((0, -.25, 1), (0, 1.05, .6), .9), ust=((.15, 1, .05), (0, 1.2, -.1), 2.6),
            bas=((1, 0, 0), (0, 1.82, -1.25), .78), basucg=((.7, .15, -.7), (0, 1.82, -1.2), .78), bason=((0, .1, -1), (0, 1.82, -1.2), .78),
            onbacak=((1, .05, -.6), (.1, .5, -.55), 1.15), arkabacak=((1, .05, .5), (.1, .55, .8), 1.25), gogus=((.45, .05, -1), (0, 1.15, -.7), 1.1),
            sagri=((.6, .4, 1), (0, 1.2, .5), 1.1))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def obj(p, q, color, smooth=True):
    if np.abs(p).max() > 20:
        p = np.stack([p[:, 2]/448, (984-p[:, 1])/448, (740-p[:, 0])/448], 1)
        q = q[:, ::-1]
    me = bpy.data.meshes.new('m')
    # Blender z yukarı: (x, -z, y)
    me.from_pydata(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).tolist(), [], [[int(i) for i in f if i >= 0] for f in q])
    me.shade_smooth()
    m = bpy.data.materials.new('k')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = .55
    me.materials.append(m)
    o = bpy.data.objects.new('o', me)
    scene.collection.objects.link(o)
    return o


o = obj(data['p'], data['q'], (.42, .3, .22))
if data['p'][:, 2 if np.abs(data['p']).max() > 20 else 0].min() > (-20 if np.abs(data['p']).max() > 20 else -.05):
    mod = o.modifiers.new('ayna', 'MIRROR')
    mod.use_clip = False
sun = bpy.data.objects.new('g', bpy.data.lights.new('g', 'SUN'))
sun.data.energy = 3.4
sun.data.angle = .1
scene.collection.objects.link(sun)
fill = bpy.data.objects.new('d', bpy.data.lights.new('d', 'SUN'))
fill.data.energy = .5
scene.collection.objects.link(fill)
world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.35, .38, .45, 1)
scene.world = world
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
cam.data.type = 'ORTHO'
scene.collection.objects.link(cam)
scene.camera = cam
scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE_NEXT'
scene.eevee.taa_render_samples = 16
scene.view_settings.view_transform = 'Standard'
out = Path(args[1])
import os
for name in looks:
    d, c, h = VIEW[name]
    d = Vector((d[0], -d[2], d[1])).normalized()
    c = Vector((c[0], -c[2], c[1]))
    cam.location = c+d*8
    cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    right = cam.rotation_euler.to_matrix() @ Vector((1, 0, 0))
    up = cam.rotation_euler.to_matrix() @ Vector((0, 1, 0))
    sun.rotation_euler = (d*.8+up*1.0-right*.8).to_track_quat('Z', 'Y').to_euler()
    fill.rotation_euler = (d*.5+right*1).to_track_quat('Z', 'Y').to_euler()
    cam.data.ortho_scale = h if name in ('bas', 'bason', 'basucg') or h < 1.5 else h
    wide = 1.0 if name in ('yan', 'ucg', 'ucar', 'ust') else .6 if name in ('on', 'arka') else .85
    scene.render.resolution_x, scene.render.resolution_y = int(size*wide), size
    cam.data.sensor_fit = 'VERTICAL'
    scene.render.filepath = str(out.with_name(f'{out.stem}_{name}.png').resolve())
    bpy.ops.render.render(write_still=True)
