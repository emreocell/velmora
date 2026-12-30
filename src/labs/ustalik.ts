/**
 * Ustalık. `an=basamak`: sütunlar 1., 3., 5. basamak; satırlar `spell=a,b` ya da tek büyünün `at=0.6,1.2,2.4` anları. cam=omuz|genis|uzak|yakin, seed.
 * `an=tek`: `spell`, `rank` ile tek büyü akar. `an=atla&element=fire&kademe=3` basamak anı, `an=sayfa` Ustalık sayfası, `an=kilit` dolmayan kademe; üçü oyunun içinde.
 */
import * as THREE from 'three';
import type { Lab, SpellInstance, Weapon } from '../contracts';
import { warmActs } from '../combat/act';
import { SPELLS, type SpellId } from '../combat/balance';
import { ACTS, ALL } from '../combat/book';
import { mightOf } from '../combat/mastery';
import { HELD_SPELLS } from '../combat/spells/held';
import { ECHO_CASTS, atRank, castEcho } from '../combat/spells/mastery';
import { warmStorm } from '../combat/spells/staff-storm';
import { extraCost } from '../fx/cost';
import { openMeadow, type View } from './gogun-hukmu';
import { inGame } from './ustalik-oyun';

const STEP = 1 / 60, AWAY = 400, STURDY = 1e5;
const DISTANCE: Record<Weapon, number> = { sword: 3.4, staff: 13, bow: 14 };
const CROWD = [[0, 0], [-2.6, 1.2], [3, -1.6], [-1.2, -3.8]] as const;
const RANKS = [1, 3, 5] as const;
const AT = '0.8,1.6,2.8';
const VIEWS: Record<string, Record<Weapon, View>> = {
  omuz: { sword: [[1.9, 2.9, 6], [-0.1, 0.9, -3.4], 58], staff: [[1.7, 2.8, 4], [-0.2, 1.8, -13], 52], bow: [[1.7, 2.8, 3], [-0.2, 1.6, -14], 50] },
  genis: { sword: [[8, 4.2, 3.5], [0, 0.9, -3], 52], staff: [[15, 7, 0], [0, 1.6, -13], 52], bow: [[14, 5.6, -3], [0, 1.4, -14], 50] },
  uzak: { sword: [[10, 5, 5], [0, 1.6, -3], 54], staff: [[21, 9, 8], [0, 4.4, -13], 54], bow: [[21, 9, 6], [0, 4, -14], 54] },
  yakin: { sword: [[-4.2, 2.6, 2.4], [0.2, 0.8, -3.2], 56], staff: [[6, 3.6, -4], [0, 1, -13], 55], bow: [[5.6, 3, -7], [0, 1, -14], 52] },
};
const DEFS = [...ALL, ...HELD_SPELLS];

const lab: Lab = {
  duration: 9,
  async start(stage) {
    const { ctx, setView, query } = stage, an = query.get('an') ?? 'basamak';
    if (an !== 'basamak' && an !== 'tek') return inGame(stage, an);
    const ids = (query.get('spell') ?? 'staff-fire').split(','), seed = Number(query.get('seed') ?? 1), cam = query.get('cam') ?? 'genis';
    const meadow = openMeadow(ctx, setView), { position } = meadow.figure.group; meadow.figure.group.rotation.y = 0;
    const dummies = CROWD.map(() => meadow.dummy(AWAY, AWAY, STURDY)), live: SpellInstance[] = [];
    ctx.combat.register({ id: 'kahraman', team: 'player', position, radius: 0.4, height: 1.7, hp: 1, maxHp: 1, alive: true, hit: () => undefined });
    warmActs(ctx, [...ACTS, ...HELD_SPELLS, ...ECHO_CASTS]); warmStorm(ctx);
    let steps = 0, owed: { id: string; rank: number; dir: THREE.Vector3 } | null = null;
    ctx.events.on('spell:impact', ({ id, point }) => {
      if (owed?.id !== id) return; const { rank, dir } = owed; owed = null; const def = DEFS.find((s) => s.id === id)!;
      if (rank >= 3) live.push(castEcho(ctx, def.element!, rank, point, dir, SPELLS[id.replace(/-\d$/, '') as SpellId].radius, seed + 7, 1));
    });
    const step = (): void => { steps++; meadow.update(STEP, steps * STEP, (dt) => { for (let i = 0; i < live.length; i++) live[i]!.update(dt); }); };
    const clear = (): void => { for (const s of live.splice(0)) s.dispose(); owed = null; steps = 0; meadow.reset(); position.copy(meadow.origin); };
    const begin = (id: string, rank: number): void => {
      clear(); const def = atRank(DEFS.find((s) => s.id === id) ?? ALL[0]!, rank), weapon = def.weapon ?? 'staff', target = new THREE.Vector3(0, ctx.terrain.heightAt(0, -DISTANCE[weapon]), -DISTANCE[weapon]);
      meadow.figure.hold(weapon); meadow.view((VIEWS[cam] ?? VIEWS.genis!)[weapon]); dummies.forEach((d, i) => d.place(CROWD[i]![0], CROWD[i]![1] - DISTANCE[weapon]));
      const dir = target.clone().sub(meadow.origin).normalize(); owed = { id: def.id, rank, dir }; live.push(def.cast(ctx, { origin: meadow.origin, target, dir, seed, power: mightOf(rank) }));
    };
    if (an === 'tek') {
      const rank = Number(query.get('rank') ?? 5), go = (): void => begin(ids[0]!, rank); go();
      return { update(_dt, time) { for (const goal = Math.round(time / STEP); steps < goal;) step(); }, reset: go, render: () => meadow.render() } as Awaited<ReturnType<Lab['start']>>;
    }
    const times = (query.get('at') ?? AT).split(',').map(Number), rows = ids.length > 1 ? ids.map((id, i) => [id, times[i] ?? times[0]!] as const) : times.map((t) => [ids[0]!, t] as const);
    const sheet = document.createElement('canvas'), g = sheet.getContext('2d')!, w = Math.floor(innerWidth / RANKS.length), h = Math.floor(innerHeight / rows.length); sheet.width = innerWidth; sheet.height = innerHeight; sheet.style.cssText = 'position:fixed;inset:0;background:#000'; let drawn = false;
    return { update: () => undefined, reset: () => undefined, render() {
      if (drawn) return; drawn = true; const costs: string[] = [];
      rows.forEach(([id, at], y) => RANKS.forEach((rank, x) => {
        begin(id, rank); while (steps * STEP < at) step(); ctx.camera.updateMatrixWorld(); meadow.render();
        const { width, height } = ctx.renderer.domElement, k = Math.max(w / width, h / height), sw = w / k, sh = h / k; g.drawImage(ctx.renderer.domElement, (width - sw) / 2, (height - sh) / 2, sw, sh, x * w, y * h, w, h);
        if (query.has('olc')) costs.push(`${id} ${rank}@${at}: ${extraCost(ctx.renderer, () => meadow.render(), (ctx.scene.getObjectByName('spells')?.children ?? []).filter((o) => o.visible && !(o instanceof THREE.Light))).toFixed(2)}`);
      }));
      if (costs.length) console.warn(`ek yük, ms: ${costs.join(' | ')}`); document.body.append(sheet);
    } } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
