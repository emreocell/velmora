/** Kumaş: pelerin, omuzluk, etek. Seyrek bir düğüm ağı kahramanın kendi uzayında hesaplanır; sık görünen yüzü ekran kartı bu düğümlerden kurar. */
import { DataTexture, FloatType, Matrix4, Mesh, NearestFilter, RGBAFormat, Vector3, type BufferGeometry, type IUniform, type Object3D, type Skeleton } from 'three';
import { clamp, lerp, smooth } from '../maths';

export type SheetKind = 'pelerin' | 'omuz' | 'etek' | 'icetek' | 'kuyruk';
interface Weave {
  /** Dikiliş biçimine dönüş, 1/sn²: üstte ve etekte; azalışın üssü. */ top: number; hem: number; fall: number;
  /** Havaya tutunma, 1/sn: kumaşın yüzüne dik ve boyuna. */ across: number; along: number; damping: number; weight: number;
  /** Etek dikiliş yerinden en çok bu kadar uzaklaşır, m. */ stray: number; /** Rüzgârda boyuna akan dalga, m/s². */ wave: number; /** Yerin üstünde kalan pay, m. */ clear: number;
}
const WEAVE: Record<SheetKind, Weave> = {
  pelerin: { top: 1400, hem: 9, fall: 2.1, across: 2.0, along: 0.35, damping: 1.7, weight: 9.8, stray: 0.72, wave: 1.5, clear: 0.03 },
  omuz: { top: 2600, hem: 260, fall: 1.4, across: 0.9, along: 0.2, damping: 7, weight: 4, stray: 0.055, wave: 0.5, clear: 0.03 },
  etek: { top: 1500, hem: 42, fall: 1.7, across: 1.3, along: 0.3, damping: 3.2, weight: 6.5, stray: 0.3, wave: 0.7, clear: 0.03 },
  icetek: { top: 1500, hem: 90, fall: 1.5, across: 1.1, along: 0.3, damping: 4, weight: 6.5, stray: 0.16, wave: 0.4, clear: 0.03 },
  kuyruk: { top: 700, hem: 12, fall: 1.6, across: 1.9, along: 0.5, damping: 2.2, weight: 7, stray: Infinity, wave: 1.6, clear: 0.03 },
};
/** Dıştan bakınca kumaş bu kadar öne çizilir, m: altındaki kolun ve yeleğin küçük taşmaları görünmez. */
const PULL: Record<SheetKind, number> = { pelerin: 0.024, omuz: 0.034, etek: 0.012, icetek: 0.002, kuyruk: 0.01 };
/** Kumaşın giremediği kapsüller: [kemik, kemik, yarıçap başta, sonda, hangi kumaşlar]. Dinlenirken daha yakın duran düğüm kendi payını korur. */
const ALL = 'pelerin omuz etek kuyruk', LOW = 'pelerin etek kuyruk';
const BODY: readonly (readonly [string, string, number, number, string])[] = [
  ['spine', 'chest', 0.112, 0.118, ALL], ['hips', 'spine', 0.118, 0.112, LOW], ['chest', 'neck', 0.115, 0.075, 'pelerin omuz'],
  ['arm_r', 'fore_r', 0.066, 0.064, 'pelerin omuz'], ['arm_l', 'fore_l', 0.066, 0.064, 'pelerin omuz'], ['fore_r', 'wrist_r', 0.060, 0.044, 'pelerin etek'], ['fore_l', 'wrist_l', 0.060, 0.044, 'pelerin etek'],
  ['leg_r', 'shin_r', 0.094, 0.072, LOW], ['leg_l', 'shin_l', 0.094, 0.072, LOW], ['shin_r', 'foot_r', 0.076, 0.066, LOW], ['shin_l', 'foot_l', 0.076, 0.066, LOW],
];
/** Pelerin eteğin ve çantanın dışında, iç etek ceketin içinde kalır, m. */
const LAYER: Partial<Record<SheetKind, number>> = { pelerin: 0.036, icetek: -0.012 };
/** Atın sırtı, kahramanın uzayında: eyerden kuyruğa uzanan kapsül. Serilen kumaş dikiliş yerinden `free` kat uzağa gidebilir. */
const CROUP = { from: new Vector3(0, 0.47, 0), to: new Vector3(0, 0.49, 1), radius: 0.385, free: 1.8, on: new Set<SheetKind>(['pelerin', 'etek']) };
/** Fizik adımı, sn. `QUICK`ten kısa karelerde (yüksek tazeleme, ağır çekim) ince adım: kumaş seyrek kımıldamasın. */
const STEP = 1 / 60, FINE = 1 / 90, QUICK = 1 / 72, MOST_STEPS = 4, /** Kare süresi adımın altında oynayınca bir karede 0, sonrakinde 2 adım atılmasın. */ SLACK = 0.25, ROUNDS = 4, SETTLE = 70, MAX_ACCEL = 26, MAX_AIR = 17;
/** Bağların sıkışmaya direnci: komşu, çapraz, atlamalı. */
const GIVE = { near: 0.6, cross: 0.25, skip: 0.45 };
const WAVE = { length: 7.5, rate: 0.9, base: 3.2, full: 14 };

