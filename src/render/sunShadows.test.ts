import { Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshDepthMaterial, PerspectiveCamera, RedFormat, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { SunShadows } from './sunShadows';

it.each(['low', 'mid', 'high', 'ultra'] as const)('%s gölgesinde yalnız derinlik ve tek renk kanalı ayırır', quality => {
  const shadows = new SunShadows(new Scene(), quality);
  for (const { shadow } of shadows.lights) {
    expect(shadow.map!.depthTexture).toBeTruthy();
    expect(shadow.map!.texture.format).toBe(RedFormat);
  }
  shadows.dispose();
});

it('uzak ağaç kartlarını ışık kadrajına göre ayırır, kenara değeni ve ana listeyi korur', () => {
  const scene = new Scene(), g = new InstancedBufferGeometry(), m = new Mesh(g);
  const root = new InstancedBufferAttribute(new Float32Array([0, 0, -20, 1, -30, 0, -20, 1, 900, 0, -20, 1]), 4);
  g.setAttribute('aRoot', root);
  g.setAttribute('aCard', new InstancedBufferAttribute(new Float32Array([1, 10, 0, 2, 10, 0, 3, 10, 0]), 3));
  g.instanceCount = 3; m.name = 'uzak ağaç'; m.castShadow = true; m.customDepthMaterial = new MeshDepthMaterial(); scene.add(m);
  const shadows = new SunShadows(scene, 'high'), camera = new PerspectiveCamera(50, 1, .1, 1000);
  const { shadow } = shadows.lights[0]!;
  const draw = (x: number) => {
    camera.position.x = x;
    shadows.update(camera, new Vector3(0, .8, .6), new Color(), 1);
    scene.updateMatrixWorld();
    shadow.updateMatrices(shadows.lights[0]!);
    return m.children.filter(c => c.intersectsFrustum(shadow.getFrustum())) as Mesh<InstancedBufferGeometry>[];
  };
  const first = draw(0);
  expect(first).toHaveLength(1);
  const list = first[0]!.geometry;
  expect(list.instanceCount).toBe(2);
  expect(list.getAttribute('aCard').getX(1)).toBe(2);
  expect(m.castShadow).toBe(false);
  expect(first[0]!.customDepthMaterial).toBe(m.customDepthMaterial);
  const version = (list.getAttribute('aCard') as InstancedBufferAttribute).version;
  expect(draw(0)).toEqual(first);
  expect((list.getAttribute('aCard') as InstancedBufferAttribute).version).toBe(version);
  expect(draw(900)).toHaveLength(1);
  expect(list.instanceCount).toBe(1);
  expect(list.getAttribute('aRoot').getX(0)).toBe(900);
  expect(draw(-900)).toHaveLength(0);
  expect(g.instanceCount).toBe(3);
  expect(root.getX(0)).toBe(0);
  g.dispose();
  expect(m.children).toHaveLength(0);
  expect(m.castShadow).toBe(true);
  shadows.refresh();
  expect(draw(0)).toHaveLength(1);
  shadows.dispose();
  expect(m.children).toHaveLength(0);
  expect(m.castShadow).toBe(true);
});
