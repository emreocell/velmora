import * as THREE from 'three';

const SUBSTEP = 1 / 120;
const MAX_SUBSTEPS = 8;
const ITERATIONS = 5;
const GRAVITY = 9;
/** Havanın kumaşı sürükleme hızı, 1/s. Yerçekimine oranı pelerinin kalkış açısını belirler. */
const DRAG = 0.95;
const BEND = 0.42;
/** Işınlanma ve sert çarpmada kumaş patlamasın, m/s. */
const MAX_JOLT = 5;
/** Ani yavaşlamada pelerin yüze kapanmasın diye ivmenin yalnız bir payı işler. */
const INERTIA = 0.45;

export interface Ball { center: THREE.Vector3; radius: number }

/**
 * Yay ağıyla sallanan kumaş. Nokta konumları kahramanın köküne göre ama dünya yönündedir: ağın kendisi dönmez, kahraman
 * döndükçe kumaş geride kalır. Üst sıra `pins` ile bedene bağlıdır.
 */
export class Cloth {
  readonly geometry = new THREE.BufferGeometry();
  readonly pins: THREE.Vector3[];
  /** Bedeni temsil eden küreler; kök uzayında. */ balls: Ball[] = [];
  /** Kumaşın üstüne çıkamadığı düzlem, kök uzayında: dalışta ve taklada baş örtülmez. */ readonly lid = { center: new THREE.Vector3(), normal: new THREE.Vector3() };
  private readonly now: Float32Array;
  private readonly old: Float32Array;
  private readonly heldPins: Float32Array;
  private readonly links: { a: number; b: number; rest: number; pull: number }[] = [];
  private rest = 0;

