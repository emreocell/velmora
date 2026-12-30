/** Büyünün dolumu: basınca silahta element uyanır, tuş basılı kalırsa kuşaklar, yerdeki halka ve kademe sesleri gelir. */
import * as THREE from 'three';
import type { Element, SpellDef, Weapon } from '../../../contracts';
import { spell, type Act, type Stage } from '../../act';
import { HOLD, HOLD_SPELL, SPELLS, SPELL_IDS, type SpellId } from '../../balance';
import { aura, facing, type AuraLook } from '../../attacks/aura';
import { forever, tierUp } from '../../attacks/charge';
import { loadOf } from '../../hold';
import { arrow, part } from '../../kit';
import { landing } from './landing';
import { SPIRITS } from './spirits';

/** Basınca çalan kısa ses: hazırlık hemen duyulur, bas-bırakta büyünün kendi sesine karışır */
const STIR: Record<Weapon, readonly [id: string, gain: number, rate: number]> = { sword: ['sword_swing', 0.3, 0.6], staff: ['seal_chalk', 0.4, 1.15], bow: ['bow_draw', 0.7, 1] };
/** Elementin kendisi öne çıksın diye kuşaklar seyrek, yerdeki tebeşir soluktur */
const LOOK: AuraLook = { stones: false, sparse: 1.7, ground: 0.45, snug: 0.78, glare: 1 };
/** Omuz kamerasında uç yüze yakındır: parıltı bedeni yıkamasın */
const LOOKS: Record<Weapon, AuraLook> = { sword: LOOK, staff: LOOK, bow: { ...LOOK, glare: 0.45 } };
const SHAFT: Record<Element, string> = { fire: '#ff5a20', frost: '#9fd8ff', wind: '#dff0a0', storm: '#b392ff' };

const gather = (id: SpellId): Stage => (a: Act) => {
  const weapon = a.num.weapon as Weapon, element = a.num.element as Element, { grip, frame } = aura(a, weapon, HOLD_SPELL, tierUp(a), LOOKS[weapon]), spirit = SPIRITS[element](a, weapon), ring = landing(a, id), shaft = weapon === 'bow' ? arrow(a) : null, read = loadOf(a, HOLD_SPELL), along = new THREE.Vector3(); let stalled = false;
  a.at(0, () => { const [sound, gain, rate] = STIR[weapon]; a.sound(sound, a.cast.origin, gain, 0, rate); if (shaft) { shaft.tint(SHAFT[element]); shaft.object.visible = true; } });
  a.at(HOLD.from, () => a.sound(`${weapon}_charge`, a.cast.origin, 0.6));
  return (t, dt) => {
    const load = read(t), shown = t - HOLD.from; if (shown < 0) { facing(a); grip.update(dt); } else { frame(shown, dt); ring(shown, load, grip); } spirit(t, grip, load);
    if (load.stalled && !stalled) a.ctx.audio.play('mana_empty'); stalled = load.stalled;
    if (shaft) { shaft.aim(grip.tip, along.subVectors(grip.tip, grip.hand).normalize()); shaft.heat = 0.25 + 0.6 * part(t, 0, HOLD_SPELL[0]) ** 2 + 0.4 * part(t, HOLD_SPELL[0], HOLD_SPELL[1]); }
  };
};

export const GATHERING = Object.fromEntries(SPELL_IDS.map((id): [SpellId, SpellDef] => [id, spell(`gather-${id}`, forever(SPELLS[id]), { tr: 'Dolum', en: 'Gathering' }, gather(id))])) as Record<SpellId, SpellDef>;
