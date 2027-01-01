/** Turnuva ağacı, üç ile sekiz kişi: mühürler önce koltuklarında durur, kurada döner, sonra dallarına oturur. Dalın üstündeki ad yazıdır, dalın kendisi çizgi;
 *  kazananın dalı kendi renginde boyanır, süren maçta boya can kadardır. Her şey tek tuvaldedir ve yalnız değişince çizilir. */
import { GAMES, MOST_PLAYERS as PLAYERS, type CupGame, type CupView, type GameId, type Score } from '../../salon/protocol';
import type { Shell } from '../../ui';
import { SIGNS, SPELLS, glyph } from '../../ui/glyphs';
import { CHALK, ELEMENTS, ELEMENT_COLOR, Sheet, TAU, approach, clamp01, dab, hash, label, mix, mote, pen, smooth } from '../../ui/ink';
import { fullHealth } from '../terms';
import { GOLD, tally } from './front';
import { SALON } from './salonText';

/** Kura: toplanma, dönüş, oturma ve dalların çizilmesi, sn. */
const DRAWN = { gather: 0.5, spin: 1.35, seat: 0.62, step: 0.16, lines: 2.05, grow: 0.75, turns: 1.35 };
export const DRAW_OVER = DRAWN.lines + DRAWN.grow + 0.2;
/** Yeni gelenin belirmesi ve kazananın boyasının yürümesi, sn. Süren maçın yıldızı saniyede bu kadar kez yeniden çizilir. */
const POP = 0.4, PAINT = 0.9, BOIL = 5;
/** Dalda ada kalan yer bundan azsa yalnız mühür çizilir, px. */
const LEAST = 72;
/** Dalların arası bundan azsa yazı ve yıldız küçülür, px. */
const TIGHT = 58;
/** Alt alta dallar bundan az yere sığmaz, px; dar ama alçak pencerede ağaç yanlara açılır. */
const STACK = 300;
const THIN = 2.1, BOLD = 4.6, SPARKS = 26;

/** Dal: `x`ten `to`ya yatay, sonra düğüme döner. */
interface Limb { x: number; y: number; to: number }
interface Spot { limbs: [Limb, Limb]; hub: { x: number; y: number } }
interface Token { /** Koltuğu, ağaçtaki yeri ve çizildiği yer. */ seat: { x: number; y: number }; home: Limb; order: number; x: number; y: number; dir: number; shown: number; /** Adın görünürlüğü: dönerken silinir. */ word: number; settled: boolean }
const each = <T>(make: () => T): Record<GameId, T> => Object.fromEntries(GAMES.map((id) => [id, make()])) as Record<GameId, T>;
const limb = (): Limb => ({ x: 0, y: 0, to: 0 });
const spot = (): Spot => ({ limbs: [limb(), limb()], hub: { x: 0, y: 0 } });
const put = (l: Limb, x: number, y: number, to: number): void => { l.x = x; l.y = y; l.to = to; };

/** Dörtten sonrakilerin renkleri; biçimleri de ayrıdır. */
const MORE = ['#F4A9BC', '#5FC9A8', '#E0607E', '#D9BE8C'];
/** Oyuncunun rengi ve mührü katılış sırasından gelir. */
export const hueOf = (player: number): string => (player < ELEMENTS.length ? ELEMENT_COLOR[ELEMENTS[player]!] : MORE[player - ELEMENTS.length]!);
export function seal(c: CanvasRenderingContext2D, player: number, x: number, y: number, r: number, alpha = 1): void {
  dab(c, x, y, r * 1.12, 0.62 * alpha, player); pen.circle(x, y, r, Math.max(1.6, r * 0.1), player + 3); if (r > 18) pen.arc(x, y, r * 0.84, r * 0.84, 0.4 + player, 4.9 + player, 1.2, player + 9, 0.8);
  pen.ink(c, hueOf(player), alpha); pen.glyph(glyph(SPELLS[player < ELEMENTS.length ? 'staff' : 'bow'][ELEMENTS[player % ELEMENTS.length]!]), x, y, r * 1.14, Math.max(1.5, r * 0.085)); pen.ink(c, CHALK, alpha);
}

