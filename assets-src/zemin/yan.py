"""Yan yana resim ve uzaklık şeridi ölçümü."""
import json, sys
import numpy as np
from PIL import Image

GAP = 6


def strips(path, bands, x):
    """Yatay şeritlerin ortalama rengi, parlaklığı ve karşıtlığı (parlaklığın standart sapması / ortalaması)."""
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
    h, w, _ = im.shape
    for name, a, b in bands:
        s = im[int(a * h):int(b * h), int(x[0] * w):int(x[1] * w)]
        luma = s @ np.array([.2126, .7152, .0722], np.float32)
        print(f'{path} {name}: renk {np.round(s.mean((0, 1)) * 255).astype(int)} parlaklık {luma.mean():.3f} karşıtlık {luma.std() / luma.mean():.3f}')


for job in json.load(open(sys.argv[1], encoding='utf-8')):
    if 'strips' in job:
        for p in job['images']:
            strips(p, job['strips'], job.get('x', [0, 1]))
        continue
    cols, width = job.get('cols', 2), job.get('width', 960)
    ims = []
    for p in job['images']:
        im = Image.open(p).convert('RGB')
        if 'crop' in job:
            c = job['crop']; im = im.crop((int(c[0] * im.width), int(c[1] * im.height), int(c[2] * im.width), int(c[3] * im.height)))
        if 'aspect' in job:
            h = int(im.width / job['aspect'])
            if h < im.height: im = im.crop((0, (im.height - h) // 2, im.width, (im.height + h) // 2))
            else: w = int(im.height * job['aspect']); im = im.crop(((im.width - w) // 2, 0, (im.width + w) // 2, im.height))
        ims.append(im.resize((width, round(im.height * width / im.width)), Image.LANCZOS))
    high = max(i.height for i in ims); rows = -(-len(ims) // cols)
    sheet = Image.new('RGB', (cols * (width + GAP) - GAP, rows * (high + GAP) - GAP), (20, 20, 20))
    for k, im in enumerate(ims):
        sheet.paste(im, ((k % cols) * (width + GAP), (k // cols) * (high + GAP)))
    sheet.save(job['out'], quality=92)
