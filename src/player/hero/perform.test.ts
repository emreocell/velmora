import { Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { airs } from '../../fx/flight/airs';
import { AnimMachine, type AnimFacts } from '../anim';
import type { BodyView } from '../figure';
import type { Arms } from './arms';
import type { Hero } from './index';
import { Performer } from './perform';
import { Posture, type PostureFacts } from './posture';

const DT = 1 / 60, LENGTH: Record<string, number> = { stop: 0.52, stop_r: 0.52, turn_l: 0.44, turn_r: 0.44, roll: 0.6, tumble: 0.62, rise: 1.3 };

/** Gerçek duruş ve durum makinesi, sahte kahraman: hangi klibin ne zaman başladığını yazar. */
class Stage {
  readonly played: string[] = []; now = '';
  readonly view = { anim: new AnimMachine(), velocity: new Vector3(), position: new Vector3(), yaw: 0, speed: 0, tumble: 0, spin: 0, swim: 0 } as unknown as BodyView;
  readonly posture = new Posture(); readonly performer: Performer;
  constructor() {
    const play = (clip: string, o: { layer?: string } = {}): void => { if (o.layer === 'upper' || clip === this.now) return; this.now = clip; this.played.push(clip); };
    const hero = { object: {}, weapon: null, phase: 0.5, play, drive: vi.fn(), pace: vi.fn(), duration: (c: string) => LENGTH[c] ?? 0.7, footing: { stride: 1, along: { x: 0, z: -1 } }, face: { pain: vi.fn() } } as unknown as Hero;
    const arms = { busy: false, sheathed: false, strike: (a: string) => a, update: vi.fn(), reset: vi.fn() } as unknown as Arms;
    this.performer = new Performer(hero, this.posture, arms); this.performer.reset(this.view); this.played.length = 0;
  }
  /** `vz` dünyada -z ileri; `yaw` gövdenin baktığı yer. */
  run(seconds: number, vz: number, facts: Partial<AnimFacts> = {}, yaw = this.view.yaw): void {
    const v = this.view as { yaw: number; speed: number; velocity: Vector3; anim: AnimMachine }, turn = (yaw - v.yaw) / 6;
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      if (i < 6) v.yaw += turn;
      v.velocity.z = vz; v.speed = Math.abs(vz); v.anim.update(DT, { mode: 'ground', flatSpeed: v.speed, vy: 0, dashing: false, rolling: false, ...facts });
      const f: PostureFacts = { side: -vz * Math.sin(v.yaw), back: vz * Math.cos(v.yaw), turn: i < 6 ? turn / DT : 0, ground: true, air: false, grade: 0, look: null, heed: 0, still: 0, time: 0, glide: null };
      this.posture.update(DT, f); this.performer.update(DT, this.view, false);
    }
  }
}

describe('ara hareketler', () => {
  let s: Stage;
  beforeEach(() => { s = new Stage(); });

  it('koşup duran kayarak fren yapar, sonra bekler', () => { s.run(1, -6.8); s.run(0.05, -4.5); s.run(0.05, -2.5); s.run(1, 0); expect(s.played).toEqual(['gait', 'stop', 'idle']); });
  it('yürüyüşten duruşta fren yoktur', () => { s.run(1, -1.3); s.run(1, 0); expect(s.played).toEqual(['gait', 'idle']); });
  it('koşarken geri dönen ayağını kazıp döner', () => { s.run(1, -6.8); s.run(1, 6.8, {}, Math.PI); expect(s.played).toEqual(['gait', 'turn_l', 'gait']); });
  it('yerde atılma takladır, havada değildir', () => {
    s.run(1, -6.8); s.run(0.2, -15, { dashing: true }); s.run(1, -6.8); expect(s.played).toEqual(['gait', 'roll', 'gait']);
    s.run(0.2, -6.8, { mode: 'air', vy: 5 }); s.run(0.2, -15, { mode: 'air', dashing: true }); expect(s.played.slice(3)).toEqual(['jump', 'dash']);
  });
  it('sert iniş yuvarlanır', () => {
    s.run(0.5, 0, { mode: 'air', vy: -15 });
    for (let i = 1; i <= 36; i++) { (s.view as { tumble: number }).tumble = i / 37; s.run(DT, 0, { rolling: true }); }
    (s.view as { tumble: number }).tumble = 0; s.run(0.5, 0); expect(s.played).toEqual(['fall', 'tumble', 'land', 'idle'].filter((c) => s.played.includes(c))); expect(s.played).toContain('tumble'); expect(s.now).toBe('idle');
  });
  it('olduğu yerde canlanan da kalkar', () => { s.run(1.5, 0, { down: true }); s.run(1.5, 0); expect(s.played).toEqual(['collapse', 'rise', 'idle']); });
  it('yıkılan serilir, taşınınca ayağa kalkar', () => { s.run(1.5, 0, { down: true }); expect(s.now).toBe('collapse'); (s.view as { anim: AnimMachine }).anim.reset(); s.performer.reset(s.view); expect(s.now).toBe('rise'); s.run(1.5, 0); expect(s.now).toBe('idle'); });
  it('derin suda yüzer', () => { (s.view as { swim: number }).swim = 1; s.run(0.5, -3); expect(s.now).toBe('water'); });
  it('dalış yalnız dalanın bedenindedir, konunca baş aşağı kalmaz', () => {
    const striking = (x: Stage): boolean => x.posture.flight!.striking, other = new Stage(), air = { mode: 'air', vy: -30 } as const;
    s.view.anim.perform('plunge_start'); s.run(0.26, 0, { mode: 'air', vy: 4 }); s.view.anim.perform('plunge_fall');
    airs.plunge = 'fall'; s.run(2, 0, air); other.run(1, 0); airs.plunge = null; expect(striking(s)).toBe(true); expect(striking(other)).toBe(false);
    s.run(1.5, 0); expect(s.view.anim.move).toBeNull(); expect(striking(s)).toBe(false);
  });
  it('dalarken yıkılan serilir', () => { s.view.anim.perform('plunge_fall'); s.run(1, 0, { mode: 'air', vy: -30 }); s.run(1.5, 0, { mode: 'air', down: true }); expect(s.now).toBe('collapse'); expect(s.posture.flight!.striking).toBe(false); });
});
