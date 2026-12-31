/** Düellonun gerçek uygulaması, betikle. `&ekran=giris|yok|oda|hazirlik|robot|sayim|dovus|tur|sonuc|kayip|menu|ayar|kopuk|yeniden|degis`; `&dil=en`. Sunucu yoktur: hat bellektedir, rakip robottur.
 *  `dalis` rakip yükselip dalar (yaklaşık 1–2 sn), `&silah=sword|staff|bow` onunkidir.
 *  `giris` sunucusu olan, `yok` olmayan giriş; `oda` rakip beklerken, `hazirlik` ikisi de odadayken. `&kural={"arms":2,"fly":false}` odanın kuralları, `&konuk=1` odayı öteki kurar, `&ac=1` kurallar açık.
 *  `&gez=gok,avlu` odadayken arenaları sırayla gezer, her birinden sonra kartta duranları yazar.
 *  `&sohbet=1` rakip yazar, ben cevap veririm; sayfada `__rakip.say('…')` ona yeniden yazdırır.
 *  `&giysi=cirak` ikisine de aynı kıyafeti giydirir. `&dur=1` çekim başlayana dek zamanı tutar. */
import type { PerspectiveCamera } from 'three';
import type { Lab } from '../contracts';
import { breath } from '../app/warmup';
import { STEP } from '../core/loop';
import { DuelApp } from '../duel/app';
import { Bot, GENTLE } from '../duel/bot';
import { DuelClient } from '../duel/client';
import { LocalRoom } from '../duel/local';
import { forgetful, openBlind } from '../duel/open';
import type { Gear } from '../duel/protocol';
import { readTerms } from '../duel/terms';

