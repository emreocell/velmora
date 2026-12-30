"""Oyun ağı ve açılım: blender -b -P assets-src/at/ag.py [-- --yalniz] [--pisir]. shots/calis/ham.npz -> ag.npz (yakın), uzak.npz, pisen.npz. Yarım gövde; öteki yarı aynadır."""
import sys
from pathlib import Path
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).parent))
from olcu import *

HEAD_LINE = ((1236, 40), (1214, 205))
# Toynak ayrı parçadır; bacak onun içinde biter.
FORE_TOP, HIND_TOP, CUT = 592, 600, 953
# Yer: (sol, üst, ölçek). Ölçek resim pikseli başına doku pikseli.
LAYOUT = dict(kulakd=(1040, 768, 1.5), kulaki=(1164, 768, 1.5), govde=(8, 8, 1.13), bas=(1300, 8, 2.05), on=(1300, 796, 1.4), arka=(1702, 826, 1.4))


def bar(p):
    """Bacağın orta çizgisi: her yükseklikte ön ve arka kenarın ortası."""
    t = np.array(HIND if p[0] < 760 else FORE, float)
    return (np.interp(p[1], t[:, 0], t[:, 1])+np.interp(p[1], t[:, 0], t[:, 2]))/2


def chart(p, n):
    (ax, ay), (bx, by) = HEAD_LINE
    if (p[0]-ax)*(by-ay)-(p[1]-ay)*(bx-ax) > 0 and p[1] < 330 and p[0] > 1190:
        return 'bas'
    leg = 'arka' if p[0] < 760 else 'on'
    if p[1] > (HIND_TOP if leg == 'arka' else FORE_TOP):
        return leg
    return 'govde'


def hires():
    """Yarım yüksek ağ. Orta düzlemden kesilir, dışarıdan görünmeyen ağız ve göz içi atılır."""
    d = dict(np.load('shots/calis/ham.npz'))
    me = bpy.data.meshes.new('ham')
    me.from_pydata(d['p'].tolist(), [], d['q'].tolist())
    group = me.attributes.new('kaynak', 'INT', 'POINT')
    group.data.foreach_set('value', np.arange(len(d['p']), dtype=np.int32))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True)
    bm.verts.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm)
    rng = np.random.default_rng(4)
    rays = rng.normal(size=(40, 3))
    rays /= np.linalg.norm(rays, axis=1, keepdims=True)
    rays = [Vector(r) for r in rays]
    dead = []
    for f in bm.faces:
        c = f.calc_center_median()
        if c.x < 1190 or c.y > 300:
            continue
        flip = lambda r: r if r.dot(f.normal) > 0 else -r
        # Ağ yarımdır; orta düzlemin ötesine kaçan ışın dışarı çıkmış sayılmaz.
        open_ = False
        for r in map(flip, rays):
            hit = tree.ray_cast(c+f.normal*.05, r)
            if hit[0] is None and not (r.z < 0 and abs(c.x-c.z*r.x/r.z-1290) < 110 and 20 < c.y-c.z*r.y/r.z < 280):
                open_ = True
                break
        if not open_:
            dead.append(f)
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    pieces = sorted(islands(bm.faces), key=len)
    bmesh.ops.delete(bm, geom=[f for piece in pieces[:-1] for f in piece], context='FACES')
    # Kuyruk dibi ve küçük delikler kapanır.
    rim = [e for e in bm.edges if e.is_boundary and min(v.co.z for v in e.verts) > .01 and e.verts[0].co.x < 480]
    bmesh.ops.holes_fill(bm, edges=rim, sides=0)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    print('yarım yüksek ağ', len(me.polygons), 'üçgen; içeride kalan', len(dead))
    return me, d


def islands(faces, layer=None):
    """Kenardan bağlı yüz kümeleri; layer verilirse ada sınırında kesilir."""
    left, out = set(faces), []
    while left:
        piece, front = [], [left.pop()]
        while front:
            f = front.pop()
            piece.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g in left and (layer is None or g[layer] == f[layer]):
                        left.remove(g)
                        front.append(g)
        out.append(piece)
    return out


def ear_side(p, n):
    """Kulağın içi öne ve dışa bakar."""
    return 'kulaki' if n.dot(Vector((.8, 0, .6))) > .1 and p[1] < 74 else 'kulakd'


