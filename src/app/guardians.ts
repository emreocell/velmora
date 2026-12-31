import { Group, type Material, Mesh, Vector3 } from 'three';
import type { GameContext, RegionId } from '../contracts';
import { CliffCrane } from '../creatures/cliff-crane';
import { FrostStag } from '../creatures/frost-stag';
import type { Guardian } from '../creatures/koruyucu/encounter';
import { CROWN, LastGuardian, STORM } from '../creatures/last-guardian';
import { RootMother } from '../creatures/root-mother';
import type { SpawnOrder } from '../game';
import { GuardianFoe } from '../game/guardian';
import { SentinelFoe } from '../game/sentinel';
import { anchor, placeY } from '../world/layout';
import { PaintedSentinel } from './sentinel';
import { submit, warmPart } from './warmup';

const FILES = ['cliff-crane.glb', 'frost-stag.glb', 'root-mother.glb', 'last-guardian.glb'];
const ROUTE = [
  { region: 'windteeth', kind: 'cliff-crane', flag: 'line.wind' },
  { region: 'rootlibrary', kind: 'root-mother', flag: 'line.root' },
  { region: 'froststrait', kind: 'frost-stag', flag: 'line.frost' },
  { region: 'ashcrown', kind: STORM, flag: 'tide.returned' },
] as const;
type Stop = typeof ROUTE[number];
/** Anı çağrısında mühür açılmadan gövde, katı ve dövüş etkinleşmez. */
const VEILED = 1;

/** Her programın bir de yalnız derlenen kullanıcısı var. Kopya çizilmez, doku ve ağ yüklemez. */
const retained = new WeakSet<object>();
function retain(ctx: GameContext, stage: Group, shadows: Group): void {
  const samples = new Group();
  const add = (mesh: Mesh, material: Material): void => {
    const { currentProgram } = ctx.renderer.properties.get(material) as { currentProgram?: object };
    if (!currentProgram || retained.has(currentProgram)) return;
    retained.add(currentProgram);
    // Uniformlarda çizim hedefleri de var. Kopyalamadan ayrı bir malzeme kimliği ver.
    const copy = Object.create(material, { _listeners: { value: {} } }) as Material;
    samples.children.push(Object.create(mesh, { material: { value: copy }, children: { value: [] } }) as Mesh);
  };
  stage.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    for (const material of [mesh.material].flat()) add(mesh, material);
  });
  for (const mesh of shadows.children as Mesh[]) add(mesh, mesh.material as Material);
  if (samples.children.length) submit(ctx, samples);
}

/** Koruyucular çağrılınca yüklenir, gidince ekran kartından iner; aynı anda biri durur. */
export class Guardians {
  private readonly all: Record<string, GuardianFoe>;
  private spare: GuardianFoe | null = null;
  private next?: Stop;
  private readonly done = new Set<string>();
  private stopped?: () => boolean;
  private pending = Promise.resolve();
  private readonly warm: (root: Group) => Promise<void>;

  constructor(private readonly ctx: GameContext) {
    this.warm = (root) => warmPart(ctx, root, undefined, true, (shadows) => {
      if (ctx.quality !== 'low') retain(ctx, root, shadows);
    });
    const foe = (model: Guardian): GuardianFoe => new GuardianFoe(ctx, model, this.warm), dragon = foe(new LastGuardian());
    this.all = { 'cliff-crane': foe(new CliffCrane()), 'root-mother': foe(new RootMother()), 'frost-stag': foe(new FrostStag()), [STORM]: dragon, [CROWN]: dragon };
    ctx.events.on('region:enter', ({ region }) => this.enter(region));
    ctx.events.on('story:flag', ({ flag }) => {
      if (flag === 'tide.returned') this.choose(ROUTE[3]);
      else if (flag === 'drawing.matched' || flag.startsWith('line.')) {
        this.done.add(flag);
        this.choose(ROUTE.find((s) => s.kind !== STORM && !this.done.has(s.flag)));
      }
    });
  }
  private enter(region: RegionId): void {
    const stop = ROUTE.find((s) => s.region === region);
    if (stop && (stop.kind === STORM || !this.done.has(stop.flag))) this.choose(stop);
  }
  /** Serbest rota tahmini değişirse önce eski yüklemenin bitip bırakılmasını bekle. */
  private choose(stop?: Stop): void {
    this.next = stop;
    if (!this.stopped || this.ctx.quality === 'low') return;
    this.pending = this.pending.then(async () => {
      if (this.stopped?.() || stop !== this.next) return;
      const foe = stop && this.all[stop.kind];
      if (foe === this.spare) return;
      this.keep(null);
      if (!stop || !foe || foe.stage.parent) return;
      const at = anchor(stop.region, stop.kind)!;
      this.spare = foe;
      foe.wake(stop.kind, new Vector3(at.x, placeY(this.ctx.terrain, at), at.z), 0, false, VEILED);
      await foe.prepare();
      if (this.stopped?.() && this.spare === foe) this.keep(null);
    }).catch((error: unknown) => { console.warn('Koruyucu hazırlanamadı', error); });
  }
  spawn({ kind, at, yaw, calmed = false, tier }: SpawnOrder): GuardianFoe | null {
    const foe = this.all[kind];
    if (!foe) return null;
    this.next = undefined;
    if (this.spare === foe) this.spare = null;
    else this.keep(null);
    return foe.wake(kind, at, yaw, calmed, tier);
  }
  sentinel(ctx: GameContext, { at, opened, tier }: SpawnOrder): SentinelFoe { return new SentinelFoe(ctx, new PaintedSentinel(at.clone()), opened, this.warm, tier); }
  keep(spare: SentinelFoe | null): void { this.spare?.dispose(); this.spare = spare; }
  /** Başlık sırasında alınan bölge haberini de işle. */
  async fetch(stopped: () => boolean): Promise<void> {
    for (const file of FILES) if (!stopped()) await (await fetch(`${import.meta.env.BASE_URL}models/koruyucu/${file}`, { priority: 'low' })).arrayBuffer();
    this.stopped = stopped;
    if (this.next) this.choose(this.next);
    await this.pending;
  }
}
