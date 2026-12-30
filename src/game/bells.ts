import { CustomBlending, InstancedBufferAttribute, InstancedMesh, Matrix4, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import { SITES } from '../world/settlements';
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

  /** `fought`: turna, hikâyede ya da yeniden doğmuş, şu an dövüşüyor. */
  constructor(private readonly ctx: GameContext, private readonly journey: Journey, private readonly fought: () => boolean) {
    this.all = SITES.find((s) => s.id === YARD)!.places.filter(([part]) => part === FRAME)
      .map(([, x, z], i) => ({ kind: 'ring', id: YARD, key: `${YARD}-${i}`, position: new Vector3(x, ctx.terrain.heightAt(x, z), z) }));
    this.rung = new Float32Array(this.all.length).fill(-Infinity);
    this.state = new InstancedBufferAttribute(new Float32Array(this.all.length * 2), 2);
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
      if (this.awake) for (const s of this.spots) if (Math.hypot(s.position.x - point.x, s.position.z - point.z) < reach) { this.ring(s); return; }
    });
  }
  /** Turna dövüşü sürüyor. */
  get awake(): boolean { return this.fought() || this.journey.waiting('defeat', 'cliff-crane') !== undefined; }

  update(dt: number): void {
    this.clock += dt;
    this.spots.length = 0;
    const on = this.awake || this.journey.has('line.wind');
    if (on) this.all.forEach((s, i) => { if (this.clock - this.rung[i]! > REST) this.spots.push(s); });
    this.lit += ((this.awake ? 1 : 0) - this.lit) * Math.min(1, dt * 2);
    this.light.visible = on;
    if (!on) return;
    this.all.forEach((_, i) => { const since = this.clock - this.rung[i]!; this.state.setXY(i, Math.min(1, since / FADE), this.lit * Math.min(1, Math.max(0, since - REST + 1))); });
    this.state.needsUpdate = true;
    this.light.material.uniforms.time!.value = this.clock;
  }
  ring(spot: Spot): void {
    const i = this.all.indexOf(spot), { ctx } = this, { x, z } = spot.position;
    this.rung[i] = this.clock;
    ctx.audio.play('bell_warden_hurt', { at: spot.position, gain: 1.4, rate: 0.62 + (i % 5) * 0.09 });
    ctx.atmosphere.impulse(x, z, 14, 1.4, 1.1);
    ctx.events.emit('story:flag', { flag: 'windteeth.bells' });
  }
  dispose(): void { this.stop(); this.light.removeFromParent(); this.light.geometry.dispose(); this.light.material.dispose(); this.light.dispose(); }
}

const VERTEX = /* glsl */ `
attribute vec2 state; varying vec2 vUv, vState;
void main() {
  vUv = position.xy; vState = state;
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  // Uzaktan da seçilsin: ışık uzaklıkla biraz büyür.
  float size = ${HALO.toFixed(1)} * (1.0 + 0.9 * smoothstep(25.0, 140.0, -c.z));
  c.xy += position.xy * size;
  gl_Position = projectionMatrix * c;
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vUv, vState; uniform float time;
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
  gl_FragColor = vec4(vec3(1.0, 0.82, 0.46) * c * 1.5, c * 0.25);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