export class Tree {
  readonly sheet: Sheet;
  private readonly spots: Record<GameId, Spot> = each(spot);
  private readonly tokens: Token[] = Array.from({ length: PLAYERS }, () => ({ seat: { x: 0, y: 0 }, home: limb(), order: 0, x: 0, y: 0, dir: 1, shown: 0, word: 1, settled: false }));
  private readonly paint: Record<GameId, number> = each(() => 0);
  private narrow = false; /** Alçak pencere: birincinin adı mührün üstünde durur. */ private low = false; private k = 1; private text = 1; private r = 24; private mid = { x: 0, y: 0 };
  /** Sıkışan dalların payı, 0..1. */ private tight = 1; private room = { w: 0, h: 0, small: false, top: 0, high: 0 }; private shape = '';
  private stamp = ''; private fresh = true; private age = 0;

  constructor(parent: Element, private readonly shell: Shell, private readonly sound: () => void) { this.sheet = new Sheet(parent, 'tree'); this.sheet.el.setAttribute('role', 'img'); this.sheet.el.removeAttribute('aria-hidden'); }

  /** Açılışta geçmiş oynanmaz: herkes yerindedir. */
  reset(): void { this.fresh = true; this.stamp = ''; }
  /** `top` ve `foot` yazıların kapladığı yer, px. */
  fit(w: number, h: number, small: boolean, k: number, text: number, top: number, foot: number): void { this.sheet.fit(w, h); this.room = { w, h, small, top, high: h - top - foot }; Object.assign(this, { k, text, stamp: '', shape: '' }); }
  /** Dalların yeri, maçların listesi değişince kurulur. Çeyrek finali olmayan koltuğa oyuncu doğrudan oturur; dalı en dıştan başlar. */
  private lay(cup: CupView): void {
    const shape = `${cup.players.length > 3}${cup.games.map((g) => g.id).join()}`; if (shape === this.shape) return; this.shape = shape; this.stamp = '';
    const { spots, k, room: { w, h, small, top, high } } = this, has = (id: GameId): boolean => cup.games.some((g) => g.id === id), deep = has('q0'), pair = cup.players.length > 3, { f, t } = spots, narrow = this.narrow = small && (high >= STACK || h > w); this.low = high < STACK;
    /** Bir yarı finalin iki koltuğu: çeyrek finalden gelen dal ya da yaprak. */
    const half = (id: 's0' | 's1', x: number, at: readonly [number, number], first: number, join: number, step: number): void => {
      const s = spots[id]; at.forEach((y, side) => { const q = `q${(id === 's0' ? 0 : 2) + side}` as GameId; if (!has(q)) { put(s.limbs[side]!, x, y, join); return; } const { limbs, hub } = spots[q]; put(limbs[0], x, y - step / 2, first); put(limbs[1], x, y + step / 2, first); hub.x = first; hub.y = y; put(s.limbs[side]!, first, y, join); }); s.hub = { x: join, y: (at[0] + at[1]) / 2 };
    };
    if (narrow) {
      // Yapraklar alt alta; aralar: eşin içi 1, çeyrek finaller arası 1.15, yarımlar arası 1.5 pay.
      const counts = (['q0', 'q1', 'q2', 'q3'] as const).map((q) => (has(q) ? 2 : 1)), rows = pair ? counts : counts.slice(0, 3); let sum = 0; const mids = rows.map((n, i) => { if (i) sum += i === 2 ? 1.5 : rows[i - 1]! + n > 2 ? 1.15 : 1; const mid = sum + (n - 1) / 2; sum += n - 1; return mid; });
      const gap = Math.min(98, high / (sum + (pair ? 2.6 : 1.1))), y = top + gap * 0.62, r = this.r = Math.min(19, gap * 0.36), x = 24 + r, join = w * (deep ? 0.69 : 0.57), first = w * 0.47, end = w - 44, at = mids.map((m) => y + m * gap); this.tight = Math.min(1, gap / TIGHT);
      half('s0', x, [at[0]!, at[1]!], first, join, gap); put(f.limbs[0], join, spots.s0.hub.y, end);
      if (pair) { half('s1', x, [at[2]!, at[3]!], first, join, gap); put(f.limbs[1], join, spots.s1.hub.y, end); } else put(f.limbs[1], x, at[2]!, end);
      f.hub = { x: end, y: (f.limbs[0].y + f.limbs[1].y) / 2 }; const third = y + (sum + 1.5) * gap; t.hub = { x: w / 2, y: third }; put(t.limbs[0], 24, third, w / 2 - 20); put(t.limbs[1], w - 24, third, w / 2 + 20); this.mid = { x: w / 2, y: y + (sum / 2) * gap };
    } else {
      const wide = Math.min(w - 2 * Math.max(40, w * 0.07), 1240 * k), mid = w / 2, left = mid - wide / 2, step = Math.min(high * 0.215, 112 * k), gap = deep ? step * 2 : Math.min(high * 0.36, (h > w ? 300 : 210) * k), y = top + high * (pair ? 0.4 : 0.5), crown = Math.min(62 * k, high * 0.16);
      const r = this.r = Math.min(30 * k, Math.max(15, high * 0.075), deep ? Math.max(13, step * 0.32) : Infinity), join = wide * (deep ? 0.345 : 0.31), first = wide * 0.205; this.tight = deep ? Math.min(1, step / TIGHT) : 1;
      half('s0', left + r, [y - gap / 2, y + gap / 2], left + first, left + join, step); put(f.limbs[0], left + join, y, mid - crown); const right = left + wide;
      if (pair) { half('s1', right - r, [y - gap / 2, y + gap / 2], right - first, right - join, step); put(f.limbs[1], right - join, y, mid + crown); } else put(f.limbs[1], right - r, y, mid + crown);
      f.hub = { x: mid, y }; const third = top + high * 0.9, span = Math.min(wide * 0.3, 290 * k); t.hub = { x: mid, y: third }; put(t.limbs[0], mid - span, third, mid - 26 * k); put(t.limbs[1], mid + span, third, mid + 26 * k); this.mid = { x: mid, y };
    }
  }
  /** Koltuğun ekrandaki yeri; mührün ortası. */
  place(player: number, x: number, y: number): void { const { seat } = this.tokens[player]!; if (seat.x !== x || seat.y !== y) { seat.x = x; seat.y = y; this.stamp = ''; } }
  get radius(): number { return this.r; }