def build(count, path, high, raw, detail):
    me = high.copy()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, CUT, 0), plane_no=(0, 1, 0), clear_outer=True)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('o', me)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    p = np.empty(len(me.vertices)*3, np.float32)
    me.vertices.foreach_get('co', p)
    p = p.reshape(-1, 3)
    keep = np.zeros(len(p))
    for x, y, r, w in detail:
        keep = np.maximum(keep, w*np.exp(-((p[:, 0]-x)**2+(p[:, 1]-y)**2)/r**2))
    group = o.vertex_groups.new(name='k')
    level = np.round(keep*20).astype(int)
    for v in range(1, 21):
        group.add(np.flatnonzero(level == v).tolist(), v/20, 'REPLACE')
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = count/len(me.polygons)
    m.vertex_group, m.invert_vertex_group, m.vertex_group_factor = 'k', True, 30
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='d')
    bm = bmesh.new()
    bm.from_mesh(me)
    for _ in range(2):
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bmesh.ops.dissolve_degenerate(bm, dist=.05, edges=bm.edges[:])
    for v in bm.verts:
        if v.is_boundary and v.co.y > CUT-6:
            v.co.y = CUT
        elif v.is_boundary and v.co.z < 6:
            v.co.z = 0
        elif v.co.z < .4:
            v.co.z = .4
    bm.normal_update()
    weight = raw['W'][:, list(raw["names"]).index("kulak")]
    known = KDTree(len(raw['p']))
    for i, v in enumerate(raw["p"].tolist()):
        known.insert(v, i)
    known.balance()
    layer = bm.faces.layers.int.new('ada')
    names = list(LAYOUT)
    for f in bm.faces:
        c = f.calc_center_median()
        ear = np.mean([weight[known.find(v.co)[1]] for v in f.verts]) > .5 and c.y < 84
        f[layer] = names.index(ear_side(c, f.normal) if ear else chart(c, f.normal))
    # Tek tek sıçrayan yüzler komşusunun adasına katılır.
    for _ in range(4):
        for f in bm.faces:
            near = [g[layer] for e in f.edges for g in e.link_faces if g is not f]
            for v in set(near):
                if near.count(v) >= 2 and f[layer] != v:
                    f[layer] = v
    loose = []
    for piece in islands(bm.faces, layer):
        around = [g[layer] for f in piece for e in f.edges for g in e.link_faces if g[layer] != f[layer]]
        if around and len(piece) < 60:
            for f in piece:
                f[layer] = max(set(around), key=around.count)
        elif not around and len(piece) < 60:
            loose += piece
    bmesh.ops.delete(bm, geom=loose, context='FACES')
    for e in bm.edges:
        e.smooth = True
        e.seam = len(e.link_faces) == 2 and e.link_faces[0][layer] != e.link_faces[1][layer]
    bm.to_mesh(me)
    bm.free()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    me.uv_layers.new(name='uv') if not me.uv_layers else None
    bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=True, margin=.01)
    bpy.ops.object.mode_set(mode='OBJECT')
    P = np.array([v.co for v in me.vertices])
    T = np.array([f.vertices for f in me.polygons])
    A = np.array([v.value for v in me.attributes['ada'].data])
    UV = np.array([v.uv for v in me.uv_layers[0].data]).reshape(-1, 3, 2)
    # Ada başına: gerçek ölçü, dik duruş, yer.
    keys, points, tris, uvs, tag = {}, [], np.empty_like(T), [], []
    for k, name in enumerate(names):
        on = A == k
        w, t = UV[on], P[T[on]]
        if not len(w):
            continue
        if name in ('on', 'arka'):
            # Bacak düz bir silindir şeridi olarak, iç yüzünden açılır.
            table = np.array(HIND if name == 'arka' else FORE, float)
            at = lambda k: np.interp(t[..., 1], table[:, 0], table[:, k])
            half, wide = (at(2)-at(1))/2, at(4)
            turn = np.arctan2((t[..., 0]-(at(1)+at(2))/2)/half, (t[..., 2]-at(3))/wide)
            mean = np.angle(np.exp(1j*turn).sum(1))[:, None]
            turn = mean+np.angle(np.exp(1j*(turn-mean)))
            w = np.stack([turn*np.sqrt(half*wide), t[..., 1]], 2)
        cross = lambda a, b: a[:, 0]*b[:, 1]-a[:, 1]*b[:, 0]
        flat = np.abs(cross(w[:, 1]-w[:, 0], w[:, 2]-w[:, 0])).sum()
        real = np.linalg.norm(np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0]), axis=1).sum()
        w = w*np.sqrt(real/flat)
        side = t[..., :2]
        s, d = side.reshape(-1, 2), w.reshape(-1, 2)
        # Bacakta yalnız dış yüz yön verir: iç yüz ters serilir.
        nz = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])[:, 2]
        good = np.repeat(np.maximum(nz, 0), 3)+1e-6
        sc, dc = (s*good[:, None]).sum(0)/good.sum(), (d*good[:, None]).sum(0)/good.sum()
        u, _, v = np.linalg.svd((d-dc).T@((s-sc)*good[:, None]))
        w = (w-dc)*[np.sign((u@v)[0, 0]), 1] if name in ('on', 'arka') else (w-dc)@(u@v)
        left, top, scale = LAYOUT[name]
        w = (w-w.reshape(-1, 2).min(0))*scale
        size = w.reshape(-1, 2).max(0)
        print(name, int(on.sum()), 'üçgen', left, top, '->', (left+size[0]).round(), (top+size[1]).round())
        w += [left, top]
        for f, uv in zip(np.flatnonzero(on), w):
            for c in range(3):
                key = (k, T[f, c], round(uv[c, 0], 1), round(uv[c, 1], 1))
                if key not in keys:
                    keys[key] = len(points)
                    points.append(P[T[f, c]])
                    uvs.append(uv[c])
                    tag.append(k)
                tris[f, c] = keys[key]
    p, uv = np.array(points), np.array(uvs)
    n, W = np.zeros_like(p), np.zeros((len(p), raw["W"].shape[1]))
    for i, v in enumerate(p.tolist()):
        for _, j, far in known.find_n(v, 4):
            n[i] += raw["n"][j]/(far+.3)
            W[i] += raw["W"][j]/(far+.3)
    n[p[:, 2] == 0, 2] = 0
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    W /= W.sum(1, keepdims=True)
    np.savez(path, p=p, q=tris, n=n, uv=uv, W=W, names=raw["names"], ada=np.array(tag))
    print(path, len(tris), 'üçgen', len(p), 'köşe')
    if '--pisir' in sys.argv and path.endswith('/ag.npz'):
        bake(o, high, tris, uv, p, n)
    bpy.data.objects.remove(o)


