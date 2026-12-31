import { LessEqualDepth, type ShaderMaterial } from 'three';
import { expect, it } from 'vitest';
import { GOLD_NIGHT, Night } from './night';
import { BROODING, StormSky } from './storm-sky';

it.each([new Night(GOLD_NIGHT), new StormSky(BROODING)])('gök opakların arkasında kalır, boş piksel sıfır katkıyla döner', sky => {
  const m = sky.object.material as ShaderMaterial;
  expect(sky.object.renderOrder).toBe(-800);
  expect(m).toMatchObject({ transparent: true, premultipliedAlpha: true, depthTest: true, depthWrite: false, depthFunc: LessEqualDepth });
  expect(m.vertexShader).toContain('.xyww');
  expect(m.fragmentShader.includes('discard')).toBe(false);
  expect(m.fragmentShader).toContain('gl_FragColor = vec4(0.)');
  sky.dispose();
});

it('fırtınada ufuk alfası bulutlardan önce hesaplanır', () => {
  const sky = new StormSky(BROODING), shader = (sky.object.material as ShaderMaterial).fragmentShader;
  expect(shader.indexOf('smoothstep(.09, .24')).toBeLessThan(shader.indexOf('billow(w'));
  sky.dispose();
});

it('gecede boş bulut sırası ikinci kabartmayı hesaplamaz', () => {
  const sky = new Night(GOLD_NIGHT), shader = (sky.object.material as ShaderMaterial).fragmentShader;
  expect(shader.split('billow(q + step_)')[0]?.includes('if (body <= 0.)')).toBe(true);
  sky.dispose();
});
