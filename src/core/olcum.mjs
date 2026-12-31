// node --expose-gc --experimental-transform-types src/core/olcum.mjs
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

registerHooks({ resolve(id, ctx, next) {
  if (id.startsWith('.') && ctx.parentURL) {
    const url = new URL(id, ctx.parentURL);
    for (const suffix of ['.ts', '/index.ts']) if (existsSync(url.pathname + suffix)) return next(url.href + suffix, ctx);
  }
  return next(id, ctx);
} });

// Kısa dilimlerde yaklaşık yığın farkı. Toplayıcının yığını küçülttüğü dilimi sayma.
function measure(name, n, run) {
  const times = [], heap = [];
  const warm = n >= 500 ? 20000 : n * 2;
  for (let i = 0; i < warm; i++) run();
  global.gc();
  for (let j = 0; j < 9; j++) {
    const start = process.memoryUsage().heapUsed, t = performance.now();
    for (let i = 0; i < n; i++) run();
    times.push((performance.now() - t) * 1000 / n);
    const delta = process.memoryUsage().heapUsed - start;
    if (delta >= 0) heap.push(delta / n);
  }
  const median = a => a.sort((a, b) => a - b)[a.length >> 1];
  console.log(name, median(times).toFixed(2), 'µs/adım, ~', heap.length ? Math.round(median(heap)) : '?', 'B/adım');
}

const { CombatField } = await import('./combat.ts');
const { testWorld, stubCanvas } = await import('../combat/testkit.ts');
const { CombatSystem } = await import('../combat/index.ts');
const { Encounter } = await import('../creatures/small/encounter.ts');
const { Sheet } = await import('../player/hero/sheet.ts');
stubCanvas();
const dt = 1 / 60, field = new CombatField(), ctx = { ...testWorld().ctx, quality: 'high', combat: field };
const focus = new Vector3(), out = [];
for (let i = 0; i < 4; i++) field.register({ team: 'player', position: i ? new Vector3(i, 0, 0) : focus, radius: .5, height: 1.8, alive: true, hit() {} });
const system = new CombatSystem({ focus, input: { down: () => false, pressed: () => false }, deferWarm: true });
system.init(ctx);
measure('Savaş, bekleme', 2000, () => system.early(dt));
measure('Koruyucu, 60 m', 2000, () => field.query(focus, 60, 'player', out));
const pack = new Encounter(ctx, Array.from({ length: 8 }, (_, i) => ({ kind: 'ink-hound', x: i, z: 5 })), 'suru');
for (const u of pack.units) field.register(u);
measure('Sürü, 8 yaratık', 500, () => pack.step(dt));
for (let i = 0; i < 1000; i++) { focus.set(i % 100 * 8, 0, Math.floor(i / 100) * 8); field.refresh(); }
measure('Izgara, 1000 hücre gezildi', 500, () => field.refresh());
const { Solids } = await import('./solids.ts');
const solids = new Solids(), eye = new Vector3(0, 1, 0), way = new Vector3(0, 0, -1);
for (let i = 0; i < 15; i++) solids.add({ x: i % 5 - 2, z: -1 - i / 5, radius: .3, bottom: 0, top: 2 });
measure('Kamera kolu', 1000, () => solids.raycast(eye, way, 6, .2));
const { place } = await import('../audio/voices.ts');
const ear = { x: 0, y: 0, z: 0, fx: 0, fz: -1, rx: 1, rz: 0 }, spot = {};
measure('Ses, 24 kaynak', 1000, () => { for (let i = 0; i < 24; i++) { ear.x = i; place(ear, focus, 30, spot); } });
const { readHero } = await import('../duel/board.ts');
const modelUI = { cooldowns: [], affordable: [], player: {} };
const bout = { player: { motion: {}, rig: {}, position: focus }, vitals: { weapon: 'bow', mana: 40, cooldowns: [0, 0, 0, 0] }, fight: { lock: {} } };
measure('Düello göstergesi', 2000, () => readHero(modelUI, bout));

const { Bot } = await import('../duel/bot.ts');
const bot = new Bot({ bout: { arms: ['sword', 'staff', 'bow'], client: { gear: { weapon: 'staff' } } } }, ctx.rng);
measure('Robot, silah seçimi', 2000, () => bot.trade(8, 'staff'));

