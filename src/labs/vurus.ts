/**
 * Silah vuruşları, gerçek savaş sistemi ve betikli tuşlarla. Sorgu: silah=sword|staff|bow, hareket=zincir|yuk1|yuk2|dalis|bos,
 * cam=omuz|genis|yakin, metre=<dalış yüksekliği>, element=<hedefte bekleyen>, kademe=1..4, seed, olc=<sn> (o andaki ek yük).
 */
import * as THREE from 'three';
import { CombatSystem } from '../combat';
import type { Combatant, Element, Lab, Weapon } from '../contracts';
import { openMeadow, type View } from './gogun-hukmu';

const STEP = 1 / 60;
const STURDY = 1e5;
const LEAD = 0.1;
/** Tuşun basıldığı ve bırakıldığı anlar, sn */
type Press = readonly [number, number];
const tap = (t: number): Press => [t, t + 0.05];
const CHAIN: Record<Weapon, readonly Press[]> = { sword: [tap(LEAD), tap(0.44), tap(0.78)], staff: [tap(LEAD), tap(0.6)], bow: [[LEAD, 0.6]] };
const SCRIPT: Record<string, (w: Weapon) => readonly Press[]> = { zincir: (w) => CHAIN[w], bos: (w) => CHAIN[w], yuk1: () => [[LEAD, 0.95]], yuk2: () => [[LEAD, 1.6]], dalis: () => [tap(LEAD)] };

const CROWD: Record<Weapon, readonly (readonly [number, number])[]> = { sword: [[0.1, -2.3], [-1.9, -2.6], [2.2, -3.4], [0.3, -7.5]], staff: [[0, -13], [-3, -14.5], [3.4, -11.6], [0.8, -17]], bow: [[0, -12], [0.3, -17], [-0.2, -24], [3, -14]] };
const LANDING: readonly (readonly [number, number])[] = [[0.2, -4.6], [-2.4, -5.4], [2.6, -3.6], [0.8, -8.4]];

const VIEWS: Record<string, Record<Weapon | 'dalis', View>> = {
  omuz: { sword: [[1.7, 2.7, 5.4], [-0.1, 0.9, -3.4], 58], staff: [[1.5, 2.3, 4.6], [-0.2, 2, -13], 58], bow: [[1.3, 2.2, 4], [-0.2, 1.4, -14], 56], dalis: [[2.2, 3, 7.5], [-0.2, 0.6, -4], 60] },
  genis: { sword: [[9.5, 4.4, 2.5], [0, 0.9, -4], 50], staff: [[15, 6, 0], [0, 1.6, -9.5], 54], bow: [[15, 4.6, -1], [0, 1.4, -11], 58], dalis: [[17, 6, 5], [0, 5.6, -3], 56] },
  yakin: { sword: [[-3.4, 2, 2.6], [0.3, 0.9, -2.2], 58], staff: [[7, 3.2, -6], [0, 1, -13], 56], bow: [[4.4, 2.2, -7.6], [0, 1.1, -13], 54], dalis: [[-5, 2.6, 1.6], [0, 0.8, -4.4], 58] },
};
const FALL = { poise: 0.2, speed: 34 } as const;
const FOLLOW = 0.85;

