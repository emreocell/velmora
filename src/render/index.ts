import { painted } from '../bildir/frame';
/** Görüntünün tek girişi: gökyüzü, ışık, gölge, ot eğilme alanı ve son işleme. Döngü `update` sonra `render` çağırır. */
import { Color, HemisphereLight, NoToneMapping, type PerspectiveCamera, type Texture, Vector3 } from 'three';
import type { GameContext, Quality, System } from '../contracts';
import { BendField } from './bendField';
import { CloudShafts } from './cloudShafts';
import { CloudTear } from './cloudTear';
import { splitDepthMaterials } from './depthVariants';
import { Gulls } from './gulls';
import { RegionMood } from './mood';
import { Motes } from './motes';
import { Pace } from './pace';
import { keyLight, makePalette, samplePalette } from './palette';
import { Post } from './post';
import { prepare } from './prepare';
import { Rain } from './rain';
import { Shafts } from './shafts';
import { Sky } from './sky';
import { Wisps } from './wisps';
import { SunShadows } from './sunShadows';
import { paintUniforms as U } from './uniforms';

export { REGION_IDS, type RegionSampler } from './mood';
export { paintMaterial, paintModel, toPaint, type PaintOptions } from './paintMaterial';
export { suggestQuality, type Suggestion } from './suggest';
export { paintUniforms } from './uniforms';

/** Atmosfer isteklerinin yaklaşma hızı (1/sn). */
const EASE = 3.2, WET_RATE = 0.25, DRY_RATE = 0.03, WIND_SPEED = 5.5;
/** Bu kadar saniyelik sıçramada bütün gölge kademeleri baştan çizilir. */
const TIME_JUMP = 0.2;
const STORM_AMBIENT = new Color('#5a56a4'), STORM_FOG = new Color('#30284f'), STORM_SUN = new Color('#9a7fd6');
/** Kuzey ışığının kara düşen payı. */
const AURORA_LIGHT = new Color(0.03, 0.12, 0.11);
/** Sakin havada yağan karın tipiye oranı; tipide sis bu kat yoğunlaşır. */
const CALM_SNOW = 0.32, BLIZZARD_FOG = 5, BLIZZARD = new Color('#7f86bd');
/** Yağmur sporu, külü ve yaprağı yere indirir; kar yağmaya devam eder. */
const RAIN_CLEARS = 0.8;
/** Bulut gölgesinin rüzgâra göre hızı; en uzak görünen yer (m). */
const CLOUD_DRIFT = 0.9, FARTHEST = 6500;
/** Bulut arasından inen huzmelerin parlaklığı. */
const BEAMS = 0.3;
/** Bulutun içindeki sis yoğunluğu ve örtmesi; girip çıkarken yaklaşma hızı (1/sn). */
const MILK_FOG = 0.02, MILK_COVER = 0.985, MILK_EASE = 5, MILK_LIGHT = 1.02, MILK_WHITE = 0.42;
/** Su yüzeyleri saydamdır; bulutların altına çizilsin diye sıraları bu kadar geri alınır. */
const WATER_NAMES = ['su', 'akarsular'], WATER_ORDER = -1000;
const MOON_DIRECTION = new Vector3(0.45, 0.62, -0.64).normalize();
const LIGHT_MOTES = ['fluff', 'petal', 'leaf', 'spore', 'ash', 'ember'] as const;
const toward = (now: number, goal: number, k: number): number => now + (goal - now) * k;

