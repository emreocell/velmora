/** Üst büyünün nişanı: ineceği yere çizilen, dolumla kapanan halka; yayda uçtan hedefe ince atış çizgisi. */
import * as THREE from 'three';
import type { Terrain } from '../../../contracts';
import type { Part } from '../../../fx/lanes';
import { NOISE2 } from '../../../fx/particles/glsl';
import type { Act } from '../../act';
import { HELD, HOLD_SPELL, SPELLS, heldId, type HeldTier, type SpellId } from '../../balance';
import { HEAT, dye, toneOf, toneUniforms } from '../../attacks/palette';
import type { Grip } from '../../attacks/grip';
import type { Load } from '../../hold';
import { ramp } from '../../kit';

/** Araziye oturan satırların yarıçap payı; çizginin geçtiği yerde sıktır */
const ROWS = [0, 0.35, 0.6, 0.76, 0.86, 0.93, 1, 1.06] as const;
const SPOKES = 72;
const LIFT = 0.2;
/** Bu kadar kaymadan ya da büyümeden araziye yeniden oturtulmaz, m */
const SLIP = 0.12;
const DYING = 16;
/** Önündeki 2,5 m'lik örtünün ardında halkanın kalan ışığı: başak halkayı yutmasın, beden örtsün */
const VEIL = 0.4;
/** Halkanın içindeki otun yatırıldığı aralık (sn) ve şiddeti */
const LAY = { gap: 0.3, amount: 0.8 } as const;
/** Atış çizgisinin eni (m) ve ekranda en az kapladığı piksel */
const LINE = { width: 0.045, pixels: 3.2 } as const;

const blend = { transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide } as const;
const DISC_FRAG = /* glsl */ `
uniform float uPower, uShare, uTier, uFlash, uStall, uSeed, uRadius, uSpread, uTime, uMark; varying vec2 vQ; varying float vFar;
${NOISE2}${HEAT}
void main() {
  float r = length(vQ), ang = atan(vQ.y, vQ.x), run = (ang + uSpread) / (2. * uSpread), m = r * uRadius, px = fwidth(m) * 1.1; vec2 way = vQ / max(r, .001);
  float inside = uSpread > 3.1 ? 1. : smoothstep(-.012, .012, run) * smoothstep(1.012, .988, run), torn = noise2(way * 7. + uSeed), hair = noise2(way * 31. + vec2(m * 5., uSeed)), wob = (noise2(way * 2.6 + uSeed) - .5) * .09 * (1. + uRadius * .06);
  float wide = .045 + uRadius * .006, rim = smoothstep(wide + px, wide * .3, abs(m - uRadius + wob)) * (.55 + .6 * torn) * smoothstep(.12, .4, hair + torn * .5);
  float bandAt = uRadius * .93 - .1, band = .07 + uRadius * .013, on = smoothstep(uShare + .004, uShare - .004, run), track = smoothstep(band + px, band * .55, abs(m - bandAt + wob * .6));
  float fill = track * on * (.55 + .75 * hair), rest = track * (1. - on) * .16, front = track * exp(-abs(run - uShare) * uRadius * 9.) * 1.2;
  float notch = 0.; for (int i = 0; i < 2; i++) { float at = i == 0 ? uMark : .998, arc = abs(run - at) * 2. * uSpread * m; if (i == 1 && uSpread > 3.1) arc = min(arc, run * 2. * uSpread * m); notch += smoothstep(1. + px / wide, .72, arc / (wide * 2.4) + abs(m - bandAt) / (band * 3.2)) * (uTier > float(i) + .5 ? 1.5 : .6); }
  float turn = uTime * .5, dash = smoothstep(.1, .3, sin((ang + turn) * 9.) * .5 + .3 + (torn - .5) * .5), inner = smoothstep(wide * .8 + px, 0., abs(m - uRadius * .66 + wob)) * dash * step(.5, uTier) + smoothstep(wide * 1.4 + px, 0., abs(m - uRadius * (.42 + .03 * sin((ang - turn) * 6.)) + wob)) * step(1.5, uTier);
  float glowIn = smoothstep(.2, 1., r) * smoothstep(1.02, .98, r), wash = glowIn * glowIn * (.05 + .1 * uTier * .5) * (.6 + .8 * noise2(way * 5. + vec2(r * 3. - uTime * .7, uSeed)));
  float pulse = uFlash * smoothstep(1.2, .2, abs(m - uRadius * (1. - uFlash) * 1.1)) * .8;
  float h = rim * .75 + fill * (.7 + .15 * uTier) + rest + front + notch + inner * .7 + wash + pulse; h *= mix(1., .45, uStall);
  float cover = clamp(rim * .7 + track * .35 + notch + inner * .6 + pulse * .4, 0., 1.); vec3 col = heat(clamp(h * .85, 0., 1.)) * min(h, 1.35); col = mix(col, uInk, cover * (1. - min(h, 1.)) * .5);
  float brim = inside * smoothstep(1.06, 1.03, r) * mix(.18, 1., smoothstep(3., 8.5, vFar)); // göze yakın yay bedeni bant gibi kesmesin
  #ifdef VEIL
    brim *= VEIL * smoothstep(7., 11., vFar);
  #endif
  gl_FragColor = vec4(col, cover) * brim * uPower;
  #include <colorspace_fragment>
}`;
const LINE_VERT = /* glsl */ `
uniform vec3 uFrom, uTo; uniform float uHeight, uWidth, uPixels; varying vec3 vRun;
void main() {
  vec3 way = uTo - uFrom, p = uFrom + way * position.x, side = normalize(cross(way, cameraPosition - p)); float pixel = -(viewMatrix * vec4(p, 1.)).z * 2. / (projectionMatrix[1][1] * uHeight), wide = max(uWidth, pixel * uPixels);
  p += side * wide * position.y; vRun = vec3(position.x * length(way), position.y, length(way)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const LINE_FRAG = /* glsl */ `
