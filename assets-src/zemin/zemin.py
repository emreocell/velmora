"""Zemin dokuları: docs/ref/zemin kaynaklarından döşenebilir renk ve yükseklik şeritleri. Katman sırası ground.ts `LAYER` ile aynıdır."""
import numpy as np
from PIL import Image

from dokuntu import litter
from firca import fbm, noise, save
from kar import snow
from ortak import MEAN, N, blur, even, flatten, level, load, luma, seamless, to_srgb
from tas import stones

rng = np.random.default_rng(41)
QUARTER = (0, 0, 768, 768)
wave = lambda: fbm((N, N), 200, rng, 3, True) - 0.5


def relief(c, fine, broad):
    """Boyanmış ışıktan yükseklik: açık yer yüksek, geniş leke sayılmaz."""
    y = np.log(luma(c) + 0.02)
    return blur(y, fine) - blur(y, broad)


soil = flatten(seamless(load('z-toprak', QUARTER), wave()), 90, 0.8)
grey = 1 - np.clip((soil.max(-1) / np.maximum(soil.min(-1), 1e-3) - 1.6) / 1.4, 0, 1)  # çakıl grimsi, toprak doygun
soil_h = relief(soil, 1.6, 26) + blur(grey, 1.5) * 0.35
stone, stone_h, _ = stones(rng)
meadow = flatten(seamless(load('z-cayir'), wave(), 0.03), 120)
forest = flatten(seamless(load('z-orman'), wave(), 0.03), 110)
ash = load('z-kul')
hot = np.clip((ash[..., 0] / np.maximum(ash[..., 2], 1e-3) - 1.7) * 2, 0, 1)[..., None]
ash = flatten(seamless(ash * (1 - hot) + hot * 0.012, wave()), 150, 0.75)
sand = flatten(seamless(load('z-kum', QUARTER), wave()), 110, 0.6)
drift, drift_h = snow(rng)

layers = [
    (level(soil, 0.95, 0.9), soil_h),
    (level(stone, 1.0, 1.0), stone_h),
    (level(meadow, 0.95, 0.75), relief(meadow, 1.4, 40)),
    (level(forest, 0.95, 0.85), relief(forest, 1.4, 40)),
    (level(ash, 1.05, 1.0), relief(ash, 1.4, 60)),
    (level(sand, 1.35, 1.0), relief(sand, 2.0, 60)),
    (level(drift, 1.0, 1.0), drift_h),
]
colour = [to_srgb(c) for c, _ in layers]
height = [even(h) for _, h in layers]
bits, mask = litter(rng)
colour.append(to_srgb(bits))
height.append(mask)
save('public/world/doga/zemin.webp', np.concatenate(colour), 80)
save('public/world/doga/zemin-yukseklik.webp', np.concatenate(height)[..., None].repeat(3, -1), 74)

# Bakmak için: her katman 2x2 döşenmiş, altında yüksekliği.
small = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((200, 200), Image.LANCZOS))
top = np.concatenate([np.tile(small(to_srgb(np.clip(c, 0, 1))), (2, 2, 1)) for c in (l[0] for l in layers)] + [np.tile(small(to_srgb(bits * mask[..., None] + MEAN * 0.6 * (1 - mask[..., None]))), (2, 2, 1))], 1)
low = np.concatenate([np.tile(small(h), (2, 2)) for h in height], 1)[..., None].repeat(3, -1)
Image.fromarray(np.concatenate([top, low])).save('shots/zemin-katman.png')
Image.fromarray((np.clip(to_srgb(layers[1][0]), 0, 1) * 255).astype(np.uint8)).save('shots/zemin-tas.png')
