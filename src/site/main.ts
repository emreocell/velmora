import { visit } from '../olcum/site';
import { feedbackLinks } from './bag';
import { Meadow } from './altlik';
import { Horses } from './at';
import { media } from '../media';
import { Bosses } from './bosslar';
import { World } from './dunya';
import { Projector, Reel, feed } from './film';
import { Shots } from './icinden';
import { signature } from './imza';
import { WORDS, language, say, translate } from './metin';
import { Cinema } from './sinema';
import { Sound } from './ses';
import { Weapons } from './silahlar';

const one = <T extends HTMLElement = HTMLElement>(q: string, from: ParentNode = document): T => from.querySelector<T>(q)!, all = <T extends HTMLElement = HTMLElement>(q: string, from: ParentNode = document): T[] => [...from.querySelectorAll<T>(q)];
const root = document.documentElement, quiet = matchMedia('(prefers-reduced-motion: reduce)'), base = import.meta.env.BASE_URL;
translate();
feedbackLinks();
visit();

let still = quiet.matches; const calm = (): boolean => still, sound = new Sound(), projector = new Projector();

/* Açılış filmi: ilk kare resimdir, film hazır olunca üstüne gelir. */
const opening = one<HTMLVideoElement>('#acilis'); opening.addEventListener('playing', () => opening.classList.add('dolu'), { once: true });
const roll = (): void => { if (still || opening.childElementCount) return; feed(opening, 'film/acilis'); projector.add(opening); };
if (document.readyState === 'complete') roll(); else addEventListener('load', roll, { once: true });
void document.fonts.ready.then(() => root.classList.add('hazir'));

const cinema = new Cinema(one<HTMLDialogElement>('#sinema'), calm, (open) => { sound.hush(open); projector.close(open); }); one('#filmac').onclick = () => { void cinema.open({ from: one('#filmac img'), title: () => say(WORDS.film), src: media('film/acilis.mp4') }); };

/* Oyun böyle: film bitince sıradaki; ziyaretçi seçtiyse o film baştan döner. */
const play = one('#oyun'), modes = all<HTMLButtonElement>('.dortlu button', play); let mode = 0, chosen = false;
const reel = new Reel(one('.cerceve', play), projector, { ended: () => { if (chosen) reel.again(); else setMode((mode + 1) % modes.length); }, changed: () => tune(), late: true });
function setMode(i: number, byHand = false): void {
  const same = i === mode && byHand; mode = i; chosen ||= byHand; modes.forEach((b, k) => { b.setAttribute('aria-pressed', String(k === i)); b.style.setProperty('--sure', '0'); });
  if (same) { reel.again(); return; } reel.show(modes[i]!.dataset.film!, byHand, [modes[(i + 1) % modes.length]!.dataset.film!]);
}
modes.forEach((b, i) => { b.onclick = () => setMode(i, true); }); setMode(0);
let ticking = false; const tick = (): void => { const v = reel.video; if (v?.duration) modes[mode]!.style.setProperty('--sure', (v.currentTime / v.duration).toFixed(4)); if (ticking) requestAnimationFrame(tick); };
new IntersectionObserver(([e]) => { const was = ticking; ticking = e!.isIntersecting; if (ticking && !was) tick(); }).observe(play);

const bosses = new Bosses(one('#bosslar'), projector, calm, () => tune()), weapons = new Weapons(one('#silahlar'), projector), world = new World(one('#dunya'), () => tune()), horses = new Horses(one('#at'), projector), shots = new Shots(one('#icinden'), projector, cinema, calm), meadow = new Meadow(one('#altlik'), projector, calm);
const duel: Reel = new Reel(one('#duello .cerceve'), projector, { changed: () => tune() }); duel.show('anime/duello-hava');

