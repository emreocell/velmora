import { describe, expect, it } from 'vitest';
import type { Element, MarkKind, Weapon } from '../contracts';
import { ATTACKS, CHARGED, DRAW, ELEMENTS, HELD, HELD_TIERS, HOLD, HOLD_SPELL, SPELL_IDS, baseOf, heldId, MOUNTED, PLUNGE, PLUNGES, TIERS, WEAPONS, plungeShare, MANA, REACTIONS, REACTION_APART, REACTION_WINDOW, SEALS, SPELLS, type Row } from './balance';
import { ReactionBook, reactionOf } from './reactions';

const of = (weapon: Weapon): Row[] => Object.values(SPELLS).filter((s) => s.weapon === weapon);
const all: [string, Row][] = Object.entries({ ...SPELLS, ...HELD, ...SEALS, ...ATTACKS, ...CHARGED, ...PLUNGES, ...MOUNTED, ...REACTIONS });
/** Tek hedefe saniyede hasar. Kılıçta ve asada basış ayrıca bir düz vuruş çıkarır. */
const plain: Record<Weapon, number> = {
  sword: (ATTACKS['sword-1'].damage + ATTACKS['sword-2'].damage + ATTACKS['sword-3'].damage) / (ATTACKS['sword-1'].cooldown + ATTACKS['sword-2'].cooldown + ATTACKS['sword-3'].duration),
  staff: ATTACKS['staff-shot'].damage / ATTACKS['staff-shot'].cooldown, bow: ATTACKS['bow-shot'].damage / (DRAW.seconds + ATTACKS['bow-shot'].cooldown),
};
const opening: Record<Weapon, number> = { sword: ATTACKS['sword-1'].damage, staff: ATTACKS['staff-shot'].damage, bow: 0 };
const charged = (w: Weapon, tier: 0 | 1): number => { const row = CHARGED[TIERS[w][tier]]; return (opening[w] + row.damage) / (HOLD.tiers[w][tier] + row.duration); };

describe('denge', () => {
  it('yay tek hedefte en sert, asa en geniş, kılıç en çabuk', () => {
    const damage = (w: Weapon) => of(w).map((s) => s.damage), radius = (w: Weapon) => of(w).map((s) => s.radius), wait = (w: Weapon) => of(w).map((s) => s.cooldown);
    for (const e of ELEMENTS) expect(SPELLS[`bow-${e}`].damage).toBeGreaterThan(SPELLS[`staff-${e}`].damage);
    expect(Math.min(...damage('staff'))).toBeGreaterThan(Math.max(...damage('sword')));
    expect(Math.min(...radius('staff'))).toBeGreaterThan(Math.max(...radius('sword'), ...radius('bow')));
    expect(Math.max(...wait('sword'))).toBeLessThan(Math.min(...wait('bow'))); expect(Math.max(...wait('bow'))).toBeLessThan(Math.min(...wait('staff')));
  });
  it('sürelerin ritmi silaha uyar', () => {
    for (const s of of('sword')) { expect(s.duration).toBeGreaterThanOrEqual(0.3); expect(s.duration).toBeLessThanOrEqual(0.6); }
    for (const s of of('bow')) { expect(s.duration).toBeGreaterThanOrEqual(0.5); expect(s.duration).toBeLessThanOrEqual(1.2); }
    for (const s of Object.values(SEALS)) { expect(s.duration).toBeGreaterThanOrEqual(4); expect(s.duration).toBeLessThanOrEqual(6); expect(s.mana).toBe(MANA.max); }
  });
  it.each(WEAPONS)('%s: yüklü vuruş tek hedefte düz vuruşa denktir, ikinci kademe tek vuruşta çok daha serttir', (w) => {
    for (const tier of [0, 1] as const) { expect(charged(w, tier) / plain[w]).toBeGreaterThan(0.85); expect(charged(w, tier) / plain[w]).toBeLessThan(1.3); }
    expect(CHARGED[TIERS[w][1]].damage).toBeGreaterThan(CHARGED[TIERS[w][0]].damage * 1.7);
  });
  it.each(SPELL_IDS)('%s: basılı tutmak bekleme ve mana başına kazandırır, bas-bırak el hızında önde kalır', (id) => {
    const cycle = [SPELLS[id], HELD[heldId(id, 1)], HELD[heldId(id, 2)]].map((row, i) => { const held = i ? HOLD_SPELL[i - 1]! : 0; return { sustained: row.damage / (row.cooldown + held), mana: row.damage / row.mana, hands: row.damage / (row.duration + held) }; }), [tap, one, two] = cycle as [typeof cycle[0], typeof cycle[0], typeof cycle[0]];
    expect(one.sustained).toBeGreaterThan(tap.sustained * 1.1); expect(two.sustained).toBeGreaterThan(one.sustained); expect(two.sustained).toBeLessThan(tap.sustained * 2);
    expect(one.mana).toBeGreaterThan(tap.mana); expect(two.mana).toBeGreaterThan(one.mana); if (SPELLS[id].weapon !== 'staff') expect(tap.hands).toBeGreaterThan(two.hands);
  });
  it('kademeler tek tablodan türer', () => { for (const id of SPELL_IDS) for (const tier of [1, 2] as const) { const row = HELD[heldId(id, tier)], by = HELD_TIERS[tier - 1]!; expect(row.damage).toBeCloseTo(SPELLS[id].damage * by.damage); expect(row.radius).toBeCloseTo(SPELLS[id].radius * by.radius); expect(baseOf(heldId(id, tier))).toBe(id); } });
  it('dalış yükseklikle büyür ve tavanda durur', () => {
    expect(plungeShare(PLUNGE.from)).toBe(0); expect(plungeShare(12)).toBeGreaterThan(plungeShare(6)); expect(plungeShare(PLUNGE.most * 3)).toBe(1);
  });
  it.each(all)('%s: sayılar sınırlar içinde', (_id, s) => {
    expect(s.stop).toBeGreaterThanOrEqual(0.04); expect(s.stop).toBeLessThanOrEqual(0.09); expect(s.stagger).toBeGreaterThan(0); expect(s.stagger).toBeLessThanOrEqual(1);
    expect(s.impactAt).toBeLessThan(s.duration); expect(s.damage).toBeGreaterThan(0); expect(s.cooldown).toBeGreaterThan(0); expect(s.mana).toBeLessThanOrEqual(MANA.max);
  });
});

