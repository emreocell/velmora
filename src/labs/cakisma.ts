/** node tools/cakisma.mjs dünyayı tarar. lab.html?lab=cakisma&yer=x,y,z&uzak=6&aci=1 aynı yere bakar. */
import { Vector3 } from 'three';
import type { GameContext, Lab, RegionId, Solid, Terrain } from '../contracts';
import { AirState } from '../core/atmosphere';
import { createEvents } from '../core/events';
import { createRng } from '../core/rng';
import { Solids } from '../core/solids';
import { Journey } from '../game/journey';
import { People } from '../game/people';
import { realPlaces } from '../game/places';
import { DETOUR, PEOPLE } from '../game/tuning';
import { QUESTS, REGION_NAMES } from '../story/quests';
import { EXTENT, PADS, regionAt } from '../world/layout';
import { Settlements } from '../world/settlements';
import { partInfo } from '../world/settlements/parts';
import { siteGround } from '../world/settlements/plan';
import { solidsOf, spanSolids } from '../world/settlements/solids';
import { HeightField } from '../world/terrain/field';
import { makeWorldUniforms } from '../world/terrain/light';
import { GroundMaps } from '../world/terrain/maps';
import { unpack } from '../world/terrain/packed';
import { makeRocks } from '../world/terrain/rocks';
import { planRoadside } from '../world/vegetation/roadside';
import { planScatter } from '../world/vegetation/scatter';
import { SHAPES } from '../world/vegetation/treeShape';
import { makeOverlay } from '../world/water/ice';

type Kind = 'part' | 'tree' | 'rock' | 'crag' | 'npc' | 'border';
interface Item {
  name: string; kind: Kind; shapes: Solid[]; region?: RegionId; site?: string; hours?: bigint;
  /** Merkezde taban yüksekliği. Eğimli parçanın gerçek tabanı ayrıca örneklenir. */
  base?: number; ground?: Ground; feet?: Vector3[]; held?: boolean;
}
interface Finding {
  a: string; b: string; x: number; y: number; z: number; region: string;
  type: 'iç içe' | 'havada' | 'gömülü'; depth: number; confidence: 'yüksek' | 'orta' | 'düşük';
  hour?: number; site?: string;
}
type Ground = Pick<Terrain, 'heightAt'>;
const SEED = 1, CELL = 8, VIEWS = 12, VIEW_APART = 4;
/** Metre. Hafif temas, duvar dibi, çit birleşimi, yükseltilmiş eşya ve temel payı. */
const TOUCH = 0.12, LEAN = 0.22, JOINT = 0.28, SUPPORT = 0.4, SINK = 0.24;
/** Kayanın altı bilerek gömülür. Kök, dal, yosun ve küçük döküntü gövde sayılmaz. */
const ROCK_SINK = 0.48, ROCK_CORE = 0.78, PEBBLE = 0.25, STEM = 0.09, ROCK_PAIR = 1.5;
const BLOCK_SINK = 0.9, PART_SINK = 0.35, WALL_HALF = 0.2, WATER_SUPPORT = 1;
const round = (n: number): number => Math.round(n * 100) / 100;
const reach = (s: Solid): number => s.radius ?? Math.hypot(s.halfX!, s.halfZ!);

/** İki dikdörtgeni her iki kutunun yerel eksenlerine izdüşürür. */
function axes(a: Solid, b: Solid): number {
  const yaw = a.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw), dx = b.x - a.x, dz = b.z - a.z;
  const u = Math.abs(dx * c - dz * s) - a.halfX!, v = Math.abs(dx * s + dz * c) - a.halfZ!;
  if (b.radius !== undefined) {
    const distance = u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v);
    return b.radius - distance;
  }
  const angle = (b.yaw ?? 0) - yaw, x = Math.abs(Math.cos(angle)), z = Math.abs(Math.sin(angle));
  return Math.min(b.halfX! * x + b.halfZ! * z - u, b.halfX! * z + b.halfZ! * x - v);
}

