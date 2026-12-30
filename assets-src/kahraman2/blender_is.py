"""Blender'ın gördüğü iki iş: el ağını seyreltmek ve köşe karartması. blender -b --factory-startup --python blender_is.py -- <is> <girdi.npz> <çıktı.npz>"""
import sys
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

IS, GIR, CIK = sys.argv[sys.argv.index('--') + 1:]; d = np.load(GIR); ISIN, ERIM = 28, .15


def seyrelt(P, T, hedef):
    me = bpy.data.meshes.new('x'); me.from_pydata(P.tolist(), [], T.tolist()); o = bpy.data.objects.new('x', me); bpy.context.collection.objects.link(o); s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = 2; o.modifiers.new('d', 'DECIMATE').ratio = hedef / len(T)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); return dict(P=np.array([v.co[:] for v in e.vertices]), T=np.array([f.vertices[:] for f in e.loop_triangles]))


def karart(P, N, T, nokta, dik):
    """nokta: karartması istenen yerler; yarım küreye ışın yollar, yakındaki engel daha çok karartır."""
    agac = BVHTree.FromPolygons(P.tolist(), T.tolist()); k = np.arange(ISIN) + .5; z = 1 - k / ISIN; r = np.sqrt(1 - z * z); f = k * 2.39996; D = np.stack([r * np.cos(f), r * np.sin(f), z], 1); out = np.ones(len(nokta))
    a = np.cross(dik, np.where(np.abs(dik[:, 2:]) < .9, [[0, 0, 1.]], [[1., 0, 0]])); a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9; b = np.cross(dik, a); yon = D @ np.stack([a, b, dik], 1); o = nokta + dik * .0025
    for i in range(len(nokta)):
        kapali = 0.; q = Vector(o[i])
        for v in yon[i]:
            u = agac.ray_cast(q, v, ERIM)[3]
            if u is not None: kapali += (1 - u / ERIM) ** .6
        out[i] = 1 - kapali / ISIN
    return dict(ao=out)


np.savez(CIK, **(seyrelt(d['P'], d['T'], int(d['hedef'])) if IS == 'seyrelt' else karart(d['P'], d['N'], d['T'], d['nokta'], d['dik'])))
