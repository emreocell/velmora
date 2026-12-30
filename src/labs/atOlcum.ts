/** `lab=surus&karsilastir=0,2`: satır numaraları (çekim aracı 60 sn bekler, hepsi birden sığmaz); aynı yolda atsız koşu, at yanında, dörtnal, at gizli, izi gizli ve uçuş; betik, çizim ve tek kare takılmaları ayrı ayrı. */
import { Vector3, type Object3D } from 'three';
import type { App } from '../app';
import type { Action } from '../core/actions';
import { STEP } from '../core/loop';
import { STRIDE_STEPS } from '../game/strides';
import { findStalls } from './oyunOlcum';

const WARM = 90, FRAMES = 300, SHIVER_SECONDS = 3, pixel = new Uint8Array(4);
interface Own { steed: { object: Object3D } | null; fx: { object: Object3D } | null }
interface Row { name: string; /** Sahneyi kurar. */ set(): void; keys: Action[]; hide?: 'steed' | 'fx' }
export interface Bench { app: App; render(): void; hold(...a: Action[]): void; begin(ridden: boolean): void; look(dt: number): void }

interface Beat { from: number; name: string; keys: Action[]; act?(app: App): void }
const ALL: Action[] = ['forward', 'dash'];
/** `&takil=1`: ilk ıslıktan inişe; `&takil=2`: aynı yolda uçuş. */
const RIDE: Beat[] = [
  { from: 0, name: 'bekleyiş', keys: [] }, { from: 0.5, name: 'ıslık', keys: [], act: (a) => a.player.call() }, { from: 3.5, name: 'biniş', keys: [], act: (a) => a.player.call() },
  { from: 5.8, name: 'dörtnal', keys: ALL }, { from: 8.5, name: 'basamak', keys: ALL, act: ({ flow: { strides: s } }) => s.learn('steed', STRIDE_STEPS.steed[s.rank('steed')]! - s.points.steed) },
  { from: 10.5, name: 'sıçrayış', keys: [...ALL, 'jump'] }, { from: 12, name: 'dörtnal 2', keys: ALL }, { from: 13, name: 'iniş', keys: [], act: (a) => a.player.call() }, { from: 15, name: 'son', keys: [] },
];
const FLY: Beat[] = [{ from: 0, name: 'bekleyiş', keys: [] }, { from: 1, name: 'uçuş', keys: ALL, act: (a) => { a.player.motion.pos.y += 5; a.player.motion.mount(); } }, { from: 14, name: 'son', keys: [] }];
export async function hunt({ app, render, hold, look }: Bench, flying: boolean): Promise<void> {
  const beats = flying ? FLY : RIDE, { player, stage: { painter }, game: { ctx: { renderer } } } = app, pace = { ...painter.pace };
  let clock = 0, now = -1;
  const known = new Set((renderer.info.programs ?? []).map((p) => p.cacheKey)), late: string[] = [];
  const paint = (): void => {
    render();
    for (const p of renderer.info.programs ?? []) if (!known.has(p.cacheKey)) { known.add(p.cacheKey); late.push(`${clock.toFixed(1)}sn ${p.name} ${(p.getUniforms() as unknown as { seq: { id: string }[] }).seq.map((u) => u.id).filter((id) => /^u|bone|map|opacity/i.test(id)).slice(0, 24).join(' ')}`); }
  };
  Object.assign(painter.pace, { adaptive: false, cap: 0 });
  await findStalls({
    gl: renderer.getContext(), seconds: beats.at(-1)!.from, step: STEP, render: paint, budget: 18000,
    advance: (dt) => { clock += dt; if (clock >= beats[now + 1]!.from) beats[++now]!.act?.(app); look(dt); hold(...beats[now]!.keys); app.flow.journey.talks.length = 0; app.advance(dt); },
    where: () => `${beats[Math.max(0, now)]!.name} ${Math.round(player.position.x)},${Math.round(player.position.z)}${player.mount.gallop.airborne ? ' havada' : ''} p${renderer.info.programs?.length} g${renderer.info.memory.geometries} d${renderer.info.memory.textures}`,
  });
  console.warn('geç derlenen', late.join(' || '));
  Object.assign(painter.pace, pace);
}

/** `&titreme=144`: o hızda ekranda atın kareden kareye yolu ne kadar oynuyor; dünyada ve kameraya göre, m. */
export function shiver({ app, hold, look }: Bench, rate: number): void {
  const { player: { mount }, game: { ctx: { camera } } } = app, body = (mount as unknown as Own).steed!.object, was = new Vector3(), seen = new Vector3(), seenWas = new Vector3(), dt = 1 / rate, world: number[] = [], shown: number[] = [];
  for (let i = 0; i < SHIVER_SECONDS * rate; i++) {
    look(dt); hold(...ALL); app.advance(dt);
    camera.updateMatrixWorld(); seen.copy(body.position).applyMatrix4(camera.matrixWorldInverse);
    if (i > rate) { world.push(Math.hypot(body.position.x - was.x, body.position.z - was.z)); shown.push(seen.distanceTo(seenWas)); }
    was.copy(body.position); seenWas.copy(seen);
  }
  const jerk = (v: number[]): number[] => v.slice(1).map((x, i) => Math.abs(x - v[i]!)), line4 = (v: number[]): string => { const s = [...v].sort((a, b) => a - b); return [0.5, 0.95, 1].map((k) => s[Math.floor(k * (s.length - 1))]!.toFixed(4)).join('/'); };
  console.warn(`titreme ${rate} Hz: adım ${line4(world)}, adım farkı ${line4(jerk(world))}, kameraya göre yer farkı ${line4(shown)}, onun farkı ${line4(jerk(shown))}`);
}

