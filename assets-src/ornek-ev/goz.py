"""Hızlı bakış: modeli çözülen kameradan ve çevreden ışıksız çizer."""
import math
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

from kamera import EYE, F, FORWARD, H, HORIZON, RIGHT, W

CENTRE = Vector((-1.2, 2.0, 3.0))


def _material(image, clay):
    m = bpy.data.materials.new('boya')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out, emit = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeEmission')
    t.links.new(emit.outputs[0], out.inputs[0])
    if clay:
        geo, dot = t.nodes.new('ShaderNodeNewGeometry'), t.nodes.new('ShaderNodeVectorMath')
        dot.operation = 'DOT_PRODUCT'
        dot.inputs[1].default_value = Vector((-0.45, -0.6, 0.66)).normalized()
        ramp = t.nodes.new('ShaderNodeMapRange')
        ramp.inputs[1].default_value, ramp.inputs[2].default_value, ramp.inputs[3].default_value = -1, 1, 0.05
        t.links.new(geo.outputs['Normal'], dot.inputs[0])
        t.links.new(dot.outputs['Value'], ramp.inputs[0])
        t.links.new(ramp.outputs[0], emit.inputs[0])
        return m
    tex, col, mul = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeVertexColor'), t.nodes.new('ShaderNodeMixRGB')
    tex.image = image
    col.layer_name = 'renk'
    mul.blend_type, mul.inputs[0].default_value = 'MULTIPLY', 1
    t.links.new(tex.outputs[0], mul.inputs[1])
    t.links.new(col.outputs[0], mul.inputs[2])
    t.links.new(mul.outputs[0], emit.inputs[0])
    return m


def show(p, uv, color, n, out, prefix=''):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    mesh = bpy.data.meshes.new('ev')
    mesh.from_pydata(p.tolist(), [], np.arange(len(p)).reshape(-1, 3).tolist())
    layer = mesh.uv_layers.new(name='uv')
    layer.data.foreach_set('uv', (uv * [1, -1] + [0, 1]).ravel())
    c = mesh.color_attributes.new('renk', 'FLOAT_COLOR', 'CORNER')
    c.data.foreach_set('color', np.concatenate([color, np.ones((len(color), 1))], 1).ravel())
    mesh.normals_split_custom_set(n.tolist())
    obj = bpy.data.objects.new('ev', mesh)
    scene.collection.objects.link(obj)
    image = bpy.data.images.load(str(out / 'atlas.png'))
    paint, clay = _material(image, False), _material(image, True)
    mesh.materials.append(paint)
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.6, 0.6, 0.61, 1)
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE_NEXT'
    scene.eevee.taa_render_samples = 8
    scene.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('goz', bpy.data.cameras.new('goz'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.clip_end = 200

    def draw(name, w, h, alpha=False):
        scene.render.resolution_x, scene.render.resolution_y = w, h
        scene.render.film_transparent = alpha
        scene.render.filepath = str(out / f'{prefix}{name}.png')
        bpy.ops.render.render(write_still=True)

    def target():
        cam.data.type = 'PERSP'
        cam.data.sensor_width, cam.data.lens = 36, F / W * 36
        cam.data.shift_y = (HORIZON - H / 2) / W
        cam.matrix_world = Matrix.Translation(Vector(EYE)) @ Matrix((Vector(RIGHT), Vector((0, 0, 1)), -Vector(FORWARD))).transposed().to_4x4()

    target()
    draw('goz-hedef', W, H, True)
    mesh.materials[0] = clay
    draw('goz-kil', W, H)
    mesh.materials[0] = paint
    cam.data.shift_y = 0
    cam.data.lens = 50
    argv = sys.argv[sys.argv.index('--') + 1:]
    angles = [float(a) for a in argv[argv.index('--aci') + 1].split(',')] if '--aci' in argv else ()
    for k, a in enumerate(angles):
        r, up = 18.5, 5.5 if k % 2 == 0 else 8.5
        eye = CENTRE + Vector((math.sin(math.radians(a)) * r, -math.cos(math.radians(a)) * r, up - 3.0))
        cam.matrix_world = Matrix.Translation(eye) @ (CENTRE - eye).to_track_quat('-Z', 'Y').to_matrix().to_4x4()
        draw(f'goz-{int(a)}', 1000, 720)