const lab: Lab = {
  duration: 6,
  async start({ ctx, setView, query }) {
    const weapon = (query.get('silah') ?? 'sword') as Weapon, move = query.get('hareket') ?? 'zincir', dives = move === 'dalis', cam = query.get('cam') ?? 'omuz', views = VIEWS[cam] ?? VIEWS.omuz!, high = Number(query.get('metre') ?? 14), charm = query.get('element') as Element | null;
    const meadow = openMeadow(ctx, setView), { figure, origin } = meadow, { position } = figure.group, base = views[dives ? 'dalis' : weapon], keys = (SCRIPT[move] ?? SCRIPT.zincir!)(weapon); let time = 0, costAt = Number(query.get('olc') ?? Infinity);
    figure.group.rotation.y = 0; figure.hold(weapon);
    const spots = move === 'bos' ? [] : dives ? LANDING : CROWD[weapon], dummies = spots.map(([x, z]) => meadow.dummy(x, z, STURDY));
    ctx.combat.register({ id: 'kahraman', team: 'player', position, radius: 0.4, height: 1.7, hp: 1, maxHp: 1, alive: true, hit: () => undefined });

    /** Oyuncunun yerine geçen beden: kısa asılı kalır, sonra hedefin önüne düşer. */
    const body = {
      falling: false, fallen: 0, age: -1, target: new THREE.Vector3(), from: new THREE.Vector3(),
      start(target: THREE.Vector3 | null) { this.age = this.fallen = 0; this.from.copy(position); this.target.copy(target ?? position); this.target.z += target ? 1.3 : 0; this.target.y = ctx.terrain.heightAt(this.target.x, this.target.z); return true; },
      step(dt: number) {
        if (this.age < 0) return; this.age += dt; const t = this.age - FALL.poise, tall = this.from.y - this.target.y, k = Math.min(1, (t * FALL.speed) / tall); this.falling = t > 0 && k < 1; if (t <= 0) return;
        position.lerpVectors(this.from, this.target, k); this.fallen = tall * k; if (k >= 1) this.age = -1;
      },
      reset() { this.age = -1; this.falling = false; this.fallen = 0; },
    };
    /** Nişan her zaman kahramanın omzundan alınır; `cam` yalnız seyredenindir. */
    const shoulder = new THREE.PerspectiveCamera(), stage = Object.create(ctx, { camera: { value: shoulder } }) as typeof ctx;
    const held = (t: number): boolean => keys.some(([a, b]) => t >= a && t < b);
    const combat = new CombatSystem({ focus: position, plunge: body, rank: () => Number(query.get('kademe') ?? 1), input: { down: (k) => k === 'attack' && held(time), pressed: (k) => k === 'attack' && held(time) && !held(time - STEP) } });
    combat.init(stage); combat.weapon = weapon;

    const frame = (): void => {
      shoulder.position.set(position.x + 0.5, position.y + 1.9, position.z + 3); shoulder.lookAt(position.x, position.y + (dives ? -4 : 1.1), position.z - 12); shoulder.updateMatrixWorld();
      if (!dives || cam !== 'omuz') return; const rise = (position.y - origin.y) * FOLLOW, [eye, look, fov] = base; meadow.view([[eye[0], eye[1] + rise, eye[2]], [look[0], look[1] + rise, look[2]], fov]);
    };
    const step = (dt: number): void => {
      time += dt; body.step(dt); frame(); meadow.update(dt, time, (d) => combat.early(d));
      (ctx.camera as THREE.PerspectiveCamera).view = shoulder.view; (ctx.camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    };
    const reset = (): void => {
      combat.clear(); combat.refresh(); combat.weapon = weapon; body.reset(); time = 0; meadow.reset(); position.copy(origin); if (dives) position.y += high; meadow.view(base); frame();
      if (charm) for (const u of dummies as Combatant[]) u.hit({ amount: 1, element: charm, weapon, stagger: 0, source: 'player', point: u.position.clone(), dir: new THREE.Vector3(0, 0, -1) });
    };
    reset();
    const painted = (): THREE.Object3D[] => (ctx.scene.getObjectByName('spells')?.children ?? []).filter((o) => o.visible && !(o instanceof THREE.Light));
    return {
      update(_dt, now) {
        for (const goal = Math.round(now / STEP); Math.round(time / STEP) < goal;) step(STEP);
        if (now >= costAt) { costAt = Infinity; meadow.measure(now, painted(), (dt) => step(dt)); }
      },
      reset,
      render: () => meadow.render(),
    };
  },
};
export default lab;
