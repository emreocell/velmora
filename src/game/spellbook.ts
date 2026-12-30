import { SPELLS, type SpellId } from '../combat/balance';
import type { Element, Weapon } from '../contracts';

/** 1-4 tuşlarının ve arayüzdeki dört yuvanın sırası. */
export const ELEMENTS: readonly Element[] = ['fire', 'frost', 'wind', 'storm'];
/** `silah.element`; Büyük Mühür `silah.grand`. */
export const spellKey = (w: Weapon, e: Element | null): string => `${w}.${e ?? 'grand'}`;
export const spellId = (w: Weapon, e: Element): SpellId => `${w}-${e}`;
export const manaOf = (w: Weapon, e: Element): number => SPELLS[spellId(w, e)].mana;
