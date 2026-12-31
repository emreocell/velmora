import { acted } from '../olcum/input';
export const ACTIONS = [
  'forward', 'back', 'left', 'right', 'jump', 'dash', 'descend', 'attack', 'aim',
  'fire', 'frost', 'wind', 'storm', 'swap', 'seal', 'interact',
] as const;
export type Action = (typeof ACTIONS)[number];

/** Standart düzen oyun kolu düğme sırası. */
export const DEFAULT_PAD: Readonly<Record<number, Action>> = {
  0: 'jump', 1: 'dash', 2: 'attack', 3: 'interact', 4: 'swap', 5: 'seal', 6: 'aim', 7: 'attack', 10: 'dash', 11: 'descend',
  12: 'fire', 13: 'frost', 14: 'wind', 15: 'storm',
};

export type Device = 'keys' | 'touch' | 'pad' | 'script';
const BIT: Record<Device, number> = { keys: 1, touch: 2, pad: 4, script: 8 };

/** Bütün aygıtların yazdığı, oyunun okuduğu tek girdi durumu. Aygıtlar birbirinin tuşunu bırakamaz. */
export class ActionState {
  /** Bu karede istenen bakış, radyan; sağ ve aşağı artı. */ readonly look = { x: 0, y: 0 };
  /** Bu karedeki tekerlek çentiği; uzaklaşma artı. */ zoom = 0;
  /** x sağ, y ileri; uzunluğu en çok 1. */ readonly move = { x: 0, y: 0 };
  /** En son kullanılan aygıt; ipucu simgeleri için. */ lastDevice: Device = 'keys';
  private readonly held = new Map<Action, number>(ACTIONS.map((a) => [a, 0]));
  private readonly began = new Set<Action>();
  private readonly ended = new Set<Action>();
  private readonly sticks: Record<Device, { x: number; y: number }> = { keys: { x: 0, y: 0 }, touch: { x: 0, y: 0 }, pad: { x: 0, y: 0 }, script: { x: 0, y: 0 } };

  down(a: Action): boolean { return this.held.get(a)! !== 0; }
  /** Bu karede basıldı; aynı karede bırakılsa bile kaybolmaz. */
  pressed(a: Action): boolean { return this.began.has(a); }
  released(a: Action): boolean { return this.ended.has(a); }

  set(device: Device, a: Action, on: boolean): void {
    const before = this.held.get(a)!;
    const after = on ? before | BIT[device] : before & ~BIT[device];
    if (after === before) return;
    this.held.set(a, after);
    if (on) { this.lastDevice = device; acted(this,device); }
    if (!before) this.began.add(a); else if (!after) this.ended.add(a);
    this.resolveMove();
  }
  stick(device: Device, x: number, y: number): void {
    const s = this.sticks[device];
    if (s.x === x && s.y === y) return;
    s.x = x; s.y = y;
    if (x || y) acted(this,device);
    this.lastDevice = device;
    this.resolveMove();
  }
  wheel(steps: number): void { this.zoom += steps; }
  turn(x: number, y: number): void { this.look.x += x; this.look.y += y; }

  releaseAll(device: Device): void {
    for (const a of ACTIONS) this.set(device, a, false);
    this.stick(device, 0, 0);
  }
  /** Kare sonunda: anlık bilgiler silinir, basılı tuşlar kalır. */
  endFrame(): void { this.began.clear(); this.ended.clear(); this.look.x = this.look.y = this.zoom = 0; }

  private resolveMove(): void {
    let x = Number(this.down('right')) - Number(this.down('left'));
    let y = Number(this.down('forward')) - Number(this.down('back'));
    for (const d in this.sticks) { const s = this.sticks[d as Device]; x += s.x; y += s.y; }
    const n = Math.max(1, Math.hypot(x, y));
    this.move.x = x / n;
    this.move.y = y / n;
  }
}
