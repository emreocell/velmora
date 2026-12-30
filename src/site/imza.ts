/** Footer'daki imza: ilk görünüşünde bir kez kalemle yazılır, sonra üstüne gelince ilk harfin üst çizgisi yeniden çekilir. Betik çalışmazsa düz resim durur. */
const NS = 'http://www.w3.org/2000/svg', EASE = 'cubic-bezier(.45,.05,.55,.95)';
/** Kalemin hızı (birim/ms), her hareketin kalkış payı ve aradaki soluk (ms); üst çizginin sırası ve üstüne gelince çekilme süresi (ms). */
const PACE = 2.1, START = 40, LIFT = 12, SWEEP = 0, AGAIN = 1000;

export function signature(link: HTMLElement, calm: () => boolean): void {
  link.classList.toggle('yaziliyor', !calm());
  const make = (name: string, set: Record<string, string>, into: Element): SVGElement => { const el = document.createElementNS(NS, name); for (const [k, v] of Object.entries(set)) el.setAttribute(k, v); into.append(el); return el; };
  new IntersectionObserver(async (entries, me) => {
    if (!entries.some((e) => e.isIntersecting)) return; me.disconnect(); if (calm()) { link.classList.remove('yaziliyor'); return; }
    const sign = (await import('./imza.json')).default, svg = document.createElementNS(NS, 'svg'), long = (i: number): number => sign.hareketler[i]!.boy; svg.setAttribute('viewBox', sign.kutu); svg.setAttribute('aria-hidden', 'true');
    const pens = sign.hareketler.map(({ d, kalem, en }, i) => {
      const mask = make('mask', { id: `kalem-${i}`, maskUnits: 'userSpaceOnUse', x: '0', y: '0', width: '1100', height: '370' }, svg), pen = make('path', { d: kalem, fill: 'none', stroke: '#fff', 'stroke-width': String(en), 'stroke-linejoin': 'round', 'stroke-linecap': 'round', pathLength: '1', 'stroke-dasharray': '1 2', 'stroke-dashoffset': '1.001' }, mask);
      make('path', { d, fill: 'currentColor', 'fill-rule': 'evenodd', mask: `url(#kalem-${i})` }, svg); return pen;
    });
    const draw = (i: number, duration: number, delay = 0): Animation => pens[i]!.animate([{ strokeDashoffset: 1.001, opacity: 0 }, { strokeDashoffset: 0.99, opacity: 1, offset: 0.01 }, { strokeDashoffset: 0, opacity: 1 }], { duration, delay, easing: EASE, fill: 'both' });
    link.append(svg); let at = 0; for (let i = 0; i < pens.length; i++) { const time = START + long(i) / PACE; draw(i, time, at); at += time + LIFT; }
    link.addEventListener('pointerenter', () => { if (!calm() && pens[SWEEP]!.getAnimations().every((a) => a.playState === 'finished')) draw(SWEEP, AGAIN); });
  }, { threshold: 0.6 }).observe(link);
}