export class Painter implements System {
  readonly id = 'render';
  private readonly palette = makePalette();
  private readonly shadows: SunShadows;
  private readonly fill = new HemisphereLight('#ffffff', '#ffffff', 1);
  private readonly post: Post;
  private readonly bend: BendField;
  private readonly rain: Rain;
  private readonly motes: Motes;
  private readonly wisps: Wisps;
  private readonly shafts: Shafts;
  private readonly gulls: Gulls;
  private readonly tear: CloudTear;
  private readonly beams: CloudShafts;
  /** Bölge havası; `mood.source` verilince dünya bölgelere ayrılır. */ readonly mood = new RegionMood();
  /** `pace.adaptive` iç çözünürlüğü kare süresine uydurur, `pace.cap` kare tavanıdır; ikisini de oyun açar. */ readonly pace = new Pace();
  private sky!: Sky;
  private brush!: Texture;
  private readonly air = { darken: 0, tint: new Color(1, 1, 1), gather: 0, rain: 0, wind: 0.6 };
  /** Bulut içinin süt rengi. */ private readonly milk = { value: new Color() };
  private readonly white = new Color();
  private readonly forward = new Vector3();
  private inCloud = 0;
  private readonly sunDisc = new Vector3();
  private readonly sunLight = new Color();
  private time = 0;
  private drawnAt = -1;
  private settled = false;
  private layered = false;
  private gray = 0;
  /** 0..1 bulutların yere düşen gölgesi; dünya açılınca verilir. */ cloudShade = 0;
  /** 0..1 göğün mührünün tamamlanması; hikâye sürer. */ sealProgress = 0.54; /** Çemberin son yayı tebeşir yamadır. */ sealPatched = false;

  private readonly groundAt = (x: number, z: number): number => this.ctx.terrain.heightAt(x, z);

  constructor(private readonly ctx: GameContext) {
    ctx.renderer.toneMapping = NoToneMapping;
    ctx.renderer.shadowMap.enabled = true;
    splitDepthMaterials();
    this.shadows = new SunShadows(ctx.scene, ctx.quality);
    this.post = new Post(ctx.renderer, ctx.quality); this.post.pace = this.pace;
    this.bend = new BendField(ctx);
    this.rain = new Rain(ctx.scene, ctx.rng.fork('yagmur'));
    this.motes = new Motes(ctx.scene, ctx.rng.fork('tanecik'), ctx.quality);
    this.wisps = new Wisps(ctx, ctx.scene, this.mood.wispColor);
    this.shafts = new Shafts(ctx, ctx.scene);
    this.gulls = new Gulls(ctx, ctx.scene);
    this.tear = new CloudTear(ctx.scene, ctx.rng.fork('bulut-teli'), this.milk);
    this.beams = new CloudShafts(ctx.scene, ctx.quality);
    ctx.scene.add(this.fill);
  }

  async init(): Promise<void> {
    const load = (n: string, repeat = false): Promise<Texture> => this.ctx.loadTexture(n, { srgb: false, repeat });
    const [brush, sheetA, sheetB, feather] = await Promise.all([load('img/doga/firca.webp', true), load('world/gok/kume-a.webp'), load('world/gok/kume-b.webp'), load('world/gok/tuy.webp', true)]);
    brush.anisotropy = 4; feather.anisotropy = 4;
    this.brush = brush; U.uBrush.value = brush;
    if (this.ctx.quality === 'ultra') await this.waitForPrograms();
    this.sky = new Sky(this.ctx, { sheetA, sheetB, feather });
  }

  /** İlk doku çizimi sırasında sürücünün derleme kuyruğuna takılma. */
  waitForPrograms(): Promise<void> {
    const { renderer } = this.ctx;
    return prepare(renderer, renderer.info.programs?.slice() ?? [], () => {});
  }

  setQuality(q: Quality): void { this.bend.setQuality(q); this.shadows.setQuality(q); this.post.setQuality(q); this.motes.setQuality(q); this.beams.setQuality(q); this.sky?.setQuality(q); this.drawnAt = -1; this.layered = false; }
  /** Son karenin derinliği; fotoğrafın alan derinliği okur. */ get depth(): Texture { return this.post.depth; }
  /** CameraFx.desaturate buraya bağlanır. */
  setGray(amount: number): void { this.gray = amount; }

