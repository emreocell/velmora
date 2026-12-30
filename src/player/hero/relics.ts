/** Silahın yaşayan parçaları: süzülen taş, sallanan çan ve püskül, dönen yörünge, açılıp kapanan kırık halka. Düğüm adları assets-src/silah/*.py içindedir. */
import { Mesh, Quaternion, Vector3, type Object3D } from 'three';
import { ease } from '../maths';
import { Dangle, type Hang } from './dangle';
import type { Shine } from './gear';

const HANGS: Record<string, Hang> = {
  can: { length: 0.12, damping: 1.5, drag: 0.35, most: 1.25 },
  tuy: { length: 0.11, damping: 2.6, drag: 1.7, most: 1.35 },
  kurdele: { length: 0.17, damping: 2.4, drag: 2.0, most: 1.45 },
};
/** Yörüngeler: eğim (x, z) ve dönüş hızı, rad/sn. */
const ORBITS: Record<string, { tilt: readonly [number, number]; rate: number }> = {
  yorunge0: { tilt: [0.34, 0.16], rate: 0.75 }, yorunge1: { tilt: [-0.42, -0.5], rate: -0.55 }, ucan: { tilt: [0.16, -0.10], rate: 0.33 },
  yel0: { tilt: [0.12, 0.1], rate: 2.3 }, yel1: { tilt: [-0.15, 0.22], rate: -1.7 }, kure: { tilt: [0.2, 0.1], rate: 0.16 }, harita: { tilt: [0.2, 0.1], rate: 0.16 },
};
/** Taş: süzülme genliği (m), hızı, dönüşü. Kırık parçalar: nefesin genliği ve hızı. */
const FLOAT = { rise: 0.012, pace: 1.7, spin: 0.9 }, BREATH = { gap: 0.010, sway: 0.045, pace: 1.15 };
/** Hale ve nişanın solunumu. */
const PULSE = { depth: 0.14, pace: 2.1 };
/** Yedekteki asada uyuyan ufak parçalar. */
const TRINKET = /^(yorunge|ucan|yel)\d?$/;
/** Duman hızın gerisinde kalır: m/s başına m, en çok, yetişme 1/sn. */
const LAG = { share: 0.035, most: 0.16, catch: 7 };

export class Relic {
  readonly strung: Mesh[] = [];
  readonly arrow: Object3D | null;
  readonly tip: Object3D | null;
  private readonly hanging: { node: Object3D; hang: Dangle; rest: Vector3; drawn: Vector3 | null }[] = [];
  private readonly orbits: { node: Object3D; tilt: Quaternion; rate: number }[] = [];
  private readonly shards: { node: Object3D; home: Vector3; phase: number }[] = [];
  private readonly pulses: Object3D[] = []; private readonly trinkets: Object3D[] = [];
  private readonly stone: Object3D | null; private readonly stoneY: number;
  private readonly smoky: boolean;
  private readonly last = new Vector3(); private readonly lag = new Vector3();
  private fresh = true;

  constructor(readonly root: Object3D, readonly lines: readonly Mesh[], private readonly light: Pick<Shine, 'lag'>) {
    root.traverse((o) => {
      if (o instanceof Mesh && o.morphTargetInfluences?.length) this.strung.push(o);
      const kind = o.name.replace(/\d$/, ''), hang = HANGS[kind], orbit = ORBITS[o.name], to = o.userData.to as [number, number, number] | undefined;
      if (hang) this.hanging.push({ node: o, hang: new Dangle(o, hang), rest: o.position.clone(), drawn: to ? new Vector3(...to) : null });
      if (orbit) this.orbits.push({ node: o, tilt: new Quaternion().setFromAxisAngle(X, orbit.tilt[0]).multiply(turn.setFromAxisAngle(Z, orbit.tilt[1])), rate: orbit.rate });
      if (kind === 'parca') this.shards.push({ node: o, home: o.position.clone(), phase: this.shards.length * 1.9 });
      if (kind === 'hale' || kind === 'parilti') this.pulses.push(o);
      if (TRINKET.test(o.name)) this.trinkets.push(o);
    });
    this.arrow = root.getObjectByName('ok') ?? null; this.tip = root.getObjectByName('uc') ?? null; this.stone = root.getObjectByName('tas') ?? null; this.stoneY = this.stone?.position.y ?? 0;
    this.smoky = root.getObjectByName('duman') !== undefined;
  }
  reset(): void { this.fresh = true; this.lag.set(0, 0, 0); for (const h of this.hanging) h.hang.reset(); }

  /** Yedekte: kontursuz ve ufak parçasız, her biri ayrı çizimdir. */
  doze(on: boolean, inked: boolean): void { for (const l of this.lines) l.visible = inked && !on; for (const t of this.trinkets) t.visible = !on; }

  /** `draw` yayın çekili payı. */
  update(dt: number, time: number, draw: number): void {
    for (const h of this.hanging) { if (h.drawn) h.node.position.lerpVectors(h.rest, h.drawn, draw); h.hang.update(dt, STILL); }
    for (const o of this.orbits) o.node.quaternion.copy(o.tilt).multiply(turn.setFromAxisAngle(Y, time * o.rate));
    for (const s of this.shards) {
      const a = Math.sin(time * BREATH.pace + s.phase); s.node.position.copy(s.home).addScaledVector(out.set(Math.cos(s.phase), Math.sin(s.phase), 0.4), BREATH.gap * a); s.node.rotation.z = BREATH.sway * Math.sin(time * BREATH.pace * 0.7 + s.phase);
    }
    if (this.stone) { this.stone.position.y = this.stoneY + FLOAT.rise * Math.sin(time * FLOAT.pace); this.stone.rotation.y = time * FLOAT.spin; }
    for (const p of this.pulses) p.scale.setScalar(1 + PULSE.depth * Math.sin(time * PULSE.pace));
    if (this.smoky) this.trail(dt);
  }
  private trail(dt: number): void {
    this.root.getWorldPosition(at); if (this.fresh || at.distanceToSquared(this.last) > 9) this.last.copy(at); this.fresh = false;
    out.subVectors(this.last, at).multiplyScalar(LAG.share / Math.max(dt, 1e-3)).clampLength(0, LAG.most).applyQuaternion(this.root.getWorldQuaternion(turn).invert()); this.last.copy(at);
    this.lag.lerp(out, ease(LAG.catch, dt)); this.light.lag.value.copy(this.lag);
  }
  dispose(): void { this.root.removeFromParent(); this.root.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); }); }
}
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), STILL = new Vector3(), at = new Vector3(), out = new Vector3(), turn = new Quaternion();
