/** Ana sayfanın ve kısa sayfaların ortak bağlantısı. */
export function feedbackLinks(): void {
  const menu = document.querySelector('#menu'), bar = menu ?? document.querySelector('header')!;
  const footer = document.querySelector('footer') ?? document.body.appendChild(document.createElement('footer'));
  const links = [bar,footer].map(parent => {
    const a = document.createElement('a');
    a.href = import.meta.env.BASE_URL + 'geri-bildirim';
    if (parent === footer && menu) { a.className = 'kucukbag'; a.style.bottom = 'calc(48px + clamp(18px,4svh,44px))'; }
    else if (!menu) a.style.cssText = 'display:inline-flex;align-items:center;min-height:44px;font-size:16px';
    parent.insertBefore(a,parent.querySelector('#dil'));
    return a;
  });
  const label = () => { for (const a of links) a.textContent = document.documentElement.lang === 'tr' ? 'Geri bildirim' : 'Feedback'; };
  new MutationObserver(label).observe(document.documentElement,{ attributes: true, attributeFilter: ['lang'] });
  label();
}