function depth(a: Solid, b: Solid): number {
  const y = Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom);
  if (y <= 0) return 0;
  if (a.radius !== undefined && b.radius !== undefined) return Math.min(y, a.radius + b.radius - Math.hypot(a.x - b.x, a.z - b.z));
  if (a.radius !== undefined) return Math.min(y, axes(b, a));
  if (b.radius !== undefined) return Math.min(y, axes(a, b));
  return Math.min(y, axes(a, b), axes(b, a));
}

const natural = (a: Item): boolean => a.kind === 'rock' || a.kind === 'crag';
const border = (a: Item): boolean => a.kind === 'border' || /\/(cit|duvar)/.test(a.name);
/** Birlikte örülen parçalar: buz ve bazalt kümeleri, rıhtım, döşeme ve saray kökleri. */
const seam = /\/(teras|gecit|merdiven|iskele|sahanlik|tas-cember|avlu-tasi|gotik-kemer)$/;
const palace = /\/(kok-gecit|dev-govde|saray)$/;
const reef = /\/(bazalt-|buz-[12])/;
function joined(a: Item, b: Item): boolean {
  if (reef.test(a.name) && /\/(bazalt-|muhur-|buz-|gemi-|fener$)/.test(b.name)) return true;
  if (palace.test(a.name) && palace.test(b.name)) return true;
  if (seam.test(a.name) && seam.test(b.name) && (a.held || b.held || a.name === b.name)) return true;
  if (a.name.endsWith('/gotik-kemer') && /\/(raf|yikik-duvar)$/.test(b.name)) return true;
  if (a.name.includes('/muhur-') && b.name.includes('/muhur-')) return true;
  // Temel, kapının önüne konan fıçı ve sandığın altına uzanır.
  return a.name === 'koy/duvar' && !!a.held && ((b.name === 'koy/duvar' && !!b.held) || /\/(sandik|fici)$/.test(b.name));
}
function allowance(a: Item, b: Item, s: Solid, t: Solid): number {
  if (a.hours && b.hours && !(a.hours & b.hours)) return Infinity;
  if (joined(a, b) || joined(b, a)) return Infinity;
  if (natural(a) && natural(b)) {
    if (a.kind === 'crag' || b.kind === 'crag') return Infinity;
    // Küçük kırık ana taşın dibine düşer. Benzer boyda iki taşın merkezleri çakışıyorsa bildir.
    return Math.max(reach(s), reach(t)) * ROCK_PAIR;
  }
  if (a.kind === 'npc' || b.kind === 'npc') return TOUCH;
  if (border(a) && border(b)) return JOINT;
  if (border(a) || border(b) || a.held || b.held) return LEAN;
  return TOUCH;
}

function finding(a: Item, b: Item | null, x: number, y: number, z: number, d: number, type: Finding['type']): Finding {
  const hours = (a.hours ?? -1n) & (b?.hours ?? -1n);
  const rough = natural(a) || (b && natural(b)) || reef.test(a.name) || (b && reef.test(b.name));
  const region = a.region ?? b?.region ?? regionAt(x, z);
  return { a: a.name, b: b?.name ?? 'zemin', x: round(x), y: round(y), z: round(z), region: region ? REGION_NAMES[region].tr : 'Kır',
    depth: round(d), type, confidence: rough ? 'düşük' : a.held || b?.held || border(a) || (b && border(b)) || d < JOINT ? 'orta' : 'yüksek',
    ...(a.site && a.site === b?.site && { site: a.site }),
    ...(hours > 0n && { hour: (hours.toString(2).length - 1) % 24 }) };
}

