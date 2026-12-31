/** Isınma: gölgelendirici, doku ve ağ ekran kartına parça parça iner; arada kare çizilir, ilk görünüşte oyun takılmaz. */
import { Color, Group, DepthTexture, DirectionalLight, HalfFloatType, InstancedMesh, Light, Mesh, MeshLambertMaterial, Points, ShaderMaterial, SkinnedMesh, Texture, TextureUtils, WebGLRenderTarget, type Material, type Object3D } from 'three';
import type { Combatant, GameContext } from '../contracts';
import { breath } from '../core/assets';
import type { Game } from '../core/game';
import { Instances } from '../creatures/koruyucu/effects';
import { prepare, shadowList } from '../render/prepare';
import { reveal, warm } from '../fx/warm';

/** Kesintisiz hazırlık bu kadar sürer, sonra bir kare çizilir. */
const SLICE_MS = 8;
/** Tek seferde ekran kartına inen ağ sayısı. */
const PIECE = 16;
const UPLOAD_BYTES = 4 * 1024 * 1024;
/** İstenen gövdeyi bir koşu boyunca görünmez bırakma. */
const WAIT_MS = 850, HERO_RANGE = 50, THREAT_RANGE = 24, STILL = 0.02;
/** Yeni malzeme ağırlıklı gruplar (özellikle yaratıklar) sürücüyü tek karede doldurmasın. */
const COMPILE_BATCH = 2;
const HIDDEN_MS = 100;
/** Program türü hedefe bağlıdır: sahne ekrana değil yarım kayan noktalı tuvale çizilir. */
const SIDE = 8;
const WHITE = new Color();
/** Isınmada derlemenin payı; kalanı ilk çizimdir. */
const COMPILE = 0.7;

export { breath };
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

/** Büyük aktarımlar bir sonraki kareye sarkabilir. Sürücüyü eşzamanlı beklemeden
 * önceki iş bittiğinde kuyruktaki bir sonraki parçaya geç. */
async function drain({ renderer }: GameContext, pause: () => Promise<void>): Promise<void> {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return pause();
  gl.flush();
  try {
    await pause();
    while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
      // Sürücünün yanıtını yüksek öncelikli yield döngüsüyle aç bırakma.
      if (pause === breath) await new Promise<void>((next) => setTimeout(next));
      else await pause();
    }
  } finally { gl.deleteSync(fence); }
}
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
  const parts = root === scene ? [scene] : unlit(root);
  if (parts.length === 1) renderer.compile(parts[0]!, camera, scene);
  else if (parts.length) {
    // Her compile hedef sahnenin bütün ışıklarını yeniden tarar.
    const batch = new Group(); batch.children = parts;
    renderer.compile(batch, camera, scene);
  }
  renderer.setRenderTarget(before);
  target.dispose();
}

/** Gruplar yalnız derleme ve doku taraması içindir. Ağların sahnedeki yerleri değişmez. */
function visible(scene: Object3D): Group {
  const list = new Group();
  scene.traverseVisible((o) => { if (o instanceof Mesh) list.children.push(o); });
  return list;
}

/** Kadraj dışındaki taş, yapı ve kişiler için program başına tek örnek. */
function samplesForTitle(ctx: GameContext): Mesh[] {
  const samples = new Map<object, Mesh>();
  ctx.scene.traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh || (mesh instanceof InstancedMesh && mesh.material instanceof MeshLambertMaterial && mesh.castShadow))) return;
    const { currentProgram } = ctx.renderer.properties.get(mesh.material) as { currentProgram?: object };
    if (currentProgram && !samples.has(currentProgram)) samples.set(currentProgram, mesh);
  });
  return [...samples.values()];
}

/** Derlenen program başına tek ağ. Örnekler gerçek ebeveynlerinden ayrılmaz. */
function examples({ renderer }: GameContext, root: Object3D): Group {
  const list = new Group(), programs = new Set<object>();
  root.traverse((mesh) => {
    if (!(mesh instanceof Mesh || mesh instanceof Points)) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const { currentProgram: p, uniformsList } = renderer.properties.get(m) as { currentProgram?: object; uniformsList?: unknown };
      if (!p || uniformsList || drawn.has(p) || programs.has(p)) continue;
      programs.add(p);
      list.children.push(mesh);
      break;
    }
  });
  return list;
}