  /** `drawn` kuranın yaşı, sn. */
  update(dt: number, cup: CupView, scores: Partial<Record<GameId, Score>>, drawn: number, calm: boolean): void {
    this.lay(cup); this.age += dt; const { tokens, paint, fresh } = this, lobby = cup.phase === 'lobby', at = calm ? Infinity : drawn, live = !lobby && at > DRAW_OVER && cup.games.some((g) => g.winner === null); let moving = !lobby && at <= DRAW_OVER;
    for (let i = 0; i < PLAYERS; i++) { const t = tokens[i]!, to = i < cup.players.length ? 1 : 0, was = t.shown; t.shown = fresh || calm ? to : approach(was, to, dt, POP); if (was !== t.shown) moving = true; }
    for (const id of GAMES) { const to = winner(cup, id) === null ? 0 : 1, was = paint[id]; paint[id] = fresh || calm ? to : approach(was, to, dt, PAINT); if (was !== paint[id]) moving = true; }
    this.fresh = false; if (!moving) { const now = `${key(cup, scores)}${live && !calm ? Math.floor(this.age * BOIL) : ''}`; if (now === this.stamp) return; this.stamp = now; } else this.stamp = '';
    const c = this.sheet.clear(); if (!lobby) this.seat(cup, at);
    if (lobby) for (let i = 0; i < chairsOf(cup); i++) this.chair(c, cup, i); else { const grown = at === Infinity ? 1 : smooth((at - DRAWN.lines) / DRAWN.grow); if (grown > 0) for (const g of cup.games) this.match(c, cup, g, scores[g.id], grown); for (let i = 0; i < cup.players.length; i++) this.token(c, cup, i, at); }
    this.sheet.el.setAttribute('aria-label', this.said(cup));
  }

  // --- kura ---

