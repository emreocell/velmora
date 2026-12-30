import { Vector3, type Object3D } from 'three';
import type { GameContext, Localized } from '../contracts';
import type { Player } from '../player';
import { t } from '../story/types';
import type { Journey } from './journey';
import type { People } from './people';
import { anchorsOf, standOn, type Places } from './places';
import { PEOPLE, TOUCH } from './tuning';

export type SpotKind = 'talk' | 'take' | 'read' | 'view' | 'match' | 'ring';
export interface Spot { kind: SpotKind; /** Olaya yazılan ad: kişi, eşya ya da keşif. */ id: string; /** Tekil durak adı. */ key: string; position: Vector3; look?: readonly [number, number]; /** Kaçan son sayfa: yerini ve gövdesini `chase.ts` verir. */ loose?: boolean }
/** Eşya ve keşfin görünüşü. `found` ise sönük durur. */
export interface Prop { readonly object: Object3D; update(time: number, found: boolean): void; dispose(): void }
export type PropMaker = (spot: Spot, ctx: GameContext) => Prop | null;

export const PROMPTS: Record<SpotKind, Localized> = {
  talk: t('Konuş', 'Talk'), take: t('Topla', 'Pick up'), read: t('İncele', 'Read'), view: t('Seyret', 'Take in the view'), match: t('Çizimi göğe tut', 'Hold up the sketch'), ring: t('Çanı çal', 'Ring the bell'),
};
const /** Rüzgârda dönen, değince alınan tek eşya. */ DRIFTS = 'half-drawing', /** Sonuncusu kaçan. */ FLEES = 'root-page', CHEST = 1, /** Görev eşyasının ışığı bu kadar uzaktan görünür, m. */ QUEST_SHOWN = 420;
const look = new Vector3(), to = new Vector3();

interface Thing { spot: Spot; prop: Prop | null; floats: boolean; base: number }

/** Dokunulabilen her şey: sırası gelen görev eşyası, 24 keşif ve kişiler. En yakın ve bakılan öğe seçilir. */
export class Things {
  /** Şu an E'nin işleyeceği öğe. */ focus: Spot | null = null;
  /** Bu adımda alınan duraklar; kayda yazılır. */ taken: string[] = [];
  /** Seyredilen manzaralar. */ views: string[] = [];
  private items: Thing[] = [];
  private readonly finds: Thing[];
  private version = -1;
  private readonly talkSpot: Spot = { kind: 'talk', id: '', key: '', position: new Vector3() };

  constructor(private readonly host: { ctx: GameContext; places: Places; journey: Journey; people: People; player: Player; prop: PropMaker; /** O an çalınabilen çanlar. */ bells: readonly Spot[] }) {
    const { ctx, places } = host;
    this.finds = places.discoveries.map((d) => this.thing({ kind: d.kind === 'view' ? 'view' : 'read', id: d.id, key: d.id, position: standOn(ctx, d, new Vector3()), look: d.look }, false));
  }
  get left(): readonly Spot[] { return this.items.map((i) => i.spot); }
  found(id: string): boolean { return this.views.includes(id) || this.host.journey.state.found.includes(id); }
  restore(taken: string[], views: string[]): void { this.taken = taken; this.views = views; this.version = -1; }

  /** `alone`: koruyucuyla dövüşürken kişilere seslenilmez. */
  update(time: number, enabled: boolean, alone: boolean): void {
    const { journey, player } = this.host;
    if (this.version !== journey.version) { this.version = journey.version; this.arrange(); }
    for (const it of this.items) {
      if (it.floats) {
        // Rüzgârda dönen kâğıt: durağının çevresinde süzülür.
        const p = it.spot.position, home = it.base;
        p.y = home + Math.sin(time * 0.9) * 0.6;
        if (enabled && p.distanceTo(player.position) < TOUCH.grab) { this.take(it.spot); return; }
      }
      this.show(it, time);
    }
    for (const f of this.finds) this.show(f, time);
    this.focus = enabled ? this.pick(alone) : null;
  }

