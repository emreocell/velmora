/** Sahne kurulurken arkasında duran perde. Resmi `oyun.html` hemen koyar; burada üstüne aynı sahnenin sessiz filmi gelir. Dosyaları `tools/perde.mjs` çeker. */
import { media, prepareStream } from './media';

/** Tuvalin belirme süresinden (oyun.html, 1,8 sn) biraz uzun. */
const FADE_MS = 2200;

/** Filmi başlatır; dönen iş, sahne belirmeye başlayınca çağrılır. Film açılmazsa resim kalır. */
export function raiseCurtain(still: boolean): () => void {
  const root = document.getElementById('perde'), name = /([\w-]+)\.avif$/.exec(root?.querySelector('img')?.getAttribute('src') ?? '')?.[1];
  let film: HTMLVideoElement | null = null;
  if (root && name && !still && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) {
    film = document.createElement('video');
    Object.assign(film, { muted: true, loop: true, playsInline: true, disablePictureInPicture: true });
    prepareStream(film); film.src = media(`film/perde-${name}.mp4`);
    const shown = film; film.addEventListener('playing', () => shown.classList.add('acik'), { once: true });
    root.append(film); film.play().catch(() => {});
  }
  return () => {
    setTimeout(() => {
      // Kaynağı bırakılmayan video çözücüyü açık tutar.
      if (film) { film.pause(); film.removeAttribute('src'); film.load(); }
      root?.remove();
    }, FADE_MS);
  };
}
