import { CustomBlending, InstancedBufferAttribute, InstancedMesh, Matrix4, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import { anchor } from '../world/layout';
import { SITES } from '../world/settlements';
import { ChimeMarks } from './chime';
import type { Journey } from './journey';
import type { Spot } from './things';

/** Çan bir kez çalınca bu kadar susar; o sürede ötekiler çalınabilir. */
const REST = 9;
/** Büyü bu yakınlıkta patlarsa çan çalar; rüzgâr daha uzağı sallar. */
const EARSHOT = { any: 9, wind: 16 };
/** Çanın yerden yüksekliği ve ışığının yarı boyu, m. */
const HANG = 4.6, HALO = 4.5;
const FADE = 2.2;
const YARD = 'canlar', FRAME = 'aski';
/** Bulmacanın çanları, çalınacakları sırayla ve pesten tize; dökümhanenin çanı karışmaz. */
const TUNE = [2, 1, 3] as const, PITCH = [0.66, 0.83, 0.99] as const, LOW = 0.6;
/** Yanlış ya da erken çalan çan bu kadar susar; yankı bu aralıkla yineler, notalar arası, yanlıştan sonra fısıltı; sn. */
const RETRY = 1.4, ECHO = { every: 9, first: 2.5, beat: 0.75, whisper: 1.1 }, SOFT = 0.55;
/** Akımın tepesi yerden bu kadar yukarıdadır; halkadan bu kadar yakın geçilir, m. */
const RISE = 19, THROUGH = { wide: 7, low: 1.5 };
const CHIMED = 'windteeth.chimed', RISEN = 'windteeth.risen';

/** Rüzgâr Dişleri'nin çanları. Çalınca turnaya seslenir; elle ya da yanında patlayan büyüyle çalar. */
export class Bells {
  /** Elle çalınabilecekler. */ readonly spots: Spot[] = [];
  private readonly all: Spot[];
  private readonly rung: Float32Array;
  private readonly state: InstancedBufferAttribute;
  private readonly light: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly stop: () => void;
  private clock = 0;
  private lit = 0;
  private readonly heard: Float32Array;
  private readonly marks: ChimeMarks;
  /** Doğru çalınan çan sayısı. */ done = 0;
  /** Yankının sıradaki notası (`TUNE` içinde) ve çalacağı an; fısıltıda tek nota çalar. */ private echo = { turn: 0, at: 0, alone: false };
  private tuned = false;

  /** `fought`: turna, hikâyede ya da yeniden doğmuş, şu an dövüşüyor. */
  constructor(private readonly ctx: GameContext, private readonly journey: Journey, private readonly fought: () => boolean) {
    this.all = SITES.find((s) => s.id === YARD)!.places.filter(([part]) => part === FRAME)
      .map(([, x, z], i) => ({ kind: 'ring', id: YARD, key: `${YARD}-${i}`, position: new Vector3(x, ctx.terrain.heightAt(x, z), z) }));
    this.rung = new Float32Array(this.all.length).fill(-Infinity);
    this.heard = this.rung.slice();
    const { x, z } = anchor('windteeth', 'cliff-crane')!;
    this.marks = new ChimeMarks(ctx, new Vector3(x, ctx.terrain.heightAt(x, z), z), TUNE.map((i) => this.all[i]!.position), RISE);
    this.state = new InstancedBufferAttribute(new Float32Array(this.all.length * 3), 3);
    const quad = new PlaneGeometry(2, 2);
    quad.setAttribute('state', this.state);
    this.light = new InstancedMesh(quad, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }), this.all.length);
    const m = new Matrix4();
    this.all.forEach(({ position: p }, i) => this.light.setMatrixAt(i, m.makeTranslation(p.x, p.y + HANG, p.z)));
    this.light.frustumCulled = false;
    this.light.renderOrder = 5;
    ctx.scene.add(this.light);
    this.stop = ctx.events.on('spell:impact', ({ id, point }) => {
      const reach = id.includes('wind') ? EARSHOT.wind : EARSHOT.any;
      if (!this.awake && !this.tuning) return;
      const far = (s: Spot): number => Math.hypot(s.position.x - point.x, s.position.z - point.z), near = this.spots.reduce<Spot | null>((a, s) => (far(s) < (a ? far(a) : reach) ? s : a), null);
      if (near) this.ring(near);
    });
  }
  /** Turna dövüşü sürüyor. */
  get awake(): boolean { return this.fought() || this.journey.waiting('defeat', 'cliff-crane') !== undefined; }
  /** Çanlar sırayla çalınmayı bekliyor. */
  get tuning(): boolean { return this.journey.waiting('flag', CHIMED) !== undefined; }
  /** Avlunun ortasındaki hava yukarı taşır. */
  get rising(): boolean { return this.awake || this.journey.waiting('flag', RISEN) !== undefined; }
  /** Sırası gelen çan. */
  get next(): Spot { return this.all[TUNE[Math.min(this.done, TUNE.length - 1)]!]!; }
  /** Akımın tepesindeki halka. */
  get top(): Vector3 { return this.marks.top; }
  /** Oyuncu halkadan geçti. */
  through({ x, y, z }: Vector3): boolean { const { top } = this; return Math.hypot(x - top.x, z - top.z) < THROUGH.wide && y > top.y - THROUGH.low; }

  update(dt: number): void {
    this.clock += dt;
    this.spots.length = 0;
    const { tuning } = this, on = tuning || this.awake || this.journey.has('line.wind');
    if (tuning !== this.tuned) { this.tuned = tuning; this.done = 0; this.echo = { turn: 0, at: this.clock + ECHO.first, alone: false }; }
    this.marks.update(dt, tuning || this.journey.waiting('flag', RISEN) !== undefined, this.journey.waiting('flag', RISEN) !== undefined, tuning ? this.done : TUNE.length);
    if (tuning) { this.sing(); TUNE.forEach((i, turn) => { if (turn >= this.done && this.clock - this.rung[i]! > RETRY) this.spots.push(this.all[i]!); }); }
    else if (on) this.all.forEach((s, i) => { if (this.clock - this.rung[i]! > REST) this.spots.push(s); });
    this.lit += ((this.awake || tuning ? 1 : 0) - this.lit) * Math.min(1, dt * 2);
    this.light.visible = on;
    if (!on) return;
    this.all.forEach((s, i) => {
      const since = this.clock - Math.max(this.rung[i]!, this.heard[i]!), ready = tuning ? +this.spots.includes(s) : Math.min(1, Math.max(0, this.clock - this.rung[i]! - REST + 1));
      this.state.setXYZ(i, Math.min(1, since / FADE), this.lit * ready, tuning ? TUNE.findIndex((t) => t === i) + 1 : 0);
    });
    this.state.needsUpdate = true;
    this.light.material.uniforms.time!.value = this.clock;
  }
  ring(spot: Spot): void {
    const i = this.all.indexOf(spot), { ctx, tuning } = this, { x, z } = spot.position;
    this.rung[i] = this.clock;
    this.sound(i, 1.4);
    ctx.atmosphere.impulse(x, z, 14, 1.4, 1.1);
    if (tuning) this.judge(i); else ctx.events.emit('story:flag', { flag: 'windteeth.bells' });
  }
  private sound(i: number, gain: number): void {
    const turn = TUNE.findIndex((t) => t === i);
    this.heard[i] = this.clock;
    if (turn >= 0) this.marks.strike(turn);
    this.ctx.audio.play('bell_warden_hurt', { at: this.all[i]!.position, gain, rate: PITCH[turn] ?? LOW });
  }
  /** Sıradaki çansa ilerler; değilse ceza yok, yankı doğrusunu fısıldar. */
  private judge(i: number): void {
    const { ctx, clock, marks: { top } } = this;
    if (i !== TUNE[this.done]) { this.echo = { turn: this.done, at: clock + ECHO.whisper, alone: true }; return; }
    this.echo = { turn: 0, at: clock + ECHO.every, alone: false };
    if (++this.done < TUNE.length) return;
    ctx.audio.play('seal_close', { at: top });
    ctx.atmosphere.impulse(top.x, top.z, 26, 2.6, 1.4);
    ctx.events.emit('story:flag', { flag: CHIMED });
  }
  /** Yankı sırayı baştan sona, pesten tize çalar. */
  private sing(): void {
    const { echo, clock } = this;
    if (clock < echo.at) return;
    this.sound(TUNE[echo.turn]!, SOFT);
    if (echo.alone || ++echo.turn === TUNE.length) this.echo = { turn: 0, at: clock + ECHO.every, alone: false }; else echo.at = clock + ECHO.beat;
  }
  dispose(): void { this.stop(); this.marks.dispose(); this.light.removeFromParent(); this.light.geometry.dispose(); this.light.material.dispose(); this.light.dispose(); }
}

