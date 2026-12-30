/** Isınma: gölgelendirici, doku ve ağ ekran kartına parça parça iner; arada kare çizilir, ilk görünüşte oyun takılmaz. */
import { Group, DepthTexture, DirectionalLight, HalfFloatType, InstancedMesh, Light, Mesh, MeshLambertMaterial, ShaderMaterial, SkinnedMesh, Texture, WebGLRenderTarget, type Material, type Object3D } from 'three';
import type { GameContext } from '../contracts';
import type { Game } from '../core/game';
import { prepare, shadowList } from '../render/prepare';
import { reveal, warm } from '../fx/warm';

/** Kesintisiz hazırlık bu kadar sürer, sonra bir kare çizilir. */
const SLICE_MS = 8;
/** Tek seferde ekran kartına inen ağ sayısı. */
const PIECE = 16;
const HIDDEN_MS = 100;
/** Program türü hedefe bağlıdır: sahne ekrana değil yarım kayan noktalı tuvale çizilir. */
const SIDE = 8;
/** Isınmada derlemenin payı; kalanı ilk çizimdir. */
const COMPILE = 0.7;

export const breath = (): Promise<void> => new Promise((next) => { setTimeout(next); });
/** Sahne ve arkada inen modeller aynı kareyi paylaşır. Her çizimden sonra yalnız biri ilerler. */
const waiting: Array<() => void> = [];
function schedule(): void {
  const next = (): void => {
    waiting.shift()!();
    if (waiting.length) schedule();
  };
  const id = requestAnimationFrame(() => { clearTimeout(late); setTimeout(next); });
  // Gizli sekmede kare gelmez. Dönüşte eski istek ikinci bir iş başlatmasın.
  const late = setTimeout(() => { cancelAnimationFrame(id); next(); }, HIDDEN_MS);
}
export const frame = (): Promise<void> => new Promise((next) => {
  if (waiting.push(next) === 1) schedule();
});
/** İlk çizimi yapılmış programlar. */
const drawn = new WeakSet<object>();

/** Uzun hazırlığı dilimler. */
export async function inSlices(work: Iterable<unknown>): Promise<void> {
  let since = performance.now();
  for (const _ of work) if (performance.now() - since > SLICE_MS) { await breath(); since = performance.now(); }
}

/** Işık taşımayan en büyük parçalar: derleyici, sahneye ek verilen kökün ışıklarını iki kez sayar ve yanlış türü derler. */
function unlit(root: Object3D): Object3D[] {
  let lit = false;
  root.traverse((o) => { lit ||= o instanceof Light; });
  return lit ? root.children.flatMap(unlit) : [root];
}

/** Programları sıraya ver, henüz durum sorgulama. Işıklar hedef sahneden tek kez gelir. */
export function submit({ renderer, scene, camera }: GameContext, root: Object3D): void {
  const target = new WebGLRenderTarget(SIDE, SIDE, { type: HalfFloatType }), before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  for (const part of root === scene ? [scene] : unlit(root)) renderer.compile(part, camera, scene);
  renderer.setRenderTarget(before);
  target.dispose();
}

/** Gruplar yalnız derleme ve doku taraması içindir. Ağların sahnedeki yerleri değişmez. */
function visible(scene: Object3D): Group {
  const list = new Group();
  scene.traverseVisible((o) => { if (o instanceof Mesh) list.children.push(o); });
  return list;
}

/** Ekrana gelmeyen büyüler ilk kareye yük olmasın. */
export async function warmHidden(ctx: GameContext, gone: () => boolean): Promise<void> {
  const shown = new Set(visible(ctx.scene).children), rest = new Group();
  ctx.scene.traverse((o) => { if (o instanceof Mesh && !shown.has(o)) rest.children.push(o); });
  await frame();
  if (gone()) return;
  // Kadraj dışında kalan taş, yapı ve kişilerin renk ve gölge geçişleri.
  const samples = new Map<object, Mesh>();
  ctx.scene.traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh || (mesh instanceof InstancedMesh && mesh.material instanceof MeshLambertMaterial && mesh.castShadow))) return;
    const { currentProgram } = ctx.renderer.properties.get(mesh.material) as { currentProgram?: object };
    if (currentProgram && !samples.has(currentProgram)) samples.set(currentProgram, mesh);
  });
  for (const mesh of samples.values()) {
    await warmPart(ctx, mesh);
    if (gone()) return;
  }
  const { renderer } = ctx;
  const first = renderer.info.programs?.length ?? 0;
  const batch = new Group();
  for (let i = 0; i < rest.children.length; i += PIECE) {
    batch.children = rest.children.slice(i, i + PIECE);
    submit(ctx, batch);
    await frame();
    if (gone()) return;
  }
  await prepare(renderer, renderer.info.programs?.slice(first) ?? [], () => {}, frame);
  if (gone()) return;
  for (const _ of upload(ctx, rest)) { await frame(); if (gone()) return; }
}

/** Gölgelendiriciler sürücüde koşut derlenir. */
export async function compile(ctx: GameContext, root: Object3D, tick: (k: number) => void, pause?: () => Promise<void>): Promise<void> {
  const { renderer } = ctx, first = renderer.info.programs?.length ?? 0;
  submit(ctx, root);
  await prepare(renderer, renderer.info.programs?.slice(first) ?? [], tick, pause);
}

