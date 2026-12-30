/** Sayfadaki filmler: görünmeyen durur, yaklaşan yüklenir; makara filmler arasında yumuşak geçer. */
import { media, prepareStream } from '../media';
const ROOT = `${import.meta.env.BASE_URL}site/`, AV1 = (level: string): string => `video/mp4; codecs="av01.0.${level}.10"`;

/** Bütün filmlerin ortak anahtarı: görünürlük, gizli sekme, ziyaretçinin durdurması. */
export class Projector {
  private still = false; private shut = false; private readonly on = new Map<HTMLVideoElement, { seen: boolean; want: boolean; /** Ziyaretçi istedi: durdurulmuş sayfada bile oynar. */ hand: boolean; by: Element }>();
  private readonly watch = new IntersectionObserver((entries) => { for (const e of entries) for (const [video, s] of this.on) if (s.by === e.target) { s.seen = e.isIntersecting; this.settle(video); } }, { threshold: 0.02 });
  constructor() { document.addEventListener('visibilitychange', () => this.all()); }
  /** `by`: görünürlüğü ölçülen yer; perdesi açılmakta olan film kendi başına görünmez sayılır. Yeniden gözlemek o yerin hâlini hemen bildirir. */
  add(video: HTMLVideoElement, by: Element = video): void { this.on.set(video, { seen: false, want: true, hand: false, by }); this.watch.unobserve(by); this.watch.observe(by); }
  remove(video: HTMLVideoElement): void { this.on.delete(video); this.watch.unobserve(video); empty(video); }
  want(video: HTMLVideoElement, want: boolean, byHand = want): void { const s = this.on.get(video); if (s) { s.want = want; s.hand = byHand; this.settle(video); } }
  hold(still: boolean): void { this.still = still; for (const s of this.on.values()) s.hand = false; this.all(); }
  /** Sinema açıkken sayfadaki filmler durur. */
  close(shut: boolean): void { this.shut = shut; this.all(); }
  all(): void { for (const video of this.on.keys()) this.settle(video); }
  /** Sesli başlamasına izin çıkmayan film sessiz oynar. */
  private settle(video: HTMLVideoElement): void {
    const s = this.on.get(video)!, go = s.seen && s.want && !this.shut && !document.hidden && (!this.still || s.hand);
    if (go && video.paused) video.play().catch(() => { if (!video.muted) { video.muted = true; void video.play().catch(() => undefined); } }); else if (!go && !video.paused) video.pause();
  }
}
const empty = (video: HTMLVideoElement): void => { video.pause(); video.replaceChildren(); video.load(); };
export const film = (name: string): string => ROOT + name;
/** Ana kopya AV1'dir; açamayan tarayıcı 720p H.264'ü alır. Oyun çekimi 1440p60'a kadar çıkar. */
export function feed(video: HTMLVideoElement, name: string, failed?: () => void): void {
  prepareStream(video);
  const src = media('site/' + name);
  const source = (end: string, type: string): HTMLSourceElement => Object.assign(document.createElement('source'), { src: src + end, type });
  const fallback = source('.mp4', 'video/mp4');
  const restore = (): void => {
    if (fallback.parentNode !== video) return;
    video.classList.remove('dolu');
    failed?.();
  };
  // <source> hatası video etiketine yayılmaz. İlk biçim elenirse ikinciyi bekle.
  fallback.onerror = video.onerror = restore;
  video.replaceChildren(source('.av1.mp4', AV1(name.startsWith('klip/') ? '12M' : '08M')), fallback);
  video.preload = 'auto'; video.load();
}
/** Çizimlerin küçük boyu da vardır; tarayıcı ekrana uyanı alır. */
const SMALL = 960, FULL = 1672;
export function drawing(img: HTMLImageElement, name: string, sizes: string): HTMLImageElement {
  img.alt = ''; img.decoding = 'async'; if (name.startsWith('anime/')) { img.sizes = sizes; img.srcset = `${film(name)}-kucuk.avif ${SMALL}w, ${film(name)}.avif ${FULL}w`; } img.src = `${film(name)}.avif`; return img;
}