/** İlk asa atışı, elementler ve sahneye doğrudan bağlı görevler (çan, sayfa, halat). */
export async function warmEffects(ctx: GameContext, gone: () => boolean): Promise<void> {
  await frame();
  if (gone()) return;
  const effects = new Group();
  for (const o of ctx.scene.children) {
    if (o.name === 'odul-isigi' || ((o instanceof Mesh || o instanceof Points) && o.material instanceof ShaderMaterial)) effects.children.push(o);
    else if (o.name === 'spells') effects.children.unshift(o);
  }
  const samples = examples(ctx, effects);
  for (const _ of upload(ctx, samples)) { await drain(ctx, frame); if (gone()) return; }
  for (const _ of draw(ctx, samples)) { await drain(ctx, frame); if (gone()) return; }
}

/** Görünmeyen diğer parçaların dokuları başlıktan sonra iner. */
export async function warmHidden(ctx: GameContext, gone: () => boolean): Promise<void> {
  const shown = new Set(visible(ctx.scene).children), rest = new Group();
  ctx.scene.traverse((o) => { if (o instanceof Mesh && !shown.has(o)) rest.children.push(o); });
  await frame();
  if (gone()) return;
  for (const _ of upload(ctx, rest)) { await drain(ctx, frame); if (gone()) return; }
}

/** Gölgelendiriciler sürücüde koşut derlenir. */
export async function compile(ctx: GameContext, root: Object3D, tick: (k: number) => void, pause?: () => Promise<void>): Promise<void> {
  if (pause && root instanceof Group && root.children.length > COMPILE_BATCH) {
    const parts = root.children.slice(), batch = new Group();
    for (let i = 0; i < parts.length; i += COMPILE_BATCH) {
      batch.children = parts.slice(i, i + COMPILE_BATCH);
      await compile(ctx, batch, (k) => tick((i + k * batch.children.length) / parts.length), pause);
      if (i + COMPILE_BATCH < parts.length) await pause();
    }
    return;
  }
  const { renderer } = ctx, first = renderer.info.programs?.length ?? 0;
  submit(ctx, root);
  await prepare(renderer, renderer.info.programs?.slice(first) ?? [], tick, pause);
}

function textureBytes(t: Texture): number {
  const { width, height, depth = 1 } = t.image as { width: number; height: number; depth?: number };
  const levels = t.generateMipmaps ? 1 + Math.floor(Math.log2(Math.max(width, height))) : Math.max(1, t.mipmaps?.length ?? 0);
  let bytes = 0;
  for (let i = 0; i < levels; i++) {
    bytes += TextureUtils.getByteLength(Math.max(1, width >> i), Math.max(1, height >> i), t.format, t.type) * depth;
  }
  return bytes;
}

/** Tek parçada inen atlas için oyuncunun durduğu, düşmansız bir kare ara. */
function* quiet({ combat, camera }: GameContext): Generator<void> {
  const near: Combatant[] = [], hero = combat.query(camera.position, HERO_RANGE, 'player', near)[0];
  if (!hero) return;
  const last = hero.position.clone(), until = performance.now() + WAIT_MS;
  do {
    yield;
    if (last.distanceToSquared(hero.position) <= STILL * STILL && !combat.query(hero.position, THREAT_RANGE, 'enemy', near).length) break;
    last.copy(hero.position);
  } while (performance.now() < until);
}

