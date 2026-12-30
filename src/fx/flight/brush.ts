import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, Mesh, type BufferGeometry, type Material } from 'three';

/** Uçuş boyasının ortak parçaları: kuru fırça kılı ve ekran sonu. */
export const BRISTLE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
// Kıl izi: boya bitince (dry) kıllar ayrılır.
float bristle(float along, float across, float dry) {
  float hair = noise(vec2(along * 0.55, across * 7.0)) * 0.62 + noise(vec2(along * 1.9, across * 19.0 + 5.0)) * 0.38;
  return smoothstep(dry - 0.16, dry + 0.16, hair);
}`;
export const FINISH = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

export const moving = (count: number, size: number): BufferAttribute => new BufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage);
export const seats = (count: number, size: number): InstancedBufferAttribute => new InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage);
/** Kutusu hesaplanmayan, saydamlar arasında `order` sırasıyla çizilen ağ. */
export const airy = (g: BufferGeometry, m: Material, order: number): Mesh => {
  const mesh = new Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return mesh;
};
/** Köşeleri -1..1 olan dörtgen. */
export const CORNERS = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
export const QUAD = [0, 1, 2, 0, 2, 3];
