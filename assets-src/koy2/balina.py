"""Camsırt'ı Blender'da kurar: yontuyu tek deriye birleştirir, sadeleştirir, açar ve haritaları pişirir.
blender -b --factory-startup --python assets-src/koy2/balina.py -- [bak]   (`bak`: yalnız önizleme resmi)"""
import sys
import time
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector, kdtree

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import balina_bicim as bicim

WORK = Path('shots/koy2/calis').resolve()
VOXEL = .055
NEAR, FAR = 24_500, 6_200
SIZE = 2048
ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
start = time.time()


def say(*a):
    print(f'[{time.time()-start:6.1f}]', *a, flush=True)


def build(name, verts, quads, tris):
    me = bpy.data.meshes.new(name)
    loops = np.concatenate([quads.ravel(), tris.ravel()]).astype('i4')
    begin = np.concatenate([np.arange(len(quads))*4, len(quads)*4+np.arange(len(tris))*3]).astype('i4')
    me.vertices.add(len(verts))
    me.vertices.foreach_set('co', verts.astype('f4').ravel())
    me.loops.add(len(loops))
    me.loops.foreach_set('vertex_index', loops)
    me.polygons.add(len(begin))
    me.polygons.foreach_set('loop_start', begin)
    me.update(calc_edges=True)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def coords(me):
    a = np.empty(len(me.vertices)*3, 'f4')
    me.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def only(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def modify(ob, kind, **k):
    only(ob)
    m = ob.modifiers.new(kind, kind)
    for a, b in k.items():
        setattr(m, a, b)
    bpy.ops.object.modifier_apply(modifier=m.name)


def paint(ob, name, rgb):
    old = ob.data.color_attributes.get(name)
    if old:
        ob.data.color_attributes.remove(old)
    c = ob.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    c.data.foreach_set('color', np.c_[rgb, np.ones(len(rgb))].astype('f4').ravel())


def emit(name, attribute=None, position=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out, em = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeEmission')
    if position:
        src = t.nodes.new('ShaderNodeNewGeometry')
        t.links.new(src.outputs['Position'], em.inputs['Color'])
    else:
        src = t.nodes.new('ShaderNodeVertexColor')
        src.layer_name = attribute
        t.links.new(src.outputs['Color'], em.inputs['Color'])
    t.links.new(em.outputs[0], out.inputs['Surface'])
    return m


def sculpt():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    obs, points, masks = [], [], []
    for name, (v, quads, tris, m) in bicim.parcalar('bak' in ARGS):
        obs.append(build(name, v, quads, tris))
        points.append(v)
        masks.append(m)
        say(name, len(v))
    points, masks = np.concatenate(points), np.concatenate(masks)
    tree = kdtree.KDTree(len(points))
    for i, p in enumerate(points):
        tree.insert(p, i)
    tree.balance()
    say('ağaç')
    # Her parça önce tek başına, sonra hep birlikte kapalı deriye dönüşür.
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    skin = bpy.context.view_layer.objects.active
    skin.name = 'yuksek'
    modify(skin, 'REMESH', mode='VOXEL', voxel_size=VOXEL, adaptivity=0)
    say('deri', len(skin.data.vertices))
    modify(skin, 'SMOOTH', factor=.5, iterations=2)
    p = coords(skin.data)
    near = np.fromiter((tree.find(q)[1] for q in p), 'i8', len(p))
    m = masks[near]
    paint(skin, 'ayaz', m[:, :3])
    paint(skin, 'iz', m[:, 3:])
    np.savez(WORK/'yuksek.npz', p=p, m=m.astype('f4'))
    skin.data.shade_smooth()
    say('maske')
    return skin, m


def lower(high, name, count):
    low = high.copy()
    low.data = high.data.copy()
    low.name = name
    bpy.context.collection.objects.link(low)
    p = coords(low.data)
    # Göz, ağız ve dişler sık kalır; kuma gömülü karın seyrelir.
    s = bicim.BURUN-p[:, 1]
    eye = np.exp(-(((s-bicim.GOZ_S)/1.6)**2+((p[:, 2]-bicim.GOZ_Z)/1.4)**2))
    w = .45+.55*np.clip(eye*2, 0, 1)
    w = np.where(p[:, 2] < -.25, 0, w)
    g = low.vertex_groups.new(name='sik')
    for level in np.unique(np.round(w, 1)):
        g.add(np.flatnonzero(np.round(w, 1) == level).tolist(), float(level), 'REPLACE')
    only(low)
    d = low.modifiers.new('az', 'DECIMATE')
    d.ratio = count/(len(low.data.polygons)*2)
    d.use_collapse_triangulate = True
    d.vertex_group = 'sik'
    d.invert_vertex_group = True
    d.vertex_group_factor = .6
    bpy.ops.object.modifier_apply(modifier=d.name)
    say(name, len(low.data.polygons))
    low.vertex_groups.clear()
    low.data.shade_smooth()
    return low


def unwrap(low):
    only(low)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.22, island_margin=.0022, area_weight=.4, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = low.data.uv_layers.active.data
    a = np.empty(len(uv)*2, 'f4')
    uv.foreach_get('uv', a)
    a = a.reshape(-1, 2)
    # Üstteki sekizde bir göz, kapak ve ip için boş kalır.
    span = a.max(0)
    a = a/span*[.998, .872]+[.001, .001]
    uv.foreach_set('uv', a.astype('f4').ravel())
    say('uv', span)


def bake(high, low):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    scene.cycles.device = 'GPU'
    scene.world = scene.world or bpy.data.worlds.new('w')
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.cage_extrusion = .22
    scene.render.bake.max_ray_distance = .5
    scene.render.bake.margin = 10
    target = bpy.data.materials.new('hedef')
    target.use_nodes = True
    low.data.materials.clear()
    low.data.materials.append(target)
    slot = target.node_tree.nodes.new('ShaderNodeTexImage')
    target.node_tree.nodes.active = slot
    out = {}

    def run(name, kind, material=None, samples=1, **k):
        if material:
            high.data.materials.clear()
            high.data.materials.append(material)
        img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=True, is_data=True)
        img.colorspace_settings.name = 'Non-Color'
        slot.image = img
        scene.cycles.samples = samples
        only(low)
        high.select_set(True)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=kind, **k)
        a = np.empty(SIZE*SIZE*4, 'f4')
        img.pixels.foreach_get(a)
        out[name] = a.reshape(SIZE, SIZE, 4)[::-1, :, :3].copy()
        say('pişti', name)
    run('ayaz', 'EMIT', emit('ayaz', 'ayaz'))
    run('iz', 'EMIT', emit('iz', 'iz'))
    run('yer', 'EMIT', emit('yer', position=True))
    run('dunya', 'NORMAL', normal_space='OBJECT')
    run('teget', 'NORMAL', samples=4, normal_space='TANGENT')
    run('kapanma', 'AO', samples=48)
    np.savez(WORK/'pisen.npz', **{k: v.astype('f4') for k, v in out.items()})