/* Üst çubuk: açılıştan sonra zemini gelir; bulunulan bölüm hem bağlantıyı hem müziği seçer. */
const bar = one('#cubuk'), sections = all('main > section, #altlik'), links = all<HTMLAnchorElement>('#menu a'); let here: HTMLElement | null = null;
new IntersectionObserver(([e]) => bar.classList.toggle('dolu', !e!.isIntersecting), { rootMargin: '-72px 0px 0px' }).observe(one('.acilis .logo'));
/** Çizgi film bölümlerinde müzik yerine görünen filmin sesi vardır. */
function tune(): void { if (!here) return; if (here === play) sound.track('', reel.video); else if (here.id === 'duello') sound.track('', duel.video); else sound.track(here.id === 'bosslar' ? bosses.music : here.id === 'dunya' ? world.music : here.dataset.muzik!); }
const middle = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { here = e.target as HTMLElement; for (const a of links) if (a.hash === `#${here.id}`) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); tune(); } }, { rootMargin: '-50% 0px -50% 0px' }); sections.forEach((s) => middle.observe(s));
addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || one<HTMLDialogElement>('#sinema').open || (e.target as HTMLElement).matches('input')) return; const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!by) return;
  if (!here) return; if (here === play) setMode((mode + by + modes.length) % modes.length, true); else if (here.id === 'bosslar') bosses.step(by); else if (here.id === 'silahlar') weapons.step(by); else if (here.id === 'dunya') world.step(by); else if (here.id === 'at') horses.step(by); else if (here.id === 'icinden') shots.step(by);
});

const saved = ((): boolean => { try { const s: unknown = JSON.parse(localStorage.getItem('kayit') ?? 'null'); return !!(s as { slices?: { hikaye?: unknown } } | null)?.slices?.hikaye; } catch { return false; } })();
const mute = one('#ses'), tongue = one('#dil'), stop = one('#dur'), opener = one('#ac');
function label(): void {
  for (const a of all('[data-oyna]')) { a.textContent = say(saved ? WORDS.resume : a.dataset.oyna ? WORDS.playNow : WORDS.play); a.title = say(saved ? WORDS.resumeHint : WORDS.playHint); }
  mute.setAttribute('aria-label', say(sound.on ? WORDS.soundOff : WORDS.soundOn)); mute.setAttribute('aria-pressed', String(sound.on)); const other = language() === 'tr' ? 'en' : 'tr'; tongue.textContent = other.toUpperCase(); tongue.lang = other; tongue.setAttribute('aria-label', other === 'en' ? 'English' : 'Türkçe');
  stop.setAttribute('aria-label', say(still ? WORDS.go : WORDS.stop)); stop.classList.toggle('durgun', still); opener.setAttribute('aria-label', say(WORDS.menu)); bosses.mark(); weapons.mark(false); shots.label(); cinema.label();
}
function hold(on: boolean): void { still = on; projector.hold(on); root.classList.toggle('durgun', on); if (!on) roll(); meadow.roll(); label(); }
stop.onclick = () => hold(!still); quiet.addEventListener('change', () => hold(quiet.matches)); mute.onclick = () => { sound.toggle(); tune(); label(); }; tongue.onclick = () => { translate(language() === 'tr' ? 'en' : 'tr', true); label(); };
const menu = (open: boolean): void => {
  root.classList.toggle('menu', open);
  opener.setAttribute('aria-expanded', String(open));
  one('main').inert = one('footer').inert = open;
  if (open) links[0]!.focus({ preventScroll: true });
};
opener.onclick = () => menu(!root.classList.contains('menu'));
for (const link of all('a', bar)) link.addEventListener('click', () => menu(false));
matchMedia('(max-width: 960px)').addEventListener('change', () => menu(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('menu')) { menu(false); opener.focus(); } });
hold(still); signature(one('.imza'), calm);

/* Oyuna yaklaşan için oyunun dosyaları önceden istenir. */
let warmed = false;
const warm = async (): Promise<void> => {
  if (warmed) return; warmed = true;
  // Önce betik, sonra oyunun ön yükleme listesindeki dünya dosyaları; veri tasarrufunda yalnız betik.
  const { connection } = navigator as { connection?: { saveData?: boolean } }, wanted = [/(?:src|href)="([^"]+\.js)"/g]; if (!connection?.saveData) wanted.push(/href="([^"]+\.(?:bin|webp))"/g);
  try { const html = await (await fetch(`${base}oyun`)).text(); for (const [, src] of wanted.flatMap((kind) => [...html.matchAll(kind)])) document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', crossOrigin: 'anonymous', href: src! })); } catch { /* ağ yok; oyun kendi yükler */ }
};
for (const a of all('[data-oyna]')) { a.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') void warm(); }); a.addEventListener('pointerdown', () => { void warm(); }); }
