"""Ayaz Geyiği'nin koşusunu dikişsiz döndürür: python assets-src/site/dongu.py <boss-geyik.mp4> <çıktı.mkv>.
Kaynakta hayvan koşarken yana kayar; kare onu izler, sona gelince ilk adımların üstüne erir."""
import os, subprocess, sys
import numpy as np

FF = os.environ.get('FFMPEG', 'ffmpeg')
SRC, OUT = sys.argv[1:3]
W, H, RATE = 1916, 1076, 24
STEP, BLEND = 90, 6  # hayvanın aynı duruşa döndüğü kare; dikişin eridiği kare sayısı
SMALL, REACH = 4, 40  # kaymanın arandığı küçültme ve menzil (küçük piksel)
BODY = (slice(20, 190), slice(130, 400))  # hayvanın gövdesi, küçük karede

def frames(vf, w, h):
    raw = subprocess.run([FF, '-v', 'error', '-i', SRC, '-vf', vf, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)

full = frames(f'crop={W}:{H}', W, H)
small = full[:, ::SMALL, ::SMALL].astype(np.float32).mean(3)
last, first = small[STEP + BLEND // 2], small[BLEND // 2]
gap, dx = min((np.abs(np.roll(last, d, 1)[BODY] - first[BODY]).mean(), d) for d in range(-REACH, REACH + 1))
walk = [round(-dx * SMALL * k / STEP) for k in range(STEP + BLEND + 1)]
keep = W - (max(walk) - min(walk))
print('kayma', dx * SMALL, 'px, kalan fark', round(float(gap), 1))

def at(k):
    """k. kare; kadraj hayvanla birlikte yürür."""
    x = walk[k] - min(walk)
    return full[k][:, x:x + keep].astype(np.float32)

pipe = subprocess.Popen([FF, '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{keep}x{H}', '-r', str(RATE), '-i', '-', '-vf', 'crop=iw:trunc(iw*9/16/2)*2,scale=1920:1080:flags=lanczos', '-c:v', 'ffv1', '-pix_fmt', 'yuv444p', OUT], stdin=subprocess.PIPE)
for k in range(BLEND, STEP + BLEND):
    img = at(k)
    if k >= STEP:
        t = (k - STEP + 1) / (BLEND + 1)
        img = img * (1 - t) + at(k - STEP) * t
    pipe.stdin.write(np.clip(img, 0, 255).astype(np.uint8).tobytes())
pipe.stdin.close()
pipe.wait()