describe('tepkime tablosu', () => {
  const pairs = ELEMENTS.flatMap((a) => ELEMENTS.map((b) => [a, b] as const));
  it('altı çift altı ayrı tepkimedir; sıra önemsiz, aynı element tepkimez', () => {
    for (const [a, b] of pairs) { expect(reactionOf(a, b)).toBe(reactionOf(b, a)); if (a === b) expect(reactionOf(a, b)).toBeNull(); else expect(REACTIONS).toHaveProperty(reactionOf(a, b)!); }
    expect(new Set(pairs.map(([a, b]) => reactionOf(a, b)).filter(Boolean)).size).toBe(6);
  });
  it('iki element ancak dört saniye içinde buluşur ve ikisi de tükenir', () => {
    const book = new ReactionBook(); expect(book.touch('a', 'fire', 0)).toBeNull(); expect(book.touch('b', 'wind', 0)).toBeNull();
    expect(book.touch('a', 'wind', REACTION_WINDOW)).toBe('fire-wind'); expect(book.touch('a', 'frost', REACTION_WINDOW)).toBeNull();
    expect(book.touch('b', 'storm', REACTION_WINDOW + 0.01)).toBeNull(); book.forget('b'); expect(book.touch('b', 'fire', REACTION_WINDOW + 0.02)).toBeNull();
  });
  it('yerdeki en koyu iz tepkimeyi seçer; soluk iz, su ve krater seçmez', () => {
    const book = new ReactionBook(), ground = (marks: Partial<Record<MarkKind, number>>, e: Element) => book.ground(0, 0, e, (_x, _z, kind) => marks[kind] ?? 0);
    expect(ground({ scorch: 0.8, frost: 0.5 }, 'wind')).toBe('fire-wind'); expect(ground({ scorch: 0.9, frost: 0.5 }, 'fire')).toBe('fire-frost');
    expect(ground({ scorch: 0.2 }, 'wind')).toBeNull(); expect(ground({ wet: 1, crater: 1 }, 'storm')).toBeNull();
  });
  it('aynı yer dinlenmeden yeniden tepkimez, başka yer tepkir', () => {
    const book = new ReactionBook(), id = 'fire-wind', rest = REACTIONS[id].cooldown;
    expect(book.claim(id, 0, 0, 0, true)).toBe(true); expect(book.claim(id, 1, 0, rest - 0.1, true)).toBe(false);
    expect(book.claim(id, REACTION_APART + 1, 0, 0, true)).toBe(true); expect(book.claim(id, 0, 0, rest + 0.1, true)).toBe(true);
  });
});