const { SWORD_CHAIN } = await import('../combat/attacks/index.ts');
const { ACTS } = await import('../combat/book.ts');
const cast = { origin: new Vector3(), target: new Vector3(0, 0, -3), dir: new Vector3(0, 0, -1), seed: 1, power: 1 };
for (const _ of system.rehearse()) { /* oyun gibi havuzu doldur */ }
const fire = ACTS.find(a => a.id === 'staff-fire');
const hit = () => { SWORD_CHAIN[0].cast(ctx, cast).dispose(); fire.cast(ctx, cast).dispose(); };
const { FoeSpells } = await import('../duel/foeSpells.ts');
const unit = { position: new Vector3(), radius: .5, height: 1.8, alive: true };
const foe = new FoeSpells(ctx, unit, unit);
const attack = { n: 1, id: SWORD_CHAIN[0].id, o: [0,0,0], a: [0,0,-3], d: [0,0,-1], seed: 1, pw: 1 };
function first(id, order) {
  attack.id = id;
  const mem = process.memoryUsage().heapUsed, t = performance.now();
  foe.begin(attack, 0);
  const ms = performance.now() - t, delta = process.memoryUsage().heapUsed - mem;
  console.log('Rakip', id, order, ms.toFixed(3), 'ms, ~', delta < 0 ? '?' : delta, 'B');
  foe.clear();
}
for (const id of [attack.id, fire.id]) { global.gc(); first(id, 'ilk'); first(id, 'tekrar'); }
measure('Kılıç ve asa ateş, kurulum ve iade', 45, hit);
const wind = ACTS.find(a => a.id === 'staff-wind').cast(ctx, cast);
measure('Alan büyüsü, hedefler', 1000, () => wind.around(cast.target));
wind.dispose(); system.dispose();

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function load(name) {
  const file = readFileSync('public/models/kahraman2/' + name + '.glb');
  return loader.parseAsync(new Uint8Array(file).buffer, '');
}
const { scene: root } = await load('bas'), { scene: suit } = await load('pelerinli');
root.updateMatrixWorld(true);
const sheets = suit.children[0].children.filter(o => o.name.startsWith('kumas_')).map(m => new Sheet(m, root, root.getObjectByName('ten').skeleton));
const weather = { air: new Vector3(3, 0, 7), accel: new Vector3(), down: new Vector3(0, -1, 0), time: 0, floor: 0, saddled: 0 };
for (const s of sheets) s.measure();
measure('Kıyafet', 90, () => { weather.time += dt; for (const s of sheets) s.update(dt, weather); });
measure('Kıyafet, duraklatma', 500, () => { for (const s of sheets) s.update(0, weather); });
for (const s of sheets) s.dispose();

const { Hero } = await import('../player/hero/index.ts');
const { loadWeapons } = await import('../player/hero/weapons.ts');
const hero = new Hero(ctx, root, (await load('klipler')).animations, { map: new Texture(), share: new Texture() }, {}, await loadWeapons(ctx, '', {}));
const weights = [0, 0, 1, 0, 0, 0], rates = [1, 1, 1, 1, 1, 1], motion = { velocity: new Vector3(0, 0, -6), wind: ctx.atmosphere.wind };
hero.arm('staff');
measure('Koşu klipleri', 1000, () => { hero.play('gait'); hero.drive('gait', weights, rates); });
measure('Beden, giysisiz', 150, () => hero.update(dt, motion));
hero.dispose();

// İlk çağrı: atın gerçek ağı, doku çözme ve çizim hariç.
const { Steed } = await import('../creatures/at/index.ts');
const { SteedFx } = await import('../fx/steed/index.ts');
loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new Texture() }));
const horse = await loader.parseAsync(new Uint8Array(readFileSync('public/models/at/at.glb')).buffer, '');
const start = performance.now(), steed = new Steed(ctx, horse.scene, horse.animations);
steed.update(0);
const shape = performance.now(), fx = new SteedFx(ctx, steed.object, steed.object.getObjectByName('beden'));
const ready = performance.now();
steed.play('dortnal', 0); fx.gather(1, 1);
console.log('At, beden / efekt hazırlığı / ilk çağrı (ms)', (shape - start).toFixed(2), (ready - shape).toFixed(2), (performance.now() - ready).toFixed(2));
fx.dispose(); steed.dispose();