const MINE: Gear = { weapon: 'staff', spare: 'bow', element: 'storm', outfit: 'gokcizer' }, HIS: Gear = { weapon: 'sword', spare: 'bow', element: 'fire', outfit: 'cirak' };
/** Rakibin dalış betiği: tuş ve basılı olduğu aralık, sn. */
const DIVE = [['jump', 0.6, 0.75], ['jump', 0.9, 1.5], ['descend', 1.55, 1.65], ['descend', 1.75, 1.85], ['attack', 1.75, 1.85]] as const;
const LIMIT = 60 * 60 * 6, SETTLE = 90;
const lab: Lab = {
  duration: 30,
  async start({ ctx, query }) {
    const dressed = (g: Gear): Gear => (query.has('giysi') ? { ...g, outfit: query.get('giysi') as Gear['outfit'] } : g), ME = dressed(MINE), FOE = { ...dressed(HIS), weapon: (query.get('silah') ?? HIS.weapon) as Gear['weapon'] };
    const want = query.get('ekran') ?? 'giris', terms = readTerms(JSON.parse(query.get('kural') ?? '{}')), guest = query.has('konuk'), host = document.querySelector<HTMLElement>('#app') ?? document.body, room = new LocalRoom(Number(query.get('tohum') ?? 1), { delay: 0.03, jitter: 0.004, loss: 0 });
    const kept = forgetful(); kept.write('kisi', { name: want === 'yok' ? '' : 'Ada', gear: ME, terms }); kept.write('ayarlar', { lang: query.get('dil') === 'en' ? 'en' : 'tr', quality: ctx.quality, music: 0, effects: 0, ambience: 0, mouse: 0.5, shake: true, reducedMotion: false });
    const app = await DuelApp.open({ renderer: ctx.renderer, scene: ctx.scene, camera: ctx.camera as PerspectiveCamera, host, save: forgetful(), kept, touch: false, wiring: { server: want === 'yok' ? '' : 'bellek', clock: room.clock, dial: () => room.dial().a, rival: (client, clock) => openBlind({ client, clock }) } });
    const { session } = app, foe = new DuelClient(); foe.gear = FOE; const table = await openBlind({ client: foe, clock: room.clock, seed: 2 });
    const weak = want === 'sonuc', other = new Bot(table, room.rng.fork('rakip'), weak ? GENTLE : undefined), self = new Bot({ game: app.game, player: app.player, bout: app.bout! }, room.rng.fork('ben'));
    table.bout.hooks = { cast: (c) => other.sees(c) }; const { hooks } = app.bout!; app.bout!.hooks = { ...hooks, cast: (c) => self.sees(c) };
    let plays = want !== 'kayip', dive: number | null = null;
    // Biraz yaklaşıp yana ve yukarı bakan oyuncu dalışı baştan sona görür.
    const watch = (at: number): void => { const { position: p, rig } = app.player, { position: q } = app.bout!.foe; app.game.input.set('script', 'forward', at >= 0 && at < 0.6); rig.yaw = Math.atan2(p.x - q.x, p.z - q.z) + 0.3; rig.pitch = Math.min(0.5, Math.max(0, q.y - p.y - 1) / Math.max(6, Math.hypot(q.x - p.x, q.z - p.z))); };
    const frame = (dt: number): void => { room.step(dt); if (plays && app.bout!.fighting) self.step(dt); if (dive === null) other.step(dt); else { const at = dive += dt; for (const [key] of DIVE) table.game.input.set('script', key, DIVE.some(([k, from, to]) => k === key && at >= from && at < to)); watch(at); } app.advance(dt); table.game.advance(dt); };
    const run = (n: number): void => { for (let i = 0; i < n; i++) frame(STEP); }, until = (done: () => boolean): void => { for (let i = 0; i < LIMIT && !done(); i++) frame(STEP); };
    const { client } = session, built = async (): Promise<void> => { frame(STEP); while (app.moving) { frame(STEP); await breath(); } }, enter = async (): Promise<void> => { if (guest) { foe.propose(terms); room.join(foe, '', 'Deniz'); until(() => foe.inRoom); session.enter(foe.code, 'Ada'); } else { session.open('Ada', terms); until(() => client.inRoom); room.join(foe, client.code, 'Deniz'); } until(() => client.rival !== null); await built(); run(SETTLE); }, begin = async (): Promise<void> => { await enter(); foe.wear(FOE, true); session.wear(ME, true); until(() => client.view.phase === 'count'); }, fight = async (): Promise<void> => { await begin(); until(() => client.view.phase === 'fight'); };
    if (want === 'oda') { session.open('Ada', terms); until(() => client.inRoom); await built(); run(SETTLE); }
    if (want === 'hazirlik') { await enter(); foe.wear(FOE, true); run(SETTLE); }
    if (want === 'robot') { await session.spar('Ada', terms); until(() => client.rival !== null); await built(); run(SETTLE); }
    if (want === 'sayim') await begin();
    if (want === 'dovus') { await fight(); until(() => client.hp < 80 || client.foeHp < 80); }
    if (want === 'dalis') { await begin(); plays = false; dive = -Infinity; until(() => client.view.phase === 'fight'); dive = 0; }
    if (want === 'tur') { await fight(); until(() => client.view.phase === 'rest'); }
    if (want === 'sonuc' || want === 'kayip') { await begin(); until(() => client.view.phase === 'done'); run(60 * 3); }
    if (want === 'yeniden' || want === 'degis') { await session.spar('Ada', terms); until(() => client.rival !== null); await built(); session.wear(ME, true); until(() => client.view.phase === 'done'); run(60 * 3); if (want === 'degis') app.bout!.gather(); else { session.again(); until(() => client.view.phase === 'fight'); } run(SETTLE); }
    if (want === 'menu' || want === 'ayar') { await fight(); run(SETTLE); app.ui.go('pause'); if (want === 'ayar') app.ui.go('settings'); plays = false; }
    if (want === 'kopuk') { await fight(); run(SETTLE); room.wires[0]!.b.close(); }
    for (const arena of query.get('gez')?.split(',') ?? []) {
      const from = performance.now(); session.propose(readTerms({ ...terms, arena })); until(() => client.terms.arena === arena); await built(); run(30); app.render(); const { geometries, textures } = ctx.renderer.info.memory;
      console.warn('arena', arena, 'ağ', geometries, 'doku', textures, 'program', ctx.renderer.info.programs?.length, 'sn', ((performance.now() - from) / 1000).toFixed(1));
    }
    if (query.has('sohbet')) { (window as unknown as { __rakip: DuelClient }).__rakip = foe; foe.say('selam! nereden oynuyorsun?'); run(12); client.say('selam, Türkiye. sen?'); run(12); foe.say('Fransa 🙂 çok iyi oyun, bir el daha?'); run(12); }
    if (query.has('ac')) document.querySelector<HTMLElement>('[data-key="rules"]')?.click(); run(1);
    // Çekim zamanı tam adımla yürütür, sayfanın kendi döngüsü yürütmez.
    const still = query.has('dur'); let done = 0;
    return { reset() { done = 0; }, update: (dt, time) => { if (!still || dt === STEP) for (; done < time - STEP / 2; done += STEP) frame(STEP); }, render: () => app.render() } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
