/** Ustalığın ek sahneleri: büyü değdikten sonra aynı yerde açılır. Silahı yoktur; ne tepkime doğurur ne ustalık öğretir. */
import * as THREE from 'three';
import type { Element, GameContext, SpellCast, SpellInstance } from '../../../contracts';
import { Act, type Stage } from '../../act';
import type { Row } from '../../balance';

/** Ekin yarıçapı büyününkine uyar, bu aralıkta kalır, m */
const WIDE = { of: 0.75, least: 2.4, most: 5.5 } as const;
export const wideFor = (radius: number): number => THREE.MathUtils.clamp(radius * WIDE.of, WIDE.least, WIDE.most);
/** Nokta yerden bu kadar yüksekse yere boya sürülmez, m */
const AIRBORNE = 3;

export interface EchoCast extends SpellCast { wide: number }
export const wideOf = (a: Act): number => (a.cast as Partial<EchoCast>).wide ?? WIDE.most;

export interface Hub { at: THREE.Vector3; /** Yere değiyor */ grounded: boolean }
/** Büyünün değdiği yer; yere yakınsa yere iner. */
export const hubOf = (a: Act): Hub => { const at = a.target.clone(), floor = a.ground(at.x, at.z), grounded = at.y - floor < AIRBORNE; if (grounded) at.y = floor; return { at, grounded }; };

const row = (element: Element, damage: number, o: Partial<Row> = {}): Row => ({ weapon: null, element, damage, mana: 0, cooldown: 0, radius: WIDE.most, range: 0, impactAt: 0, duration: 1, stagger: 0, push: 0, stop: 0, ...o });
/** `damage` bütün vuruşların toplamıdır; yıldırımda iki komşuya bölünür. */
export const ECHOES: Record<Element, Row> = {
  fire: row('fire', 20), frost: row('frost', 10, { stagger: 0.4 }), wind: row('wind', 16, { stagger: 0.25 }), storm: row('storm', 24, { stagger: 0.5, stop: 0.04 }),
};
/** Son basamakta ekin hasarı da bu kat artar. */
export const LAST_MIGHT = 1.5;

export const echo = (ctx: GameContext, element: Element, stage: Stage, cast: EchoCast): SpellInstance => new Act(ctx, cast, `echo-${element}`, ECHOES[element], stage);