uniform float uPower, uShare, uTime; varying vec3 vRun;
${NOISE2}${HEAT}
void main() {
  float m = vRun.x, wide = abs(vRun.y), core = smoothstep(.5, .3, wide), rim = smoothstep(1., .62, wide), flow = noise2(vec2(m * 1.4 - uTime * 9., 3.));
  float dash = smoothstep(.16, .24, abs(fract(m * .45 - uTime * 1.6) - .5) + .3 * uShare), ends = smoothstep(.5, 2.4, m) * smoothstep(vRun.z, vRun.z - .4, m), a = dash * ends * mix(.55, 1., uShare); // dolarken kesik çizgi kapanır
  gl_FragColor = vec4(mix(uInk * .6, heat(.55 + .4 * uShare * flow) * 1.25, core) * a, a) * rim * uPower;
  #include <colorspace_fragment>
}`;

class Landing implements Part {
  readonly object = new THREE.Group();
  readonly seat = new THREE.Vector3();
  readonly tip = new THREE.Vector3();
  readonly end = new THREE.Vector3();
  readonly disc: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Aynı halkanın otun ve tümseğin ardından seçilen soluk kopyası */
  readonly veil: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly line: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly fitted = new THREE.Vector3(Infinity, 0, 0);
  private power = 0;
  private fresh = false;

  constructor() {
    const g = new THREE.BufferGeometry(), n = ROWS.length * (SPOKES + 1), idx: number[] = [], q = new Float32Array(n * 2); let o = 0;
    ROWS.forEach((r, i) => { for (let s = 0; s <= SPOKES; s++, o++) { const a = (s / SPOKES) * Math.PI * 2; q[o * 2] = Math.cos(a) * r; q[o * 2 + 1] = Math.sin(a) * r; if (i + 1 < ROWS.length && s < SPOKES) idx.push(o, o + 1, o + SPOKES + 1, o + SPOKES + 1, o + 1, o + SPOKES + 2); } });
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aFlat', new THREE.BufferAttribute(q, 2)); g.setIndex(idx);
    const num = (value: number): THREE.IUniform<number> => ({ value }), time = num(0), power = num(0), share = num(0), tone = toneUniforms();
    this.disc = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...blend, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -4, uniforms: { uPower: power, uShare: share, uTime: time, uTier: num(0), uFlash: num(0), uStall: num(0), uSeed: num(0), uRadius: num(1), uSpread: num(Math.PI), uTurn: num(0), uMark: num(HOLD_SPELL[0] / HOLD_SPELL[1]), ...tone },
      vertexShader: 'attribute vec2 aFlat; uniform float uTurn; varying vec2 vQ; varying float vFar; void main() { float c = cos(uTurn), s = sin(uTurn); vQ = vec2(c * aFlat.x + s * aFlat.y, c * aFlat.y - s * aFlat.x); vec4 eye = modelViewMatrix * vec4(position, 1.); vFar = length(eye.xyz); gl_Position = projectionMatrix * eye;\n#ifdef VEIL\n eye.xyz *= max(.1, 1. - PULL / length(eye.xyz)); vec4 near = projectionMatrix * eye; gl_Position.z = near.z / near.w * gl_Position.w;\n#endif\n}', fragmentShader: DISC_FRAG }));
    const under = this.disc.material, veil = new THREE.ShaderMaterial({ ...blend, defines: { VEIL, PULL: '2.5' }, vertexShader: under.vertexShader, fragmentShader: under.fragmentShader }); veil.uniforms = under.uniforms; this.veil = new THREE.Mesh(g, veil);
    this.line = new THREE.Mesh(new THREE.PlaneGeometry(1, 2).translate(0.5, 0, 0), new THREE.ShaderMaterial({ ...blend, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, uniforms: { uPower: power, uShare: share, uTime: time, uFrom: { value: this.tip }, uTo: { value: this.end }, uHeight: num(720), uWidth: num(LINE.width), uPixels: num(LINE.pixels), ...tone } }));
    this.line.onBeforeRender = (r) => { this.line.material.uniforms.uHeight!.value = r.getRenderTarget()?.height ?? r.domElement.height; };
    this.disc.renderOrder = 5; this.veil.renderOrder = 4; this.line.renderOrder = 17; for (const m of [this.disc, this.veil, this.line]) { m.frustumCulled = false; this.object.add(m); }
  }

  /** Halkayı `seat` çevresine oturtur. */
  settle(terrain: Terrain, radius: number): void {
    const { seat, fitted, disc } = this, u = disc.material.uniforms, at = disc.geometry.getAttribute('position') as THREE.BufferAttribute, flat = disc.geometry.getAttribute('aFlat') as THREE.BufferAttribute;
    if (Math.hypot(seat.x - fitted.x, seat.z - fitted.z) < SLIP && Math.abs(radius - (u.uRadius!.value as number)) < SLIP) return;
    fitted.copy(seat); u.uRadius!.value = radius; for (let i = 0; i < at.count; i++) { const x = seat.x + flat.getX(i) * radius, z = seat.z + flat.getY(i) * radius; at.setXYZ(i, x, terrain.heightAt(x, z) + LIFT, z); } at.needsUpdate = true;
  }
  show(power: number): void { this.power = power; this.fresh = true; }
  update(dt: number): void { if (!this.fresh) this.power *= Math.exp(-dt * DYING); this.fresh = false; const u = this.disc.material.uniforms; u.uPower!.value = this.power; u.uTime!.value += dt; this.object.visible = this.power > 0.01; }
  clear(): void { this.power = 0; this.fresh = this.object.visible = false; this.fitted.x = Infinity; this.disc.material.uniforms.uTime!.value = 0; }
  dispose(): void { this.object.removeFromParent(); for (const m of [this.disc, this.veil, this.line]) { m.geometry.dispose(); m.material.dispose(); } }
}

/** Kılıcın çevresinde açılan büyüler; Kor Yayı yalnız önü tarar */
const AROUND: Partial<Record<SpellId, number>> = { 'sword-fire': 1.75, 'sword-wind': Math.PI };
/** Yayda yalnız patlayan iki büyünün yerde halkası vardır; ötekilerin çizgisi yeter */
const RINGLESS: readonly SpellId[] = ['bow-wind', 'bow-storm'];
/** Hedef yerden bu kadar yüksekteyse halka çizilmez, m */
const HIGH = 3;
const CHEST = 0.9;
/** Kademe atlayınca halkanın yeni genişliğine açılma süresi, sn */
const GROWS = 0.16;
/** Kendi çevresindeki halka soluktur: beden dolumun ortasında kalsın */
const OWN_LIGHT = 0.75;

/** Bırakılan ağır büyünün yeri inene dek yanar; iniş yaklaştıkça halka içeri çöker. */
const SINK = 0.35;
export const omen = (a: Act, id: SpellId, tier: HeldTier): ((t: number) => void) => {
  const mark = a.take('landing', () => new Landing()), u = mark.disc.material.uniforms, { radius } = HELD[heldId(id, tier)], hit = a.num.impactAt; dye(u, toneOf(a)); mark.line.visible = false; u.uSeed!.value = a.cast.seed % 59; u.uSpread!.value = Math.PI; u.uShare!.value = 1; u.uTier!.value = tier; u.uFlash!.value = u.uStall!.value = u.uTurn!.value = 0;
  return (t) => { if (t >= hit) return; mark.seat.copy(a.target); mark.disc.visible = mark.veil.visible = true; mark.settle(a.ctx.terrain, radius * (1 - SINK * (t / hit) ** 3)); mark.show(1); };
};

/** `t` dolumun görünmeye başladığı andan beri. */
export const landing = (a: Act, id: SpellId): ((t: number, load: Load, grip: Grip) => void) => {
  const mark = a.take('landing', () => new Landing()), { cast } = a, sizes = [SPELLS[id].radius, HELD[heldId(id, 1)].radius, HELD[heldId(id, 2)].radius], around = AROUND[id], bow = a.num.weapon === 'bow', u = mark.disc.material.uniforms, chest = new THREE.Vector3(); let tier = 0, since = -1, lay = 0, radius: number = sizes[0]!;
  dye(u, toneOf(a)); dye(mark.line.material.uniforms, toneOf(a)); u.uSeed!.value = cast.seed % 59; u.uSpread!.value = around ?? Math.PI; mark.line.visible = bow;
  const seat = (range: number): void => {
    if (around) mark.seat.copy(cast.origin); else if (id === 'sword-frost') { chest.copy(cast.origin); chest.y += CHEST; mark.seat.copy(cast.origin).addScaledVector(a.dir, Math.max(1.5, a.reach(chest, a.dir, range + 0.6) - 0.6)); } else mark.seat.copy(cast.target);
  };
  return (t, load, grip) => {
    if (load.tier !== tier) { tier = load.tier; since = t; } const born = since < 0 ? Infinity : t - since; seat((tier ? HELD[heldId(id, tier as 1 | 2)] : SPELLS[id]).range);
    const from = sizes[Math.max(0, tier - 1)]!; radius = from + (sizes[tier]! - from) * ramp(born, 0, GROWS); mark.disc.visible = !RINGLESS.includes(id) && mark.seat.y - a.ground(mark.seat.x, mark.seat.z) < HIGH; mark.veil.visible = mark.disc.visible && !around;
    if (mark.disc.visible) { mark.settle(a.ctx.terrain, radius); if (!around && t >= lay) { lay = t + LAY.gap; a.ctx.atmosphere.impulse(mark.seat.x, mark.seat.z, radius, LAY.amount, LAY.gap * 2.4); } }
    u.uTurn!.value = Math.atan2(a.dir.z, a.dir.x); u.uShare!.value = load.share; u.uTier!.value = tier; u.uFlash!.value = tier ? Math.exp(-born * 5) : 0; u.uStall!.value = load.stalled ? 1 : 0;
    if (bow) { mark.tip.copy(grip.tip); mark.end.copy(cast.target); } mark.show(ramp(t, 0, 0.14) * (around ? OWN_LIGHT : 1));
  };
};
