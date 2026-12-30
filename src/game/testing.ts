import { readFile } from 'node:fs/promises';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
/** Testlerin ortak düzeneği: ekransız gerçek oyun, gerçek harita ve onu oynayan robot. */
import { Group, Object3D, PerspectiveCamera, Scene, Texture, Vector3, type WebGLRenderer } from 'three';
import { expect } from 'vitest';
import { stubCanvas } from '../combat/testkit';
import type { Damage, GameContext, Terrain } from '../contracts';
import { Game } from '../core/game';
import { MAX_FRAME } from '../core/loop';
import { createSave, type Save } from '../core/save';
import { Player } from '../player';
import type { HeroBody } from '../player/figure';
import { CliffCrane } from '../creatures/cliff-crane';
import { Glassback } from '../creatures/glassback';
import { FrostStag } from '../creatures/frost-stag';
import { LastGuardian } from '../creatures/last-guardian';
import { RootMother } from '../creatures/root-mother';
import { LINES } from '../story/quests';
import { fill } from '../config';
import { CHOICES, LETTERS } from '../story/choices';
import { DIALOGUE } from '../story/dialogue';
import type { Choices, LineId } from '../story/types';
import { setTide } from '../world/ebb/tide';
import { testField } from '../world/layout/testWorld';
import { Settlements } from '../world/settlements';
import { pictureless } from '../creatures/koruyucu/testkit';
import type { CoveParts, Sea } from './cove';
import { GuardianFoe } from './guardian';
import { withUpdraft } from './nature';
import { GameFlow } from '.';
import { Robot } from './robot';

export const ORDERS: LineId[][] = LINES.flatMap((a) => LINES.filter((b) => b !== a).map((b) => [a, b, LINES.find((c) => c !== a && c !== b)!]));
/** Seçimlerin bütün yolları: iki mektup, üç cevap. */
export const PICKS: Required<Choices>[] = CHOICES.letters.options.flatMap((l) => CHOICES.answer.options.map((a) => ({ letters: l.id, answer: a.id }) as Required<Choices>));
/** Oyun içi en uzun süre, sn. */
const PATIENCE = 2400;

/** Çizmeyen ekran kartı: sorulan yeteneği söyler, gerisini yutar. */
const KNOWN: Record<string, unknown> = { extensions: { has: () => false }, capabilities: { isWebGL2: true, maxTextureSize: 4096, getMaxAnisotropy: () => 1 }, domElement: { width: 640, height: 360 }, getRenderTarget: () => null };
const DUMB = new Proxy(KNOWN, { get: (t, k) => (k in t ? t[k as string] : () => undefined) }) as unknown as WebGLRenderer;
const bareBody = (player: () => Player): HeroBody => ({
  object: new Object3D(), update() {}, settle() {}, hold() {}, dispose() {},
  tail: (out) => out.copy(player().position), tip: (out) => out.copy(player().position).add(new Vector3(0, 1.2, 0)),
});
export const memory = (): { storage: Map<string, string>; save(): Save } => {
  const storage = new Map<string, string>();
  return { storage, save: () => createSave({ getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, v), removeItem: (k) => void storage.delete(k) }) };
};
/** Koruyucunun gerçek modeli diskten okunur; dokuları olmadan. */
const bodies = new Map<string, Promise<ArrayBuffer>>();
async function loadBody(url: string): Promise<Group> {
  const path = `public/${url.slice(url.indexOf('models/'))}`, file = bodies.get(path) ?? readFile(path).then(pictureless);
  bodies.set(path, file);
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await file, '')).scene;
}
/** Oyundaki koruyucuların kendisi. */
export const keepers = async (ctx: GameContext): Promise<Record<string, GuardianFoe | undefined>> => {
  (globalThis as { Path2D?: unknown }).Path2D ??= class {};
  const boxed = Object.create(ctx, { loadModel: { value: loadBody } }) as GameContext, dragon = new GuardianFoe(boxed, new LastGuardian());
  const all = { 'cliff-crane': new GuardianFoe(boxed, new CliffCrane()), 'frost-stag': new GuardianFoe(boxed, new FrostStag()), 'root-mother': new GuardianFoe(boxed, new RootMother()), 'last-guardian-storm': dragon, 'last-guardian-crown': dragon };
  await Promise.all(Object.values(all).map((k) => k.prepare()));
  return all;
};
/** Gerçek gelgit, gerçek Camsırt; Suskun ve ışık görünmez. */
const coveHere = async (): Promise<Required<CoveParts>> => {
  let tide = 1, light: Sea['light'] = null;
  const put = (): void => setTide(tide, 0, light), sea: Sea = { get tide() { return tide; }, set tide(v) { tide = v; put(); }, get light() { return light; }, set light(v) { light = v; put(); } };
  const model = await loadBody('models/camsirt/camsirt.glb'), bare = { color: new Texture(), share: new Texture() }, still = () => ({ object: new Group(), update() {}, dispose() {} });
  put();
  return { sea, whale: (ctx, berth) => new Glassback(ctx, clone(model), bare, berth), hush: still, light: () => ({ ...still(), dark: true }) };
};
let land: Promise<Terrain> | null = null, homes: Settlements | null = null;
/** Son açılan oyunun yerleşimleri. */
export const settled = (): Settlements => homes!;

