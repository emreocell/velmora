/** Oyunun sesi. İlk dokunuşa kadar bağlam kurulmaz; sekme gizlenince durur. */
import { Vector3 } from 'three';
import type { AudioBus, GameContext, Quality, Rng, System } from '../contracts';
import { Bank, type Space } from './bank';
import { Engine, type Scene } from './engine';
import type { Channel } from './mixer';
import { Score, streaming, type Track } from './music/score';
import { seeded } from './random';
import { Speech, type Spoken } from './speech';
import { lookup } from './sounds';
import type { PlayOptions } from './voices';

const BUFFER_RATE = 48000;
const CONTROL_STEP = 1 / 25;
const COMBAT_MEMORY = 9;
const TELEPORT_SPEED = 160;
const HIDE_FADE = 0.05;
/** Haber sesinin arkada çalması için bağlamın uyanık kaldığı ve gecikmiş haberin atıldığı süre, ms. */
const CALL_STAY = 4000, CALL_LATE = 3000;
const MEASURE_SMOOTH = 0.3;
/** Yere yakın giden kulak, aynı hızda uçandan az rüzgâr duyar. */
export const RIDE_WIND = 0.55;
const MANIFEST = 'audio/manifest.json';

interface Manifest { files: Record<string, { src: string; gain: number; from: number }>; music?: Record<string, Track> }

export class GameAudio implements System, AudioBus {
  readonly id = 'audio';
  private live: { ctx: AudioContext; engine: Engine; speech: Speech } | null = null;
  private buffers?: Bank;
  private closed = false;
  private hiding?: ReturnType<typeof setTimeout>;

  /** Örnekler sessiz bir bağlamda hazırlanır. Canlı çıkış yine ilk dokunuşta açılır. */
  async prepare(): Promise<void> {
    if (this.closed || this.live || typeof OfflineAudioContext === 'undefined') return;
    let bank: Bank;
    try { bank = new Bank(new OfflineAudioContext(2, 1, BUFFER_RATE)); }
    catch { return; }
    for (const color of ['white', 'pink', 'brown', 'dust'] as const) {
      bank.noise(color, false); bank.noise(color, true);
      await new Promise((done) => { setTimeout(done); });
      if (this.closed || this.live) return;
    }
    bank.impulse('open');
    if (!this.live) this.buffers = bank;
  }

  private game: GameContext | null = null;
  private rng: Rng = seeded(1);
  private quality: Quality = 'high';
  private readonly scene: Scene = { region: 'goldenfield', mood: 'calm', hour: 12, wind: 0, rain: 0, speed: 0, turn: 0, room: null };
  private time = 0; private wait = 0;
  private combatUntil = -1; private guardian = false; private finale = false;
  private flying = false; private speed = 0; private turn = 0; private yaw = 0;
  private flight: { speed: number; turn: number } | null = null;
  private readonly last = new Vector3(); private readonly eye = new Vector3(); private readonly dir = new Vector3();
  private readonly volumes = new Map<Channel | 'master', number>();
  private readonly off: (() => void)[] = [];

  init(game: GameContext): void {
    this.game = game; this.quality = game.quality; this.rng = game.rng.fork('audio'); const { events } = game;
    for (const k of ['pointerdown', 'keydown', 'touchend'] as const) { addEventListener(k, this.unlock, { passive: true }); this.off.push(() => removeEventListener(k, this.unlock)); }
    document.addEventListener('visibilitychange', this.onVisibility);
    this.off.push(
      () => document.removeEventListener('visibilitychange', this.onVisibility),
      events.on('region:enter', (e) => { this.scene.region = e.region; }),
      events.on('player:fly', (e) => { this.flying = e.on; }),
      events.on('combat:hit', () => { this.combatUntil = this.time + COMBAT_MEMORY; }),
      events.on('guardian:start', (e) => { this.guardian = true; this.scene.foe = e.kind.replaceAll('-', '_').replace(/^(last_guardian).*/, '$1'); }),
      events.on('guardian:end', () => { this.guardian = false; this.combatUntil = -1; }),
      events.on('story:flag', (e) => { if (e.flag === 'seal.drawn' || e.flag === 'sky.complete') this.finale = true; }),
    );
  }

  play(id: string, o?: PlayOptions): void { if (this.live?.ctx.state === 'running') this.live.engine.voices.play(id, o); }
  /** Haber sesi: sekme arkadayken de duyulur. Dünya susuk kalır, bağlam ses bitince yeniden uyur. */
  call(id: string, o?: PlayOptions): void {
    const { live } = this; if (!live) return; if (!document.hidden) { this.play(id, o); return; }
    const asked = performance.now(); this.sleep(CALL_STAY);
    void live.ctx.resume().then(() => { if (this.live === live && document.hidden && performance.now() - asked < CALL_LATE) live.engine.voices.play(id, o); }, () => {});
  }
  say(lines: readonly Spoken[]): void { if (this.live?.ctx.state === 'running') this.live.speech.say(lines); }
  get speaking(): boolean { return this.live?.speech.speaking ?? false; }
  duck(level: number, seconds: number): void { this.live?.engine.mixer.duck(level, seconds); }
  /** Dünya yavaşlarken dünyanın sesi boğuklaşır, 0..1. */ muffle(amount: number): void { this.live?.engine.mixer.muffle(amount); }
  setVolume(channel: Channel | 'master', v: number): void { this.volumes.set(channel, v); this.live?.engine.mixer.setVolume(channel, v); }
  setQuality(q: Quality): void { this.quality = q; this.live?.engine.setQuality(q); }
  /** Kapalı bir yere girince; `null` bölgenin kendi yankısına döner. */
  enclose(space: Space | null, wet = 0.5): void { this.scene.room = space ? { space, wet } : null; }
  /** Açılış ekranının kendi ezgisi var. */
  setTitle(on: boolean): void { this.scene.title = on; }
  /** Uçuş modülü verirse kameradan ölçülen hızın yerine geçer (m/s, rad/s). */
  setFlight(speed: number, turn: number): void { this.flight ??= { speed, turn }; this.flight.speed = speed; this.flight.turn = turn; }
  /** At üstünde kulağa gelen rüzgâr, m/s; ezgiyi değiştirmez. */
  setRide(speed: number): void { this.ride = speed * RIDE_WIND; }
  private ride = 0;
  /** Kayıttan gelen bitmiş oyunda finali yeniden çalmaz, ezgiyi tamamlanmış söyler. */
  setSkyComplete(): void { this.finale = false; this.skyComplete = true; if (this.live) this.live.engine.music.complete = true; }
  private skyComplete = false;

