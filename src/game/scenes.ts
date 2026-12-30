import * as THREE from 'three';
import type { GameContext } from '../contracts';
import { SEAL_TURN_SHIFT } from '../core/seal';
import { smooth } from '../player/maths';
import type { Player } from '../player';
import { BEFORE_LAST } from './journey';
import { Paper, SkyLine } from './skyline';
import { Threads } from './threads';
import { SCENE } from './tuning';

/** Oyuncunun elinden kontrolü alan kısa an. `done` olunca akış hikâye bayrağını yayar. */
export interface Scene { readonly kind: 'tear' | 'match' | 'draw' | 'lamp' | 'award'; readonly done: boolean; /** 0..1 */ readonly progress: number; /** Bayrak yayılmadan bitti: oyuncu vazgeçti. */ readonly dropped?: boolean; update(dt: number): void; /** Gökteki mührün görünen doluluğu. */ readonly seal?: number; dispose(): void }
export interface SceneHost { ctx: GameContext; player: Player; /** Gök mührünün yönü, birim. */ seal: THREE.Vector3 }
/** Son çizgide çemberi tutan: yanına gelir, ellerini kaldırır. */
export interface Holder { stand(at: THREE.Vector3, yaw: number): void; /** Eller dünyada; gövdesi yoksa false. */ hands(out: readonly [THREE.Vector3, THREE.Vector3]): boolean; release(): void }
/** Oda kameranın baktığı çizginin solunda, oyuncunun önünde durur, m; ipliklerin göğe vardığı an, sn. */
const BESIDE = { ahead: 7.4, left: 3.1, /** Kameranın omuzdan kayışı. */ lens: 1.6 }, REACH = [0.9, 2.6] as const;

const TURN_RATE = 2.4, LOOK_RATE = 4;
const ahead = new THREE.Vector3();
/** Kamerayı mühre çevirir; `aside` radyan yanına. */
const face = ({ player, seal }: SceneHost, rate: number, dt: number, aside = 0, lower = 0): void => player.rig.turnTo(Math.atan2(-seal.x, -seal.z) + aside, Math.asin(seal.y) - lower, rate, dt);

/** Gökteki çember yırtılır: rüzgâr kesilir, gök kararır, üç çakmada mührün yarısı kopar. */
export class Tear implements Scene {
  readonly kind = 'tear';
  private age = 0;
  private flashes = 0;
  constructor(private readonly host: SceneHost) { host.player.rig.staged = true; }
  get done(): boolean { return this.age >= SCENE.tear; }
  get progress(): number { return Math.min(1, this.age / SCENE.tear); }
  get seal(): number { return 1 - 0.5 * smooth(2.2, 4.1, this.age); }

  update(dt: number): void {
    const { ctx, player } = this.host, air = ctx.atmosphere;
    this.age += dt;
    face(this.host, TURN_RATE, dt);
    air.darken = 0.75 * smooth(0.6, 2.2, this.age) * (1 - smooth(4.4, SCENE.tear, this.age));
    air.gather.x = player.position.x; air.gather.z = player.position.z;
    air.gather.amount = 0.7 * smooth(0.8, 2.6, this.age) * (1 - smooth(4.2, SCENE.tear, this.age));
    const due = [2.2, 2.9, 3.5].filter((t) => this.age >= t).length;
    if (due > this.flashes) {
      this.flashes = due;
      air.flash = 0.5 + 0.17 * due;
      ctx.cameraFx.shake(0.25 + 0.2 * due, 0.6);
      ctx.audio.play('thunder_far', { gain: 0.6 + 0.13 * due });
      air.impulse(player.position.x, player.position.z, 14, 1.2, 0.8);
    }
  }
  dispose(): void { const { atmosphere } = this.host.ctx; atmosphere.darken = atmosphere.gather.amount = 0; this.host.player.rig.staged = false; }
}

/** Yarım çizimi gökteki çemberle üst üste getirme. Kamera önce göğe, çemberin yanına döner; sonra bakış serbesttir, kâğıt ekranın ortasında durur. */
export class Match implements Scene {
  readonly kind = 'match';
  /** 0..1 */ held = 0;
  private wide = 0;
  private age = 0;
  private readonly paper = new Paper();
  /** Hedef: mührün yeri bulutun ve dağın önünde soluk bir çemberle belli olur. */ private readonly target: SkyLine;
  constructor(private readonly host: SceneHost) { host.player.rig.staged = true; this.target = new SkyLine(host.seal, UNSEEN, UNSEEN, [2, 3]); host.ctx.scene.add(this.target.object, this.paper.object); }
  get done(): boolean { return this.held >= 1; }
  get progress(): number { return this.held; }

