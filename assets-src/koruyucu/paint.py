"""Blender background. Artist coordinates: right, forward, up. UV selects bone and pigment."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'yaratik'))
from model import (bpy, Vector, Euler, BVHTree, V, F, C, masks, brush, oval, turned,
                   rng, R, rgb, pi, sin, cos, sides, vertical)

OUT=Path(__file__).resolve().parents[2]/'public/models/koruyucu'
OUT.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
gold, cream, coal = 0xeab866, 0xfff0ce, 0x433240
# Convex vanes, with asymmetric nicks and a hand-painted central ridge.
def leaf(a,b,w,axis,c,tip,part=0,fx=0,bend=(0,0,0),steps=5):
    start,end=Vector(a),Vector(b)
    v=(end-start).normalized()
    edge=v.cross(Vector(axis)).cross(v).normalized()
    normal=v.cross(edge)
    drift=R(-.55,.55)
    for j in range(steps+1):
        u=j/steps
        p=start.lerp(end,u)+(Vector(bend)+edge*drift*w)*sin(pi*u)
        size=w*(.42+.82*sin(pi*u))*(1-u**3)
        hue=rgb(c).lerp(rgb(tip),u**.86)
        for k,f in enumerate([-1,-.12,0,1]):
            shade=(.81,1.03,1.09,.96)[k]*R(.91,1.08)
            V.append(p+edge*size*f*R(.82,1.18)+normal*w*.31*(1-abs(f))*sin(pi*u))
            C.append(hue*shade)
            masks.append((part,fx))
            i=len(V)-1
            if j and k:
                F.append((i-5,i-1,i,i-4))


def save(name, limit=60000):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(V,[],F)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    for face in mesh.polygons:
        face.use_smooth=True
    uv=mesh.uv_layers.new()
    for loop in mesh.loops:
        part,fx=masks[loop.vertex_index]
        uv.data[loop.index].uv=(part,1-fx)
    paint=mesh.color_attributes.new('Paint','BYTE_COLOR','POINT')
    tree=BVHTree.FromPolygons(V,F)
    rays=[Vector((cos(i*2.4),sin(i*2.4),i/4-1)).normalized() for i in range(9)]
    shade=rgb(0x312b50)
    for i,v in enumerate(mesh.vertices):
        n=v.normal
        occ=0
        if masks[i][1] in (0,1):
            for ray in rays:
                distance=tree.ray_cast(v.co+n*.025,(n+ray).normalized(),1.04)[3]
                if distance is not None:
                    occ+=1-distance/1.04
        paint.data[i].color_srgb=(*C[i].lerp(shade,min(.63,occ*.056)),1)
    path=OUT/(name+'.glb')
    mesh.materials.append(bpy.data.materials.new('Pigments'))
    mesh.calc_loop_triangles()
    print(name,len(mesh.loop_triangles),'triangles')
    assert len(mesh.loop_triangles)<=limit
    bpy.ops.export_scene.gltf(filepath=str(path),export_vertex_color='ACTIVE',export_animations=False)
    print(path.stat().st_size,'bytes')
    assert path.stat().st_size<6000000