  update(dt: number, time: number): void {
    const want = this.ctx.atmosphere, air = this.air, k = this.settled ? 1 - Math.exp(-EASE * dt) : 1;
    const first = !this.settled; this.settled = true; this.time = time; if (!this.layered) this.layerWater();
    air.darken = toward(air.darken, want.darken, k); air.gather = toward(air.gather, want.gather.amount, k); air.rain = toward(air.rain, want.rain, k);
    air.wind = toward(air.wind, want.wind.strength, k); air.tint.lerp(want.tint, k);

    const mood = this.mood, local = mood.numbers, eye = this.ctx.camera.position;
    mood.update(eye.x, eye.z, dt);
    const p = samplePalette(want.hour, this.palette);
    mood.paint(p);
    const fade = keyLight(want.hour, this.sunDisc, U.uSunDir.value), dark = air.darken;
    U.uTime.value = time;
    U.uSunDisc.value.copy(this.sunDisc);
    this.sunLight.copy(p.sun).lerp(STORM_SUN, dark * 0.9).multiply(air.tint);
    U.uSunColor.value.copy(this.sunLight).multiplyScalar(p.sunPower * fade * (1 - dark * 0.74));
    U.uAmbientSky.value.copy(p.ambientSky).lerp(STORM_AMBIENT, dark * 0.75).multiplyScalar(p.ambientPower * (1 - dark * 0.3)).multiply(air.tint);
    U.uAmbientGround.value.copy(p.ambientGround).lerp(STORM_AMBIENT, dark * 0.6).multiplyScalar(p.ambientPower * (1 - dark * 0.45));
    const north = local.aurora * Math.sqrt(p.stars) * (1 - dark * 0.8), spill = north * p.stars;
    U.uAmbientSky.value.r += AURORA_LIGHT.r * spill; U.uAmbientSky.value.g += AURORA_LIGHT.g * spill; U.uAmbientSky.value.b += AURORA_LIGHT.b * spill;
    U.uShadowTint.value.copy(p.shadow);
    const frost = Math.min(1, mood.motes.snow), blizzard = frost * Math.min(1, air.rain);
    U.uFogShape.value.set(local.density * (1 + BLIZZARD_FOG * blizzard), local.falloff, local.base, local.cover); U.uGlow.value = local.glow * (0.55 + 0.45 * Math.max(p.stars, dark));
    U.uFogColor.value.copy(p.fog).lerp(STORM_FOG, dark * 0.85).lerp(BLIZZARD, blizzard * 0.6);
    U.uFogSun.value.copy(p.fogSun).lerp(STORM_FOG, dark * 0.25);
    const len = Math.hypot(want.wind.x, want.wind.z) || 1;
    U.uWind.value.set(want.wind.x / len, want.wind.z / len, air.wind, U.uWind.value.w + dt * WIND_SPEED * (0.45 + air.wind));
    U.uCloudShade.value.set(U.uWind.value.x * U.uWind.value.w * CLOUD_DRIFT, U.uWind.value.y * U.uWind.value.w * CLOUD_DRIFT, this.cloudShade * (1 - dark) * (1 - p.stars));
    const reach = Math.min(FARTHEST, (this.ctx.camera as PerspectiveCamera).far * 0.95); U.uFogFar.value.set(reach * 0.1, reach * 0.8, dark * air.gather);
    U.uFlash.value.w = want.flash; U.uFlashAt.value.set(want.gather.x, want.gather.z);
    U.uWet.value = Math.min(1, Math.max(0, U.uWet.value + dt * (air.rain > 0.02 ? air.rain * WET_RATE : -DRY_RATE)));
    U.uMarks.value = this.ctx.marks.texture; U.uMarksAt.value.set(this.ctx.marks.origin.x, this.ctx.marks.origin.z, 1 / this.ctx.marks.size);

    const s = this.sky.uniforms;
    U.uSkyTop.value.copy(p.zenith); U.uSkyMid.value.copy(p.mid); U.uSkyEdge.value.copy(p.horizon); U.uSkyGlow.value.copy(p.glow);
    s.uCloudLit.value.copy(p.cloudLit); s.uCloudDark.value.copy(p.cloudShade); s.uStars.value = p.stars;
    s.uDisc.value.copy(p.sun).multiplyScalar(this.sunDisc.y > -0.06 ? 5.5 : 0); s.uMoonDir.value.copy(MOON_DIRECTION);
    s.uSeal.value.x = this.sealProgress; s.uSeal.value.y = 0.5 + p.stars * 0.35; s.uSeal.value.z = this.sealPatched ? 1 : 0;
    s.uAir.value.set(local.clouds, local.veil, north);
    s.uGather.value.set(want.gather.x, want.gather.z, air.gather, dark); s.uTint.value.copy(air.tint);
    this.sky.volume.update(eye, U.uSunDir.value, U.uCloudShade.value, Math.min(1, local.clouds * 1.2) * Math.max(0, 1 - air.gather * 1.4), this.groundAt);
    const inside = this.sky.volume.field.inside(eye.x, eye.y, eye.z);
    this.inCloud = first ? inside : toward(this.inCloud, inside, 1 - Math.exp(-MILK_EASE * dt));
    this.milk.value.copy(p.cloudLit).lerp(this.white.setScalar(p.cloudLit.r * 0.3 + p.cloudLit.g * 0.6 + p.cloudLit.b * 0.1), MILK_WHITE).multiplyScalar(MILK_LIGHT).lerp(STORM_FOG, dark * 0.8).multiply(air.tint);
    this.sky.volume.milk.value.set(this.milk.value.r, this.milk.value.g, this.milk.value.b, this.inCloud);
    const shape = U.uFogShape.value; shape.x = toward(shape.x, MILK_FOG, this.inCloud ** 2); shape.w = toward(shape.w, MILK_COVER, this.inCloud);
    U.uFogColor.value.lerp(this.milk.value, this.inCloud); U.uFogSun.value.lerp(this.milk.value, this.inCloud * 0.5);
    this.tear.update(eye, this.ctx.camera.getWorldDirection(this.forward), this.inCloud, dt);

    this.fill.color.copy(U.uAmbientSky.value); this.fill.groundColor.copy(U.uAmbientGround.value);
    // Karlı bölgede yağmur kar olarak yağar.
    const dry = 1 - RAIN_CLEARS * Math.min(1, air.rain);
    this.rain.update(air.rain * (1 - frost));
    for (const kind of LIGHT_MOTES) mood.motes[kind] *= dry;
    mood.motes.snow *= CALM_SNOW + (1 - CALM_SNOW) * blizzard;
    this.motes.update(mood.motes, U.uWind.value, dt);
    this.wisps.update(local.wisps * (0.5 + 0.5 * Math.min(1, air.wind)) * (1 + blizzard), mood.wispLift, U.uWind.value, dt);
    this.shafts.update(local.shafts * fade * (1 - dark) * (1 - p.stars)); this.gulls.update(local.gulls * (1 - dark) * (1 - p.stars));
    this.beams.update(eye, U.uSunDir.value, U.uCloudShade.value, this.cloudShade > 0 ? BEAMS * Math.min(1, local.clouds * 1.2) * fade * (1 - dark) * (1 - p.stars) * (1 - this.inCloud) : 0);
    this.post.setLook(p.exposure, this.gray);
    this.bend.update(this.ctx.renderer, dt);
  }