def bake(o, high, tris, uv, p, n):
    """Kaynak ağın kapanması ve yüzey yönü, oyun ağının açılımına."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for device in prefs.devices:
        device.use = device.type == 'OPTIX'
    scene.cycles.device = 'GPU'
    low = bpy.data.meshes.new('alt')
    low.from_pydata(p.tolist(), [], tris.tolist())
    low.uv_layers.new(name='uv').data.foreach_set('uv', (np.c_[uv[tris.ravel(), 0], 2048-uv[tris.ravel(), 1]]/2048).astype(np.float32).ravel())
    low.normals_split_custom_set_from_vertices(n.tolist())
    a = bpy.data.objects.new('alt', low)
    h = high.copy()
    bm = bmesh.new()
    bm.from_mesh(h)
    other = bm.copy()
    bmesh.ops.scale(other, vec=(1, 1, -1), verts=other.verts)
    bmesh.ops.reverse_faces(other, faces=other.faces)
    twin = bpy.data.meshes.new('ikiz')
    other.to_mesh(twin)
    bm.free()
    other.free()
    h.shade_smooth()
    b = bpy.data.objects.new('ust', h)
    c = bpy.data.objects.new('ikiz', twin)
    for x in (a, b, c):
        scene.collection.objects.link(x)
        # Piksel uzayı: bir metre 448 birim; AO uzaklığı için küçültülür.
        x.data.transform(Matrix.Scale(1/448, 4))
    o.hide_render = True
    mat = bpy.data.materials.new('m')
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    mat.node_tree.nodes.active = node
    low.materials.append(mat)
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.light_settings.distance = .35
    bpy.ops.object.select_all(action='DESELECT')
    b.select_set(True)
    a.select_set(True)
    bpy.context.view_layer.objects.active = a
    out = {}
    for kind, name, samples in (('AO', 'ao', 48), ('NORMAL', 'yon', 1)):
        scene.cycles.samples = samples
        image = bpy.data.images.new(name, 1024, 1024, float_buffer=True, is_data=True)
        node.image = image
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.03, max_ray_distance=.07, margin=6, normal_space='OBJECT')
        v = np.empty(1024*1024*4, np.float32)
        image.pixels.foreach_get(v)
        out[name] = v.reshape(1024, 1024, 4)[::-1, :, :3].astype(np.float16)
    np.savez('shots/calis/pisen.npz', ao=out['ao'][..., 0], yon=out['yon'])
    for x in (a, b, c):
        bpy.data.objects.remove(x)
    print('pişti')


bpy.ops.wm.read_factory_settings(use_empty=True)
FINE = [(EYE[0], EYE[1], 19, .85), (1378, 246, 19, .7), (1290, 160, 90, .16), (1284, 50, 40, .12), (1000, 725, 60, .1), (400, 700, 70, .1), (1000, 870, 80, .06), (384, 870, 80, .06)]
high, source = hires()
build(6700, 'shots/calis/ag.npz', high, source, FINE)
if '--yalniz' not in sys.argv:
    build(1750, 'shots/calis/uzak.npz', high, source, [(EYE[0], EYE[1], 20, .3)])
