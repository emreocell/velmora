"""Kahramanın klipleri: ağsız iskelet ve animasyonlar → public/models/kahraman2/klipler.glb"""
import os, sys
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import ag, klipler
from iskelet import BONES

WORKERS = 6
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', 'public', 'models', 'kahraman2', 'klipler.glb')

if __name__ == '__main__':
    g = ag.Glb()
    for b in BONES: g.node(name=b)
    with ProcessPoolExecutor(WORKERS) as pool: klipler.write(g, 0, pool.map)
    g.save(PATH); print('klip', len(g.g['animations']), 'bayt', os.path.getsize(PATH))
