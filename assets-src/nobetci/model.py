"""blender --background --factory-startup --python assets-src/nobetci/model.py"""
import bpy
from mathutils import Vector, Euler
from math import pi, sin, cos, acos, atan2, radians, sqrt
from pathlib import Path
from random import Random

rand = Random(634).uniform
out = Path(__file__).resolve().parents[2] / 'public/models/nobetci'
out.mkdir(exist_ok=True, parents=True)
verts, faces, colors, groups, bones = [], [], [], {}, {}


def bone(name, pivot, parent=None):
    bones[name] = (Vector(pivot), parent)
    groups[name] = []
    return name


stone, chalk, ash = 0xAA9881, 0xD5BD96, 0x827369
joint, deep, bronze, rim = 0x544856, 0x372F42, 0x92603F, 0xD59951
spark, moss, grain = 0xFF6205, 0x808636, 0xEFBA51


def tint(c, k):
    return [min(1, k * ((c >> n) & 255) / 255) for n in (16, 8, 0)] + [1]


def solid(b, p, rings, c, rot=(0, 0, 0), rough=0, caps=True):
    mat = Euler(rot).to_matrix()
    light = 1 if c == spark else rand(.83, 1.12)
    n = len(rings[0])
    start = len(verts)
    for j, ring in enumerate(rings):
        row = []
        for i, (x, y, z) in enumerate(ring):
            row.append(len(verts))
            groups[b].append(len(verts))
            verts.append(mat @ Vector((x, y, z + rand(-rough, rough))) + Vector(p))
            f = .75 if not j else 1.08 if j == len(rings)-1 else 1
            colors.append(tint(c, 1 if c == spark else light*f*rand(.92, 1.06)))
            if j:
                a = start + j*n + i
                d = start + j*n + (i+1) % n
                faces.append((a-n, d-n, d, a))
        if not j and caps:
            faces.append(row[::-1])
    if caps:
        faces.append(row)


def block(b, x, y, z, w, d, h, c=stone, rot=(0, 0, 0), wear=.07):
    e = min(wear, min(w, d, h)*.22)
    w, d, h = w*.5, d*.5, h*.5
    def row(r, height):
        a, t = w-r, d-r
        cut = max(.001, e*1.55-r)
        return [(u, v, height) for u, v in (
            (a, t-cut), (a-cut, t), (cut-a, t), (-a, t-cut),
            (-a, cut-t), (cut-a, -t), (a-cut, -t), (a, cut-t))]
    solid(b, (x, y, z), [row(r, t) for r, t in
          [(e, -h), (0, e-h), (0, h-e), (e, h)]], c, rot, e*.23)


def turned(b, p, profile, c, n=12, rot=(0, 0, 0), caps=True):
    solid(b, p, [[(r*cos(i*2*pi/n), r*sin(i*2*pi/n), z)
                  for i in range(n)] for z, r in profile], c, rot, caps=caps)


def wall(b, x, y, base, w, d, h, rows, cols, c=stone):
    for j in range(rows):
        left = x-w*.5
        count = cols + j % 2
        for i in range(count):
            size = (x+w*.5-left)/(count-i)
            if i < count-1:
                size *= rand(.73, 1.26)
            block(b, left+size*.5, y+rand(-.03, .03), base+(j+.5)*h/rows,
                  size-.007, d, h/rows, c, wear=.045)
            left += size