/** Yalnız aynı yapının orta güvenli birleşimleri. Derinleşirse yeniden incele. */
function knownReason(f: Finding): string | undefined {
  if (f.confidence !== 'orta' || f.type !== 'iç içe') return;
  const pair = (a: string, b: string): boolean => (f.a === a && f.b === b) || (f.a === b && f.b === a);
  const root = 'bolge/rootlibrary/', ship = 'bolge/froststrait/gemi-1';
  switch (f.site) {
    case 'kok-kutuphane':
      if (f.depth <= 4.8 && f.a !== f.b && [f.a, f.b].every((s) => /^bolge\/rootlibrary\/uzak-kule-[123]$/.test(s)))
        return 'Göl yatağındaki kule kalıntılarının yan kanatları birleşiyor.';
      if (f.depth <= 0.5 && pair(root + 'dev-govde', root + 'avlu-tasi')) return 'Kök avlu taşının arasından çıkıyor.';
      break;
    case 'harabe':
      if (f.depth <= 1 && (pair('koy/duvar-yikik', 'koy/duvar') || pair('koy/duvar-yikik', 'koy/harabe-kemer')))
        return 'Yıkık duvarın uçları harabe halkasındaki komşu taşa bağlı.';
      break;
    case 'eski-gozlemevi':
      if (f.depth <= 0.55 && pair('bolge/observatory/tas-cember', 'bolge/observatory/yarik-kubbe')) return 'Kubbe taş çembere oturuyor.';
      break;
    case 'uzak-enkaz':
      if (f.depth <= 1.15 && pair(ship, 'bolge/froststrait/kirik-direk')) return 'Kırık direk yatık enkazın bordasına yaslanıyor.';
      break;
    case 'sanna-gemisi':
      if (f.depth <= 0.3 && pair(ship, 'bolge/windteeth/kopru')) return 'İskele tahtasının ucu güverteye biniyor.';
      break;
    case 'ruzgar-koyu':
      if (f.depth <= 0.4 && pair('bolge/windteeth/dis-1', 'bolge/observatory/merdiven')) return 'Kulübenin basamakları kayaya bağlı.';
      break;
    case 'bati-raflari':
      if (f.depth <= 0.23 && (pair(root + 'kok-merdiven', root + 'gotik-kemer') || pair(root + 'kok-merdiven', root + 'sahanlik')))
        return 'Kök merdivenin üst ucu kemerli sahanlığa bağlı.';
  }
}

interface Piece { item: Item; shape: Solid; id: number }
/** Tabanın tamamı boşta mı? Eğimde tek köşenin toprağa girmesi gömülme sayılmaz. */
function groundIssue(a: Item, ground: Ground, near: (x: number, z: number) => Piece[]): Finding | null {
  if (a.base === undefined) return null;
  const s = a.shapes[0]!, feet = a.feet ?? [new Vector3(s.x, a.base, s.z)];
  const gaps = feet.map((p) => p.y - ground.heightAt(p.x, p.z)).sort((u, v) => u - v);
  const low = gaps[0]!, mid = gaps[Math.floor(gaps.length / 2)]!, at = feet[Math.floor(feet.length / 2)]!;
  const height = Math.max(...a.shapes.map((s) => s.top)) - a.base;
  const buried = Math.max(SINK, height * (reef.test(a.name) ? BLOCK_SINK : natural(a) ? ROCK_SINK : PART_SINK));
  if (!a.held && -mid > buried) return finding(a, null, at.x, at.y - mid, at.z, -mid, 'gömülü');
  if (low <= (a.held ? SUPPORT : TOUCH)) return null;
  for (const p of feet) for (const { item, shape } of near(p.x, p.z)) {
    if (item === a || item.kind === 'npc' || Math.abs(shape.top - p.y) > SUPPORT) continue;
    if (depth(shape, { x: p.x, z: p.z, bottom: shape.bottom, top: shape.top, radius: TOUCH }) > 0) return null;
  }
  return finding(a, null, at.x, at.y, at.z, low, 'havada');
}