export interface Weather { /** Bağıl hava, ivme, yer çekimi yönü: kahramanın uzayında. */ air: Vector3; accel: Vector3; down: Vector3; time: number; /** Zeminin yüksekliği, kahramanın uzayında. */ floor: number; /** 0..1 at üstünde: pelerin ve etek atın sırtına serilir. */ saddled: number }

export class Sheet {
  readonly uniforms: { uNodes: IUniform<DataTexture>; uGrid: IUniform<Vector3>; uPull: IUniform<number> };
  readonly kind: SheetKind; readonly count: number;
  /** Düğümler, kahramanın uzayında. */ readonly pos: Float32Array;
  private readonly rows: number; private readonly cols: number; private readonly pinned: number; private readonly weave: Weave;
  private readonly rest: Float32Array; private readonly prev: Float32Array; private readonly goal: Float32Array; private readonly nrm: Float32Array; private readonly joints: Uint8Array; private readonly weights: Float32Array;
  private readonly pull: Float32Array; private readonly links: { a: Uint16Array; b: Uint16Array; len: Float32Array; give: Float32Array };
  private readonly bodies: { a: Object3D; b: Object3D; from: Vector3; to: Vector3; r0: number; r1: number; own: Float32Array }[];
  private readonly used: number[]; private readonly mats: Matrix4[]; private readonly texels: Float32Array; private fresh = true; private carry = 0; private h = STEP;

