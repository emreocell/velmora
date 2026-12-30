"""Kırık çizgisini kestiği her taşın düzlemine ve kemiğine aktar."""
from tas import ag, np, V, X, Y, Z, vertex, stitch, near, WHITE, unit
from paket import detail

MAIN_WIDTH = .067


def draw(paths, axes, bones):
    shared = [f for f in ag.indices if ag.binds[f[0]] in bones]
    faces = V(shared+[f for f in detail if ag.binds[f[0]] in bones])
    a,b,c = V(ag.points)[faces].transpose(1,0,2)
    normal = np.cross(b-a,c-a)
    normal /= np.maximum(1e-9,np.linalg.norm(normal,axis=1)[:,None])
    u,v,eye = axes
    visible = normal@eye>.16
    basis = V([u,v]).T
    origin = a@basis
    matrix = np.stack(((b-a)@basis,(c-a)@basis),axis=2)
    inv = np.zeros_like(matrix)
    inv[visible] = np.linalg.inv(matrix[visible])
    for width,path in paths:
        for p,q in zip(path,path[1:]):
            # Üç ağırlığın da pozitif kaldığı aralık.
            uv = (inv@(p-origin)[:,:,None])[:,:,0]
            delta = inv@(V(q)-p)
            weights = np.column_stack((uv,1-uv.sum(1)))
            slope = np.column_stack((delta,-delta.sum(1)))
            cut = -weights/np.where(abs(slope)<1e-9,1e-9,slope)
            lo = np.where(slope>=0,cut,0).max(1).clip(0,1)
            hi = np.where(slope<0,cut,1).min(1).clip(0,1)
            hits = np.flatnonzero(visible & (hi-lo>.001))
            if not len(hits):
                continue
            middle = (lo[hits]+hi[hits])*.5
            depth = (a[hits]-V(p)@basis.T)*normal[hits]
            scale = normal[hits]@eye
            heights = (depth.sum(1)[:,None]-(normal[hits]@basis@(V(q)-p))[:,None]*middle)/scale[:,None]
            cover = (lo[hits,None]<=middle) & (hi[hits,None]>=middle)
            closest = np.where(cover,heights,-np.inf).max(0)
            for k in hits[np.diag(heights)>=closest-.1]:
                def surface(t):
                    x,y = uv[k]+t*delta[k]
                    return a[k]+x*(b[k]-a[k])+y*(c[k]-a[k])
                first,last = surface(lo[k]),surface(hi[k])
                offset = unit(np.cross(normal[k],last-first))*width
                bone = ag.binds[faces[k,0]]
                rows = []
                for point,t in [(first,lo[k]),(last,hi[k])]:
                    row = []
                    taper = .94-.24*t
                    if q==path[-1]:
                        taper *= 1-.93*t
                    for side in (-1,0,1):
                        color = (1.72,.77,.15) if not side else (.42,.056,.008)
                        power = (.91 if not side else .18)*min(1,width/MAIN_WIDTH)
                        pos = point+normal[k]*.019+offset*side*taper
                        row.append(vertex(pos,normal[k],WHITE,bone,color,(power,0,0,0)))
                    rows.append(row)
                start = len(ag.indices)
                stitch(rows[1],rows[0],False)
                if k>=len(shared) or width<MAIN_WIDTH:
                    near(start)


def fissures():
    neck = {'boyun1','boyun2','boyun3','gogus','kaburga_p','kaburga_n'}
    draw([
        (.092,[(-1.9,6.3),(-1.56,7.1),(-.8,7.46),(-.52,8.38),(.56,9.28),
               (.83,10.36),(1.51,11.08),(1.28,12.24),(1.71,13.28),(1.38,14.61)]),
        (.051,[(-.52,8.38),(-1.38,8.96),(-1.73,9.92),(-2.4,10.28)]),
        (.046,[(.56,9.28),(1.56,9.04),(2.72,9.59)]),
        (.042,[(1.28,12.24),(.55,12.85),(.24,13.56)]),
    ],(X,Y,-Z),neck)
    draw([(.081,[(-4.38,7.25),(-5.09,8.36),(-4.84,9.6),(-5.47,10.9),
                 (-5.13,12.47),(-4.6,12.96),(-4.38,14.15)]),
          (.046,[(-4.84,9.6),(-3.69,10.48),(-3.12,10.41)])],(Z,Y,-X),neck)
    draw([(.081,[(2.58,9.49),(3.63,8.21),(3.89,7.22),(4.86,6.61),
                 (4.57,5.33),(5.21,4.15),(4.84,3.6),(5.05,2.46),(4.38,1.41)]),
          (.047,[(4.57,5.33),(3.78,4.91),(3.35,4.1)]),
          (.04,[(4.84,3.6),(5.59,3.22),(5.91,2.65)])],(-X,Y,-Z),{'kol_n','onkol_n','pence_n'})
    draw([(.074,[(2.55,9.16),(3.23,9.68),(4.47,9.09),(4.96,8.21),
                 (4.63,7.61),(5.41,6.16),(5.17,5.17),(4.22,4.24),(4.56,3.31),(3.89,2.15)]),
          (.046,[(4.96,8.21),(5.68,8.01),(6.54,8.16)]),
          (.05,[(4.22,4.24),(3.7,4.1),(3.33,3.6)])],(X,Y,-Z),{'kol_p','onkol_p','pence_p'})
    draw([(.081,[(-3.1,14.86),(-4.22,15.51),(-5.69,15.53),(-6.99,16.31),
                 (-8.61,16.06),(-9.6,15.41),(-11.11,15.59),(-12.72,14.71)]),
          (.043,[(-6.99,16.31),(-7.45,17.13),(-8.3,17.49)]),
          (.069,[(-15.45,10.69),(-16.35,9.21),(-16.04,7.97),(-16.34,7.31),(-16,6)])],
         (X,Z,Y),{'kuyruk2','kuyruk3','kuyruk4'})