const VERTEX = /* glsl */ `
attribute vec3 state; varying vec2 vUv; varying vec3 vState;
void main() {
  vUv = position.xy; vState = state;
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  // Uzaktan da seçilsin: ışık uzaklıkla biraz büyür.
  float size = ${HALO.toFixed(1)} * (1.0 + 0.9 * smoothstep(25.0, 140.0, -c.z));
  c.xy += position.xy * size;
  gl_Position = projectionMatrix * c;
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vUv; varying vec3 vState; uniform float time;
void main() {
  float r = length(vUv), a = atan(vUv.y, vUv.x), k = vState.x, c = 0.0;
  // Çalan çan: el titremeli üç halka.
  for (int i = 0; i < 3; i++) {
    float w = clamp(k * 1.5 - float(i) * 0.2, 0.0, 1.0), at = w * 0.9 + 0.012 * sin(a * 5.0 + float(i) * 2.0) + 0.008 * sin(a * 13.0);
    c += smoothstep(0.045 * (1.2 - w), 0.0, abs(r - at)) * (1.0 - w) * step(0.001, w) * (0.75 + 0.25 * sin(a * 9.0 + float(i)));
  }
  // Bekleyen çan: ılık soluk ve yükselen kıvılcımlar.
  float idle = smoothstep(0.55, 0.0, r); idle *= idle * 0.34 * (0.8 + 0.2 * sin(time * 2.1));
  for (int i = 0; i < 5; i++) {
    float h = fract(time * 0.2 + float(i) * 0.2), t = float(i) * 2.4 + time * 0.6;
    vec2 p = vUv - vec2(cos(t) * 0.26 * (1.0 - h * 0.5), h * 0.9 - 0.45);
    idle += (smoothstep(0.02, 0.0, length(p)) + 0.6 * smoothstep(0.05, 0.0, abs(p.x) * 5.0 + abs(p.y))) * sin(h * 3.1416);
  }
  c += idle * vState.y;
  // Sırası olan çan çalarken ya da yankılanırken sayısını tebeşirle gösterir.
  float tally = 0.0, shade = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 p = vUv - vec2((float(i) - (vState.z - 1.0) * 0.5) * 0.2 + (vUv.y - 0.55) * 0.12, 0.55);
    tally = max(tally, step(float(i) + 0.5, vState.z) * smoothstep(0.044, 0.022, abs(p.x) + 0.009 * sin(p.y * 46.0 + float(i) * 4.0)) * smoothstep(0.27, 0.22, abs(p.y)));
    shade = max(shade, step(float(i) + 0.5, vState.z) * smoothstep(0.17, 0.0, abs(p.x)) * smoothstep(0.4, 0.15, abs(p.y)));
  }
  float told = smoothstep(0.0, 0.08, k) * smoothstep(1.0, 0.7, k) * step(k, 0.999); tally *= told; shade *= told * 0.6;
  gl_FragColor = vec4(mix(vec3(1.0, 0.82, 0.46) * c * 1.5 * (1.0 - shade) + vec3(0.05, 0.06, 0.17) * shade, vec3(1.0, 0.95, 0.8) * 1.15, tally), max(max(c * 0.25, shade), tally));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