  constructor(readonly mesh: Mesh, readonly root: Object3D, private readonly skeleton: Skeleton) {
    const size = mesh.userData as { tur: SheetKind; rows: number; cols: number; sabit: number; yon: number }, net = (mesh.children[0] as Mesh).geometry as BufferGeometry;
    mesh.children[0]!.removeFromParent(); this.kind = size.tur; this.weave = WEAVE[size.tur]; this.rows = size.rows; this.cols = size.cols; this.pinned = size.sabit * size.cols;
    const n = this.count = this.rows * this.cols, three = (): Float32Array => new Float32Array(n * 3), p = net.getAttribute('position'), j = net.getAttribute('skinIndex'), w = net.getAttribute('skinWeight');
    this.rest = three(); this.pos = three(); this.prev = three(); this.goal = three(); this.nrm = three(); this.joints = new Uint8Array(n * 4); this.weights = new Float32Array(n * 4); this.pull = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.rest.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); this.joints.set([j.getX(i), j.getY(i), j.getZ(i), j.getW(i)], i * 4); this.weights.set([w.getX(i), w.getY(i), w.getZ(i), w.getW(i)], i * 4);
      this.pull[i] = lerp(this.weave.hem, this.weave.top, Math.pow(1 - Math.floor(i / this.cols) / (this.rows - 1), this.weave.fall * 2));
    }
    this.used = [...new Set(this.joints)]; this.mats = skeleton.bones.map(() => new Matrix4()); this.links = this.knit();
    const more = LAYER[size.tur] ?? 0, as = size.tur === 'icetek' ? 'etek' : size.tur;
    this.bodies = BODY.filter((b) => b[4].includes(as)).map(([a, b, r0, r1]) => ({ a: skeleton.getBoneByName(a)!, b: skeleton.getBoneByName(b)!, from: new Vector3(), to: new Vector3(), r0: r0 + more, r1: r1 + more, own: new Float32Array(n) }));
    this.texels = new Float32Array(n * 4); const map = new DataTexture(this.texels, this.cols, this.rows, RGBAFormat, FloatType); map.magFilter = map.minFilter = NearestFilter;
    this.uniforms = { uNodes: { value: map }, uGrid: { value: new Vector3(this.cols, this.rows, size.yon) }, uPull: { value: PULL[size.tur] } }; mesh.frustumCulled = false;
  }
  /** Bağlanma duruşunda, bir kez: her düğümün kapsüllerden kendi uzaklığı. */
  measure(): void {
    this.skin(); this.place();
    for (const c of this.bodies) for (let i = 0; i < this.count; i++) { const t = along(this.goal, i, c.from, c.to), r = lerp(c.r0, c.r1, t); c.own[i] = Math.min(1, (off.length() / r) * 0.985); }
  }
  /** Dikili hâlde en alçak düğümün yüksekliği, m. */ get hem(): number { let low = Infinity; for (let i = 1; i < this.rest.length; i += 3) low = Math.min(low, this.rest[i]!); return low; }
  reset(): void { this.fresh = true; this.carry = 0; }
  dispose(): void { this.uniforms.uNodes.value.dispose(); }

  private knit(): Sheet['links'] {
    const a: number[] = [], b: number[] = [], len: number[] = [], give: number[] = [], { rows, cols, rest } = this, at = (r: number, c: number): number => r * cols + c;
    const tie = (i: number, j: number, k: number): void => {
      if (j < this.pinned) return;
      a.push(i); b.push(j); give.push(k); len.push(Math.hypot(rest[i * 3]! - rest[j * 3]!, rest[i * 3 + 1]! - rest[j * 3 + 1]!, rest[i * 3 + 2]! - rest[j * 3 + 2]!)); };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (r + 1 < rows) tie(at(r, c), at(r + 1, c), GIVE.near); if (c + 1 < cols) tie(at(r, c), at(r, c + 1), GIVE.near);
      if (r + 1 < rows && c + 1 < cols) { tie(at(r, c), at(r + 1, c + 1), GIVE.cross); tie(at(r, c + 1), at(r + 1, c), GIVE.cross); }
      if (r + 2 < rows) tie(at(r, c), at(r + 2, c), GIVE.skip); if (c + 2 < cols) tie(at(r, c), at(r, c + 2), GIVE.skip);
    }
    return { a: new Uint16Array(a), b: new Uint16Array(b), len: new Float32Array(len), give: new Float32Array(give) };
  }

  /** Dünya matrisleri güncelken. */
  update(dt: number, w: Weather): void {
    this.pace(dt);
    this.carry = Math.min(this.carry + dt, this.h * MOST_STEPS); const steps = Math.floor(this.carry / this.h + SLACK); this.carry -= steps * this.h;
    if (!this.fresh && !steps) { this.follow(this.pinned); return; }
    this.skin(); this.place();
    if (this.fresh) { this.pos.set(this.goal); this.prev.set(this.goal); this.fresh = false; for (let s = 0; s < SETTLE; s++) this.step(w, 1); }
    for (let s = 0; s < steps; s++) this.step(w, (s + 1) / steps);
    this.flush();
  }
  /** Kare süresine göre adımı seçer; adım değişirse düğümlerin hızı korunur. */
  private pace(dt: number): void {
    const h = dt > 0 && dt < QUICK ? FINE : STEP, { pos, prev } = this;
    if (dt === 0 || h === this.h) return;
    for (let k = 0; k < pos.length; k++) prev[k] = pos[k]! - (pos[k]! - prev[k]!) * (h / this.h);
    this.h = h;
  }
  /** Savrulmadan iskelete uyar: uzaktaki bedenin küçük kumaşları. */
  sew(): void { this.follow(this.count); this.prev.set(this.goal); }
  /** Fizik adımı yoksa yalnız dikili kısım hareket eder. */
  private follow(count: number): void {
    this.skin(count);
    let moved = false;
    for (let k = 0; k < count * 3; k++) if (this.pos[k] !== this.goal[k]) { this.pos[k] = this.goal[k]!; moved = true; }
    if (moved) this.flush();
  }
  /** Düğümleri ekran kartına yollar. */
  flush(): void { const { texels, pos } = this; for (let i = 0, k = 0; k < pos.length; i += 4, k += 3) { texels[i] = pos[k]!; texels[i + 1] = pos[k + 1]!; texels[i + 2] = pos[k + 2]!; } this.uniforms.uNodes.value.needsUpdate = true; }
  /** Düğümlerin iskelete dikili yeri. */
  private skin(count = this.count): void {
    const { bones, boneInverses } = this.skeleton; inverse.copy(this.root.matrixWorld).invert();
    for (const b of this.used) this.mats[b]!.multiplyMatrices(inverse, bones[b]!.matrixWorld).multiply(boneInverses[b]!);
    const { rest, goal, joints, weights } = this;
    for (let i = 0; i < count; i++) {
      const k = i * 3, x = rest[k]!, y = rest[k + 1]!, z = rest[k + 2]!; let ox = 0, oy = 0, oz = 0;
      for (let q = i * 4; q < i * 4 + 4; q++) { const w = weights[q]!; if (w === 0) continue; const m = this.mats[joints[q]!]!.elements; ox += w * (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!); oy += w * (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!); oz += w * (m[2]! * x + m[6]! * y + m[10]! * z + m[14]!); }
      goal[k] = ox; goal[k + 1] = oy; goal[k + 2] = oz;
    }
  }
  private place(): void { for (const c of this.bodies) { c.from.setFromMatrixPosition(c.a.matrixWorld).applyMatrix4(inverse); c.to.setFromMatrixPosition(c.b.matrixWorld).applyMatrix4(inverse); } }

  private step(w: Weather, share: number): void {
    const { pos, prev, goal, nrm, weave, pull, pinned, count, cols } = this, h = this.h, hold = Math.exp(-weave.damping * h), dt2 = h * h;
    air.copy(w.air).clampLength(0, MAX_AIR); push.copy(w.accel).clampLength(0, MAX_ACCEL).negate().addScaledVector(w.down, weave.weight); this.normals();
    const speed = air.length(), wind = smooth(1.5, WAVE.full, speed), wave = weave.wave * (0.25 + 5 * wind), run = w.time * (WAVE.base + WAVE.rate * speed);
    for (let i = 0, k = 0; i < count; i++, k += 3) {
      if (i < pinned) { for (let a = k; a < k + 3; a++) { prev[a] = pos[a]!; pos[a] = lerp(pos[a]!, goal[a]!, share); } continue; }
      const row = Math.floor(i / cols) / (this.rows - 1), nx = nrm[k]!, ny = nrm[k + 1]!, nz = nrm[k + 2]!, stiff = pull[i]!, calm = 1 / (1 + stiff * dt2);
      const vx = (pos[k]! - prev[k]!) / h, vy = (pos[k + 1]! - prev[k + 1]!) / h, vz = (pos[k + 2]! - prev[k + 2]!) / h, rx = air.x - vx, ry = air.y - vy, rz = air.z - vz;
      const into = rx * nx + ry * ny + rz * nz, f = into * (weave.across - weave.along) + wave * row * Math.sin(row * WAVE.length - run + (i % cols) * 0.55) * (0.6 + 0.4 * Math.sin((i % cols) * 0.9 + run * 0.31));
      for (let a = 0; a < 3; a++) {
        const v = a === 0 ? vx : a === 1 ? vy : vz, r = a === 0 ? rx : a === 1 ? ry : rz, n = a === 0 ? nx : a === 1 ? ny : nz, g = push.getComponent(a), at = pos[k + a]!;
        const next = (at + v * h * hold + (g + r * weave.along + n * f + goal[k + a]! * stiff) * dt2) * calm; prev[k + a] = at; pos[k + a] = next;
      }
    }
    for (let r = 0; r < ROUNDS; r++) this.tighten();
    this.collide(w.floor, CROUP.on.has(this.kind) ? w.saddled : 0);
  }
  private tighten(): void {
    const { pos, pinned, links: { a, b, len, give } } = this;
    // Bağların ikinci ucu hep serbest. İlk uç dikiliyse düzeltmenin tümünü ikinci uç alır.
    for (let k = 0; k < a.length; k++) {
      const i = a[k]!, j = b[k]!, p = i * 3, q = j * 3, x = pos[q]! - pos[p]!, y = pos[q + 1]! - pos[p + 1]!, z = pos[q + 2]! - pos[p + 2]!, d = Math.sqrt(x * x + y * y + z * z) || 1e-6; let s = (d - len[k]!) / d;
      if (s < 0) s *= give[k]!;
      if (i >= pinned) {
        s *= 0.5;
        pos[p]! += x * s; pos[p + 1]! += y * s; pos[p + 2]! += z * s;
      }
      pos[q]! -= x * s; pos[q + 1]! -= y * s; pos[q + 2]! -= z * s;
    }
  }
  private collide(floor: number, saddled: number): void {
    const { pos, prev, goal, pinned, count, weave: { stray, clear } } = this;
    for (const c of this.bodies) {
      const { from, to } = c, radius = Math.max(c.r0, c.r1);
      const low = Math.min(from.y, to.y) - radius, high = Math.max(from.y, to.y) + radius;
      const left = Math.min(from.x, to.x) - radius, right = Math.max(from.x, to.x) + radius;
      const back = Math.min(from.z, to.z) - radius, front = Math.max(from.z, to.z) + radius;
      for (let i = pinned; i < count; i++) {
        const k = i * 3, y = pos[k + 1]!, x = pos[k]!;
        if (y < low || y > high || x < left || x > right || pos[k + 2]! < back || pos[k + 2]! > front) continue;
        const t = along(pos, i, from, to), r = lerp(c.r0, c.r1, t) * c.own[i]!;
        this.shove(k, r);
      }
    }
    const loose = lerp(1, CROUP.free, saddled), croup = CROUP.radius * saddled;
    for (let i = pinned; i < count; i++) {
      const k = i * 3;
      if (croup > 0) { along(pos, i, CROUP.from, CROUP.to); this.shove(k, croup); }
      if (stray < Infinity) { const x = pos[k]! - goal[k]!, y = pos[k + 1]! - goal[k + 1]!, z = pos[k + 2]! - goal[k + 2]!, d2 = x * x + y * y + z * z, most = stray * loose * Math.floor(i / this.cols) / (this.rows - 1) + 0.004; if (d2 > most * most) { const s = most / Math.sqrt(d2); pos[k] = goal[k]! + x * s; pos[k + 1] = goal[k + 1]! + y * s; pos[k + 2] = goal[k + 2]! + z * s; } }
      if (pos[k + 1]! < floor + clear) { pos[k + 1] = floor + clear; prev[k] = lerp(prev[k]!, pos[k]!, 0.4); prev[k + 2] = lerp(prev[k + 2]!, pos[k + 2]!, 0.4); }
    }
  }
  /** `off` boyunca iter; hızının çoğu söner. */
  private shove(k: number, radius: number): void {
    const d2 = off.lengthSq();
    if (!(d2 < radius * radius && d2 >= 1e-10)) return;
    const gap = Math.sqrt(d2), s = (radius - gap) / gap;
    for (let a = 0; a < 3; a++) { const m = off.getComponent(a) * s; this.pos[k + a]! += m; this.prev[k + a]! += m * 0.7; }
  }
  private normals(): void {
    const { pos, nrm, rows, cols } = this, side = this.uniforms.uGrid.value.z;
    for (let r = this.pinned / cols; r < rows; r++) for (let c = 0; c < cols; c++) {
      const k = (r * cols + c) * 3, l = (r * cols + Math.max(0, c - 1)) * 3, m = (r * cols + Math.min(cols - 1, c + 1)) * 3, u = (Math.max(0, r - 1) * cols + c) * 3, d = (Math.min(rows - 1, r + 1) * cols + c) * 3;
      const ax = pos[m]! - pos[l]!, ay = pos[m + 1]! - pos[l + 1]!, az = pos[m + 2]! - pos[l + 2]!, bx = pos[d]! - pos[u]!, by = pos[d + 1]! - pos[u + 1]!, bz = pos[d + 2]! - pos[u + 2]!;
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, s = side / (Math.sqrt(x * x + y * y + z * z) || 1); nrm[k] = x * s; nrm[k + 1] = y * s; nrm[k + 2] = z * s;
    }
  }
}
/** Düğümün kapsül eksenindeki payı; eksenden farkı `off`a yazılır. */
function along(p: Float32Array, i: number, a: Vector3, b: Vector3): number {
  const k = i * 3, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, x = p[k]! - a.x, y = p[k + 1]! - a.y, z = p[k + 2]! - a.z, t = clamp((x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  off.set(x - dx * t, y - dy * t, z - dz * t); return t;
}
const off = new Vector3(), air = new Vector3(), push = new Vector3(), inverse = new Matrix4();