  update(dt: number): void {
    const off = this.host.ctx.camera.getWorldDirection(ahead).angleTo(this.host.seal), near = 1 - smooth(SCENE.matchAngle, SCENE.matchAngle * 4, off);
    this.held = off < SCENE.matchAngle ? Math.min(1, this.held + dt / SCENE.matchHold) : Math.max(0, this.held - dt * 2);
    this.wide = Math.min(1, this.wide + dt * 1.6);
    // Yaklaşınca hafifçe kendisi oturur.
    if ((this.age += dt) < SCENE.lookUp) face(this.host, LOOK_RATE, dt, SCENE.aside); else if (near > 0.6) face(this.host, near * 1.5, dt);
    this.paper.set(this.wide, near, this.held);
  }
  dispose(): void { this.paper.dispose(); this.target.dispose(); this.host.player.rig.staged = false; }
}

/** Son çizgi: oyuncu mührün eksik yerini göğe kendi eliyle çizer. */
export class Draw implements Scene {
  readonly kind = 'draw';
  /** Mühür düzleminde: birim yarıçap, x sağ, y yukarı. */ readonly points: { x: number; y: number }[] = [];
  private readonly line: SkyLine;
  private length = 0;
  private closed = false;
  private down = false;
  /** Basılıyken çizginin ilerlemediği süre. */ private stuck = 0;
  private age = 0;
  private readonly threads: Threads;
  private rest = 0;
  private readonly from = onRing(BEFORE_LAST);
  private readonly to = onRing(1);
  private readonly gap = arc(BEFORE_LAST, 1);

  constructor(private readonly host: SceneHost, private readonly oda: Holder | null = null) {
    host.player.rig.staged = true;
    this.threads = new Threads(host.ctx, host.seal, [HELD, BEFORE_LAST]);
    host.ctx.scene.add(this.threads.object);
    this.beckon();
    this.line = new SkyLine(host.seal, this.from, this.to, [BEFORE_LAST, 1]);
    host.ctx.scene.add(this.line.object);
  }
  /** Oda'nın ellerinden göğe gerilenler. */ get ribbons(): THREE.Object3D { return this.threads.object; }
  /** Bakış göğe oturdu; çizilebilir. */ get ready(): boolean { return this.host.player.rig.settled(this.host.seal, LOWER); }
  get done(): boolean { return this.closed && this.rest > REST; }
  get progress(): number { return this.closed ? 1 : Math.min(0.96, this.length / this.gap); }
  get seal(): number { return this.closed ? BEFORE_LAST + (1 - BEFORE_LAST) * smooth(0, 1.4, this.rest) : BEFORE_LAST; }
  /** Çizim bitti; yalnız kutlama sürüyor. */ get finished(): boolean { return this.closed; }

  /** Kalemin ekrandaki yeri, -1..1. Kalkıp yeniden değerse çizgi kaldığı yerden sürer. */
  pen(x: number, y: number, down: boolean): void {
    this.down = down;
    if (this.closed) return;
    const p = this.toPlane(x, y);
    if (p) this.line.cursor(p);
    if (!down || !p) return;
    const last = this.points[this.points.length - 1];
    // Kalem çizginin ucundan uzaksa çizgi oraya sıçramaz; bekleyene `help` yol gösterir.
    const tip = last ?? this.from;
    if (Math.hypot(p.x - tip.x, p.y - tip.y) > (last ? LEAP : START)) return;
    if (last ? Math.hypot(p.x - last.x, p.y - last.y) < SPACING || this.points.length >= MOST : false) return;
    this.stuck = 0;
    // Çizgi mühürden ayrılıp mühre döner; aradaki eğrilik oyuncunundur.
    this.reach(last ?? this.from, p);
    // Yamuk olabilir; yeter ki uca varsın. Çok dolaşan da kabul.
    if ((this.length > this.gap * 0.6 && Math.hypot(p.x - this.to.x, p.y - this.to.y) < END) || this.length > this.gap * PATIENCE) { this.reach(p, this.to); this.close(); }
  }
  /** Mühür düzlemindeki noktayı ekrana taşır; robot ve ipucu bunu kullanır. */
  toScreen(p: { x: number; y: number }): { x: number; y: number } { this.line.direction(p, ahead).multiplyScalar(50).add(this.host.ctx.camera.position).project(this.host.ctx.camera); return { x: ahead.x, y: ahead.y }; }
  /** Boşluğun `k` oranındaki noktası. */
  guide(k: number): { x: number; y: number } { return onRing(BEFORE_LAST + (1 - BEFORE_LAST) * k); }