def arch(b, x, y, z, r, thickness, depth, height, n=9):
    for s in [-1, 1]:
        X = x+s*(r+thickness*.5)
        block(b, X, y, z-height*.5, thickness, depth, height, chalk)
        block(b, X, y, z, thickness*1.36, depth+.1, thickness*.5, chalk)
    for i in range(n):
        t = (i+.5)*pi/n
        length = thickness*(1.27 if i == n//2 else 1)
        R = r+length*.5
        block(b, x+R*cos(t), y, z+R*sin(t), pi*R/n, depth, length,
              chalk, (0, pi/2-t, 0), .026)


def window(b, x, y, z, w, h):
    block(b, x, y, z+h*.45, w, .09, h*.93, deep)
    turned(b, (x, y, z+h*.87), [(-.05, w*.49), (.05, w*.49)], deep, 12, (pi/2, 0, 0))
    arch(b, x, y+.045, z+h*.87, w*.5, w*.28, .19, h*.9, 5)
    block(b, x, y+.06, z, w*1.8, .27, .13, chalk)


def turf(b, x, y, z, r, stems):
    turned(b, (x, y, z), [(-.12, .91*r), (.04, r), (.14, .64*r)], moss, 9)
    for j in range(6):
        t = j*pi/3
        k = rand(.17, .41)*r
        turned(b, (x+.78*r*cos(t), y+.78*r*sin(t), z),
               [(-.24, k*.35), (0, k), (.12, k*.61)], moss, 6)
    for _ in range(stems):
        X, Y = x+rand(-.65, .65)*r, y+rand(-.55, .55)*r
        tilt = (rand(-.4, .4), rand(-.55, .55), 0)
        h = rand(.25, .78)
        turned(b, (X, Y, z+.06), [(0, .018), (.6*h, .012), (.82*h, .044), (h, .002)],
               grain, 4, tilt)


hip = bone('pelvis', (0, 0, 4.8))
body = bone('keep', (0, 0, 5.1), hip)
head = bone('watch', (0, 0, 9.9), body)
bell = bone('core_bell', (0, 1.38, 8.65), body)

turned(hip, (0, 0, 4.7), [(-.66, 1.38), (-.27, 1.75), (.44, 1.66), (.68, 1.28)], joint)
for z, r, h, c in [(4.55, 1.81, .3, ash), (5, 1.6, .15, rim), (5.22, 1.67, .27, bronze)]:
    turned(hip, (0, 0, z), [(0, r), (h, r)], c, 16)
wall(body, 0, -.55, 5.5, 4.2, 1.6, 4.3, 7, 3)
block(body, 0, .3, 7.49, 2.74, .2, 3.55, deep)
for z, w, c in [(5.51, 4.5, ash), (5.82, 4.36, chalk), (9.69, 4.6, stone)]:
    wall(body, 0, .2, z-.17, w, 3.28, .34, 1, 4, c)
for s in [-1, 1]:
    wall(body, 1.83*s, .88, 5.95, 1.05, 1.68, 3.61, 6, 1)
    window(body, 2*s, 1.73, 7.23, .32, .98)
    for i in range(3):
        x = s*(.32+.44*i)
        turned(body, (x, .78, 6), [(0, .046), (3.47, .046)], bronze, 6)
    turf(body, s*1.66, 1.24, 9.84, .7, 14)
arch(body, 0, 1.78, 7.93, 1.29, .37, .54, 2.04, 13)
block(body, 0, 1.38, 8.99, .14, .15, .78, bronze)
for i in range(9):
    block(body, 0, -1.5, 5.36+i*.5, 2.28-i*.09, .81, .25, ash)

# Stepped lip, hollow mouth and suspended clapper.
profile = [(6.42, .92), (6.56, .86), (6.72, .75), (7.12, .61), (7.83, .53),
           (8.03, .41), (8.13, .18), (8.16, .02)]
turned(bell, (0, 1.38, 0), profile, bronze, 28, caps=False)
turned(bell, (0, 1.38, 0), [(7.52, .02), (7.19, .51), (6.42, .91)], joint, 24, caps=False)
for z, r, h in [(6.44, .94, .1), (6.73, .76, .045), (7.86, .56, .068), (8.1, .25, .14)]:
    turned(bell, (0, 1.38, z), [(0, r), (h, r-.03)], rim, 28)
turned(bell, (0, 1.38, 6.18), [(0, .09), (.13, .16), (.28, .08), (.9, .06)], rim)
turned(bell, (0, 1.38, 8.22), [(0, .09), (.46, .09)], bronze)
crack = [(-.41, 6.42), (-.32, 6.63), (-.18, 6.71), (-.19, 6.85), (.09, 7.08), (.06, 7.21), (.24, 7.42), (.19, 7.53), (.34, 7.81)]
branches = [(crack[4], (-.09, 7.32)), ((-.09, 7.32), (-.22, 7.34)), ((-.22, 7.34), (-.39, 7.59)),
            (crack[2], (.08, 6.67)), ((.08, 6.67), (.21, 6.46))]
for (x, z), (u, v) in list(zip(crack, crack[1:])) + branches:
    def surface(x, z):
        for (a, r), (t, q) in zip(profile, profile[1:]):
            if a <= z <= t:
                return 1.41+sqrt(max(0, (r+(q-r)*(z-a)/(t-a))**2-x*x))
    p, q = Vector((x, surface(x, z), z)), Vector((u, surface(u, v), v))
    width = .016 if ((x, z), (u, v)) in branches else .036*(8.4-z)
    turned(bell, p, [(0, width), ((q-p).length+.025, width*.77)], spark, 6, (q-p).to_track_quat('Z', 'Y').to_euler())

wall(head, 0, -.32, 9.8, 3.12, 1.8, 1.22, 3, 3, ash)
wall(head, 0, .87, 9.78, 1.57, 1.58, 1.9, 4, 2)
window(head, 0, 1.67, 10.14, .65, 1.03)
for x, y, z, size in [(0, .88, 11.67, 1.78), (-1.24, -.51, 11.13, 1), (1.13, -.6, 11.31, .88)]:
    block(head, x, y, z-.31, size*.85, size*.86, .6, ash)
    block(head, x, y, z, size, size, .19, chalk)
    for i in [-1, 0, 1]:
        for j in [-1, 1]:
            block(head, x+i*size*.4, y+j*size*.4, z+.19, size*.2, .27, rand(.3, .55))


sides = [(-1, 'l'), (1, 'r')]
for s, side in sides:
    x = 1.39*s
    thigh = bone('thigh_'+side, (x, 0, 4.8), hip)
    shin = bone('shin_'+side, (x, 0, 2.8), thigh)
    foot = bone('foot_'+side, (x, 0, .8), shin)
    wall(thigh, x, 0, 2.94, 1.67, 1.82, 1.8, 3, 1, ash)
    turned(shin, (x, 0, 2.78), [(-.86, .56), (-.63, .76), (.63, .76), (.86, .56)],
           joint, 12, (0, pi/2, 0))
    block(shin, x, .67, 2.74, 1.48, .67, .89)
    for j in range(3):
        a = .48+j*.43
        block(shin, x, .82*cos(a), 2.8+.82*sin(a), 1.59, .31, .43,
              stone if j else ash, (a, 0, 0), .048)
    wall(shin, x, 0, .75, 1.65, 1.65, 1.72, 3, 1)
    window(shin, x, .84, 1, .63, .91)
    wall(foot, x, .29, 0, 1.98, 2.81, .77, 2, 2, ash)
    for i in range(3):
        block(foot, x, 1.93-i*.36, .11+.23*i, 1.71, .7, .24)
    turf(foot, x+s*.51, .88, .76, .38, 5)

    x = s*3.24
    arm = bone('arm_'+side, (x, 0, 8.65), body)
    elbow = bone('elbow_'+side, (x, 0, 5.62), arm)
    seam = bone('seam_wrist_'+side, (x, 0, 3.07), elbow)
    hand = bone('hand_'+side, (x, 0, 3.02), elbow)
    turned(arm, (x, 0, 8.64), [(-1.04, .72), (1.04, .72)], joint, 14, (0, pi/2, 0))
    wall(arm, x, 0, 6, 1.48, 1.56, 2.34, 4, 1)
    window(arm, x, .8, 6.24, .52, .95)
    block(arm, x, 0, 8.03, 2.51, 2.51, .32, chalk)
    wall(arm, x, 0, 8.14, 2.25, 2.24, 1.56, 3, 2)
    window(arm, x, 1.14, 8.24, .5, .83)
    for i in range(3):
        h = rand(.34, .85)
        block(arm, x+s*.72, i*.67-.69, 9.66+h*.5, .65, .67, h, ash, (0, s*.14, 0))
    turf(arm, x, .17, 9.68, .87, 23)
    turf(arm, x+s*.74, .68, 10, .42, 9)
    for r, length, c in [(.9, .91, joint), (.73, 1.04, chalk), (.55, 1.1, ash), (.31, 1.15, bronze)]:
        turned(elbow, (x, 0, 5.62), [(-length, r), (length, r)], c, 14, (0, pi/2, 0))
    wall(elbow, x, 0, 3.45, 1.81, 1.84, 1.92, 3, 2)
    block(elbow, x, 0, 3.54, 2, 2, .29, ash)
    turf(elbow, x, .95, 4.4, .4, 6)
    turned(elbow, (x, 0, 3.13), [(-.42, .76), (.44, .77)], joint)
    turned(seam, (x, 0, 3.08), [(-.23, .815), (.23, .815)], spark, 16)
    for i in range(12):
        t = i*pi/6
        block(seam, x+.81*cos(t), .81*sin(t), 3.08, .12, .35, .34, bronze, (0, 0, t))
    block(hand, x, 0, 2.48, 1.33, 1.61, .78, ash)
    for j in range(4):
        y = (j-1.5)*.4
        for i, (dx, z, tilt) in enumerate([(.39, 1.91, .17), (.27, 1.47, -.59), (-.14, 1.23, -1.28)]):
            block(hand, x+dx*s, y, z+.06*abs(j-1), .5, .398, .56, stone, (0, -s*tilt, 0))
    block(hand, x-.49*s, .7, 2.19, .49, .55, .93, chalk, (.38, .45*s, 0))
    block(hand, x-.64*s, .48, 1.77, .47, .56, .55, stone)

# The façade parts as the keep heaves itself out of the hillside.
for side, sign in [('west', -1), ('east', 1)]:
    ruin = bone(side, (3*sign, 3.38, 0))
    wall(ruin, 3.15*sign, 3.38, 0, 4.68, .87, 1.22, 3, 3, ash)
    wall(ruin, 4.4*sign, 3.35, 1.22, 1.87, .92, .97, 2, 1)
    block(ruin, 3.12*sign, 3.39, 1.46, .93, .84, .51, stone, (0, -.17*sign, 0))
    turf(ruin, 4.29*sign, 3.4, 2.15, .47, 5)

stairs = bone('causeway', (0, 0, 0))
for j in range(9):
    block(stairs, 0, -5.04+.42*j, .21+.39*j, 2.29, .85, .44, ash)
column = bone('column', (0, 0, 0))
for z, h, r in [(-2, .38, .66), (-1.62, 1.05, .44), (-.57, 1.36, .45), (.79, .95, .43), (1.74, .28, .61)]:
    turned(column, (0, 0, z), [(0, r*.91), (.05, r), (h-.04, r), (h, r*.9)], stone, 10)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 20
data = bpy.data.armatures.new('Rampart')
rig = bpy.data.objects.new(data.name, data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name, (p, parent) in bones.items():
    b = data.edit_bones.new(name)
    b.head, b.tail = p, p+Vector((0, .35, 0))
    if parent:
        b.parent = data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
mesh = bpy.data.meshes.new('Citadel')
mesh.from_pydata(verts, [], faces)
mesh.update()
attr = mesh.color_attributes.new(name='Patina', type='BYTE_COLOR', domain='POINT')
for entry, color in zip(attr.data, colors):
    entry.color_srgb = color
obj = bpy.data.objects.new(mesh.name, mesh)
scene.collection.objects.link(obj)
obj.parent = rig
obj.modifiers.new('Rigid', 'ARMATURE').object = rig
for name, ids in groups.items():
    obj.vertex_groups.new(name=name).add(ids, 1, 'REPLACE')
mat = bpy.data.materials.new('Limestone')
mat.roughness = .96
mesh.materials.append(mat)
print('triangles', sum(len(f)-2 for f in faces), 'bones', len(bones))


def key(name, frame, angles, offset=(0, 0, 0), size=1):
    b = rig.pose.bones[name]
    b.rotation_mode = 'XYZ'
    b.rotation_euler = [radians(a) for a in angles]
    b.location = offset
    b.scale = (size,)*3
    for path in ['rotation_euler', 'location', 'scale']:
        b.keyframe_insert(path, frame=frame)


def pose(t, drop=.09, lean=-3, turn=0, lift=-18, fold=91, hug=51, nod=-6, swing=0,
         reach=0, stride=0, rise=0, rock=0, pillar=None):
    frame = round(t*scene.render.fps)
    key(hip, frame, (0, 0, 0), (0, reach, -drop))
    key(body, frame, (lean, rock, turn))
    key(head, frame, (nod, 0, -turn*.26))
    key(bell, frame, (swing, -rock, 0))
    for s, side in sides:
        # Two links of 2 m, solve backwards from the planted sole.
        dz, dy = 4-drop-max(0, s*rise), s*stride-reach
        a = atan2(dy, dz)
        k = acos(min(1, sqrt(dy*dy+dz*dz)/4))
        deg = 180/pi
        key('thigh_'+side, frame, ((a+k)*deg, 0, 0))
        key('shin_'+side, frame, (-2*k*deg, 0, 0))
        key('foot_'+side, frame, ((k-a)*deg, 0, 0))
        def lr(v):
            return v if isinstance(v, (float, int)) else v[int(s > 0)]
        key('arm_'+side, frame, (lr(lift), -s*12, s*lr(hug)))
        key('elbow_'+side, frame, (lr(fold), 0, 0))
        key('hand_'+side, frame, (-11, s*11, 0))
    x, y, z, angle, scale = pillar or (0, 0, 0, 0, .0001)
    key(column, frame, (angle, 0, 0), (x, y, z), scale)
    action = rig.animation_data.action.name
    collapsed = 0 if action == 'sleep' else min(1, max(0, (t-1.2)/1.15)) if action == 'awaken' else 1
    for side, sign in [('west', -1), ('east', 1)]:
        key(side, frame, (0, sign*collapsed*12, sign*collapsed*11),
            (sign*collapsed*1.8, 0, -3.4*collapsed))
    open_stairs = action == 'kneel' and t > 1
    key(stairs, frame, (0, 0, 0), (0, 0, 0 if open_stairs else -3.8))


def clip(name):
    rig.animation_data_create()
    rig.animation_data.action = bpy.data.actions.new(name)


sleep = dict(drop=3.32, lean=-9, lift=-17, fold=81, hug=6, nod=-14)
kneel = dict(drop=2.65, lean=-39, lift=33, fold=75, hug=5, nod=5)
clip('sleep')
pose(0, **sleep)
pose(3, **sleep)
clip('awaken')
pose(0, **sleep)
pose(.65, **sleep)
pose(1.2, 3.3, -13, 3, -29, 91, 39, -3, 9)
pose(1.7, 3.41, -17, -3, -20, 89, 18, -11, -6)
pose(2.35, 2.84, -23, -6, 0, 69, 4, -1, 17)
pose(3.55, .39, -13, 2, -26, 34, 4, 9, -12)
pose(4.08, .01, 5, 0, -9, 44, 14, 3, 11)
pose(4.53, .16, -5, 0, -14, 57, 19, -8, -8)
pose(5)
clip('idle')
pose(0)
pose(2.45, .04, 0, 3, (-21, -15), (94, 93), 55, -2, 3)
pose(5)
clip('walk')
for i in range(41):
    phase = i*pi/20
    weight = sin(phase)
    travel = (1-abs(phase/pi-1)*2)*.86
    pose(i*.05, .125+.11*weight**2, -8, 5*weight, (-8+18*weight, -8-18*weight),
         41, 12, 0, weight*6, stride=travel, rise=.55*weight**2*(1 if weight>0 else -1), rock=weight*2)

clip('slam')
pose(0)
pose(.65, .49, -15, 0, 22, 62, 10)
pose(1.45, .07, 8, 0, 113, 50, 4, -12, -10)
pose(1.75, .03, 11, 0, 134, 34, 5, -19, -6)
pose(2.05, 1.09, -51, 0, 75, 17, 19, 11, 17)
pose(2.22, 1.01, -49, 0, 76, 18, 19, 6, -13)
pose(2.63, 1.1, -51, 0, 75, 17, 19, 9, 9)
pose(3.25, .76, -29, 0, 34, 34, 14, 5)
pose(4)
clip('sweep')
pose(0)
pose(1.18, .64, -26, -52, (-13, 52), (64, 16), (23, -52), 6, -8)
pose(1.43, .82, -31, -56, (-15, 58), (73, 11), (25, -54))
pose(1.85, 1.04, -38, 11, (-7, 53), (54, 19), (6, 47), 6, 11)
pose(2.19, .79, -24, 56, (-3, 68), (45, 27), (8, 66), 3, -9)
pose(3.45)
clip('kneel')
pose(0)
pose(.56, .57, 1, 7, -7, 25, 4, -17)
pose(1.23, **kneel)
pose(1.47, 2.46, -34, 0, 11, 54, 7, 2, 15)
pose(2, **kneel)
clip('calm')
pose(0)
pose(1, .08, 4, 0, 8, 63, 31, 6, -6)
pose(2.6, 1.05, -15, 0, -14, 73, 32, -10, 6)
pose(4, **sleep)
clip('throw')
pose(0)
pose(.8, 1.15, -31, -9, (-12, 40), (56, 17), (27, 0), pillar=(0, 0, 0, 0, 1))
pose(1.29, .27, -6, -28, (-10, 59), (60, 56), (29, -6), pillar=(6.5, 2, 9, 56, 1))
pose(1.69, .04, 7, -34, (-9, 122), (49, 31), (19, -4), pillar=(5, .2, 14, 82, 1))
pose(2, .58, -22, 14, (-12, 95), (44, 16), (20, 12), pillar=(-.4, 7, 7.4, 150, 1))
pose(2.6, .66, -26, 33, (-9, 65), (52, 17), (23, 24), pillar=(0, 12, .5, 270, 1))
pose(2.65, .66, -26, 33, (-9, 65), (52, 17), (23, 24), pillar=(0, 12, 0, 270, .0001))
pose(3.8)

# Follow the grip exactly until the release frame.
for frame in range(16, 41):
    scene.frame_set(frame)
    grip = rig.pose.bones['hand_r'].matrix @ Vector((-.18, 0, -1.04))
    if frame == 16:
        key(column, 0, (0, 0, 0), grip)
    key(column, frame, ((frame-16)*6, 0, 0), grip)

bpy.ops.export_scene.gltf(filepath=str(out/'sentinel.glb'), export_format='GLB',
    export_vertex_color='ACTIVE', export_animation_mode='ACTIONS',
    export_force_sampling=True, export_frame_range=False, export_optimize_animation_size=True)


# glTF allows normalized bytes. All skin weights are exactly 0 or 1.
import json
import struct

path = out/'sentinel.glb'
raw = path.read_bytes()
end = 20 + struct.unpack_from('<I', raw, 12)[0]
doc = json.loads(raw[20:end])
doc['materials'][0]['pbrMetallicRoughness'].update(baseColorFactor=[1]*4, roughnessFactor=.98)
binary = bytearray()
weights = doc['accessors'][doc['meshes'][0]['primitives'][0]['attributes']['WEIGHTS_0']]
for i, view in enumerate(doc['bufferViews']):
    a = end + 8 + view.get('byteOffset', 0)
    chunk = raw[a:a+view['byteLength']]
    if i == weights['bufferView']:
        weights.update(componentType=5121, normalized=True)
        assert all(v in (0, 1) for v, in struct.iter_unpack('<f', chunk))
        chunk = bytes(int(v*255) for v, in struct.iter_unpack('<f', chunk))
    view.update(byteOffset=len(binary), byteLength=len(chunk))
    binary.extend(chunk)
    binary.extend(bytes(-len(binary) % 4))
doc['buffers'][0]['byteLength'] = len(binary)
meta = json.dumps(doc, separators=(',', ':')).encode()
meta += b' ' * (-len(meta) % 4)
size = 28+len(meta)+len(binary)
assert size <= 3_000_000 and len(bones) <= 60 and sum(len(f)-2 for f in faces) <= 45000
path.write_bytes(struct.pack('<4sIII4s', b'glTF', 2, size, len(meta), b'JSON') + meta +
                 struct.pack('<I4s', len(binary), b'BIN\0') + binary)
print('packed', size)