/** Çerçevedeki yeni görüntünün eskisini örtme süresi, ms (site.css --gecis ile aynı, biraz pay). */
const COVER = 1000, AHEAD = 2;
interface Options { /** Film bitince; yazılmazsa film döner. */ ended?: () => void; /** Yeni film sahneye çıkınca. */ changed?: () => void; /** Yalnız çizim, filmi yok. */ still?: boolean; /** Açılıştan hemen sonra gelen makara: film ancak sahnesi görünürken iner, ilk ekranı ağırlaştırmaz. */ late?: boolean }
type Frame = { box: HTMLDivElement; poster: HTMLImageElement; video: HTMLVideoElement | null };

export class Reel {
  video: HTMLVideoElement | null = null; private here = false; private near = false; private wanted = ''; private byHand = false; private next: readonly string[] = []; private readonly ready = new Map<string, Frame>();
  constructor(private readonly host: HTMLElement, private readonly projector: Projector, private readonly options: Options = {}) {
    new IntersectionObserver((entries, me) => { if (!entries.some((e) => e.isIntersecting)) return; me.disconnect(); this.near = true; if (this.wanted) this.put(); }, { rootMargin: '70% 0px' }).observe(host);
    if (options.late) new IntersectionObserver((entries, me) => { if (!entries.some((e) => e.isIntersecting)) return; me.disconnect(); this.here = true; const v = this.video; if (v && !v.childElementCount) { feed(v, this.wanted); this.projector.all(); } }).observe(host); else this.here = true;
  }
  /** `next`: bu film oynamaya başlayınca hazırlanacak olası seçimler. */
  show(name: string, byHand = false, next: readonly string[] = []): void { this.next = next; if (name === this.wanted) return; this.wanted = name; this.byHand = byHand; if (this.near) this.put(); }
  /** Oynayan filmi başa alır. */
  again(): void { const v = this.video; if (!v) return; v.currentTime = 0; void v.play().catch(() => undefined); }
  private build(name: string): Frame {
    const box = document.createElement('div'), poster = drawing(new Image(), name, '(max-aspect-ratio: 1/1) 100vw, 80vw'); box.className = 'kare'; box.append(poster); if (this.options.still) return { box, poster, video: null };
    const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.setAttribute('aria-hidden', 'true'); video.loop = !this.options.ended; if (this.options.ended) video.onended = this.options.ended; box.append(video); if (this.here) feed(video, name); return { box, poster, video };
  }
  private prepare(): void {
    for (const [name, { video }] of this.ready) if (!this.next.includes(name)) { this.ready.delete(name); if (video) empty(video); }
    for (const name of this.next.slice(0, AHEAD)) if (!this.ready.has(name)) this.ready.set(name, this.build(name));
  }
  private put(): void {
    const name = this.wanted, old = [...this.host.querySelectorAll<HTMLElement>(':scope > .kare')], { box, poster, video } = this.ready.get(name) ?? this.build(name), { byHand } = this; this.ready.delete(name); let opened = false;
    const open = (): void => {
      if (opened) return; opened = true; if (name !== this.wanted) { if (video) empty(video); return; }
      this.host.append(box); this.video = video; if (video) { if (this.here && !video.childElementCount) feed(video, name); this.projector.add(video, this.host); if (byHand) this.projector.want(video, true); } this.options.changed?.(); requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('gel')));
      setTimeout(() => { for (const o of old) { const v = o.querySelector('video'); if (v) this.projector.remove(v); o.remove(); } }, old.length ? COVER : 0);
    };
    if (video) video.addEventListener('playing', () => { video.classList.add('dolu'); this.prepare(); }, { once: true }); poster.decode().then(open, open);
  }
}