function* upload({ renderer }: GameContext, root: Object3D): Generator<void> {
  const found = new Set<Texture>();
  const keep = (v: unknown): void => { if (v instanceof Texture && !(v instanceof DepthTexture) && !v.isRenderTargetTexture && v.image) found.add(v); };
  root.traverse((o) => {
    const { material } = o as Partial<Mesh>;
    for (const m of Array.isArray(material) ? material : material ? [material] : []) {
      Object.values(m).forEach(keep);
      if (m instanceof ShaderMaterial) for (const u of Object.values(m.uniforms)) keep(u.value);
    }
  });
  for (const texture of found) {
    const saved = renderer.properties.get(texture) as { __version?: number };
    if (saved.__version !== texture.version) yield renderer.initTexture(texture);
  }
}

/** Işıklar ve `chosen` dışında her şeyi o çizimlik saklar; ışık sayısı değişmez. Dönen işlev geri açar. */
export function only(scene: Object3D, chosen: ReadonlySet<Object3D>): () => void {
  const hidden: [Object3D, number][] = [];
  scene.traverse((o) => { if (!(o instanceof Light) && !chosen.has(o)) { hidden.push([o, o.layers.mask]); o.layers.mask = 0; } });
  // Örnek, hem sahnede hem hazırlık kökünde olabilir ve iki kez gezilir: ilk kaydı kazansın diye sondan geri açılır.
  return () => { for (const [o, mask] of hidden.reverse()) o.layers.mask = mask; };
}

/** Güneşin en yakın gölge kademesi; her kare yeniden çizildiği için ısınmada bozulması görünmez. */
const nearShadow = (scene: Object3D): DirectionalLight | undefined => scene.children.find((o): o is DirectionalLight => o instanceof DirectionalLight && o.castShadow);

/** Ağları gölgeleriyle birlikte küçük bir hedefe, her seferinde bir avuç çizer. Her adımdan sonra sahne eski hâlindedir. */
function* draw({ renderer, scene, camera }: GameContext, root: Object3D): Generator<void> {
  const target = new WebGLRenderTarget(SIDE, SIDE, { type: HalfFloatType }), queue: Mesh[] = [], sun = nearShadow(scene);
  root.traverse((o) => { if (o instanceof Mesh) queue.push(o); });
  const program = (m: Material): object => (renderer.properties.get(m) as { currentProgram?: object }).currentProgram ?? m;
  while (queue.length) {
    const back = reveal(root), before = renderer.getRenderTarget(), apart = root !== scene && !root.parent;
    if (apart) scene.add(root);
    const chosen = new Set<Mesh>();
    let fresh = false;
    // Sürücü yeni programı ilk çizimde derler (onlarca ms): bir adıma en çok bir yeni program girer.
    while (queue.length && chosen.size < PIECE) {
      const next = [queue[0]!.material].flat().map(program).filter((p) => !drawn.has(p));
      if (next.length && fresh) break;
      for (const p of next) drawn.add(p);
      fresh ||= next.length > 0;
      chosen.add(queue.shift()!);
    }
    const show = only(scene, chosen);
    if (sun) sun.shadow.needsUpdate = true;
    renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(before);
    show();
    if (apart) root.removeFromParent();
    back();
    yield;
  }
  target.dispose();
}

/** Kökün altındaki her şey, gizli olanlar dâhil, görünmeden önce ekran kartında hazır olur. Kök sahnede olmayabilir.
 *  `playing`: oyun sürüyor; her yeni programdan sonra bir kare çıkar ki derlemeler aynı kareye birikmesin. */
export async function warmPart(ctx: GameContext, root: Object3D, tick: (k: number) => void = () => {}, playing = true): Promise<void> {
  if (!playing) {
    await Promise.all([compile(ctx, root, tick), inSlices(upload(ctx, root))]);
    return;
  }
  await compile(ctx, root, tick, frame);
  await frame();
  for (const _ of upload(ctx, root)) await frame();
  for (const _ of draw(ctx, root)) await frame();
}

/** Açılışta bütün sahne; son tam kare gölge türevlerini de derler. */
export async function warmAll(game: Game, tick: (k: number) => void, title = false): Promise<void> {
  if (title) {
    const { ctx } = game, list = visible(ctx.scene);
    const depths: Material[] = [];
    submit(ctx, list);
    submit(ctx, shadowList(list, depths));
    await Promise.all([
      prepare(ctx.renderer, ctx.renderer.info.programs?.slice() ?? [], (k) => tick(COMPILE * k)),
      inSlices(upload(ctx, list)),
    ]);
    game.advance(0);
    game.render();
    for (const m of depths) m.dispose();
    tick(1);
    return;
  }
  const { scene } = game.ctx, show = only(scene, new Set());
  // Boş kare: gölge haritaları ve resim geçişleri ilk ağdan önce kurulur.
  game.render();
  show();
  await breath();
  await warmPart(game.ctx, scene, (k) => tick(k * COMPILE), false);
  game.advance(0);
  // Gizli efektlerin ilk çizimi yalnız küçük doğrusal hedefe gider.
  const sun = nearShadow(scene);
  if (sun) sun.shadow.needsUpdate = true;
  warm(game.ctx, scene);
  game.render();
  tick(1);
}