def dump(low, name):
    me = low.data
    me.calc_loop_triangles()
    tri = np.empty(len(me.loop_triangles)*3, 'i4')
    me.loop_triangles.foreach_get('loops', tri)
    loop = np.empty(len(me.loops), 'i4')
    me.loops.foreach_get('vertex_index', loop)
    uv = np.empty(len(me.loops)*2, 'f4')
    me.uv_layers.active.data.foreach_get('uv', uv)
    n = np.empty(len(me.vertices)*3, 'f4')
    me.vertices.foreach_get('normal', n)
    np.savez(WORK/f'{name}.npz', p=coords(me), n=n.reshape(-1, 3), loop=loop, uv=uv.reshape(-1, 2), tri=tri.reshape(-1, 3))


def look(name, eye, at, lens=35, size=(1200, 760)):
    scene = bpy.context.scene
    cam = bpy.data.objects.get('goz') or bpy.data.objects.new('goz', bpy.data.cameras.new('goz'))
    if cam.name not in scene.collection.objects:
        scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.lens = lens
    cam.location = eye
    cam.rotation_euler = (Vector(at)-Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.engine = 'BLENDER_WORKBENCH'
    sh = scene.display.shading
    sh.light, sh.color_type, sh.show_cavity, sh.cavity_type = 'STUDIO', 'VERTEX', True, 'BOTH'
    scene.render.filepath = str(WORK/f'{name}.png')
    bpy.ops.render.render(write_still=True)


def looks(tag, ob, m):
    """Maskeleri kabaca boyar; yontu boyanmadan önce böyle okunur."""
    c = np.tile([.23, .25, .3], (len(m), 1))
    for k, tone in ((1, (.03, .05, .13)), (2, (.12, .42, .38)), (0, (.8, .8, .78))):
        c += (np.array(tone)-c)*m[:, k:k+1]
    c *= 1-.55*np.maximum(m[:, 4:5], m[:, 5:6])
    paint(ob, 'on', c)
    ob.data.color_attributes.active_color = ob.data.color_attributes['on']
    look(f'{tag}-yan', (-26, 24, 7), (0, 0, 2.5), 30)
    look(f'{tag}-on', (0, 38, 4), (0, 0, 3), 45)
    look(f'{tag}-ust', (.1, -4.1, 62), (0, -4, 0), 38)
    look(f'{tag}-bas', (-14, 17, 4.5), (-2, 7, 3.2), 40)
    look(f'{tag}-sirt', (-9, -16, 15), (0, 2, 6), 30)


high, mask = sculpt()
if 'bak' in ARGS:
    looks('yuksek', high, mask)
else:
    near = lower(high, 'yakin', NEAR)
    unwrap(near)
    bake(high, near)
    # Uzak model yakındakinden sadeleşir; açılım ve harita ortak kalır.
    far = near.copy()
    far.data = near.data.copy()
    bpy.context.collection.objects.link(far)
    modify(far, 'DECIMATE', ratio=FAR/NEAR, use_collapse_triangulate=True)
    far.data.shade_smooth()
    dump(near, 'yakin')
    dump(far, 'uzak')
    bpy.ops.wm.save_as_mainfile(filepath=str(WORK/'camsirt.blend'))
say('bitti')
