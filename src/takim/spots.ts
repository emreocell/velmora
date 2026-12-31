/** Takımın sahadaki yerleri: başlangıç, hazırlık sırası ve mührün çemberi. Resim bilmez; oda da ekran da bunu okur. */
import { FIELDS, type Spot } from '../duel/arena/fields';
import { EYE, wallsOf } from '../duel/arena/walls';
import type { Triple } from '../duel/protocol';
import type { ArenaId } from '../duel/terms';
import { SEAL } from './balance';
import { sideOf, type People } from './rules';

/** Altı kişinin sığdığı arenalar; mührün çemberi hepsinin ortasındadır. */
export const ARENAS = ['ova', 'avlu', 'halka'] as const satisfies readonly ArenaId[];
export type TeamArena = (typeof ARENAS)[number];

/** Yan yana duranların arası; sıkışınca denenen kaymalar, m. */
const APART = 3.4, NUDGES = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1] as const;
/** Hazırlık sırası: kişiler arası ve iki takımın ortadaki boşluğunun yarısı (m); öne kayma payı ve içe dönüş. */
const LINE = { apart: 1.5, gap: 0.45, bow: 0.2, turn: 0.18 };
/** `Field.meet`in merkezden kayması, m. */
const MEET_SIDE = 0.95;
/** Sıradakinin yana kayması: üç kişide biri ortada, iki kişide ortası boş. */
const aside = (seat: number, people: People): number => { const row = seat >> 1, mates = people / 2; return row - (mates - 1) / 2; };
const kept = new Map<string, Spot>();

/** Koltuğun dövüşe başladığı ve düşünce döndüğü yer: katıların içine düşmez, takım arkadaşını görür. */
export function homeOf(arena: TeamArena, seat: number, people: People): Spot {
  const key = `${arena} ${seat} ${people}`, known = kept.get(key); if (known) return known;
  const base = FIELDS[arena].spawn(sideOf(seat)), walls = wallsOf(arena), side = Math.cos(base.yaw), at = aside(seat, people) * APART * side;
  const eye: Triple = [base.x, walls.floor(base.x, base.z, 0) + EYE, base.z], open = (x: number): boolean => { const y = walls.floor(x, base.z, 0); return y <= FIELDS[arena].heightAt(x, base.z) + 0.01 && walls.open(eye, x, y + EYE, base.z) === 1; };
  const nudge = NUDGES.find((n) => open(base.x + at + n)) ?? 0, spot = { x: base.x + at + nudge, z: base.z, yaw: base.yaw }; kept.set(key, spot); return spot;
}
/** Hazırlıkta iki takım karşılıklı iki sıra durur, kameraya hafifçe dönük. */
export function meetOf(arena: TeamArena, seat: number, people: People): Spot {
  const { x, z } = FIELDS[arena].meet(0), centre = x + MEET_SIDE,row = aside(seat, people) * LINE.apart, left = sideOf(seat) === 0 ? -1 : 1;
  return { x: centre + left * ((LINE.apart * people) / 4 + LINE.gap) + row, z: z + Math.abs(row) * LINE.bow, yaw: Math.PI + left * -LINE.turn };
}
/** Ayağı `p`de olan çemberi tutuyor mu; `floor` altındaki zemin. */
export const onSeal = (p: Triple, floor: number): boolean => Math.hypot(p[0], p[2]) <= SEAL.radius && p[1] - floor <= SEAL.high;