/** `&perde=1`: dörtnalda atı bir gövdenin örttüğü ve kolun ansızın kısaldığı kareler; `&perde=eski` kameranın kaçışı kapalıyken. */
export function screened({ app, hold, look }: Bench, old: boolean): void {
  const { player, game: { solids, ctx: { camera } } } = app, to = new Vector3(), covered: string[] = [], seconds = 14, start = `${Math.round(player.position.x)},${Math.round(player.position.z)}`;
  if (old) Object.assign((player.rig as unknown as { veer: object }).veer, { update: () => undefined });
  let hidden = 0, jolts = 0, was = 0, runs = false;
  for (let t = 0; t < seconds; t += STEP) {
    look(STEP); hold(...ALL); app.advance(STEP);
    to.copy(player.position).y += 1.6; to.sub(camera.position);
    const far = to.length(), blocked = solids.raycast(camera.position, to.divideScalar(far), far, 0) < far - 0.1;
    if (blocked) { hidden++; if (!runs) covered.push(`${t.toFixed(2)}sn ${Math.round(player.position.x)},${Math.round(player.position.z)}`); }
    if (was - far > 0.25) jolts++;
    runs = blocked; was = far;
  }
  console.warn(`perde ${old ? 'eski' : 'yeni'} ${start}: örtülü ${hidden} kare, ${covered.length} kez, kol sarsıntısı ${jolts} kare, yol ${Math.round(player.mount.gallop.speed)} m/sn | ${covered.slice(0, 12).join(', ')}`);
}

const at = (sorted: number[], k: number): string => sorted[Math.floor(k * (sorted.length - 1))]!.toFixed(2);
const line = (v: number[]): string => { const s = [...v].sort((a, b) => a - b); return `${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2)}/${at(s, 0.5)}/${at(s, 0.95)}/${at(s, 1)}`; };

/** Her satır: ortalama/orta/p95/en uzun ms. Son sütun en uzun üç kare ve o an yüklenenler. */
export async function compare({ app, render, hold, begin, look }: Bench, only: readonly number[]): Promise<void> {
  const { player, stage: { painter } } = app, { mount } = player, own = mount as unknown as Own, { renderer } = app.game.ctx, gl = renderer.getContext(), own1 = { ms: 0 };
  for (const part of ['fixed', 'carry', 'update'] as const) {
    const real = (mount[part] as (...a: unknown[]) => void).bind(mount);
    Object.assign(mount, { [part]: (...a: unknown[]) => { const from = performance.now(); real(...a); own1.ms += performance.now() - from; } });
  }
  const pace = { ...painter.pace }; Object.assign(painter.pace, { adaptive: false, cap: 0 });
  const rows: Row[] = [
    { name: 'atsız koşu', set: () => { mount.lose(true); begin(false); }, keys: ['forward', 'dash'] },
    { name: 'at yanında', set: () => { begin(false); player.call(); }, keys: ['forward'] },
    { name: 'dörtnal', set: () => begin(true), keys: ['forward', 'dash'] },
    { name: 'dörtnal, at gizli', set: () => begin(true), keys: ['forward', 'dash'], hide: 'steed' },
    { name: 'dörtnal, izi gizli', set: () => begin(true), keys: ['forward', 'dash'], hide: 'fx' },
    { name: 'uçuş', set: () => { mount.lose(true); begin(false); player.motion.pos.y += 5; player.motion.mount(); }, keys: ['forward', 'dash'] },
  ];
  for (const row of only.map((i) => rows[i]!)) {
    row.set(); app.advance(0);
    const think: number[] = [], paint: number[] = [], gpu: number[] = [], odd: [number, string][] = [], info = (): string => `p${renderer.info.programs?.length} g${renderer.info.memory.geometries} d${renderer.info.memory.textures}`;
    let from = { x: 0, z: 0 };
    for (let i = -WARM; i < FRAMES; i++) {
      if (i === 0) { own1.ms = 0; from = { x: player.position.x, z: player.position.z }; }
      look(STEP); hold(...row.keys);
      const before = info(), a = performance.now();
      app.advance(STEP);
      const part = row.hide && own[row.hide]?.object; if (part) part.visible = false;
      const b = performance.now();
      render(); const c = performance.now();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const d = performance.now();
      if (part) part.visible = true;
      if (i >= 0) { think.push(b - a); paint.push(c - b); gpu.push(d - c); odd.push([d - a, `${i}:${(d - a).toFixed(0)}ms(${(b - a).toFixed(0)}+${(c - b).toFixed(0)}+${(d - c).toFixed(0)}) ${before}→${info()}`]); }
      if (i % 6 === 0) await new Promise((next) => { setTimeout(next); });
    }
    const gone = Math.hypot(player.position.x - from.x, player.position.z - from.z);
    console.warn(`${row.name}: betik ${line(think)} | çizim ${line(paint)} | bekleme ${line(gpu)} | at ${(own1.ms / FRAMES).toFixed(3)} | ${(gone / (FRAMES * STEP)).toFixed(1)} m/sn | ${odd.sort((p, q) => q[0] - p[0]).slice(0, 3).map((o) => o[1]).join(', ')}`);
  }
  Object.assign(painter.pace, pace);
}
