/**
 * Oyunun kendisi, betikle: `&an=acilis|gecis|konusma|yurume|ucus|savas|hukum|final|cizim|harita|duraklat|foto|afis`, `t` o anın saniyesi.
 * `an=bolge-<id>` bir bölgeye bakar; `an=koruyucu-<nobetci|turna|geyik|kok|firtina|tac>` dövüşür; `an=kisi-<id>` biriyle konuşur (`&sus=1` yalnız yanında durur); `an=serbest&yer=x,z,yaw,yükseklik&tus=forward,dash&adim=wind.0` istenen yere koyar (`&dus=1` o yükseklikten bırakır, `&don=<rad/sn>` bakışı çevirir, `&silah=bow` eline verir, `&kukla=x,z,yükseklik` hedef diker, `&bas=<sn>` tuşlara o anda basar, `&birak=<sn>` bırakır, `&cek=<sn>` bakışı dalıştan yukarı çeker, `&soluk=<0..1>` uçuş soluğunu kurar, `&mana=<n>` manayı orada tutar, `&dolum=<0..1>` Büyük Mührü doldurur).
 * `an=yeniden&kim=turna` hikâyesi bitmiş dünyada o koruyucunun arenasına girer: mühür çizilir, koruyucu doğar (`&dovus=1` robot dövüşür, `&son=1` darbelerle bitirir, `&harita=1` haritayı açar, `&uzak=`, `&aci=`).
 * `an=yaban&kim=ink-hound` yabanın seçkinini önüne çağırır (`&bolge=<bölge>`, `&adim=<adım>` hikâyenin neresi, `&yan=<n>` küçükler, `&hamle=quick|heavy|own` yalnız o hamle, `&dovus=1` robot dövüşür, `&uzak=`, `&aci=`, `&bak=`, `&kay=` bakışın yana payı, `&bos=1` aynı sahne seçkinsiz: süre karşılaştırması).
 * `an=adim&adim=herbs.1` adıma gelen oyuncunun gördüğünü, `&uzak=15` hedefe o kadar kalayı gösterir (`&aci=` çevresinde döndürür); `&say=2` sayılan adımın ikisini yapılmış sayar.
 * `an=secim-<letters|answer>` seçim kutusunu, `an=mektup-<1..4>` okunan mektubu açar (`&soz=2` ikinci sözüyle).
 * `an=iz-<bölge>` Sehra'nın siluetinin karşısına koyar (`&aci=`, `&uzak=`), `an=cicek` finalden sonraki krateri gösterir.
 * `an=kiyi` Çekilen Deniz'in sekiz adımını dörder saniyeyle sırayla gösterir (`&ilk=<0..7>` ilk adım).
 * `an=tur` bölgeleri dolaşır; `&takil=<sn>` takılan kareleri, `&yuk=1` inen yükü ölçer.
 * `&erken=1` arkada inenleri beklemez. `&dokun=1` dokunmatik yerleşim, `&dil=en` İngilizce. Kurulum `src/app/`tedir; burada yalnız oyuncunun elleri vardır.
 */
import { BREEDS, type Kind } from '../creatures/small';
import type { RegionId } from '../contracts';
import { shiftOf } from '../world/layout/plan';
import { CapsuleGeometry, Mesh, MeshBasicMaterial, Vector3, type PerspectiveCamera } from 'three';
import { App } from '../app';
import { STEPS } from '../combat/mastery';
import type { Damage, Lab, Weapon } from '../contracts';
import { MAX_FRAME, STEP } from '../core/loop';
import { createSave } from '../core/save';
import type { GuardianFoe } from '../game/guardian';
import type { Need } from '../game/journey';
import { LESSONS } from '../game/lessons';
import { flatDistance } from '../game/places';
import { Robot } from '../game/robot';
import { QUESTS } from '../story/quests';
import { wrap } from '../player/maths';
import type { Action } from '../core/actions';
import { findStalls, weighing } from './oyunOlcum';