  private seat(cup: CupView, at: number): void {
    const { tokens, spots, mid } = this;
    let order = 0; for (const g of cup.games) if (g.id !== 't') g.seats.forEach((p, side) => { if (p < 0 || feeder(cup, g.id, side)) return; const t = tokens[p]!; t.home = spots[g.id].limbs[side]!; t.order = order++; });
    const orbit = this.r * (this.narrow ? 3.1 : 3.6), spin = smooth(Math.min(1, at / (DRAWN.spin + DRAWN.seat))) * DRAWN.turns * TAU, n = cup.players.length;
    tokens.slice(0, n).forEach((t, i) => {
      const into = smooth(at / DRAWN.gather), home = at === Infinity ? 1 : smooth((at - DRAWN.spin - (t.order * DRAWN.step * 4) / Math.max(4, n)) / DRAWN.seat), a = (i / n) * TAU + spin;
      const x = mix(t.seat.x, mid.x + Math.cos(a) * orbit, into), y = mix(t.seat.y, mid.y + Math.sin(a) * orbit, into); t.x = mix(x, t.home.x, home); t.y = mix(y, t.home.y, home); t.dir = Math.sign(t.home.to - t.home.x); t.word = Math.max(1 - into * 1.6, home * 2 - 1);
      if (home === 1 && !t.settled && at < Infinity && at < DRAW_OVER) this.sound(); t.settled = home === 1;
    });
  }
  private token(c: CanvasRenderingContext2D, cup: CupView, i: number, at: number): void {
    const { tokens, r } = this, t = tokens[i]!, { name } = cup.players[i]!, { tight } = this, out = cup.games.some((g) => g.seats.includes(i) && g.winner !== null && g.winner !== i && g.id !== 'f' && g.id !== 't'), rest = t.settled || at === Infinity;
    if (!rest) { c.beginPath(); for (let s = 0; s < SPARKS; s++) mote(c, t.x, t.y, (this.age * 1.4 + hash(s + i * 40)) % 1, s * 5 + i); c.fillStyle = hueOf(i); c.globalAlpha = 0.8; c.fill(); c.globalAlpha = 1; }
    seal(c, i, t.x, t.y, r, out && rest ? 0.62 : 1); if (i === cup.you) this.mark(c, t.x, t.y - r);
    const dir = t.dir < 0 ? -1 : 1, room = Math.abs(t.home.to - t.home.x) - r - 14; this.name(c, name, t.x + dir * (r + 11), t.y - this.size * tight * 0.55, dir, room, rest ? (out ? 0.62 : 1) : t.word, tight);
    if (rest && !cup.players[i]!.here) this.small(c, this.shell.text(SALON.away), t.x + dir * (r + 11), t.y + this.size * 0.62, dir);
  }
  /** Bekleme: dört koltuk; boş olan kesik çember. */
  private chair(c: CanvasRenderingContext2D, cup: CupView, i: number): void {
    const { tokens, r, size, shell: { text } } = this, { seat: { x, y }, shown } = tokens[i]!, p = cup.players[i], left = x + r + 13; Object.assign(tokens[i]!, { settled: false });
    if (shown < 1) { for (let a = 0; a < 9; a++) pen.arc(x, y, r, r, (a / 9) * TAU, (a / 9 + 0.062) * TAU, 1.8, a + i * 9, 0.4); pen.ink(c, CHALK, 0.62 * (1 - shown)); }
    if (!p) { this.small(c, text(SALON.vacant), left, y, 1, 0.66); return; }
    const pop = smooth(shown); seal(c, i, x, y, r * mix(1.5, 1, pop), pop); if (i === cup.you) this.mark(c, x, y - r); this.name(c, p.name, left, y - size * 0.36, 1, this.chairs - r * 2 - 24, pop);
    if (p.ready) { pen.glyph(glyph(SIGNS.star), left + 7, y + size * 0.52, 15, 2); pen.ink(c, GOLD, pop); } this.small(c, text(!p.here ? SALON.away : p.ready ? SALON.isReady : SALON.isWaiting), left + (p.ready ? 19 : 0), y + size * 0.52, 1, pop);
  }
  /** Bir koltuğun eni, px. */ chairs = 230;

  // --- dallar ---

