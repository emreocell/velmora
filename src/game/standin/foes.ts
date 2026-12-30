import * as THREE from 'three';
import type { Combatant, Damage, GameContext } from '../../contracts';
import { ball, fuse, painted, put, tint, tuft, turned } from '../../player/sculpt';
import { ease, lerpAngle, smooth } from '../../player/maths';
import type { Foe, SpawnOrder } from '../foe';

interface Species { hp: number; radius: number; height: number; speed: number; hover: number; damage: number; /** Vuruş alanı ve menzili. */ area: number; reach: number; wind: number; rest: number; body: readonly [string, string]; light: string }
const kind = (hp: number, radius: number, height: number, speed: number, hover: number, damage: number, area: number, reach: number, wind: number, rest: number, up: string, down: string, light: string): Species =>
  ({ hp, radius, height, speed, hover, damage, area, reach, wind, rest, body: [up, down], light });
const SPECIES: Record<string, Species> = {
  'ink-hound': kind(46, 0.5, 1.2, 5, 0, 10, 1.3, 2.4, 0.6, 1.1, '#4a4470', '#221c3c', '#ffd27a'),
  'shell-back': kind(80, 0.8, 1.3, 2.4, 0, 14, 1.6, 2.6, 0.9, 1.5, '#7a7f63', '#3c3d4c', '#ffb46a'),
  whisper: kind(34, 0.5, 1.2, 3.6, 1.4, 9, 1.5, 7, 0.8, 1.6, '#cfe0c8', '#6b83a4', '#e9ffd0'),
  'bell-warden': kind(100, 0.9, 2.1, 1.9, 0, 20, 2, 3, 1.1, 1.8, '#a79f8f', '#4e4a66', '#ffcf7a'),
  'ice-fish': kind(48, 0.5, 1.1, 4.4, 0, 12, 1.4, 2.8, 0.75, 1.2, '#cfe6ee', '#4a6c98', '#d6fbff'),
  'ember-crow': kind(38, 0.5, 1.1, 5.6, 1.9, 11, 1.4, 5, 0.7, 1.4, '#6a3a34', '#2a1c34', '#ff9a4a'),
  'stone-sentinel': kind(190, 2, 5.6, 1.6, 0, 20, 3.4, 16, 1.4, 1.6, '#b0a692', '#565070', '#ffdf9a'),
  'cliff-crane': kind(230, 1.8, 3.6, 8, 0, 14, 3, 40, 1.2, 1.3, '#f1ead6', '#7f8fb8', '#ffe7b0'),
  'root-mother': kind(260, 2, 5, 1.6, 0, 16, 3.4, 26, 1.3, 1.3, '#7c6a46', '#33403c', '#c9ff9a'),
  'frost-stag': kind(260, 1.7, 4.4, 5.5, 0, 17, 3.2, 26, 1.2, 1.3, '#dfeaf2', '#5a74a8', '#a8f0ff'),
  'last-guardian-storm': kind(280, 3, 6, 4, 0, 18, 3.6, 46, 1.3, 1.2, '#5c5286', '#241f45', '#c9b4ff'),
  'last-guardian-crown': kind(300, 3, 6, 2, 0, 18, 3.8, 34, 1.3, 1.2, '#7a6a9a', '#2c2650', '#ffe2a3'),
};
/** Nöbetçinin bilekleri bu oranda kırılmış sayılır. */
const WRISTS = 0.5;
const ALERT = 17, GUARD_ALERT = 60, LEASH = 34, DEATH = 0.9;

const shapes = new Map<string, THREE.BufferGeometry>();
let skin: THREE.MeshStandardMaterial | null = null;
/** Mürekkepten toplanmış yuvarlak gövde, tüy tutamları ve ışıyan göz. Birim boyda, tabanı 0'da. */
const shapeOf = (name: string, s: Species): THREE.BufferGeometry => {
  const old = shapes.get(name);
  if (old) return old;
  const [up, down] = s.body, long = s.height < 1.5, parts: THREE.BufferGeometry[] = [];
  const blob = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): void => { parts.push(tint(put(ball(r, 20), { at: [x, y, z], size: [sx, sy, sz] }), up, down)); };
  if (long) {
    blob(0.27, 0, 0.5, 0.05, 1, 0.92, 1.75); blob(0.21, 0, 0.72, -0.5, 1, 1, 1.15); blob(0.1, 0, 0.66, -0.73, 0.9, 0.8, 1.3);
    for (const x of [-1, 1]) for (const z of [-0.3, 0.36]) parts.push(tint(put(turned([[0.02, 0.44], [0.1, 0.34], [0.065, 0.16], [0.085, 0.03], [0.02, 0]], 12), { at: [x * 0.17, 0, z] }), up, down));
    for (const x of [-1, 1]) parts.push(tint(put(tuft(0.26, 0.06, 0.06), { at: [x * 0.1, 0.86, -0.46], turn: [0.3, 0, x * -0.35] }), up, down));
  } else {
    parts.push(tint(turned([[0.02, 0.86], [0.17, 0.8], [0.25, 0.62], [0.2, 0.46], [0.3, 0.26], [0.33, 0.1], [0.22, 0.01], [0.02, 0]], 28), up, down));
    blob(0.15, 0, 0.88, -0.05, 1, 1, 1.05);
    for (const x of [-1, 1]) {
      blob(0.13, x * 0.29, 0.62, 0, 1, 1, 1); parts.push(tint(put(turned([[0.02, 0.4], [0.08, 0.36], [0.06, 0.2], [0.1, 0.05], [0.02, 0]], 14), { at: [x * 0.39, 0.2, -0.04], turn: [0.1, 0, x * 0.2] }), up, down));
      parts.push(tint(put(tuft(0.34, 0.045, 0.16), { at: [x * 0.08, 0.98, 0], turn: [0.35, 0, x * -0.7] }), up, down));
    }
  }
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, k = i / 14;
    parts.push(tint(put(tuft(0.2, 0.05, 0.08), long ? { at: [Math.cos(a) * 0.14, 0.66 - 0.05 * k, -0.3 + k * 0.85], turn: [1.1, Math.sin(a) * 0.4, Math.cos(a) * -0.5] } : { at: [Math.cos(a) * 0.22, 0.72 - k * 0.3, Math.sin(a) * 0.22], turn: [Math.sin(a) * 2.2, 0, Math.cos(a) * -2.2] }), up, down));
  }
  const g = fuse(parts);
  shapes.set(name, g);
  return g;
};