export async function open(save: Save, order: LineId[] = ORDERS[0]!, picks?: Required<Choices>) {
  stubCanvas();
  const game = new Game({ renderer: DUMB, scene: new Scene(), camera: new PerspectiveCamera(50, 16 / 9, 0.1, 4000), seed: 1, save });
  game.provide('terrain', await (land ??= testField()));
  for (const s of (homes ??= new Settlements(game.ctx.terrain)).solids) game.solids.add(s);
  const player: Player = new Player(game), nothing = () => ({ object: new Object3D(), update() {}, dispose() {} });
  const guard = await keepers(game.ctx), cove = await coveHere();
  const flow: GameFlow = new GameFlow(game, player, { body: nothing, prop: nothing, cove, spawner: { spawn: (_, { kind, at, yaw, calmed = false, tier }) => guard[kind]?.wake(kind, at, yaw, calmed, tier) ?? null } });
  game.nature = withUpdraft(() => flow.bells.rising);
  await game.systems.add(flow);
  await game.systems.add(player);
  player.wear(bareBody(() => player));
  flow.begin();
  const robot = new Robot(flow, game.input, order, picks);
  /** Koşul sağlanana kadar oynar; geçen oyun süresini verir. */
  const until = (stop: () => boolean, seconds = PATIENCE, dt = MAX_FRAME): number => {
    let t = 0;
    for (; t < seconds && !stop(); t += dt) { robot.step(dt); game.advance(dt); }
    return t;
  };
  return { game, player, flow, robot, until };
}

/** Adımları oynanmış sayar; oynamadan o adıma gelir. */
export function skipTo({ game, flow }: Awaited<ReturnType<typeof open>>, step: string): void {
  const { events } = game.ctx;
  for (let need = flow.journey.needs[0]; need && `${need.quest.id}.${need.step}` !== step; need = flow.journey.needs[0]) {
    const { when } = need;
    if (when.on === 'talk') events.emit('story:talk', { npc: when.npc });
    else if (when.on === 'collect') events.emit('story:collect', { item: when.item });
    else if (when.on === 'region') events.emit('region:enter', { region: when.region });
    else if (when.on === 'flag') events.emit('story:flag', { flag: when.flag });
    else events.emit('combat:death', { target: { kind: when.target, position: flow.player.position } as never });
  }
  // Atlanan ödüller törensiz verilir.
  flow.journey.talks.length = 0; flow.cove.settle(); (flow as unknown as { gear: { settle(): void } }).gear.settle();
  game.advance(MAX_FRAME);
}
/** İstenen adıma kadar oynar. */
export const playTo = async (step: string, save = memory().save(), order?: LineId[]) => {
  const s = await open(save, order);
  s.until(() => (s.robot.log[s.robot.log.length - 1] ?? '').split(' ').includes(step) && !s.flow.journey.blocking);
  return s;
};
/** Robot hikâyeyi bu sırayla ve bu seçimlerle sonuna kadar oynar; duydukları seçtiklerine uyar. */
export async function playThrough(order: LineId[], picks: Required<Choices>): Promise<void> {
  const { flow, robot, until } = await open(memory().save(), order, picks), seconds = until(() => robot.finished), { journey, view } = flow;
  expect(journey.has('sky.complete'), `${robot.log.at(-1)} @${seconds.toFixed(0)}`).toBe(true);
  expect(journey.lines).toEqual(order);
  expect(view.finale).toMatchObject({ firstLine: order[0] });
  expect(view.finale!.line.length).toBeGreaterThan(20);
  expect(view.finale!.spells.length).toBeGreaterThan(1);
  expect(flow.seal).toBe(1);
  expect(journey.state).toMatchObject(picks);
  const heard = new Set(robot.heard.map((l) => l.tr)), told = (id: string): boolean => DIALOGUE[id]!.every((l) => heard.has(fill(l.text.tr)) || heard.has(l.text.tr));
  for (const id of LETTERS) expect(told(id), id).toBe(picks.letters === 'read');
  for (const { id } of CHOICES.letters.options) for (const part of ['cove.letters', 'reunion']) expect(told(`${part}.${id}`), `${part}.${id}`).toBe(id === picks.letters);
  for (const { id } of CHOICES.answer.options) expect(told(`answer.${id}`), id).toBe(id === picks.answer);
}
export const hurt = (amount: number): Damage => ({ amount, element: null, weapon: null, stagger: 0.2, source: 'enemy', point: new Vector3(), dir: new Vector3(1, 0, 0) });
export const blow = (amount: number, element: Damage['element'] = null): Damage => ({ ...hurt(amount), element, source: 'player' });