/** Kareden önce çağrılır; `t` anın başından beri geçen saniye. */
type Drive = (t: number, dt: number) => void;
const ORDER = ['wind', 'root', 'frost'] as const;
/** Fotoğrafta kahramanın çevresinde dolanış. */
const ORBIT = { seconds: 1.3, side: 0.8, near: 0.1, turn: 0.75 };
/** `an=bolge-<id>`: nereden nereye bakılır, kaç metre yukarıdan ve hikâyenin hangi adımında. */
const REGION_VIEWS: Record<string, { from: [number, number]; to: [number, number]; up: number; pitch: number; step: string }> = {
  goldenfield: { from: [-12, 660], to: [4, 520], up: 0, pitch: -0.05, step: 'wind.0' },
  observatory: { from: [122, 176], to: [10, 10], up: 14, pitch: -0.02, step: 'wind.0' },
  mirrorcove: { from: [752, 684], to: [900, 716], up: 6, pitch: -0.1, step: 'wind.0' },
  windteeth: { from: [-690, 132], to: [-870, 200], up: 12, pitch: -0.05, step: 'wind.1' },
  rootlibrary: { from: [-396, -534], to: [-490, -640], up: 6, pitch: 0, step: 'root.1' },
  froststrait: { from: [628, -408], to: [740, -540], up: 8, pitch: -0.05, step: 'frost.1' },
  ashcrown: { from: [14, -872], to: [-6, -980], up: 6, pitch: 0.05, step: 'heart.1' },
};
for (const [id, v] of Object.entries(REGION_VIEWS)) { const [dx, dz] = shiftOf(id as RegionId); for (const p of [v.from, v.to]) { p[0] += dx; p[1] += dz; } } // bölgenin ilk haritadaki yerinden bugünküne
/** `an=koruyucu-<ad>`: hikâyenin hangi adımı, kaç metreden ve hangi açıdan. */
const GUARDIAN_VIEWS: Record<string, { step: string; away: number; angle: number; /** Bir aşamayı bitiren vuruş sayısı. */ blows?: number }> = {
  nobetci: { step: 'sentinel.1', away: 24, angle: 0, blows: 2 },
  turna: { step: 'wind.6', away: 16, angle: 0 },
  geyik: { step: 'frost.4', away: 26, angle: -0.6 },
  kok: { step: 'root.4', away: 22, angle: 0.6 },
  firtina: { step: 'heart.2', away: 40, angle: 0.5 },
  tac: { step: 'heart.3', away: 34, angle: 0.5 },
};
/** Seçkinin yurdu. */
const HOMES: Record<Kind, RegionId> = { 'ink-hound': 'goldenfield', 'shell-back': 'mirrorcove', whisper: 'rootlibrary', 'bell-warden': 'windteeth', 'ice-fish': 'froststrait', 'ember-crow': 'ashcrown' };
/** Doğuşun açık görüldüğü yerler; kalanı dövüşünki. */
const RISING_VIEWS: Record<string, { away: number; angle: number }> = { nobetci: { away: 18, angle: 0.4 }, turna: { away: 20, angle: 0.8 } };
const GUARDIAN_KINDS: Record<string, string> = { nobetci: 'stone-sentinel', turna: 'cliff-crane', geyik: 'frost-stag', kok: 'root-mother', firtina: 'last-guardian-storm', tac: 'last-guardian-crown' };
/** `an=yeniden` bakışı: mühür çizilirken yere, sonra gövdeye. */
const RISING = { ground: -0.2, body: 0.14 };
/** Koruyucuyu bir vuruşta aşama eşiğine indiren sınama darbesi ve ardından gelen kükreme, sn. */
const FELL: Damage = { amount: 1e5, weapon: 'staff', element: null, source: 'player', point: new Vector3(0, -99, 0), dir: new Vector3(0, 0, 1), stagger: 0 }, ROAR = 2.6;
/** `an=iz-<bölge>`: siluet kahramanın arkasında kalmasın diye bakışın kayışı, rad. */
const BESIDE = 0.17;
/** `an=kisi-<id>`: kişinin önünde durulan uzaklık, yana kayış ve seslenme anı. */
const GREET = { near: 2.2, side: 0.5, wait: 0.5 };
const SKIP_LIMIT = 90, WALK_LIMIT = 40, SETTLE = 0.6, /** Hedef bu kadar yukarıdaysa asayla yanaşılır, m. */ STEP_UP = 5;
/** `&cek=<sn>`: dalıştan sonra bakışın kalktığı pay. */
const PULL_UP = 0.45;
/** Çizim göğe tutulurken çemberin aranmaya başladığı an, sn. */
const ALIGN = 4;
/** Adıma varış: hedefe kalan yol (m; null geldiği yer), çevresinde dönüş ve bakışın eğimi. */
type Arrival = readonly [away: number | null, turn: number, tilt: number];
/** `an=kiyi`: `tide` görevinin adımları ve her birinin süresi, sn. */
const SHORE: readonly Arrival[] = [[60, 0, -0.08], [7, 0, -0.06], [22, 0, -0.06], [13, 0, -0.06], [8, 0, 0], [15, 0, -0.1], [6, 0, -0.06], [null, 0, -0.06]], SHORE_EACH = 4;
/** `an=adim`: derslerin sürdüğü adımlar ve bölge başlığının silinme süresi, sn. */
const FIRST_DAY = /^(herbs|spark)\./, TITLED = 8;
/** `an=tur`: bütün bölgelerin üstünden geçen uçuş; `up` yerden yükseklik. */
const TOUR = { stops: ['observatory', 'mirrorcove', 'froststrait', 'ashcrown', 'rootlibrary', 'windteeth', 'goldenfield'], up: 24, reach: 60, climb: 0.02 };

