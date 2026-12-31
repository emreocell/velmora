import { MAX_HEIGHT, MAX_IMAGE, WIDTH } from './schema';

const listeners = new WeakMap<HTMLCanvasElement, () => void>();
export function onPaint(canvas: HTMLCanvasElement, listener: () => void): void { listeners.set(canvas,listener); }
const pending = new WeakMap<HTMLCanvasElement, (draw: boolean) => void>();
/** Çizilmeyen kare bu noktaya gelmez. */
export function painted(canvas: HTMLCanvasElement): void { listeners.get(canvas)?.(); pending.get(canvas)?.(true); }

const WEBP = 'image/webp', CHUNK = 16384;
async function compress(canvas: HTMLCanvasElement): Promise<string | null> {
  for (const quality of [0.86,0.7,0.5,0.32,0.16,0.05]) {
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done,WEBP,quality));
    if (blob?.type !== WEBP) return null;
    if (blob.size > MAX_IMAGE) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let raw = '';
    for (let i=0;i<bytes.length;i+=CHUNK) raw += String.fromCharCode(...bytes.subarray(i,i+CHUNK));
    return btoa(raw);
  }
  return null;
}

/** Çizim tamponu bırakılmadan kopyala. WebP kodlaması oyunu bekletmez. */
export function snapshot(canvas: HTMLCanvasElement): Promise<string | null> {
  pending.get(canvas)?.(false);
  return new Promise(resolve => {
    const take = (draw: boolean) => {
      clearTimeout(timer);
      pending.delete(canvas);
      if (!draw) { resolve(null); return; }
      try {
        const dest = document.createElement('canvas');
        dest.width = WIDTH;
        dest.height = Math.max(1,Math.min(MAX_HEIGHT,Math.round(WIDTH * canvas.height / canvas.width)));
        dest.getContext('2d',{ alpha: false })!.drawImage(canvas,0,0,WIDTH,dest.height);
        compress(dest).then(resolve,() => resolve(null));
      } catch { resolve(null); }
    };
    const timer = setTimeout(() => take(false),5000);
    pending.set(canvas,take);
  });
}