  /** Seçili öğeye dokunur ve onu döner; sahne açan öğeleri akış başlatır. */
  use(): Spot | null {
    const { focus } = this, { ctx: { events } } = this.host;
    if (!focus) return null;
    if (focus.kind === 'talk') events.emit('story:talk', { npc: focus.id });
    else if (focus.kind === 'take') this.take(focus);
    else if (focus.kind === 'read') events.emit('story:collect', { item: focus.id });
    else if (focus.kind === 'view') this.host.ctx.audio.play('ui_quest');
    if (focus.kind === 'view' && !this.views.includes(focus.id)) this.views.push(focus.id);
    return focus;
  }
  dispose(): void { for (const x of [...this.items, ...this.finds]) x.prop?.dispose(); }

  private take(s: Spot): void {
    this.taken.push(s.key);
    this.host.ctx.audio.play('ui_collect');
    // Olay adımı ilerletebilir; dizilim bir sonraki karede yenilenir.
    this.host.ctx.events.emit('story:collect', { item: s.id });
  }

  private arrange(): void {
    const { journey, places, ctx } = this.host, { needs } = journey;
    // Adımı geçen eşyanın kaydı düşer.
    this.taken = this.taken.filter((k) => needs.some(({ when }) => when.on === 'collect' && k.startsWith(when.item)));
    for (const it of this.items) it.prop?.dispose();
    this.items = needs.flatMap(({ quest, when, count, have }) => {
      if (when.on === 'flag' && when.flag === 'drawing.matched') {
        const place = places.anchor(quest.region, 'sky');
        return place ? [this.thing({ kind: 'match', id: 'drawing', key: 'drawing', position: standOn(ctx, place, new Vector3()) }, false)] : [];
      }
      if (when.on !== 'collect') return [];
      return anchorsOf(places, quest.region, when.item).filter(({ id }) => !this.taken.includes(id)).slice(0, count - have)
        .map(({ id, place }) => this.thing({ kind: 'take', id: when.item, key: id, position: standOn(ctx, place, new Vector3()), loose: when.item === FLEES && count - have === 1 }, when.item === DRIFTS));
    });
  }
  private thing(spot: Spot, floats: boolean): Thing {
    const { ctx } = this.host, prop = this.host.prop(spot, ctx);
    if (prop) ctx.scene.add(prop.object);
    return { spot, floats, base: spot.position.y, prop };
  }
  private show({ spot, prop }: Thing, time: number): void {
    if (!prop) return;
    prop.object.visible = spot.position.distanceTo(this.host.player.position) < (spot.kind === 'take' ? QUEST_SHOWN : PEOPLE.shown);
    if (!prop.object.visible) return;
    prop.object.position.copy(spot.position);
    prop.update(time, spot.kind !== 'take' && spot.kind !== 'match' && this.found(spot.id));
  }

  private pick(alone: boolean): Spot | null {
    const { player, people } = this.host, { position, rig, motion } = player, reach = motion.mode === 'ride' ? TOUCH.rideReach : TOUCH.reach;
    look.set(-Math.sin(rig.yaw), 0, -Math.cos(rig.yaw));
    let best: Spot | null = null, bestScore = Infinity;
    const weigh = (p: Vector3): number => {
      to.subVectors(p, position); const rise = Math.abs(to.y); to.y = 0;
      const d = to.length();
      if (d > reach || rise > reach) return Infinity;
      const angle = d < 0.2 ? 0 : to.angleTo(look);
      return d > TOUCH.near && angle > TOUCH.cone ? Infinity : d + angle * 2;
    };
    if (!alone) for (const p of people.list) {
      if (!p.body) continue;
      const s = weigh(p.view.position);
      if (s < bestScore) { bestScore = s; this.talkSpot.id = this.talkSpot.key = p.npc.id; this.talkSpot.position.copy(p.view.position); best = this.talkSpot; }
    }
    for (const spot of this.host.bells) { const s = weigh(spot.position) - CHEST; if (s < bestScore) { bestScore = s; best = spot; } }
    for (const list of [this.items, this.finds]) for (const { spot } of list) {
      // Görev eşyası, yanındaki kişiden önce gelir; okunmuş taş en sona kalır.
      const s = weigh(spot.position) + (spot.kind === 'take' || spot.kind === 'match' ? -CHEST : this.found(spot.id) ? 2 : 0);
      if (s < bestScore) { bestScore = s; best = spot; }
    }
    return best;
  }
}