  /** `cut(u, v)` kesimi verir: u 0..1 bir uçtan ötekine, v 0 yaka 1 etek. */
  constructor(readonly cols: number, readonly rows: number, private readonly cut: (u: number, v: number, out: THREE.Vector3) => void) {
    const n = cols * rows;
    this.now = new Float32Array(n * 3);
    this.old = new Float32Array(n * 3);
    this.pins = Array.from({ length: cols }, () => new THREE.Vector3());
    this.heldPins = new Float32Array(cols * 3);
    const uv = new Float32Array(n * 2), index: number[] = [];
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    const at = (i: number, j: number): number => j * cols + i;
    const link = (i: number, j: number, k: number, l: number, pull: number): void => {
      if (k < 0 || k >= cols || l >= rows) return;
      cut(i / (cols - 1), j / (rows - 1), p);
      cut(k / (cols - 1), l / (rows - 1), q);
      this.links.push({ a: at(i, j), b: at(k, l), rest: p.distanceTo(q), pull });
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      uv.set([i / (cols - 1), j / (rows - 1)], at(i, j) * 2);
      link(i, j, i + 1, j, 1); link(i, j, i, j + 1, 1);
      link(i, j, i + 1, j + 1, 0.6); link(i, j, i - 1, j + 1, 0.6);
      link(i, j, i + 2, j, BEND); link(i, j, i, j + 2, BEND);
      if (i < cols - 1 && j < rows - 1) index.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geometry.setIndex(index);
  }

  /** Kesim biçimine döndürür. `matrix` göğüsten köke. */
  settle(matrix: THREE.Matrix4): void {
    const p = new THREE.Vector3();
    for (let j = 0; j < this.rows; j++) for (let i = 0; i < this.cols; i++) {
      this.cut(i / (this.cols - 1), j / (this.rows - 1), p);
      p.applyMatrix4(matrix).toArray(this.now, (j * this.cols + i) * 3);
      if (j === 0) p.toArray(this.heldPins, i * 3);
    }
    this.old.set(this.now);
    this.rest = 0;
    this.publish();
  }

  /** `jolt`: kökün bu karedeki hız değişimi. `wind`: kumaşın gördüğü hava hızı. */
  update(dt: number, jolt: THREE.Vector3, wind: THREE.Vector3, flutter: number, time: number): void {
    this.rest = Math.min(this.rest + dt, SUBSTEP * MAX_SUBSTEPS);
    const steps = Math.floor(this.rest / SUBSTEP + 1e-6);
    if (!steps) return;
    this.rest -= steps * SUBSTEP;
    const inertia = (INERTIA * Math.min(1, MAX_JOLT / Math.max(1e-6, jolt.length())) / steps) * SUBSTEP;
    for (let s = 1; s <= steps; s++) this.step(s / steps, jolt, inertia, wind, flutter, time + s * SUBSTEP);
    for (let i = 0; i < this.cols; i++) this.pins[i]!.toArray(this.heldPins, i * 3);
    this.publish();
  }

  private step(k: number, jolt: THREE.Vector3, inertia: number, wind: THREE.Vector3, flutter: number, time: number): void {
    const { now, old, cols } = this, h2 = SUBSTEP * SUBSTEP, keep = Math.exp(-DRAG * SUBSTEP), push = DRAG * h2;
    for (let i = cols; i < cols * this.rows; i++) {
      const o = i * 3, x = now[o]!, y = now[o + 1]!, z = now[o + 2]!;
      const col = i % cols, row = (i - col) / cols, wave = flutter * (0.4 + row / this.rows);
      const gust = Math.sin(time * 17 - row * 1.3 + col * 0.5) + 0.6 * Math.sin(time * 29 + col * 1.1 - row * 0.7);
      now[o] = x + (x - old[o]!) * keep + (wind.x + gust * wave) * push - jolt.x * inertia;
      now[o + 1] = y + (y - old[o + 1]!) * keep + (wind.y + gust * wave * 1.5) * push - GRAVITY * h2 - jolt.y * inertia;
      now[o + 2] = z + (z - old[o + 2]!) * keep + (wind.z + gust * wave * 0.6) * push - jolt.z * inertia;
      old[o] = x; old[o + 1] = y; old[o + 2] = z;
    }
    for (let i = 0; i < cols; i++) for (let c = 0; c < 3; c++) {
      const from = this.heldPins[i * 3 + c]!;
      now[i * 3 + c] = old[i * 3 + c] = from + (this.pins[i]!.getComponent(c) - from) * k;
    }
    for (let n = 0; n < ITERATIONS; n++) { this.tighten(); this.keepOut(); }
  }

  private tighten(): void {
    const { now, cols } = this;
    for (const l of this.links) {
      const a = l.a * 3, b = l.b * 3;
      const dx = now[b]! - now[a]!, dy = now[b + 1]! - now[a + 1]!, dz = now[b + 2]! - now[a + 2]!;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const wa = l.a < cols ? 0 : 1, wb = l.b < cols ? 0 : 1;
      if (!(wa + wb)) continue;
      const k = (l.pull * (d - l.rest)) / d / (wa + wb);
      now[a] = now[a]! + dx * k * wa; now[a + 1] = now[a + 1]! + dy * k * wa; now[a + 2] = now[a + 2]! + dz * k * wa;
      now[b] = now[b]! - dx * k * wb; now[b + 1] = now[b + 1]! - dy * k * wb; now[b + 2] = now[b + 2]! - dz * k * wb;
    }
  }

  private keepOut(): void {
    const { now, lid: { center: c, normal: n } } = this;
    for (let o = this.cols * 3; o < now.length; o += 3) {
      const over = (now[o]! - c.x) * n.x + (now[o + 1]! - c.y) * n.y + (now[o + 2]! - c.z) * n.z;
      if (over <= 0) continue;
      now[o] = now[o]! - n.x * over; now[o + 1] = now[o + 1]! - n.y * over; now[o + 2] = now[o + 2]! - n.z * over;
    }
    for (const { center, radius } of this.balls) for (let o = this.cols * 3; o < now.length; o += 3) {
      const dx = now[o]! - center.x, dy = now[o + 1]! - center.y, dz = now[o + 2]! - center.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= radius * radius) continue;
      const k = radius / (Math.sqrt(d2) || 1e-6);
      now[o] = center.x + dx * k; now[o + 1] = center.y + dy * k; now[o + 2] = center.z + dz * k;
    }
  }

  private publish(): void {
    const p = this.geometry.attributes.position as THREE.BufferAttribute;
    (p.array as Float32Array).set(this.now);
    p.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}
