/** Bütün büyüler. Sorgu: spell=<id> (temel saldırılar da), react=<a>-<b>, cam=omuz|genis|yakin|gok, view=serit (hepsi bir arada), seed, fx=0 (büyüsüz), olc=<sn> (o andaki ek yük; şeritte hepsininki). */
import * as THREE from 'three';
import type { GameContext, Lab, SpellCast, SpellDef, SpellInstance, Weapon } from '../contracts';
import { warmActs } from '../combat/act';
import { ATTACK_ACTS } from '../combat/attacks';
import { ACTS, ALL, REACTION_CASTS, castReaction, isReaction } from '../combat/book';
import { warmStorm } from '../combat/spells/staff-storm';
import { extraCost } from '../fx/cost';
import { openMeadow, type Meadow, type View } from './gogun-hukmu';

const STEP = 1 / 60;
const DISTANCE: Record<Weapon, number> = { sword: 3, staff: 13, bow: 16 };
/** Atılan kılıç büyüleri ve kısa vuruşlar kendi uzaklığını ister */
const GAPS: Record<string, number> = { 'sword-frost': 7.8, 'sword-storm': 7.8, 'sword-1': 2, 'sword-2': 2, 'sword-3': 2.3 };
const CROWD: Record<Weapon, readonly (readonly [number, number])[]> = { sword: [[0, 0], [-1.7, 0.9]], staff: [[0.6, 0.4], [-3.4, 1.4], [3.8, -2], [-1.6, -4]], bow: [[0, 0], [0.4, -9]] };
const DUMMIES = 4;
const AWAY = 400;
const STURDY = 1e5;

const VIEWS: Record<string, Record<Weapon, View>> = {
  omuz: { sword: [[1.7, 2.7, 5.6], [-0.1, 0.9, -3.4], 58], staff: [[1.5, 2.3, 5], [-0.2, 2.6, -13], 60], bow: [[1.3, 2.1, 4], [-0.3, 1.5, -15], 56] },
  genis: { sword: [[9, 4.2, 3.5], [0, 0.9, -2.6], 48], staff: [[17, 7.5, 4], [0, 2.6, -13], 52], bow: [[15, 4.6, -3], [0, 1.6, -11], 56] },
  yakin: { sword: [[-3.6, 1.9, 2.2], [0.2, 0.9, -2.4], 58], staff: [[6.5, 3, -5], [0, 1, -13], 55], bow: [[4.6, 2.2, -11.2], [0, 1.1, -16], 50] },
  gok: { sword: [[2, 1.2, 8], [0, 7, -4], 70], staff: [[3, 1.6, 12], [0, 17, -20], 72], bow: [[3, 1.4, 10], [0, 18, -30], 72] },
};

/** Şerit: 5×4; Göğün Hükmü kendi sahnesinde. Büyü, kamera, en güzel an. */
const COLUMNS = 5;
const BEST: readonly (readonly [string, keyof typeof VIEWS, number])[] = [
  ['sword-fire', 'omuz', 0.28], ['sword-frost', 'genis', 0.4], ['sword-wind', 'genis', 0.38], ['sword-storm', 'omuz', 0.17], ['sword-seal', 'genis', 2.8],
  ['staff-fire', 'omuz', 1.75], ['staff-frost', 'genis', 1.9], ['staff-wind', 'omuz', 1.8], ['staff-seal', 'genis', 4.98], ['bow-seal', 'gok', 4.4],
  ['bow-fire', 'yakin', 1.38], ['bow-frost', 'yakin', 1], ['bow-wind', 'omuz', 0.44], ['bow-storm', 'genis', 0.56], ['fire-wind', 'genis', 1.4],
  ['frost-storm', 'yakin', 0.45], ['fire-frost', 'omuz', 0.9], ['wind-storm', 'genis', 1.55], ['frost-wind', 'omuz', 1.6], ['fire-storm', 'yakin', 2.6],
];

const DEFS: readonly SpellDef[] = [...ALL, ...ATTACK_ACTS];