  private match(c: CanvasRenderingContext2D, cup: CupView, { id, seats, winner: won }: CupGame, score: Score | undefined, grown: number): void {
    const { spots, paint, r, k, narrow, tight } = this, s = spots[id], live = won === null && seats[0] >= 0 && seats[1] >= 0, most = fullHealth(cup.terms);
    s.limbs.forEach((l, side) => {
      const p = seats[side]! < 0 ? null : seats[side]!, from0 = feeder(cup, id, side), leaf = from0 === null, dir = Math.sign(l.to - l.x), from = leaf ? l.x + dir * (r + 7) : l.x + dir * 4, seed = side * 7 + GAMES.indexOf(id) * 20 + 2, taken = won !== null && p === won;
      this.route(from, l, s.hub, THIN, seed, grown); pen.ink(c, CHALK, p === null ? 0.36 : won !== null && !taken ? 0.34 : 0.8);
      if (taken) { this.route(from, l, s.hub, BOLD, seed, smooth(paint[id])); pen.ink(c, hueOf(p)); }
      else if (live && score && p !== null) { const share = clamp01(score.hp[side]! / most); if (share > 0) { pen.line(from, l.y, mix(from, l.to - dir * 10, share), l.y, BOLD, seed, 1); pen.ink(c, hueOf(p)); } }
      if (p !== null && !leaf && grown === 1) { const q = smooth(paint[from0] * 2 - 1), small = r * 0.52, x = l.x + dir * (small + 6); seal(c, p, x, l.y - small - 6, small, q); const room = Math.abs(l.to - l.x) - small * 2 - 20 - (narrow && id === 'f' ? 6 : 0); if (room > LEAST) this.name(c, cup.players[p]!.name, x + dir * (small + 7), l.y - this.size * tight * 0.5, dir, room, q * (won !== null && !taken ? 0.62 : 1), 0.86 * tight); }
      if (live && score) tally(c, from + dir * 12, l.y + 15 * k * tight, 17 * Math.max(0.9, k) * tight, score.wins[side]!, cup.terms.wins, dir as 1 | -1);
    });
    if (grown < 1) return; const { hub } = s, boil = live ? Math.floor(this.age * BOIL) % 7 : 0;
    if (id === 'f') this.crown(c, cup, won, hub, boil, live); else {
      const size = (id === 't' ? 27 : id[0] === 's' ? 19 : 16) * Math.max(0.85, k); { pen.glyph(glyph(SIGNS.star), hub.x, hub.y, won !== null ? size : size * 0.8, 2.6); pen.ink(c, won !== null ? hueOf(won) : live ? GOLD : CHALK, live || won !== null ? 1 : 0.5); }
      if (live) { pen.circle(hub.x, hub.y, size * 0.78, 1.7, boil + 11); pen.ink(c, GOLD, 0.85); }
      if (id === 't') this.small(c, this.shell.text(SALON.game.t), hub.x, hub.y - 38 * Math.max(0.85, k), 0, 0.86);
    }
  }
  /** Finalin mührü; birinci belli olunca onun rengini alır, adı altında durur. */
  private crown(c: CanvasRenderingContext2D, cup: CupView, won: number | null, { x, y }: { x: number; y: number }, boil: number, live: boolean): void {
    const { narrow, low, k, paint: { f } } = this, R = narrow ? 25 : (low ? 34 : 44) * k, q = smooth(f), hue = won === null ? CHALK : hueOf(won);
    dab(c, x, y, R * 1.25, 0.6, 2); pen.circle(x, y, R, 2.8, boil + 1); pen.arc(x, y, R * 0.84, R * 0.84, 1, 6.6, 1.5, 6, 0.9); if (!narrow) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, d = i % 3 ? 1.1 : 1.17; pen.line(x + Math.cos(a) * R * 1.05, y + Math.sin(a) * R * 1.05, x + Math.cos(a) * R * d, y + Math.sin(a) * R * d, 1.8, i, 0.2); }
    pen.ink(c, hue, won === null ? (live ? 1 : 0.72) : 1); pen.glyph(glyph(SIGNS.star), x, y, R * 1.22, won === null ? 2.4 : 3.4); pen.ink(c, won !== null || live ? GOLD : CHALK, won !== null || live ? 1 : 0.6);
    if (!narrow && !(low && won !== null)) this.small(c, this.shell.text(SALON.game.f), x, y - R * 1.17 - 15 * k, 0, 0.9);
    if (won === null) return; const big = this.size * (narrow ? 1.05 : 1.5), dir = narrow ? -1 : 0;
    if (narrow) this.name(c, cup.players[won]!.name, x - R - 10, y - 2, dir, 150, q, 1.12); else this.name(c, cup.players[won]!.name, x, low ? y - R * 1.2 - big * 0.4 : y + R * 1.2 + big * 0.62, 0, (low ? 170 : 340) * k, q, low ? 1.15 : 1.5);
  }
  /** Yatay dal, yuvarlak dönüş, düğüme iniş; `q` ne kadarının çizildiği. */
  private route(from: number, { y, to }: Limb, hub: { x: number; y: number }, width: number, seed: number, q: number): void {
    if (q <= 0) return; const dir = Math.sign(to - from), drop = to === hub.x ? hub.y - y : 0, turn = Math.min(16, Math.abs(drop) / 2), flat = Math.abs(to - from) - turn, bend = (turn * TAU) / 4, fall = Math.max(0, Math.abs(drop) - turn - 13), total = flat + (drop ? bend + fall : 0), n = Math.max(3, Math.ceil(total / 3));
    for (let i = 0; i <= n * q; i++) {
      const d = (i / n) * total, off = (hash(seed * 31 + Math.floor(d / 26)) * (1 - (d % 26) / 26) + (hash(seed * 31 + Math.floor(d / 26) + 1) * (d % 26)) / 26 - 0.5) * 2.2, a = clamp01((d - flat) / bend) * (TAU / 4), down = Math.max(0, d - flat - bend), sign = Math.sign(drop);
      const x = d <= flat || !drop ? from + dir * d : to - dir * turn + dir * Math.sin(a) * turn, at = d <= flat || !drop ? y : y + sign * (turn - Math.cos(a) * turn + down);
      pen.to(x + (a >= 1 ? off : 0), at + (a < 1 ? off : 0), width * Math.min(1, 0.3 + Math.min(d, total * q - d + 6) / 24));
    }
    pen.lift();
  }

  // --- yazı ---

  private get size(): number { return (this.narrow ? 23 : 29 * Math.max(0.82, this.k)) * this.text; }
  /** Sığmayan ad küçülür; `dir` 0 ortalar. */
  private name(c: CanvasRenderingContext2D, name: string, x: number, y: number, dir: number, room: number, alpha: number, scale = 1): void {
    if (alpha <= 0.02) return; let size = this.size * scale; c.font = `600 ${size}px "Grenze Gotisch"`; const wide = c.measureText(name).width; if (wide > room) size *= Math.max(0.55, room / wide);
    label(c, name, x, y, `600 ${size.toFixed(1)}px "Grenze Gotisch"`, dir > 0 ? 'left' : dir < 0 ? 'right' : 'center', alpha);
  }
  private small(c: CanvasRenderingContext2D, text: string, x: number, y: number, dir: number, alpha = 0.9): void { label(c, text, x, y, `500 ${(Math.max(17, 18 * this.k) * this.text).toFixed(1)}px "Alegreya Sans"`, dir > 0 ? 'left' : dir < 0 ? 'right' : 'center', alpha); }
  /** Bu tarayıcının oyuncusu. */
  private mark(c: CanvasRenderingContext2D, x: number, y: number): void { pen.glyph(glyph(SIGNS.star), x, y, this.r * 0.72, 2.6); pen.ink(c, GOLD); }
  private said(cup: CupView): string {
    const { text } = this.shell, name = (p: number): string => (p < 0 ? '?' : cup.players[p]!.name); if (cup.phase === 'lobby') return cup.players.map((p) => p.name).join(', ');
    return cup.games.map(({ id, seats, winner: won }) => { return `${text(SALON.game[id])}: ${name(seats[0])}, ${name(seats[1])}${won === null ? '' : `; ${text(SALON.winnerIs)} ${name(won)}`}`; }).join('. ');
  }
}

