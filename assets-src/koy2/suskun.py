"""Suskun'un yontusunu örgüye çevirir ve sadeleştirir -> shots/koy2/calis/suskun_*.npz
blender -b --factory-startup --python assets-src/koy2/suskun.py"""
import sys
from pathlib import Path
import bpy
import numpy as np
import openvdb
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
import suskun_bicim as bicim

WORK = Path('shots/koy2/calis').resolve()
#  ad, alan, kutu (alt, üst), hedef üçgen
PARTS = [('beden', bicim.beden, (-.36, -.01, -.23), (.36, 1.67, .17), 6400), ('bas', bicim.bas, (-.1, 1.62, -.13), (.1, 1.85, .1), 520), ('kapuson', bicim.kapuson, (-.21, 1.42, -.17), (.21, 1.87, .17), 2300)]


def mesh(name, field, low, high):
    v = bicim.VOXEL
    low, high = np.array(low), np.array(high)
    n = np.ceil((high-low)/v).astype(int)
    values = np.empty(n, 'f4')
    y, z = np.meshgrid(np.arange(n[1])*v+low[1], np.arange(n[2])*v+low[2], indexing='ij')
    flat = np.stack([np.zeros(y.size), y.ravel(), z.ravel()], 1)
    step = 6
    for i in range(0, n[0], step):
        xs = np.arange(i, min(i+step, n[0]))*v+low[0]
        p = np.tile(flat, (len(xs), 1))
        p[:, 0] = np.repeat(xs, len(flat))
        values[i:i+len(xs)] = field(p).reshape(len(xs), n[1], n[2])
    grid = openvdb.FloatGrid(background=.1)
    grid.copyFromArray(values)
    p, quads = grid.convertToQuads(isovalue=0)
    me = bpy.data.meshes.new(name)
    me.from_pydata((p*v+low).tolist(), [], quads.tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    print(name, len(p), len(quads), flush=True)
    return ob


def modify(ob, kind, **k):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new(kind, kind)
    for a, b in k.items():
        setattr(m, a, b)
    bpy.ops.object.modifier_apply(modifier=m.name)


for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
for name, field, low, high, count in PARTS:
    ob = mesh(name, field, low, high)
    modify(ob, 'SMOOTH', factor=.5, iterations=1)
    high_p = np.array([v.co for v in ob.data.vertices])
    modify(ob, 'DECIMATE', ratio=count/(len(ob.data.polygons)*2), use_collapse_triangulate=True)
    ob.data.shade_smooth()
    me = ob.data
    me.calc_loop_triangles()
    np.savez(WORK/f'suskun_{name}.npz', p=np.array([v.co for v in me.vertices]), n=np.array([v.normal for v in me.vertices]), tri=np.array([t.vertices for t in me.loop_triangles]))
    print(name, len(me.loop_triangles), flush=True)

scene = bpy.context.scene
cam = bpy.data.objects.new('goz', bpy.data.cameras.new('goz'))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = 'ORTHO'
scene.render.engine = 'BLENDER_WORKBENCH'
sh = scene.display.shading
sh.light, sh.show_cavity, sh.cavity_type = 'STUDIO', True, 'BOTH'
scene.render.resolution_x, scene.render.resolution_y = 560, 1160
for tag, eye, at, size in (('on', (0, .95, -4), (0, .95, 0), 2), ('yan', (-4, .95, 0), (0, .95, 0), 2), ('uc', (-1.4, 1.9, -2.4), (0, 1.52, 0), .85)):
    cam.data.ortho_scale = size
    cam.location = eye
    # Dünya y yukarıdır; kamera z yukarı varsayar, bu yüzden elle kurulur.
    f = (Vector(at)-Vector(eye)).normalized()
    r = f.cross(Vector((0, 1, 0))).normalized()
    u = r.cross(f)
    m = Matrix((r, u, -f)).transposed().to_4x4()
    m.translation = Vector(eye)
    cam.matrix_world = m
    scene.render.filepath = str(WORK/f'suskun-{tag}.png')
    bpy.ops.render.render(write_still=True)
