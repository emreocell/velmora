"""Laptan gelen kareleri dizer: hedef yanı, dört yön, oyuncu gözü. python kanit.py <virgüllü kare zamanları> <yapı başına kare> <ad...>"""
import sys
from pathlib import Path

import cv2 as cv
import numpy as np

OUT = Path('shots')
SIDE_CROP = 188          # dört yönde boş kenar


def silhouette(image):
    diff = np.abs(image - np.median(image[:, :40], axis=(0, 1)))
    return cv.morphologyEx((diff.max(2) > 22).astype('uint8'), cv.MORPH_CLOSE, np.ones((5, 5), 'uint8'))


def sheet(frames, columns=2):
    return np.vstack([np.hstack(frames[i:i + columns]) for i in range(0, len(frames), columns)])


times, per = sys.argv[1].split(','), int(sys.argv[2])
for k, name in enumerate(sys.argv[3:]):
    frames = [cv.imread(str(OUT / f'ev-{float(times[k * per + i]):g}.png')) for i in range(per)]
    if '-' in name: target = cv.resize(cv.imread(f'docs/ref/model/m-{name}.jpg'), (1536, 868), interpolation=cv.INTER_AREA)[2:866]
    else: target = cv.imread(f"docs/ref/model/{'ev-hedef' if name == 'ev' else 'm-ev-' + name}.png")
    a, b = silhouette(target), silhouette(frames[0])
    print(name, 'siluet farkı (1-IoU) %', round(100 * (a ^ b).sum() / (a | b).sum(), 2))
    for tag, image in (('hedef-yan', np.hstack((target, frames[0]))), ('dort', sheet([f[:, SIDE_CROP:-SIDE_CROP] for f in frames[1:5]])), ('yakin', sheet(frames[5:]))):
        cv.imwrite(str(OUT / f'{name}-{tag}.jpg'), image, [cv.IMWRITE_JPEG_QUALITY, 92])