export function inspect(items: Item[], ground: Ground): Finding[] {
  const cells = new Map<string, Piece[]>(), pairs = new Map<number, Finding>();
  const cell = (v: number): number => Math.floor(v / CELL);
  const near = (x: number, z: number): Piece[] => cells.get(`${cell(x)},${cell(z)}`) ?? [];
  // Aynı iki nesnenin farklı kutuları ve komşu hücreler tek sonuç verir.
  items.forEach((item, id) => {
    for (const shape of item.shapes) {
      const r = reach(shape), piece = { item, shape, id };
      for (let i = cell(shape.x - r); i <= cell(shape.x + r); i++) for (let j = cell(shape.z - r); j <= cell(shape.z + r); j++) {
        const key = `${i},${j}`, list = cells.get(key) ?? [];
        for (const p of list) {
          if (p.id === id) continue;
          const a = p.shape, b = shape, d = depth(a, b), pair = p.id * items.length + id;
          if (d <= allowance(p.item, item, a, b) || d <= (pairs.get(pair)?.depth ?? 0)) continue;
          const t = reach(a) / (reach(a) + r);
          pairs.set(pair, finding(p.item, item, a.x + (b.x - a.x) * t, (Math.max(a.bottom, b.bottom) + Math.min(a.top, b.top)) / 2, a.z + (b.z - a.z) * t, d, 'iç içe'));
        }
        list.push(piece); cells.set(key, list);
      }
    }
  });
  const out = [...pairs.values()];
  for (const item of items) {
    const issue = groundIssue(item, item.ground ?? ground, near);
    if (issue) out.push(issue);
  }
  const score = { yüksek: 3, orta: 2, düşük: 1 };
  return out.sort((a, b) => score[b.confidence] - score[a.confidence] || b.depth - a.depth);
}

/** Yerleşim ve buz aynı sırayla kurulur (app/world, world/water). Katıların yeraltı uzantısı modele dahil değil. */
function houses(homes: Settlements, terrain: Terrain): Item[] {
  const items: Item[] = [];
  for (const { data, placed } of homes.sites) {
    const region = data.region, ground = siteGround(terrain, data);
    for (const p of placed) {
      if (p.deck) continue;
      const shapes = solidsOf(p);
      if (!shapes.length) continue;
      for (const s of shapes) s.bottom = Math.max(p.y, s.bottom);
      const [x0, x1, z0, z1] = partInfo(p.part).foot, feet: Vector3[] = [];
      for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, (z0 + z1) / 2, z1]) feet.push(new Vector3(x, 0, z).applyMatrix4(p.matrix));
      const floating = p.held && (/\/muhur-/.test(p.part) || terrain.waterAt(p.x, p.z) >= p.y - WATER_SUPPORT);
      items.push({ name: p.part, kind: 'part', region, site: data.id, shapes, held: p.held, ground, feet, base: floating ? undefined : p.y });
    }
    for (const span of data.spans ?? []) items.push({ name: span.part, kind: 'part', region, site: data.id, held: true, shapes: spanSolids(span) });
  }
  return items;
}

/** Durakları halkın kendi yer açma kuralıyla al. Oyuncu uzakta olduğundan model gerekmez. */
function stops(terrain: Terrain, solids: Solids): Item[] {
  const atmosphere = new AirState(), journey = new Journey(createEvents()), far = new Vector3(EXTENT, 0, EXTENT);
  const ctx: Pick<GameContext, 'terrain' | 'solids' | 'atmosphere'> = { terrain, solids, atmosphere };
  const people = new People({ ctx: ctx as GameContext, journey, places: realPlaces, body: () => { throw new Error('Durak için model istenemez'); } });
  const seen = new Map<string, Item>();
  let elapsed = 0;
  for (const phase of ['başlangıç', 'gelgit', 'taç', 'son']) {
    if (phase === 'gelgit') {
      journey.state.flags.push('sky.torn');
      for (const q of QUESTS) if (q.id !== 'tide' && q.id !== 'heart') journey.state.step[q.id] = q.steps.length;
    }
    if (phase === 'taç') {
      journey.state.step.tide = QUESTS.find((q) => q.id === 'tide')!.steps.length;
      journey.state.step.heart = QUESTS.find((q) => q.id === 'heart')!.steps.length;
    }
    if (phase === 'son') journey.state.flags.push('sky.complete');
    journey.state = { ...journey.state }; journey.version++; people.reset();
    for (let h = 0; h < 24; h++) {
      const bit = 1n << BigInt(elapsed++);
      atmosphere.hour = h; people.update(0, 0, far);
      for (const { npc, goal: { x, y, z }, around } of people.list) {
        if (!around) continue;
        const key = `${npc.id}/${x}/${y}/${z}`, old = seen.get(key);
        if (old) { old.hours! |= bit; continue; }
        seen.set(key, { name: `halk/${npc.id}`, kind: 'npc', hours: bit, base: y, shapes: [{ x, z, bottom: y, top: y + PEOPLE.tall, radius: DETOUR.body }] });
      }
    }
  }
  people.dispose(); journey.dispose();
  return [...seen.values()];
}

