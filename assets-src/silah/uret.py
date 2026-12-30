"""python assets-src/silah/uret.py [kilic] [asa] [yay] : modeller ve atlaslar -> public/models/kahraman2"""
import subprocess
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from motor import *  # noqa: E402,F403


def strip():
    """Işık, duman ve kristal dokuları bugünkü atlasın alt şerididir; gölgelendirici yerlerini bilir."""
    f = WORK / 'serit.webp'
    if not f.exists():
        WORK.mkdir(parents=True, exist_ok=True)
        f.write_bytes(subprocess.run(['git', 'show', 'dd11869:public/models/kahraman/silahlar.webp'], cwd=ROOT, capture_output=True, check=True).stdout)
    return cv2.imread(str(f)).astype(np.float32) / 255


def write_nodes(glb, nodes, bend=None):
    """nodes: (ad, parçalar, konum, ek)."""
    for name, parts, at, *rest in nodes:
        p, n = np.concatenate([m.p for m in parts]), np.concatenate([m.n for m in parts])
        base = np.cumsum([0] + [len(m.p) for m in parts])
        colour = np.column_stack([np.concatenate([m.tint if m.tint is not None else np.ones((len(m.p), 3)) for m in parts]), np.concatenate([m.ao for m in parts])])
        f = np.concatenate([m.f + b for m, b in zip(parts, base)])
        target = bend(p, n) if bend and name == 'yay' else None
        glb.mesh(name, p, n, np.concatenate([Atlas.uv(m) for m in parts]), colour, f, target=target, translation=at, extras=rest[0] if rest else None)


def main(kinds):
    OUT.mkdir(parents=True, exist_ok=True)
    for kind in kinds:
        module = __import__(kind)
        atlas = Atlas(strip())
        models = module.models()
        for m in models:
            for _, parts, *_ in m['nodes']:
                for q in parts:
                    atlas.add(q.chart)
        atlas.pack()
        total = 0
        for m in models:
            g = Glb()
            g.material('silah')
            write_nodes(g, m['nodes'], m.get('bend'))
            if m.get('lights'):
                m['lights'](g)
            if m.get('tip') is not None:
                g.node(dict(name='uc'), m['tip'])
            size = g.save(OUT / f"{m['file']}.glb")
            total += size
            print(f"{m['file']:7s} {g.triangles:6d} üçgen {size // 1024:4d} KB")
        atlas.save(kind)
        print(kind, 'ağlar', total // 1024, 'KB')


main(sys.argv[1:] or ['kilic', 'asa', 'yay'])
