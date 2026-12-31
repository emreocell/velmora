import { FramebufferTexture, LinearFilter, type PerspectiveCamera, type Texture, Vector2, Vector3, type WebGLRenderer } from 'three';
import { ease, lerp } from '../player/maths';
import { Pass } from '../render/fullscreen';

/** Odak sürgüsünün ortası kahramandır; uçları bu katın üs aralığında yaklaşır ve uzaklaşır. */
const REACH = 9;
/** Açıklık: 1 m^-1 odak farkının ekran yüksekliğine oranı ve en çok yayılma. */
const APERTURE = 0.028, WIDEST = 0.0135;

/** Kahraman kadraj dışındayken odak uzaklığı ve odağın yeni yere kayma hızı. */
const SCENERY = 14, PULL = 5;
/** Odak ayağa değil göğse bakar (m); göğüs kadrajı bu kadar taşınca konu manzaradır. */
const CHEST = 1.2, EDGE = 1.15;
const seen = new Vector3();

const BLUR = /* glsl */`
uniform sampler2D uSource, uDepth; uniform vec2 uTexel; uniform vec4 uLens; uniform vec2 uPlanes;
float far(vec2 p){ float d = texture(uDepth, p).r * 2. - 1.; return 2. * uPlanes.x * uPlanes.y / (uPlanes.y + uPlanes.x - d * (uPlanes.y - uPlanes.x)); }
float spread(float d){ return min(abs(1. / d - 1. / uLens.x) * uLens.y, uLens.z); }
void main(){
  float here = far(vUv), own = spread(here); vec3 sum = texture(uSource, vUv).rgb; float total = 1.;
  for (int i = 1; i < 72; i++) {
    float r = sqrt(float(i) / 71.) * uLens.z, a = float(i) * 2.39996;
    vec2 p = vUv + vec2(cos(a), sin(a)) * r * uTexel; float d = far(p), s = spread(d);
    // Netteki kenar arkaya akmaz: uzaktaki örnek, buranın yayılımından çok taşamaz.
    if (d > here) s = min(s, own * 2.);
    float w = smoothstep(r - 1., r + 1., s); vec3 c = texture(uSource, p).rgb;
    sum += mix(sum / total, c, w); total += 1.;
  }
  outColor = vec4(sum / total, 1.);
}`;

/** Fotoğrafın alan derinliği: bitmiş resmin üstünde, sahnenin derinliğiyle. */
export class Lens {
  /** 0..1 */ focus = 0.5; /** Açıklığın payı; küçüldükçe arka netleşir. */ open = 1;
  private subject = SCENERY;
  private shot: FramebufferTexture | null = null;
  private readonly size = new Vector2();
  private readonly pass = new Pass('mercek', {
    uSource: { value: null as Texture | null }, uDepth: { value: null as Texture | null }, uTexel: { value: new Vector2() },
    /** x odak uzaklığı, y açıklık (piksel·m), z en çok yayılma (piksel) */ uLens: { value: [5, 0, 0, 0] }, uPlanes: { value: new Vector2() },
  }, BLUR);

  /** Odağı kahramanda tutar; `dt` sonsuzsa beklemeden oturur. */
  follow(camera: PerspectiveCamera, hero: Vector3, dt: number): void {
    seen.copy(hero).y += CHEST;
    const away = camera.position.distanceTo(seen);
    seen.project(camera);
    const framed = Math.abs(seen.x) < EDGE && Math.abs(seen.y) < EDGE && seen.z < 1;
    this.subject = lerp(this.subject, framed ? away : SCENERY, ease(PULL, dt));
  }
  draw(renderer: WebGLRenderer, camera: PerspectiveCamera, depth: Texture): void {
    renderer.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size, u = this.pass.uniforms;
    if (this.shot?.image.width !== w || this.shot.image.height !== h) {
      this.shot?.dispose();
      this.shot = new FramebufferTexture(w, h);
      this.shot.minFilter = this.shot.magFilter = LinearFilter;
    }
    renderer.setRenderTarget(null);
    renderer.copyFramebufferToTexture(this.shot);
    u.uSource.value = this.shot; u.uDepth.value = depth;
    u.uTexel.value.set(1 / w, 1 / h); u.uPlanes.value.set(camera.near, camera.far);
    u.uLens.value = [Math.max(0.4, this.subject * REACH ** ((this.focus - 0.5) * 2)), APERTURE * this.open * h, WIDEST * h, 0];
    this.pass.draw(renderer, null);
  }
  dispose(): void { this.shot?.dispose(); this.pass.dispose(); }
}