/** app/world patika payı ve world/realm yapı çevresi. */
const PATHS_REACH = 12, PAD_MARGIN = 3;
async function wild(terrain: HeightField, maps: GroundMaps, homes: Settlements, solids: Solids): Promise<Item[]> {
  const rng = createRng(SEED), pressed = homes.ground({ sample: () => 0 });
  for (const { data } of homes.sites) maps.press((x, z) => pressed.sample('road', x, z), ...data.centre, data.radius + PATHS_REACH);
  const keep = (x: number, z: number): number => {
    let k = 1;
    for (const p of PADS) if (Math.abs(x - p.x) < p.r + PAD_MARGIN && Math.abs(z - p.z) < p.r + PAD_MARGIN)
      k = Math.min(k, Math.max(0, Math.hypot(x - p.x, z - p.z) - p.r) / PAD_MARGIN);
    return k * homes.keepAt(x, z);
  };
  const side = planRoadside(terrain, maps, keep, rng.fork('yol kenarı'));
  const plan = await planScatter({ terrain, rng, atmosphere: new AirState() }, {
    area: { x: -EXTENT / 2, z: -EXTENT / 2, size: EXTENT }, landmarks: homes.trees,
    maps: { sample: (k, x, z) => maps.sample(k, x, z) * (k === 'wheat' ? homes.keepAt(x, z) : 1) },
    pickRegion: maps.pickRegion.bind(maps), keep: (x, z) => side.taken(x, z) ? 0 : keep(x, z),
  });
  for (const s of [...plan.solids, ...side.solids]) solids.add(s);
  const items: Item[] = [];
  for (const s of side.solids) {
    const base = terrain.heightAt(s.x, s.z);
    items.push({ name: s.halfZ! > WALL_HALF ? 'yol/duvar' : 'yol/cit', kind: 'border', base, shapes: [{ ...s, bottom: base }] });
  }
  for (const { x, y, z, kind, scale } of plan.trees) {
    const shape = SHAPES[kind], stone = shape.form === 'stone', radius = (stone ? shape.crown[2] * 0.85 : shape.trunk) * scale;
    if (radius < STEM) continue;
    const base = y ?? terrain.heightAt(x, z);
    items.push({ name: `ağaç/${kind}`, kind: stone ? 'rock' : 'tree', base, shapes: [{ x, z, bottom: base, top: base + shape.crownY * scale, radius }] });
  }
  for (const p of [...plan.rocks, ...side.rocks]) {
    const [w, h, l] = p.size, radius = Math.min(w, l) * ROCK_CORE;
    if (radius < PEBBLE || p.look === 'drift' || p.look === 'cushion') continue;
    const y = p.y ?? terrain.heightAt(p.x, p.z) + h * (1 - 2 * (p.sink ?? 0.3));
    items.push({ name: `kaya/${p.look ?? 'stone'}`, kind: 'rock', base: y - h, shapes: [{ x: p.x, z: p.z, bottom: y - h, top: y + h, radius }] });
  }
  const cliffs = makeRocks(terrain, rng.fork('terrain').fork('rocks'), makeWorldUniforms());
  for (const { r, ...c } of cliffs.colliders) {
    solids.add({ ...c, radius: r });
    items.push({ name: 'kayalık', kind: 'crag', shapes: [{ ...c, radius: r }] });
  }
  cliffs.dispose();
  return items;
}