const lab: Lab = {
  duration: 24,
  async start({ ctx, query }) {
    const weigh = query.has('yuk') ? weighing() : null;
    const app = await App.open({
      renderer: ctx.renderer, scene: ctx.scene, camera: ctx.camera as PerspectiveCamera, host: document.getElementById('app')!, save: createSave(null),
      seed: Number(query.get('seed') ?? 1), lang: query.get('dil') === 'en' ? 'en' : 'tr', quality: ctx.quality, touch: query.has('dokun'), films: query.has('film') && 'meetings',
    });
    weigh?.();
    // Dışarıdaki ölçüm betikleri kamerayı ve kahramanı buradan okur.
    Object.assign(window, { __oyun: app });
    // Betik hep aynı kareyi versin diye arkada inenler beklenir; `acilis` ilk ekranın kendisidir.
    if (query.has('an') && query.get('an') !== 'acilis' && !query.has('erken')) await app.arrivals;
    const { game, flow, player, ui, model } = app, { input } = game, { events } = game.ctx;

    const begin = (): void => { model.actions.start(); ui.go('play'); };
    const enter = (): void => { begin(); app.director.cut(); };
    const hold = (...actions: Action[]): void => { for (const a of ['forward', 'left', 'right', 'jump', 'dash', 'descend', 'attack', 'aim', 'fire', 'frost', 'wind', 'storm', 'seal', 'interact'] as const) input.set('script', a, actions.includes(a)); };
    const look = (yaw: number, pitch: number, dt: number, rate = 3): void => { const k = Math.min(1, rate * dt); input.turn(-wrap(yaw - player.rig.yaw) * k, (player.rig.pitch - pitch) * k); };
    const bearing = (at: { x: number; z: number }): number => Math.atan2(player.position.x - at.x, player.position.z - at.z);
    /** Adımı oynanmış sayar; hikâye kendi yolundan ilerler. */
    const pass = ({ when }: Need): void => {
      if (when.on === 'talk') events.emit('story:talk', { npc: when.npc });
      else if (when.on === 'collect') events.emit('story:collect', { item: when.item });
      else if (when.on === 'region') events.emit('region:enter', { region: when.region });
      else if (when.on === 'flag') events.emit('story:flag', { flag: when.flag });
      else events.emit('combat:death', { target: { kind: when.target, position: player.position } as never });
    };
    const skipTo = (step: string, passing?: () => void): void => {
      for (let i = 0; i < SKIP_LIMIT; i++) {
        const need = flow.journey.needs[0];
        if (!need || `${need.quest.id}.${need.step}` === step) break;
        passing?.();
        pass(need);
      }
      for (let n = Number(query.get('say') ?? 0); n > 0; n--) pass(flow.journey.needs[0]!);
      flow.thaw.reset();
      flow.journey.talks.length = 0; flow.cove.settle();
      (flow as unknown as { gear: { settle(): void } }).gear.settle(); // atlanan ödüller törensiz verilir
    };
    /** Kahramanı bir yerin önüne, yüzü oraya dönük koyar. */
    const stand = (at: { x: number; z: number }, away: number, angle = 0): void => {
      player.spawn(at.x + Math.sin(angle) * away, at.z + Math.cos(angle) * away, angle);
      app.advance(STEP);
    };
    const here = (): { x: number; z: number; y?: number } => flow.whereIs(flow.journey.needs[0]!)!;
    /** Kahramanı bir noktaya koyar, `up` kadar yukarıdaysa asaya bindirir; tuşlar basılı kalır. */
    const roam = (x: number, z: number, yaw: number, up: number, pitch: number, keys: readonly Action[]): Drive => {
      player.spawn(x, z, yaw);
      const falls = query.has('dus'), turn = Number(query.get('don') ?? 0);
      if (up > 0 && !falls) { player.motion.pos.y += up; player.motion.mount(); }
      for (let t = 0; t < SETTLE; t += STEP) app.advance(STEP);
      if (falls) player.motion.pos.y += up;
      app.world.snap();
      flow.journey.talks.length = 0;
      const free = Number(query.get('birak') ?? Infinity), pushed = Number(query.get('bas') ?? 0), most = Number(query.get('mana') ?? Infinity);
      const pull = Number(query.get('cek') ?? Infinity), seal = flow.sealDirection; const after = (query.get('sonra') ?? '').split(',').filter(Boolean) as Action[];
      if (query.has('soluk')) player.motion.lungs.value = Number(query.get('soluk'));
      return (t, dt) => { flow.vitals.mana = Math.min(flow.vitals.mana, most); if (!flow.scene) look(yaw + turn * t, t < pull ? pitch : -pitch * PULL_UP, dt); else if (t > ALIGN) look(Math.atan2(-seal.x, -seal.z), Math.asin(seal.y), dt); hold(...(t < free && t >= pushed ? keys : t >= free ? after : [])); };
    };
    /** Oyuncunun adıma geldiği yerden, `&uzak=<m>` verilirse aynı yönden hedefe o kadar kala bakar. */
    const arrive = (step: string, [far, turn, tilt]: Arrival = [query.has('uzak') ? Number(query.get('uzak')) : null, Number(query.get('aci') ?? 0), Number(query.get('bak') ?? -0.08)]): Drive => {
      enter();
      let from: { x: number; z: number } = flow.places.start;
      skipTo(step, () => { app.advance(STEP); flow.journey.talks.length = 0; const at = flow.whereIs(flow.journey.needs[0]!); if (at) from = { x: at.x, z: at.z }; });
      app.advance(STEP);
      const at = here(), y = at.y ?? game.ctx.terrain.heightAt(at.x, at.z), yaw = Math.atan2(from.x - at.x, from.z - at.z) + turn;
      const all = flatDistance(from, at), away = far ?? Math.max(all, 3), x = at.x + Math.sin(yaw) * away, z = at.z + Math.cos(yaw) * away, drop = y - game.ctx.terrain.heightAt(x, z);
      const up = far !== null && drop > STEP_UP ? drop + 2 : 0;
      if (flow.journey.has('unlock.flight')) { flow.vitals.weapon = 'staff'; player.hold('staff'); }
      const go = roam(x, z, yaw, up, tilt, (query.get('tus') ?? '').split(',') as Action[]);
      // Bölge başlığı ve ilk günün dersleri hedefi örtmesin.
      if (!FIRST_DAY.test(step)) flow.lessons.restore(LESSONS);
      if (flow.journey.needs[0]!.when.on !== 'defeat') for (let t = 0; t < TITLED; t += STEP) app.advance(STEP);
      flow.journey.talks.length = 0;
      console.warn('adim', step, JSON.stringify({ kahraman: player.position, hedef: at, uzak: Math.round(away) }));
      return go;
    };
    const region = (id: string): Drive => {
      const r = REGION_VIEWS[id]!, yaw = Math.atan2(r.from[0] - r.to[0], r.from[1] - r.to[1]);
      enter(); skipTo(r.step);
      return roam(r.from[0], r.from[1], yaw, r.up, r.pitch, r.up > 0 ? ['forward'] : []);
    };
    /** Kişinin yanına gider ve seslenir. */
    const meet = (id: string): Drive => {
      enter(); skipTo(query.get('adim') ?? 'wind.0');
      app.advance(STEP);
      const { view } = flow.people.find(id)!, angle = view.yaw + Math.PI + GREET.side;
      player.spawn(view.position.x + Math.sin(angle) * GREET.near, view.position.z + Math.cos(angle) * GREET.near, angle, view.position.y + 0.5);
      for (let t = 0; t < SETTLE; t += STEP) app.advance(STEP);
      app.world.snap();
      flow.journey.talks.length = 0;
      const apart = query.has('sus');
      return (t) => hold(...(!apart && t > GREET.wait && t < GREET.wait + 0.1 ? ['interact' as const] : []));
    };
    /** Mektupların ya da Oda'nın yanında konuşmayı seçime dek ilerletir. */
    const ask = (id: string): void => {
      enter(); skipTo(id === 'answer' ? 'heart.4' : 'tide.5');
      app.advance(STEP);
      const at = id === 'answer' ? flow.people.find('oda')!.view.position : flow.cove.whale;
      stand(at, id === 'answer' ? GREET.near : 14, Number(query.get('aci') ?? (id === 'answer' ? 2.2 : 0.9)));
      for (let t = 0; t < TITLED; t += STEP) app.advance(STEP);
      app.world.snap();
      flow.journey.talks.length = 0;
      pass(flow.journey.needs[0]!);
      for (let t = 0; t < SKIP_LIMIT && !ui.asking; t += STEP) { app.advance(STEP); ui.root.dispatchEvent(new CustomEvent('advance')); }
    };
    const readLetter = (n: number): Drive => {
      ask('letters');
      flow.talkDone(flow.journey.talk!, 'read');
      for (let i = 1; i < n; i++) { flow.journey.talks.length = 0; pass(flow.journey.needs[0]!); }
      const says = Number(query.get('soz') ?? 1);
      let said = 1;
      return (t) => { if (said < says && t > said * 4) { said++; ui.root.dispatchEvent(new CustomEvent('advance')); } };
    };
    const trace = (region: string): Drive => {
      enter(); skipTo('heart.4');
      flow.lessons.restore(LESSONS); flow.vitals.weapon = 'staff'; player.hold('staff');
      const at = flow.places.anchor(region as RegionId, 'trace')!, side = (at.yaw ?? 0) + Number(query.get('aci') ?? 0.9), away = Number(query.get('uzak') ?? 5);
      flow.traces.seen = Object.keys(REGION_VIEWS);
      stand(at, away, side);
      for (let t = 0; t < TITLED; t += STEP) { look(bearing(at) + BESIDE, -0.05, STEP, 8); app.advance(STEP); }
      app.world.snap(); flow.journey.talks.length = 0;
      flow.traces.seen = [];
      return (_t, dt) => look(bearing(at) + BESIDE, -0.05, dt, 8);
    };
    const robot = (): Robot => new Robot(flow, input, ORDER);
    /** Koruyucunun karşısına koyar; robot dövüşür, `&sus=1` yalnız bakar (`&silah=bow&tus=frost&bas=<sn>&birak=<sn>` bir kez büyü atar, `&usta=<1..5>` ustalık), `&hamle=` tek hamleyi oynatır. `&aci=` çevresinde döndürür. */
    const guard = (id: string): Drive => {
      const { step, away, angle, blows = 1 } = GUARDIAN_VIEWS[id]!;
      enter(); skipTo(step); flow.lessons.restore(LESSONS); flow.vitals.weapon = (query.get('silah') ?? 'staff') as Weapon; player.hold(flow.vitals.weapon);
      for (const e of ['fire', 'frost', 'wind', 'storm'] as const) flow.craft.mastery.points[e] = Math.max(flow.craft.mastery.points[e], STEPS[Number(query.get('usta') ?? 1) - 1]!);
      const at = here(), turn = Number(query.get('aci') ?? angle);
      stand(at, Number(query.get('uzak') ?? away), turn);
      for (let t = 0; t < SETTLE; t += STEP) app.advance(STEP);
      app.world.snap();
      flow.journey.talks.length = 0;
      const hands = robot(), apart = query.has('sus'), move = query.get('hamle'), every = Number(query.get('ara') ?? 5);
      const foe = (): GuardianFoe | undefined => flow.encounters.guardian?.foe as GuardianFoe | undefined;
      const settle = (seconds: number): void => { for (let t = 0; t < seconds; t += STEP) app.advance(STEP); };
      // `&evre=`: o kadar aşama eşiğine kadar yaralar; dövüş o aşamada başlar.
      const ready = (): void => {
        if (move) settle(SETTLE);
        for (let i = Number(query.get('evre') ?? 0); i > 0; i--) { settle(SETTLE); for (let n = blows; n > 0; n--) { foe()?.hit(FELL); if (n > 1) settle(STEP); } settle(query.has('kukre') ? 0 : ROAR); }
      };
      const keys = (query.get('tus') ?? '').split(',') as Action[], pushed = Number(query.get('bas') ?? 0), free = Number(query.get('birak') ?? Infinity);
      let next = -1, met = 0;
      // `&hamle=` aynı hamleyi `&ara=` saniyede bir oynatır; böylece `t` hamlenin saniyesi olur.
      return (t, dt) => {
        // Modeli yeni inen koruyucu yüklenmeden sahne kurulmaz.
        if (next < 0) { if (foe()?.loading !== false) return; ready(); met = next = t; flow.journey.talks.length = 0; }
        if (move && t >= next) { foe()?.perform(move); next += every; }
        if (apart || move) look(bearing(foe()?.position ?? at), Number(query.get('bak') ?? 0.16), dt, 8), hold(...(t - met >= pushed && t - met < free ? keys : [])); else hands.step(dt);
      };
    };

    /** Bitmiş oyunda yeniden doğuş; `t` arenaya girişten beri geçen saniyedir. */
    const again = (): Drive => {
      const id = query.get('kim') ?? 'turna', { away, angle } = RISING_VIEWS[id] ?? GUARDIAN_VIEWS[id]!, kind = GUARDIAN_KINDS[id]!, { returns } = flow.encounters;
      enter(); skipTo(''); app.advance(STEP); flow.lessons.restore(LESSONS); flow.vitals.weapon = 'staff'; player.hold('staff');
      const quest = QUESTS.find((q) => q.steps.some(({ when }) => when.on === 'defeat' && when.target === kind))!, at = flow.places.anchor(quest.region, kind)!;
      const turn = Number(query.get('aci') ?? angle), far = Number(query.get('uzak') ?? away), hands = robot();
      stand(at, far, turn);
      for (let t = 0; t < WALK_LIMIT && model.screen !== 'poster'; t += STEP) { flow.journey.talks.length = 0; app.advance(STEP); }
      ui.go('play');
      for (let t = 0; t < TITLED * 2; t += STEP) app.advance(STEP);
      app.world.snap();
      if (query.has('harita')) { returns.ledger.tick(Infinity); for (const k of ['cliff-crane', 'frost-stag']) returns.ledger.won(k, 84); returns.ledger.tick(200); app.advance(STEP); hold(); ui.go('map'); return () => {}; }
      let begun = false, next = ROAR;
      return (_t, dt) => {
        if (!begun) { begun = true; returns.ledger.told = true; returns.ledger.tick(Infinity); }
        flow.journey.talks.length = 0;
        if (query.has('son') && returns.rival?.alive && (next -= dt) <= 0) { next = ROAR; returns.rival.hit(FELL); }
        hands.rival = query.has('dovus') ? returns.rival : null;
        if (hands.rival) hands.step(dt); else { look(bearing(at), returns.rising && !returns.foe?.alive ? RISING.ground : Number(query.get('bak') ?? RISING.body), dt, 8); hold(); }
      };
    };

    /** Yaban seçkini: `WILD_SPOTS` bölgelerin açık yerleridir. */
    const wild = (): Drive => {
      const kind = (query.get('kim') ?? 'ink-hound') as Kind, region = (query.get('bolge') ?? HOMES[kind]) as RegionId, r = REGION_VIEWS[region]!, far = Number(query.get('uzak') ?? 9), turn = Number(query.get('aci') ?? 0.4);
      enter(); skipTo(query.get('adim') ?? 'heart.1'); app.advance(STEP); flow.lessons.restore(LESSONS); flow.vitals.weapon = 'staff'; player.hold('staff');
      const [dx, dz] = (query.get('yer') ?? '').split(',').map(Number), at = Number.isFinite(dz) ? { x: dx!, z: dz! } : { x: r.from[0], z: r.from[1] };
      stand(at, far, turn);
      for (let t = 0; t < TITLED; t += STEP) { flow.journey.talks.length = 0; app.advance(STEP); }
      app.world.snap(); flow.encounters.standDown();
      const foe = flow.encounters.challenge(kind, at, region, Number(query.get('yan') ?? 0)), hands = robot(), only = query.get('hamle');
      if (only) for (const b of Object.values(BREEDS[kind].moves)) if (b !== BREEDS[kind].moves[only as 'own']) b.far = -9;
      if (query.has('bos')) flow.encounters.standDown();
      let spent = 0, told = false, hurt = 0, hp = player.hp;
      return (_t, dt) => {
        flow.journey.talks.length = 0;
        hurt += Math.max(0, hp - player.hp); hp = player.hp;
        if (foe.alive && foe.hp < foe.maxHp) spent += dt; else if (!foe.alive && !told) { told = true; console.warn('seckin', kind, 'sure', spent.toFixed(1), 'can', Math.round(foe.maxHp), 'alinan hasar', Math.round(hurt)); }
        if (query.has('dovus')) { hands.rival = foe.alive ? foe : null; if (hands.rival) hands.step(dt); else hold(); } else { look(bearing(foe.position) + Number(query.get('kay') ?? 0), Number(query.get('bak') ?? 0), dt, 8); hold(); }
      };
    };

    const moments: Record<string, () => Drive> = {
      yaban: wild,
      yeniden: again,
      acilis: () => () => {},
      gecis: () => { let on = false; return (t) => { if (!on && t > 0.5) { on = true; begin(); } }; },
      konusma: () => {
        enter();
        const hands = robot();
        for (let t = 0; t < WALK_LIMIT && !flow.journey.blocking; t += MAX_FRAME) { hands.step(MAX_FRAME); app.advance(MAX_FRAME); }
        return () => hold();
      },
      yurume: () => { enter(); return (t, dt) => { look(player.motion.yaw + 0.05 * Math.sin(t * 0.5), -0.05, dt); hold('forward'); }; },
      ucus: () => {
        enter(); skipTo('herbs.4');
        return (t, dt) => {
          look(-0.25 + 0.75 * Math.sin(t * 0.42), t < 3 ? 0.2 : -0.1 + 0.1 * Math.sin(t * 0.6), dt);
          hold('forward', ...(t > 0.6 && t < 0.72 || t > 0.9 && t < 2.4 ? ['jump' as const] : []), ...(t > 4 ? ['dash' as const] : []));
        };
      },
      tur: () => {
        enter(); skipTo('herbs.4');
        const begun = roam(-12, 640, 0, TOUR.up, 0, ['forward', 'dash']), stops = TOUR.stops.map((id) => REGION_VIEWS[id]!.to);
        let next = Number(query.get('ilk') ?? 0);
        return (t, dt) => {
          const [x, z] = stops[next]!, { x: px, y, z: pz } = player.position, up = y - game.ctx.terrain.heightAt(px, pz);
          if (flatDistance({ x, z }, player.position) < TOUR.reach) next = (next + 1) % stops.length;
          begun(t, dt);
          look(bearing({ x, z }), Math.max(-0.4, Math.min(0.4, (TOUR.up - up) * TOUR.climb)), dt, 6);
        };
      },
      savas: () => {
        enter(); skipTo('spark.1'); flow.vitals.weapon = 'staff'; player.hold('staff');
        stand(here(), 8);
        const hands = robot();
        return (_t, dt) => hands.step(dt);
      },
      hukum: () => {
        enter(); skipTo('sentinel.2'); flow.vitals.weapon = 'staff'; player.hold('staff');
        stand(here(), 34);
        for (let t = 0; t < SETTLE; t += STEP) app.advance(STEP);
        flow.journey.talks.length = 0;
        return (t, dt) => { look(bearing(here()), 0.04, dt); hold(...(t > 1 && t < 1.2 ? ['storm' as const] : [])); };
      },
      final: () => {
        enter(); skipTo('heart.3');
        const at = here(); stand(at, 20, Math.PI);
        const hands = robot();
        return (_t, dt) => hands.step(dt);
      },
      // Son çizgi; `&tut=1` yanlış yerde basılı tutar.
      cizim: () => {
        enter(); skipTo(`heart.${QUESTS.find((q) => q.id === 'heart')!.steps.findIndex((s) => s.when.on === 'flag' && s.when.flag === 'seal.drawn')}`);
        const at = flow.places.anchor('ashcrown', 'dragon-side')!; stand(at, 6, Math.PI);
        return (t) => { flow.movePen(-0.9, -0.8, query.has('tut') && t > 4); };
      },
      cicek: () => {
        enter(); skipTo('son'); flow.lessons.restore(LESSONS);
        const at = flow.places.anchor('ashcrown', 'last-guardian-crown')!, side = Number(query.get('aci') ?? 0.5), away = Number(query.get('uzak') ?? 19);
        const gaze = roam(at.x + Math.sin(side) * away, at.z + Math.cos(side) * away, side, Number(query.get('boy') ?? 0), Number(query.get('bak') ?? -0.12), []);
        return (t, dt) => { if (model.screen === 'poster') ui.go('play'); gaze(t, dt); };
      },
      adim: () => arrive(query.get('adim') ?? 'herbs.0'),
      kiyi: () => {
        const first = Number(query.get('ilk') ?? 0);
        let at = first, go = arrive(`tide.${at}`, SHORE[at]);
        return (t, dt) => { const next = Math.min(SHORE.length - 1, first + Math.floor(t / SHORE_EACH)); if (next !== at) { at = next; go = arrive(`tide.${at}`, SHORE[at]); } go(t % SHORE_EACH, dt); };
      },
      serbest: () => {
        enter(); skipTo(query.get('adim') ?? 'wind.0');
        const [x = 0, z = 0, yaw = 0, up = 0] = (query.get('yer') ?? '0,0').split(',').map(Number), pitch = Number(query.get('bak') ?? -0.1);
        const weapon = query.get('silah') as Weapon | null, puppet = query.get('kukla')?.split(',').map(Number);
        if (weapon) { flow.vitals.weapon = weapon; player.hold(weapon); }
        flow.vitals.grand = Number(query.get('dolum') ?? 0);
        const drive = roam(x, z, yaw, up, pitch, (query.get('tus') ?? '').split(',') as Action[]);
        if (puppet) {
          const [px = 0, pz = 0, high = 0] = puppet, body = new Mesh(new CapsuleGeometry(0.6, 1), new MeshBasicMaterial({ color: '#4a2c50' })), at = new Vector3(px, game.ctx.terrain.heightAt(px, pz) + high, pz);
          body.position.copy(at); body.position.y += 1.1; game.ctx.scene.add(body);
          game.ctx.combat.register({ id: 'kukla', team: 'enemy', radius: 0.6, height: 2.2, position: at, hp: 1e6, maxHp: 1e6, alive: true, hit(damage) { events.emit('combat:hit', { target: this, damage }); } });
        }
        return drive;
      },
      harita: () => { const fly = moments.ucus!(); for (let t = 0; t < 14; t += MAX_FRAME) { fly(t, MAX_FRAME); app.advance(MAX_FRAME); } hold(); ui.go('map'); return () => {}; },
      duraklat: () => { const walk = moments.yurume!(); for (let t = 0; t < 4; t += MAX_FRAME) { walk(t, MAX_FRAME); app.advance(MAX_FRAME); } hold(); ui.go('pause'); return () => {}; },
      foto: () => { const walk = moments.yurume!(); for (let t = 0; t < 4; t += MAX_FRAME) { walk(t, MAX_FRAME); app.advance(MAX_FRAME); } hold(); ui.go('photo'); return (t, dt) => { const on = t < ORBIT.seconds; input.stick('script', on ? -ORBIT.side : 0, on ? ORBIT.near : 0); input.turn(on ? ORBIT.turn * dt : 0, 0); }; },
      afis: () => { moments.final!(); const hands = robot(); for (let t = 0; t < WALK_LIMIT && model.screen !== 'poster'; t += MAX_FRAME) { hands.step(MAX_FRAME); app.advance(MAX_FRAME); } return () => {}; },
    };
    let clock = 0, drive: Drive = () => {};
    const start = (): void => {
      clock = 0;
      input.releaseAll('script');
      game.rewind();
      if (model.screen !== 'title') { ui.go('title'); for (let t = 0; t < 1; t += STEP) app.advance(STEP); }
      const [an = '', id = ''] = (query.get('an') ?? 'acilis').split('-');
      drive = an === 'bolge' ? region(id) : an === 'kisi' ? meet(id) : an === 'secim' ? (ask(id), () => hold()) : an === 'iz' ? trace(id) : an === 'mektup' ? readLetter(Number(id)) : an === 'koruyucu' ? guard(id) : (moments[an] ?? moments.acilis!)();
    };
    start();
    app.advance(STEP);
    await flow.arrived();
    if (query.has('nerede')) console.warn('yer', JSON.stringify({ kahraman: player.position, hedef: flow.journey.needs[0] && here(), uzaklik: flow.journey.needs[0] && flatDistance(here(), player.position) }));
    const stall = Number(query.get('takil') ?? 0);
    if (stall > 0) await findStalls({ gl: ctx.renderer.getContext(), seconds: stall, step: 2 * STEP, advance: (dt) => { clock += dt; drive(clock, dt); app.advance(dt); }, render: () => app.render(), where: () => `${Math.round(player.position.x)},${Math.round(player.position.z)} p${ctx.renderer.info.programs?.length} g${ctx.renderer.info.memory.geometries} d${ctx.renderer.info.memory.textures}` });
    return {
      // İlk karede saat geri gidebilir; an, saat sıfırı geçince başlar.
      update: (dt: number) => { clock += dt; if (dt > 0 && clock > 0) { drive(clock, dt); app.advance(dt); } },
      reset: start,
      render: () => app.render(),
    };
  },
};
export default lab;