  private readonly unlock = (): void => {
    if (document.hidden) return;
    if (!this.live) {
      const ctx = new AudioContext({ latencyHint: 'interactive' }); const bank = this.buffers?.ctx.sampleRate === ctx.sampleRate ? new Bank(ctx, this.buffers) : undefined;
      this.buffers = undefined;
      const engine = new Engine(ctx, this.rng, this.quality, bank); this.live = { ctx, engine, speech: new Speech(ctx, engine.mixer) };
      engine.music.complete = this.skyComplete; this.volumes.forEach((v, c) => engine.mixer.setVolume(c, v)); void this.loadFiles(ctx, engine);
    }
    if (this.live.ctx.state !== 'running') void this.live.ctx.resume();
  };
  private async loadFiles(ctx: AudioContext, engine: Engine): Promise<void> {
    const { voices } = engine;
    try {
      const { files, music = {} } = await (await fetch(MANIFEST)).json() as Manifest;
      if (this.live?.ctx !== ctx) return;
      engine.score = new Score(music, streaming(ctx, engine.mixer.buses.music, 'audio/'));
      await Promise.all(Object.entries(files).filter(([id]) => !lookup(id)?.sound.own).map(async ([id, f]) => { voices.files.set(id, { buffer: await ctx.decodeAudioData(await (await fetch(`audio/${f.src}`)).arrayBuffer()), gain: f.gain, from: f.from }); }));
    } catch (e) { console.warn('ses kaydı okunamadı, üretilen ses çalacak', e); }
  }

  update(dt: number): void {
    this.time += dt; const { live, game, scene } = this; if (!live || !game || live.ctx.state !== 'running') return;
    this.wait -= dt; if (this.wait > 0) return;
    this.listen(live.engine, CONTROL_STEP - this.wait); this.wait = CONTROL_STEP;
    const { atmosphere } = game; scene.region = game.terrain.regionAt(this.eye.x, this.eye.z) ?? scene.region;
    scene.hour = atmosphere.hour; scene.wind = atmosphere.wind.strength; scene.rain = atmosphere.rain;
    scene.speed = this.flying ? this.flight?.speed ?? this.speed : this.ride; scene.turn = this.flying ? this.flight?.turn ?? this.turn : 0;
    scene.mood = this.finale && !live.engine.music.complete ? 'finale' : this.guardian ? 'guardian' : this.time < this.combatUntil ? 'combat' : this.flying ? 'flight' : 'calm';
    live.engine.update(scene);
  }
  /** Kulak kameradadır; hız ve dönüş de ondan ölçülür. */
  private listen({ voices: { ear } }: Engine, step: number): void {
    const cam = this.game!.camera; cam.getWorldPosition(this.eye); cam.getWorldDirection(this.dir); const flat = Math.hypot(this.dir.x, this.dir.z) || 1;
    ear.x = this.eye.x; ear.y = this.eye.y; ear.z = this.eye.z; ear.fx = this.dir.x / flat; ear.fz = this.dir.z / flat; ear.rx = -ear.fz; ear.rz = ear.fx;
    const v = this.eye.distanceTo(this.last) / step; this.last.copy(this.eye); if (v < TELEPORT_SPEED) this.speed += (v - this.speed) * MEASURE_SMOOTH;
    const yaw = Math.atan2(ear.fx, -ear.fz), d = yaw - this.yaw; this.yaw = yaw; this.turn += (Math.atan2(Math.sin(d), Math.cos(d)) / step - this.turn) * MEASURE_SMOOTH;
  }

  private readonly onVisibility = (): void => {
    clearTimeout(this.hiding);
    if (!this.live) return; const { ctx, engine } = this.live;
    if (!document.hidden) { void ctx.resume().then(() => { if (this.live?.ctx === ctx && !document.hidden) engine.mixer.hush(false); }); return; }
    engine.mixer.hush(true); this.sleep(HIDE_FADE * 4000);
  };
  private sleep(after: number): void { clearTimeout(this.hiding); this.hiding = setTimeout(() => { if (document.hidden) void this.live?.ctx.suspend(); }, after); }
  dispose(): void {
    this.closed = true; clearTimeout(this.hiding); this.buffers = undefined; this.game = null;
    for (const f of this.off) f(); this.off.length = 0;
    if (!this.live) return;
    const { speech, engine, ctx } = this.live; this.live = null;
    speech.say([]); engine.score?.dispose(); engine.mixer.dispose(); void ctx.close();
  }
}

export const createAudio = (): GameAudio => new GameAudio();