  /** Suyu bulutların altına alır; su kaliteyle yeniden kurulunca bir daha çağrılır. */
  private layerWater(): void {
    this.layered = true;
    for (const name of WATER_NAMES) this.ctx.scene.getObjectByName(name)?.traverse((o) => { if (o.renderOrder > WATER_ORDER / 2) o.renderOrder += WATER_ORDER; });
  }

  /** Kare tavanı doluysa çizmez ve false döner; tuvalde önceki resim kalır. */
  render(now = performance.now()): boolean {
    if (!this.pace.due(now)) return false;
    this.post.scale = this.pace.scale;
    const camera = this.ctx.camera as PerspectiveCamera;
    camera.updateMatrixWorld();
    if (Math.abs(this.time - this.drawnAt) > TIME_JUMP) this.shadows.refresh();
    this.drawnAt = this.time;
    this.shadows.update(camera, U.uSunDir.value, U.uSunColor.value, 1);
    this.post.render(this.ctx.scene, camera, this.sunDisc, (1 - this.air.darken * 0.75) * Math.min(1, Math.max(0, this.sunDisc.y * 12 + 0.6)));
    painted(this.ctx.renderer.domElement);
    return true;
  }

  /** Lab geri sardığında birikmiş durumu siler. */
  reset(): void {
    this.settled = false; this.layered = false; this.drawnAt = -1; U.uWind.value.w = 0; U.uWet.value = 0;
    this.bend.reset(); this.mood.reset(); this.motes.reset(); this.wisps.reset(); this.tear.reset();
  }

  dispose(): void {
    this.ctx.scene.remove(this.fill);
    this.shadows.dispose(); this.post.dispose(); this.bend.dispose(); this.rain.dispose(); this.motes.dispose(); this.wisps.dispose(); this.shafts.dispose(); this.gulls.dispose(); this.tear.dispose(); this.beams.dispose();
    this.sky.dispose(); this.brush.dispose();
  }
}