/** Yaratıklar gelene kadar: hazırlanır, yere işaret düşürür, vurur, dinlenir. Koruyucular da aynı kalıptadır. */
export class StandInFoe implements Foe {
  readonly id: string;
  readonly team = 'enemy';
  readonly kind: string;
  readonly position = new THREE.Vector3();
  readonly radius: number;
  readonly height: number;
  readonly maxHp: number;
  hp: number;
  private readonly s: Species;
  private readonly home = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly root = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly eye: THREE.Mesh;
  private readonly warning: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private state: 'idle' | 'chase' | 'wind' | 'rest' = 'idle';
  private age = 0;
  private yaw: number;
  private flinch = 0;
  private dead = 0;
  private readonly near: Combatant[] = [];

  constructor(private readonly ctx: GameContext, private readonly o: SpawnOrder) {
    const s = (this.s = SPECIES[o.kind] ?? SPECIES['ink-hound']!);
    this.kind = o.kind;
    this.id = `${o.kind}#${o.seed}`;
    this.radius = s.radius; this.height = s.height;
    this.hp = this.maxHp = s.hp;
    this.yaw = o.yaw;
    this.home.copy(o.at);
    skin ??= painted({ vertexColors: true });
    this.body = new THREE.Mesh(shapeOf(o.kind, s), skin);
    this.body.castShadow = this.body.receiveShadow = true;
    this.body.scale.setScalar(s.height);
    const eyes = fuse([-1, 1].map((x) => tint(put(ball(0.03, 10), { at: [x * 0.07, s.height < 1.5 ? 0.78 : 0.9, s.height < 1.5 ? -0.69 : -0.18] }), '#ffffff')));
    this.eye = new THREE.Mesh(eyes, new THREE.MeshBasicMaterial({ color: new THREE.Color(s.light).multiplyScalar(1.6) }));
    this.body.add(this.eye);
    this.warning = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: WARN_VERTEX, fragmentShader: WARN_FRAGMENT, transparent: true, depthWrite: false, uniforms: { k: { value: 0 } } }));
    this.warning.renderOrder = 4;
    this.root.add(this.body, this.warning);
    ctx.scene.add(this.root);
    this.reset();
  }
  get alive(): boolean { return this.hp > 0; }
  get gone(): boolean { return this.dead > DEATH; }
  private get kneeling(): boolean { return this.kind === 'stone-sentinel' && this.hp <= this.maxHp * WRISTS; }

  reset(): void {
    this.position.copy(this.home);
    this.position.y += this.s.hover;
    this.hp = this.kind === 'stone-sentinel' && this.o.opened ? this.maxHp * WRISTS : this.maxHp;
    this.state = 'idle';
    this.age = this.dead = this.flinch = 0;
    this.warning.visible = false;
  }

  hit(d: Damage): void {
    // Diz çökmüş Nöbetçi'yi yalnız yıldırım uyandırır.
    if (!this.alive || d.source === 'enemy' || (this.kneeling && d.element !== 'storm')) return;
    const standing = !this.kneeling;
    this.hp = Math.max(this.kind === 'stone-sentinel' && standing ? this.maxHp * WRISTS : 0, this.hp - d.amount);
    this.flinch = 1;
    if (d.stagger > 0.6 && this.state === 'wind' && this.maxHp < 150) this.enter('rest');
    this.ctx.events.emit('combat:hit', { target: this, damage: d });
    if (standing && this.kneeling) {
      this.o.opened = true;
      this.ctx.cameraFx.shake(0.6, 0.5);
      this.ctx.events.emit('story:flag', { flag: 'sentinel.wrists' });
    }
    if (!this.alive) this.ctx.events.emit('combat:death', { target: this });
  }

  step(dt: number, time: number, awake: boolean): void {
    const { s, position: p } = this, big = this.maxHp > 150;
    this.age += dt;
    this.flinch *= Math.exp(-9 * dt);
    if (!this.alive) { this.dead += dt; this.draw(time); return; }
    const prey = awake && !this.kneeling ? this.ctx.combat.query(p, big ? GUARD_ALERT : ALERT, 'player', this.near)[0] : undefined;
    if (!prey) { if (this.state !== 'idle') this.enter('idle'); this.goTo(this.home, s.speed * 0.6, dt); }
    else {
      const gap = Math.hypot(prey.position.x - p.x, prey.position.z - p.z), strayed = Math.hypot(p.x - this.home.x, p.z - this.home.z) > LEASH;
      if (this.state === 'idle') this.enter('chase');
      if (this.state === 'chase') {
        if (gap > s.reach * 0.7 && !strayed) this.goTo(prey.position, s.speed, dt);
        if (gap < s.reach && this.age > 0.3) { this.spot.copy(prey.position); this.enter('wind'); }
      } else if (this.state === 'wind' && this.age >= s.wind) this.strike();
      else if (this.state === 'rest' && this.age >= s.rest) this.enter('chase');
      if (this.state !== 'rest') this.yaw = lerpAngle(this.yaw, Math.atan2(p.x - prey.position.x, p.z - prey.position.z), ease(5, dt));
    }
    this.draw(time);
  }
  dispose(): void {
    this.root.removeFromParent();
    for (const m of [this.eye, this.warning]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }

  private enter(state: StandInFoe['state']): void { this.state = state; this.age = 0; }
  private goTo(at: THREE.Vector3, speed: number, dt: number): void {
    const p = this.position, dx = at.x - p.x, dz = at.z - p.z, n = Math.hypot(dx, dz);
    if (n < 0.5) return;
    const k = Math.min(1, (speed * dt) / n), lift = p.y - this.ctx.terrain.heightAt(p.x, p.z);
    p.x += dx * k; p.z += dz * k;
    p.y = this.ctx.terrain.heightAt(p.x, p.z) + lift;
    if (this.state === 'idle') this.yaw = lerpAngle(this.yaw, Math.atan2(-dx, -dz), ease(4, dt));
  }
  private strike(): void {
    const { ctx, s, spot } = this;
    this.enter('rest');
    ctx.atmosphere.impulse(spot.x, spot.z, s.area * 1.6, 1, 0.4);
    if (this.maxHp > 150) ctx.cameraFx.shake(0.35, 0.3);
    for (const c of ctx.combat.query(spot, s.area, 'player', this.near).slice()) {
      c.hit({ amount: s.damage, element: null, weapon: null, stagger: 0.7, source: 'enemy', point: c.position.clone(), dir: c.position.clone().sub(this.position).setY(0).normalize() });
    }
  }
  private draw(time: number): void {
    const { s, body } = this, wind = this.state === 'wind' ? this.age / s.wind : 0, rest = this.state === 'rest' ? 1 - smooth(0, 0.35, this.age) : 0;
    const gait = this.state === 'chase' ? Math.abs(Math.sin(time * 9)) * 0.09 : Math.sin(time * 1.8 + this.o.seed) * 0.02;
    const melt = smooth(0, DEATH, this.dead), stretch = 1 + gait - wind * 0.16 + rest * 0.14 - this.flinch * 0.1 - (this.kneeling ? 0.34 : 0);
    this.root.position.copy(this.position);
    body.rotation.set(-wind * 0.22 + rest * 0.3, this.yaw, Math.sin(time * 2.1 + this.o.seed) * 0.03);
    body.scale.set(s.height / Math.sqrt(stretch), s.height * stretch * (1 - melt * 0.97), s.height / Math.sqrt(stretch)).multiplyScalar(1 + melt * 0.35);
    body.position.y = s.hover || s.reach > 30 ? Math.sin(time * 1.5 + this.o.seed) * 0.25 : 0;
    this.eye.visible = !this.kneeling && melt === 0;
    this.warning.visible = wind > 0;
    if (!wind) return;
    this.warning.position.subVectors(this.spot, this.position);
    this.warning.position.y += 0.14;
    this.warning.scale.setScalar(s.area * 1.15);
    this.warning.material.uniforms.k!.value = wind;
  }
}

const WARN_VERTEX = 'varying vec2 vUv; void main() { vUv = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const WARN_FRAGMENT = /* glsl */ `
varying vec2 vUv; uniform float k;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
void main() {
  float r = length(vUv), a = atan(vUv.y, vUv.x), fray = 0.55 + 0.6 * noise(vec2(a * 6.0, r * 9.0));
  float rim = smoothstep(0.07, 0.0, abs(r - 0.86)) * fray, pool = smoothstep(k * 0.86, k * 0.86 - 0.2, r) * fray;
  float ink = (rim + pool * 0.55) * smoothstep(0.0, 0.2, k);
  gl_FragColor = vec4(mix(vec3(0.10, 0.06, 0.20), vec3(1.0, 0.42, 0.16), rim * 0.9 + pool * 0.35 * k), ink * 0.85);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