function* upload(ctx: GameContext, root: Object3D, playing = true): Generator<void> {
  const { renderer } = ctx;
  const found = new Set<Texture>();
  const keep = (v: unknown): void => { if (v instanceof Texture && !(v instanceof DepthTexture) && !v.isRenderTargetTexture && v.image) found.add(v); };
  root.traverse((o) => {
    const { material } = o as Partial<Mesh>;
    for (const m of Array.isArray(material) ? material : material ? [material] : []) {
      Object.values(m).forEach(keep);
      if (m instanceof ShaderMaterial) for (const u of Object.values(m.uniforms)) keep(u.value);
    }
  });
  let batch = 0;
  for (const texture of found) {
    const saved = renderer.properties.get(texture) as { __version?: number };
    if (saved.__version === texture.version) continue;
    const bytes = textureBytes(texture);
    if (batch && batch + bytes > UPLOAD_BYTES) { yield; batch = 0; }
    if (playing && bytes > UPLOAD_BYTES) yield* quiet(ctx);
    if (saved.__version === texture.version) continue;
    renderer.initTexture(texture);
    batch += bytes;
  }
  if (batch) yield;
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
  const target = new WebGLRenderTarget(SIDE, SIDE, { type: HalfFloatType }), queue: (Mesh | Points)[] = [], sun = nearShadow(scene);
  root.traverse((o) => { if (o instanceof Mesh || o instanceof Points) queue.push(o); });
  const program = (m: Material): object => (renderer.properties.get(m) as { currentProgram?: object }).currentProgram ?? m;
  try {
    while (queue.length) {
      const chosen = new Set<Mesh | Points>();
      let fresh = false;
      // Sürücü ilk çizimde derleyebilir. Bir adımda en çok bir yeni program.
      while (queue.length && chosen.size < PIECE) {
        const next = [queue[0]!.material].flat().map(program).filter((p) => !drawn.has(p));
        if (next.length && fresh) break;
        for (const p of next) drawn.add(p);
        fresh ||= next.length > 0;
        chosen.add(queue.shift()!);
      }
      const back = reveal(root), before = renderer.getRenderTarget(), apart = root !== scene && !root.parent;
      if (apart) scene.add(root);
      const show = only(scene, chosen);
      try {
        if (sun) sun.shadow.needsUpdate = true;
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
      } finally {
        renderer.setRenderTarget(before);
        show();
        if (apart) root.removeFromParent();
        back();
      }
      yield;
    }
  } finally { target.dispose(); }
}

/** Kökün altındaki her şey, gizli olanlar dâhil, görünmeden önce ekran kartında hazır olur. Kök sahnede olmayabilir.
 *  `playing`: oyun sürüyor; her yeni programdan sonra bir kare çıkar ki derlemeler aynı kareye birikmesin. */
export async function warmPart(ctx: GameContext, root: Object3D, tick: (k: number) => void = () => {}, playing = true, retain?: (shadows: Group) => void): Promise<void> {
  // Taş halkalar, kökler ve mühürler ilk put çağrısında renk alır. Derinlik programı da buna bağlı.
  root.traverse((o) => {
    if (o instanceof Instances && !o.instanceColor) o.setColorAt(0, WHITE);
  });
  if (!playing) {
    await Promise.all([compile(ctx, root, tick), inSlices(upload(ctx, root, false))]);
    return;
  }
  const depths: Material[] = [];
  try {
    await compile(ctx, root, tick, frame);
    await frame();
    const shadows = shadowList(root, depths);
    if (shadows.children.length) await compile(ctx, shadows, () => {}, frame);
    await frame();
    for (const _ of upload(ctx, root)) await drain(ctx, frame);
    for (const _ of draw(ctx, root)) await drain(ctx, frame);
    retain?.(shadows);
  } finally { for (const m of depths) m.dispose(); }
}

/** Derleme başlıkla örtüşür. Gölge haritaları kurulmadan çizime geçme. */
export async function warmEarly(ctx: GameContext, root: Object3D, title: Promise<void>): Promise<void> {
  await Promise.all([compile(ctx, root, () => {}), title]);
  for (const _ of upload(ctx, root, false)) await drain(ctx, breath);
  for (const _ of draw(ctx, root)) await drain(ctx, breath);
}

/** Açılışta bütün sahne; son tam kare gölge türevlerini de derler. */
export async function warmAll(game: Game, tick: (k: number) => void, title = false, mark?: (step: string) => void): Promise<void> {
  if (title) {
    const { ctx } = game, list = visible(ctx.scene);
    const depths: Material[] = [];
    submit(ctx, ctx.scene);
    submit(ctx, shadowList(list, depths)); mark?.('programlar');
    await Promise.all([
      prepare(ctx.renderer, ctx.renderer.info.programs?.slice() ?? [], (k) => tick(COMPILE * k)),
      inSlices(upload(ctx, list, false)),
    ]);
    mark?.('derleme ve aktarım');
    // İlk tam çizim, örneklerin okuyacağı gölge haritalarını kurar.
    game.advance(0);
    game.render();
    await drain(ctx, breath);
    mark?.('ilk çizim');
    // Renk ve gölge programlarının ilk kullanımı aynı kareye yığılmasın.
    for (const mesh of samplesForTitle(ctx)) {
      await inSlices(upload(ctx, mesh, false));
      for (const _ of draw(ctx, mesh)) await drain(ctx, breath);
    }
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
