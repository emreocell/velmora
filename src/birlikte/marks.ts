/** Yerdeki işaretler: koruyucunun baktığı kahramanın ayağındaki halka ve düşenin çevresindeki ışık çemberi. */
import { CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, Color } from 'three';
import type { GameContext } from '../contracts';
import { HalfSeal } from '../game/halfseal';
import type { Bout } from './bout';
import { SEATS, type Seat } from './protocol';

/** Halkanın yarıçapı ve zeminden payı, m; yeni hedefte bu kadar geniş başlar ve bu sürede oturur. */
const GAZE = { size: 1.25, lift: 0.07, wide: 1.9, settle: 0.32, fade: 0.2 };
const LOOK = { mine: { color: new Color('#ff8a3c'), strong: 1 }, other: { color: new Color('#ffe9c4'), strong: 0.42 } };
/** Işık çemberi; kaldırılmaya başlanana dek bekler. */
const REVIVE = 1.9;
/** Hedef olduğumun sesi. */
const NOTICE = { name: 'seal_chalk', rate: 1.35, gain: 0.7 };
const FLAT = new Vector3(0, 1, 0);

const VERTEX = /* glsl */ `varying vec2 at; void main(){ at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
/** Kuru fırçayla çizilmiş halka; koruyucuya bakan yanında (-z) dolgun bir uç, iki yanında birer çentik. */
const FRAGMENT = /* glsl */ `varying vec2 at; uniform vec3 color; uniform float strong, clock;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
void main(){
  float r = length(at), a = atan(at.x, -at.y), px = fwidth(r) + .002;
  float w = .035 * (.7 + .6 * noise(vec2(a * 5., 3.))), dry = .55 + .45 * smoothstep(.2, .6, noise(vec2(a * 21., r * 60.)));
  float ring = smoothstep(w + px, w - px, abs(r - .7)) * dry;
  float thin = smoothstep(.012 + px, .012 - px, abs(r - .6)) * .6 * step(.35, noise(vec2(a * 9., 8.)));
  float side = abs(at.x), tip = (-at.y - .74) / .24, wedge = step(0., tip) * step(tip, 1.) * smoothstep((1. - tip) * .15 + px, (1. - tip) * .15 - px, side);
  float glow = exp(-abs(r - .7) * 9.) * .22 * step(r, 1.);
  float ink = max(max(ring, thin), wedge), beat = .85 + .15 * sin(clock * 5.);
  gl_FragColor = vec4(color * (ink * 1.25 + glow) * beat * strong, ink * .55 * strong);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Marks {
  private readonly gaze: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly circles: HalfSeal[];
  private readonly turn = new Quaternion();
  private readonly spot = new Vector3();
  private readonly up = new Vector3();
  private who = -1;
  private age = 0;

  constructor(private readonly ctx: GameContext, private readonly bout: Bout) {
    const g = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), uniforms = { color: { value: LOOK.mine.color.clone() }, strong: { value: 0 }, clock: { value: 0 } };
    this.gaze = new Mesh(g, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }));
    this.gaze.renderOrder = 2; this.gaze.visible = false; ctx.scene.add(this.gaze); this.circles = SEATS.map(() => new HalfSeal(ctx, REVIVE));
  }
  update(dt: number): void { this.look(dt); for (const s of SEATS) this.circle(s, dt); }
  /** Kalkanın çevresinde kısa bir esinti. */
  rose(seat: Seat): void { const { x, z } = this.hero(seat); this.ctx.atmosphere.impulse(x, z, 7, 1.4, 0.9); this.ctx.audio.play('seal_close', { at: this.hero(seat), gain: 0.6, rate: 1.3 }); }
  dispose(): void { this.gaze.removeFromParent(); this.gaze.geometry.dispose(); this.gaze.material.dispose(); for (const c of this.circles) c.dispose(); }

  private hero(seat: number): Vector3 { const { bout } = this; return seat === bout.client.seat ? bout.player.position : bout.mates.at(seat as Seat).puppet.position; }
  private look(dt: number): void {
    const { bout, gaze, ctx, spot, up } = this, { watched, client: { seat } } = bout, { color, strong, clock } = gaze.material.uniforms as { color: { value: Color }; strong: { value: number }; clock: { value: number } };
    if (watched !== this.who) { this.who = watched; this.age = 0; if (watched === seat) ctx.audio.play(NOTICE.name, NOTICE); }
    this.age += dt; clock.value += dt; const mine = watched === seat, look = mine ? LOOK.mine : LOOK.other;
    strong.value += ((watched === -1 ? 0 : look.strong) - strong.value) * Math.min(1, dt / GAZE.fade); gaze.visible = strong.value > 0.01; if (watched === -1 || !bout.lair.pack) return;
    color.value.copy(look.color); const p = this.hero(watched), y = ctx.terrain.heightAt(p.x, p.z); spot.set(p.x, Math.max(y, ctx.solids.topAt(p.x, p.z, p.y)), p.z);
    if (spot.y > y + 0.05) up.copy(FLAT); else ctx.terrain.normalAt(p.x, p.z, up);
    const { position: g } = bout.lair.pack.foe, k = Math.min(1, this.age / GAZE.settle); gaze.position.copy(spot).addScaledVector(up, GAZE.lift);
    gaze.quaternion.setFromUnitVectors(FLAT, up).multiply(this.turn.setFromAxisAngle(FLAT, Math.atan2(p.x - g.x, p.z - g.z))); gaze.scale.setScalar(GAZE.size * (GAZE.wide + (1 - GAZE.wide) * (1 - (1 - k) ** 3)));
  }
  private circle(s: Seat, dt: number): void {
    const { bout, ctx, spot } = this, { client } = bout, c = this.circles[s]!;
    if (!bout.fighting || client.stands[s]?.s !== 'down') { c.hide(); return; }
    const p = this.hero(s), y = ctx.terrain.heightAt(p.x, p.z); c.lay(spot.set(p.x, Math.max(y, ctx.solids.topAt(p.x, p.z, p.y)), p.z));
    c.show(0, true, client.raised(s)); c.update(dt);
  }
}