/** Sahneyi verilen büyüye göre dizer; dönen işlev büyüyü başlatır. */
const arrange = (ctx: GameContext, meadow: Meadow, dummies: ReturnType<Meadow['dummy']>[], id: string, cam: string, seed: number): (() => SpellInstance) => {
  const def = DEFS.find((s) => s.id === id), weapon = def?.weapon ?? 'staff', gap = GAPS[id] ?? DISTANCE[weapon], target = new THREE.Vector3(0, ctx.terrain.heightAt(0, -gap), -gap);
  meadow.figure.hold(weapon); meadow.view((VIEWS[cam] ?? VIEWS.omuz!)[weapon]); dummies.forEach((d, i) => { const at = CROWD[weapon][i]; d.place(at ? at[0] : AWAY + i * 9, at ? at[1] - gap : AWAY); });
  const cast: SpellCast = { origin: meadow.origin, target, dir: target.clone().sub(meadow.origin).normalize(), seed, power: 1 };
  return () => (isReaction(id) ? castReaction(ctx, id, target, cast.dir, seed) : (def ?? ALL[0]!).cast(ctx, cast));
};

const lab: Lab = {
  duration: 12,
  async start({ ctx, setView, query }) {
    const id = query.get('react') ?? query.get('spell') ?? 'sword-fire', seed = Number(query.get('seed') ?? 1), withFx = query.get('fx') !== '0', meadow = openMeadow(ctx, setView), { position } = meadow.figure.group; meadow.figure.group.rotation.y = 0;
    const dummies = Array.from({ length: DUMMIES }, () => meadow.dummy(AWAY, AWAY, STURDY)); ctx.combat.register({ id: 'kahraman', team: 'player', position, radius: 0.4, height: 1.7, hp: 1, maxHp: 1, alive: true, hit: () => undefined });
    if (withFx) { warmActs(ctx, [...ACTS, ...ATTACK_ACTS, ...REACTION_CASTS]); if (id === 'staff-storm') warmStorm(ctx); }
    let begin = arrange(ctx, meadow, dummies, id, query.get('cam') ?? 'omuz', seed), costAt = Number(query.get('olc') ?? Infinity), spell: SpellInstance | null = null, steps = 0;
    const visible = (): THREE.Object3D[] => (ctx.scene.getObjectByName('spells')?.children ?? []).filter((o) => o.visible && !(o instanceof THREE.Light)), twice = (): number => Math.min(...[0, 1].map(() => extraCost(ctx.renderer, () => meadow.render(), visible())));
    const step = (dt: number, time: number): void => meadow.update(dt, time, (d) => spell?.update(d));
    const restart = (): void => { spell?.dispose(); steps = 0; meadow.reset(); position.copy(meadow.origin); spell = withFx ? begin() : null; };
    if (query.get('view') === 'serit') {
      const sheet = document.createElement('canvas'), g = sheet.getContext('2d')!, w = Math.ceil(innerWidth / COLUMNS), h = Math.ceil(innerHeight / (BEST.length / COLUMNS)); sheet.width = innerWidth; sheet.height = innerHeight; sheet.style.cssText = 'position:fixed;inset:0'; let drawn = false;
      return { update: () => undefined, reset: () => undefined, render() {
        if (drawn) return; drawn = true; const costs: string[] = [];
        BEST.forEach(([name, cam, at], i) => { begin = arrange(ctx, meadow, dummies, name, cam, seed); restart(); while (steps * STEP < at) step(STEP, ++steps * STEP); ctx.camera.updateMatrixWorld(); meadow.render(); g.drawImage(ctx.renderer.domElement, (i % COLUMNS) * w, Math.floor(i / COLUMNS) * h, w, h); if (costAt < Infinity) costs.push(`${name} ${twice().toFixed(2)}`); });
        if (costs.length) console.warn(`ek yük, ms: ${costs.join(' | ')}`); document.body.append(sheet);
      } };
    }
    restart();
    return {
      update(_dt, time) {
        for (const goal = Math.round(time / STEP); steps < goal;) step(STEP, ++steps * STEP);
        if (time >= costAt) { costAt = Infinity; meadow.measure(time, visible(), step); }
      },
      reset: restart,
      render: () => meadow.render(),
    };
  },
};
export default lab;