const winner = (cup: CupView, id: GameId): number | null => { for (const g of cup.games) if (g.id === id) return g.winner; return null; };
/** Bu dala oyuncusunu veren maç; yapraksa null. Üçüncülüğe yarı finalin kaybedeni gelir. */
function feeder(cup: CupView, id: GameId, side: number): GameId | null {
  const from = id === 's0' ? (side ? 'q1' : 'q0') : id === 's1' ? (side ? 'q3' : 'q2') : id === 'f' || id === 't' ? (side ? 's1' : 's0') : null;
  return from && cup.games.some((g) => g.id === from) ? from : null;
}
/** Beklerken görünen koltuk: hep bir boş yer kalır, kalabalıklaştıkça sıra eklenir. */
export const chairsOf = ({ players }: CupView): number => (players.length < 4 ? 4 : players.length < 6 ? 6 : PLAYERS);
const key = (cup: CupView, scores: Partial<Record<GameId, Score>>): string => `${cup.phase}${cup.you}|${cup.players.map((p) => `${p.name}${p.ready}${p.here}`).join()}|${cup.games.map((g) => `${g.id}${g.seats.join('')}${g.winner}`).join()}|${GAMES.map((id) => { const s = scores[id]; return s ? `${s.wins.join('')}:${Math.round(s.hp[0])},${Math.round(s.hp[1])}` : ''; }).join()}`;
