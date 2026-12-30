import { Color, Mesh, ShaderMaterial, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Combatant } from '../../contracts';
import { Act } from '../act';
import { SEALS, SPELLS, type Row } from '../balance';
import { ACTS } from '../book';
import { Puppet, stubCanvas, testWorld } from '../testkit';
import { veilOf } from './veil';

const STEP = 1 / 60, WARM = new Color('#ff8040');
const arena = (guarded = true) => {
  const w = testWorld(), unit = new Puppet('koruyucu', new Vector3(0, 0, -12)), foe = Object.assign(unit, guarded ? { rooted: true, impending: Infinity, height: 14 } : {}) as Combatant & { impending: number; alive: boolean };
  w.units.push(unit); return { ...w, foe };
};
const cast = { origin: new Vector3(), target: new Vector3(0, 0, -12), dir: new Vector3(0, 0, -1), seed: 1, power: 1 };
const long: Row = { ...SPELLS['staff-storm'], duration: 9 };
const seal: Row = { ...SEALS['staff-seal'], duration: 9 };
const painter = (a: Act) => (): void => { a.dim(0.8); a.tint(WARM, 1); };

describe('koruyucu dövüşünde büyü yol verir', () => {
  beforeAll(stubCanvas);
  it('üst üste binen karartma tavanda durur, bitince geri alınır; koruyucu yokken büyü eskisi gibi karartır', () => {
    const { ctx } = arena(), all = [1, 2, 3].map(() => new Act(ctx, cast, 'staff-storm', long, painter));
    for (const a of all) a.update(STEP); expect(ctx.atmosphere.darken).toBeCloseTo(0.45); expect(ctx.atmosphere.tint.getHex()).toBe(0xffffff);
    for (const a of all) a.dispose(); expect(ctx.atmosphere.darken).toBeCloseTo(0);
    const open = arena(false); new Act(open.ctx, cast, 'staff-storm', long, painter).update(STEP); expect(open.ctx.atmosphere.darken).toBeCloseTo(0.8); expect(open.ctx.atmosphere.tint.g).toBeLessThan(0.5);
  });
  it('göğü bütünüyle yalnız mühür boyar, hemen ardından gelen mühür boyayamaz', () => {
    const { ctx } = arena(), first = new Act(ctx, cast, 'staff-seal', seal, painter); first.update(STEP); const full = ctx.atmosphere.tint.g; first.dispose();
    new Act(ctx, cast, 'staff-seal', seal, painter).update(STEP); expect(full).toBeCloseTo(WARM.g); expect(ctx.atmosphere.tint.g).toBeGreaterThan(full + 0.3);
  });
  it('hazırlık sürerken izler söner, mührünki sönmez; hazırlık bitince geri gelir', () => {
    const { ctx, foe } = arena(), part = (a: Act) => { const orb = a.take('sınama', () => ({ object: new Mesh(), clear() {}, update() {}, dispose() {} })); return veilOf(orb)!.show; };
    let trail = { value: 0 }, grand = { value: 0 }; const a = new Act(ctx, cast, 'staff-storm', long, (x) => { trail = part(x); return () => undefined; }), b = new Act(ctx, cast, 'staff-seal', seal, (x) => { grand = part(x); return () => undefined; });
    const run = (n: number): void => { for (let i = 0; i < n; i++) { a.update(STEP); b.update(STEP); } };
    run(1); expect(trail.value).toBeCloseTo(1); foe.impending = 0.8; run(40); expect(trail.value).toBeCloseTo(0.6, 1); expect(grand.value).toBeCloseTo(1); foe.impending = Infinity; run(90); expect(trail.value).toBeGreaterThan(0.95);
  });
  it('koruyucu düşünce süren büyü 0,6 saniyede biter ve göğü bırakır', () => {
    const { ctx, foe } = arena(), acts = ACTS.map((s) => s.cast(ctx, cast)); for (let i = 0; i < 6; i++) for (const a of acts) a.update(STEP);
    foe.alive = false; for (let t = 0; t < 0.62 + STEP; t += STEP) for (const a of acts) a.update(STEP);
    expect(acts.every((a) => a.done)).toBe(true); expect(ctx.atmosphere.darken).toBeCloseTo(0);
  });
  it('perde gölgelendiricinin sonuna eklenir, kendi `main`ini bozmaz', () => {
    const { ctx } = arena(), act = new Act(ctx, cast, 'staff-storm', long, () => () => undefined), m = new ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'void main() { gl_Position = vec4(1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' });
    act.take('sınama', () => ({ object: new Mesh(undefined, m), clear() {}, update() {}, dispose() {} }));
    const s = { uniforms: m.uniforms, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader } as unknown as WebGLProgramParametersWithUniforms; m.onBeforeCompile(s, null as unknown as WebGLRenderer);
    expect(s.fragmentShader.match(/void main\(/g)).toHaveLength(1); expect(s.fragmentShader).toContain('boya(); gl_FragColor *= veil();'); expect(s.uniforms.uShow).toBeDefined();
  });
});
