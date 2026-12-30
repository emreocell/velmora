export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const smooth = (lo: number, hi: number, v: number): number => { const t = clamp((v - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
export const toward = (v: number, target: number, most: number): number => (Math.abs(target - v) <= most ? target : v + Math.sign(target - v) * most);
/** Kare hızından bağımsız yaklaşma payı. */
export const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
/** Açıyı -π..π aralığına alır. */
export const wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export const lerpAngle = (a: number, b: number, k: number): number => a + wrap(b - a) * k;

/** Yay ve sönüm. `damping` 1 taşmadan oturur, altı salınır. Tam çözümle ilerler; kare hızı sonucu değiştirmez. */
export class Spring {
  velocity = 0;
  constructor(public value: number, private readonly hertz: number, private readonly damping: number) {}
  step(target: number, dt: number): number {
    const w = this.hertz * Math.PI * 2, z = this.damping, x = this.value - target, v = this.velocity;
    if (z >= 1) {
      const e = Math.exp(-w * dt), c = v + w * x;
      this.value = target + (x + c * dt) * e;
      this.velocity = (v - c * w * dt) * e;
    } else {
      const wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), s = Math.sin(wd * dt), c = Math.cos(wd * dt), b = (v + z * w * x) / wd;
      this.value = target + e * (x * c + b * s);
      this.velocity = e * (v * c - (x * w * w + z * w * v) / wd * s);
    }
    return this.value;
  }
  set(value: number): void { this.value = value; this.velocity = 0; }
}
