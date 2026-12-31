/** Sahne başına efekt parçaları: büyü alır, bitince geri verir. Ekran kartı kaynağı büyü sırasında doğmaz. */
import * as THREE from 'three';
import type { GameContext, Quality } from '../contracts';
import type { Air, Part } from '../fx/lanes';

/** Işık sayısı değişince bütün sahne yeniden derlenir; o yüzden iki ışık hep sahnededir, fazlası boşa yanar. */
const LAMPS = 2;
const LAMP_DECAY = 1.7;
/** Lambert ışık şiddetinden boyanın gördüğü renge. */
const TO_PAINT = 1 / Math.PI;
const WIND_SPEED = 1.2;

interface Slot { part: Part; busy: boolean; disc: boolean }
const free = (s: Slot): boolean => !s.busy;
interface Lamp { light: THREE.PointLight; busy: boolean }

export class Pool {
  readonly group = new THREE.Group();
  readonly quality: Quality;
  readonly air: Air = { sun: new THREE.Color(), sky: new THREE.Color(), sunDir: new THREE.Vector3(0, 1, 0), wind: new THREE.Vector3() };
  private readonly byKey = new Map<string, Slot[]>();
  private readonly slots = new Map<Part, Slot>();
  private readonly lamps: Lamp[];
  private readonly spare = new THREE.PointLight();
  private sun: THREE.DirectionalLight | null = null;
  private sky: THREE.HemisphereLight | null = null;

  constructor(private readonly ctx: GameContext) {
    this.quality = ctx.quality; this.group.name = 'spells';
    this.lamps = Array.from({ length: LAMPS }, () => ({ light: new THREE.PointLight('#ffffff', 0, 0, LAMP_DECAY), busy: false }));
    this.group.add(...this.lamps.map((l) => l.light)); ctx.scene.add(this.group);
  }

  get idle(): boolean { for (const s of this.slots.values()) if (s.busy) return false; return true; }

  take<T extends Part>(key: string, make: () => T): T {
    let row = this.byKey.get(key);
    if (!row) this.byKey.set(key, row = []);
    // Aynı türün ilk boş parçası: üst üste gelen atışların çizim sırası değişmez.
    let slot = row.find(free);
    if (!slot) {
      slot = { part: make(), busy: false, disc: key.startsWith('ground-') || key.startsWith('sigil-') };
      row.push(slot); this.slots.set(slot.part, slot);
      this.group.add(slot.part.object);
    }
    slot.busy = true; slot.part.object.visible = true; slot.part.clear(); return slot.part as T;
  }
  give(part: Part): void {
    const slot = this.slots.get(part); if (!slot) return;
    slot.busy = false; part.object.visible = false;
    // Ustalık yer diskini büyütür. Sonraki atış aynı ağı kendi boyunda kullanır.
    if (slot.disc) part.object.scale.setScalar(1);
  }

  takeLamp(): THREE.PointLight { const l = this.lamps.find((x) => !x.busy); if (!l) return this.spare; l.busy = true; return l.light; }
  giveLamp(light: THREE.PointLight): void { light.intensity = 0; const l = this.lamps.find((x) => x.light === light); if (l) l.busy = false; }

  /** Sahnenin ana ışıklarını bir kez bulur, her kare okur. */
  readAir(): Air {
    if (!this.sun?.parent || !this.sky?.parent) this.findLights();
    const { air, sun, sky } = this, wind = this.ctx.atmosphere.wind;
    if (sun) { air.sun.copy(sun.color).multiplyScalar(sun.intensity * TO_PAINT); air.sunDir.copy(sun.position).sub(sun.target.position).normalize(); }
    if (sky) air.sky.copy(sky.color).lerp(sky.groundColor, 0.35).multiplyScalar(sky.intensity * TO_PAINT);
    air.wind.set(wind.x, 0, wind.z).multiplyScalar(wind.strength * WIND_SPEED);
    return air;
  }
  private findLights(): void {
    let brightest = 0;
    this.ctx.scene.traverse((o) => {
      if (o instanceof THREE.DirectionalLight && o.intensity >= brightest) { this.sun = o; brightest = o.intensity; }
      if (o instanceof THREE.HemisphereLight) this.sky = o;
    });
  }

  dispose(): void { for (const part of this.slots.keys()) part.dispose(); this.slots.clear(); this.byKey.clear(); for (const l of this.lamps) l.light.dispose(); this.spare.dispose(); this.group.removeFromParent(); }
}

const pools = new WeakMap<THREE.Scene, Pool[]>();
const poolsOf = (ctx: GameContext): Pool[] => { let p = pools.get(ctx.scene); if (!p) pools.set(ctx.scene, p = []); return p; };

/** Kalite değiştiyse eski havuz boşalınca atılır, yenisi açılır. */
export const poolOf = (ctx: GameContext): Pool => {
  const all = poolsOf(ctx);
  for (let i = all.length - 1; i >= 0; i--) if (all[i]!.quality !== ctx.quality && all[i]!.idle) all.splice(i, 1)[0]!.dispose();
  let pool = all.find((p) => p.quality === ctx.quality); if (!pool) all.push(pool = new Pool(ctx));
  return pool;
};
export const disposePools = (ctx: GameContext): void => { for (const p of poolsOf(ctx).splice(0)) p.dispose(); };