export async function scan(heights: ArrayBuffer, layers: ArrayBuffer) {
  const terrain = new HeightField(await unpack(heights)), maps = new GroundMaps(await unpack(layers));
  const homes = new Settlements(terrain), solids = new Solids();
  for (const s of homes.solids) solids.add(s);
  terrain.overlay = makeOverlay(terrain, createRng(SEED).fork('ice')).overlay;
  const items = [...houses(homes, terrain), ...await wild(terrain, maps, homes, solids), ...stops(terrain, solids)];
  maps.dispose();
  const counts: Record<Kind, number> = { tree: 0, rock: 0, crag: 0, border: 0, npc: 0, part: 0 };
  for (const item of items) counts[item.kind]++;
  const findings: Finding[] = [], known: (Finding & { reason: string })[] = [], worst: Finding[] = [];
  for (const f of inspect(items, terrain)) {
    const reason = knownReason(f);
    if (reason) known.push({ ...f, reason });
    else findings.push(f);
  }
  for (const f of findings) {
    if (worst.some((other) => Math.hypot(other.x - f.x, other.z - f.z) < VIEW_APART)) continue;
    worst.push(f);
    if (worst.length === VIEWS) break;
  }
  const queries = worst.map((f) => `yer=${f.x},${f.y},${f.z}&uzak=${Math.max(4, Math.min(26, f.depth * 4))}&saat=${f.hour ?? 16}`);
  return { seed: SEED, counts, findings, known, queries };
}

export function shotAt(query: URLSearchParams) {
  const number = (s: string): number => s.trim() ? Number(s) : NaN;
  const [x, y, z, ...rest] = (query.get('yer') ?? '11.08,25.23,524.44').split(',').map(number);
  const angle = number(query.get('aci') ?? '-1'), distance = number(query.get('uzak') ?? '4'), hour = number(query.get('saat') ?? '16');
  if (rest.length || ![x, y, z, angle, distance, hour].every(Number.isFinite) ||
      Math.max(Math.abs(x), Math.abs(z)) > EXTENT / 2 + 100 || Math.abs(y) > 600 ||
      distance < 1 || distance > 100 || hour < 0 || hour >= 24) throw new Error('Geçersiz çekim konumu veya saat');
  return { x, y, z, angle, distance, hour };
}

/** Serbest kamerayı gerçek oyun sahnesine kurar. Konuşma örneğinde aynı girdi her seferinde aynı anda gelir. */
const lab: Lab = {
  duration: 12,
  async start(host) {
    const { query } = host, chat = query.has('konusma');
    const { x, y, z, angle, distance, hour } = shotAt(query);
    if (chat) {
      const { default: game } = await import('./oyun');
      const run = await game.start({ ...host, query: new URLSearchParams({ an: 'konusma', seed: String(SEED) }) });
      const { __oyun: app } = window as unknown as { __oyun: import('../app').App };
      app.player.rig.calm = query.has('azalt') ? 1 : 0;
      return { ...run, update(dt: number, t: number) {
        if (t > 1.5 && t <= 2.2) app.game.input.turn(dt, -dt / 2);
        run.update(dt, t);
      } };
    }
    const [{ Painter }, { openWorld }, { openFolk }] = await Promise.all([import('../render'), import('../app/world'), import('../app/folk')]);
    const { ctx } = host;
    Object.assign(ctx, { rng: createRng(SEED), atmosphere: new AirState() });
    ctx.atmosphere.hour = hour;
    const painter = new Painter(ctx), world = await openWorld(ctx, painter, { x, z }, SEED);
    Object.assign(ctx, { terrain: world.terrain });
    const eye: [number, number, number] = [x + distance * Math.sin(angle), y + distance * 0.65, z + distance * Math.cos(angle)];
    eye[1] = Math.max(eye[1], world.terrain.heightAt(eye[0], eye[2]) + 1);
    host.setView(eye, [x, y, z], 48);
    await painter.init();
    for (const part of world.parts) await part.init?.(ctx);
    await world.homes.rest();
    const people = new People({ ctx, journey: new Journey(ctx.events), places: realPlaces, body: await openFolk(ctx) });
    const update = (dt: number, time: number): void => {
      people.update(dt, time, ctx.camera.position);
      painter.update(dt, time);
      for (const part of world.parts) part.update?.(dt, time);
    };
    const reset = (): void => { world.snap(); painter.reset(); update(0, 0); };
    reset();
    while (people.loading || !world.homes.settled) {
      await new Promise(requestAnimationFrame);
      world.homes.update(0, 0);
    }
    reset();
    return { update, reset, render: () => painter.render() };
  },
};
export default lab;