  update(dt: number): void {
    face(this.host, TURN_RATE, dt, 0, LOWER);
    if (this.closed) this.rest += dt; else this.help(dt);
    this.line.update(dt, this.closed ? smooth(0, 1.2, this.rest) : 0);
    this.age += dt;
    const { threads } = this, held = this.oda?.hands(threads.hands) ?? false;
    threads.object.visible = held;
    threads.update(dt, smooth(...REACH, this.age), smooth(0, 1.2, this.rest));
  }
  private beckon(): void {
    const { ctx: { terrain, solids }, player: { position, rig }, seal } = this.host, left = BESIDE.left - BESIDE.lens * rig.side, long = Math.hypot(seal.x, seal.z), fx = seal.x / long, fz = seal.z / long, at = ahead.set(position.x + fx * BESIDE.ahead + fz * left, 0, position.z + fz * BESIDE.ahead - fx * left);
    at.y = Math.max(terrain.heightAt(at.x, at.z), solids.topAt(at.x, at.z, position.y + 1));
    this.oda?.stand(at, Math.atan2(-seal.x, -seal.z));
  }
  dispose(): void { this.oda?.release(); this.threads.dispose(); this.line.dispose(); this.host.player.rig.staged = false; }

  /** Basılı tutup yanlış yerde bekleyen de bitirir: çizgi yolunu kendi bulur. */
  private help(dt: number): void {
    this.stuck = this.down ? this.stuck + dt : 0;
    if (this.stuck < HELP_AFTER) return;
    const more = (this.stuck - HELP_AFTER) / HELP_TIME;
    if (more * this.gap < SPACING) return;
    this.stuck = HELP_AFTER;
    const k = Math.min(1, this.length / this.gap + more);
    this.reach(this.points[this.points.length - 1] ?? this.from, this.guide(k));
    if (k >= 1) { this.reach(this.guide(k), this.to); this.close(); }
  }
  private reach(a: { x: number; y: number }, b: { x: number; y: number }): void {
    const far = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(far / (SPACING * 2)));
    if (!this.points.length) this.points.push(a);
    for (let i = 1; i <= n; i++) this.points.push({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n });
    this.length += far;
    this.line.set(this.points);
  }
  private close(): void {
    const { ctx, player } = this.host;
    this.closed = true;
    ctx.atmosphere.flash = 0.9;
    ctx.atmosphere.rain = ctx.atmosphere.darken = ctx.atmosphere.gather.amount = 0;
    ctx.atmosphere.impulse(player.position.x, player.position.z, 26, 1.8, 1.6);
    ctx.cameraFx.shake(0.3, 0.8);
    ctx.audio.play('seal_close');
  }
  private toPlane(x: number, y: number): { x: number; y: number } | null {
    const { camera } = this.host.ctx;
    return this.line.project(ahead.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize());
  }
}
/** İpliklerin çemberde başladığı pay; Oda da kadraja girsin diye bakışın mührün altına inişi, rad. */
const HELD = 0.08, LOWER = 0.09;
/** Çemberin dışı: uç noktası çizilmesin diye. */
const UNSEEN = { x: 9, y: 9 };
const START = 0.5, LEAP = 0.9, END = 0.24, SPACING = 0.018, MOST = 420, PATIENCE = 3, REST = 3.6, HELP_AFTER = 0.7, HELP_TIME = 2.6;
/** Gök çizerinin aynı açı kuralı: `turn` 0..1 çemberde saat yönünün tersine. */
function onRing(turn: number): { x: number; y: number } { const a = (turn - SEAL_TURN_SHIFT) * Math.PI * 2; return { x: -Math.sin(a), y: Math.cos(a) }; }
function arc(a: number, b: number): number { return (b - a) * Math.PI * 2; }
