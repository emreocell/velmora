import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from '../../contracts';
import { fbm2, noise2 } from '../noise';
import type { Solids } from '../solids';
import { LAKE_LEVEL, WORLD_HALF, type HillTerrain } from '../terrain';
import { brush, type Shared } from './paint';

const SECTORS = 6;
const TRIES = 5200;
const EDGE = 0.86;
/** Doğuş yerinin çevresi boş kalır. */
const CLEARING = 16;

type Kind = 'cypress' | 'round' | 'rock';
interface Seat { kind: Kind; matrix: THREE.Matrix4; tone: number }

/** Yumru yüzey: gürültüyle şişen küre; alt yarısı koyu boyanır (kapalılık). */
const blob = (radius: number, at: [number, number, number], seed: number, rough: number, squash = 1, detail = 2): THREE.BufferGeometry => {
  const sphere = new THREE.IcosahedronGeometry(1, detail);
  sphere.deleteAttribute('uv');
  sphere.deleteAttribute('normal');
  const g = mergeVertices(sphere, 1e-3), p = g.attributes.position!, v = new THREE.Vector3(), shade = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const swell = 1 + rough * (noise2(v.x * 2.1 + seed, v.y * 2.1 + v.z * 1.7, seed) + 0.6 * noise2(v.x * 4.7 - v.z * 3, v.y * 4.7 + seed, seed + 5));
    const k = 0.42 + 0.58 * THREE.MathUtils.smoothstep(v.y, -0.9, 0.7);
    shade.set([k, k, k], i * 3);
    p.setXYZ(i, v.x * swell * radius + at[0], v.y * swell * radius * squash + at[1], v.z * swell * radius + at[2]);
  }
  g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  g.computeVertexNormals();
  // Küre normaliyle karışım: yapraklar tek hacim gibi ışık alır.
  const n = g.attributes.normal!;
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) - at[0], (p.getY(i) - at[1]) / squash, p.getZ(i) - at[2]).normalize().multiplyScalar(1.4);
    v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i);
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g.toNonIndexed();
};
/** Küre yüzeyine saçılmış baklava yapraklar: silüeti fırça darbesi gibi kırar. `rise` yaprağı yukarı yatırır. */
const leaves = (count: number, radius: number, at: [number, number, number], squash: number, size: number, rise: number, seed: number): THREE.BufferGeometry => {
  const position: number[] = [], normal: number[] = [], color: number[] = [];
  const n = new THREE.Vector3(), along = new THREE.Vector3(), across = new THREE.Vector3(), c = new THREE.Vector3(), v = new THREE.Vector3();
  const pick = (i: number, k: number): number => noise2(i * 7.31 + k * 3.7, seed + k * 11.3, seed) * 1.6;
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count, r = Math.sqrt(1 - y * y), a = i * 2.39996 + seed;
    n.set(Math.cos(a) * r, y, Math.sin(a) * r);
    c.set(n.x, n.y * squash, n.z).multiplyScalar(radius * (0.98 + 0.2 * pick(i, 1)));
    along.set(pick(i, 2), pick(i, 3) + rise, pick(i, 4)).addScaledVector(n, 0.35).normalize();
    across.crossVectors(along, n).normalize();
    const long = size * (1 + 0.5 * pick(i, 5)), wide = long * (rise > 1 ? 0.3 : 0.52), shade = 0.45 + 0.6 * THREE.MathUtils.smoothstep(y, -0.9, 0.8) + 0.16 * pick(i, 6);
    const corner = (u: number, w: number): void => {
      v.copy(c).addScaledVector(along, u * long).addScaledVector(across, w * wide).addScaledVector(n, -0.12 * long * Math.abs(u));
      position.push(v.x + at[0], v.y + at[1], v.z + at[2]);
      normal.push(n.x, n.y, n.z);
      color.push(shade, shade, shade);
    };
    for (const [u, w] of [[-1, 0], [0, 1], [0.15, -1], [1, 0], [0.15, -1], [0, 1]] as const) corner(u, w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
};
/** Yaprak yığını: içte dolu yumru, dışta yapraklar. */
const crown = (radius: number, at: [number, number, number], seed: number, squash: number, count: number, size: number, rise = 0): THREE.BufferGeometry[] =>
  [blob(radius * 0.93, at, seed, 0.2, squash, 1), leaves(count, radius, at, squash, size, rise, seed)];
/** Gövde yaprak malzemesini paylaşır; köşe renginin mavisi "odun" bayrağıdır. */
const trunk = (height: number, radius: number): THREE.BufferGeometry => {
  const g = new THREE.CylinderGeometry(radius * 0.6, radius * 1.25, height, 7, 3).translate(0, height / 2 - 0.3, 0).toNonIndexed();
  g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 3).map((_, i) => (i % 3 === 2 ? 0 : 0.8)), 3));
  return g;
};
const SHAPES: Record<Kind, () => THREE.BufferGeometry> = {
  cypress: () => mergeGeometries([trunk(2, 0.2), ...crown(0.98, [0, 3.1, 0], 3, 2.3, 150, 0.5, 2.2), ...crown(0.8, [0.05, 5.8, 0.04], 8, 2.6, 120, 0.46, 2.4), ...crown(0.42, [-0.02, 8.4, 0], 5, 2.9, 50, 0.38, 2.6)]),
  round: () => mergeGeometries([
    trunk(3.6, 0.27), ...crown(1.75, [0, 4.7, 0], 11, 0.84, 225, 0.37), ...crown(1.3, [1.4, 4.1, 0.5], 12, 0.8, 135, 0.34), ...crown(1.25, [-1.3, 4.3, -0.6], 17, 0.82, 128, 0.34),
    ...crown(1.15, [0.25, 5.9, 0.3], 15, 0.8, 120, 0.33), ...crown(1.0, [-0.5, 3.9, 1.35], 19, 0.78, 98, 0.33), ...crown(0.8, [0.5, 3.7, -1.5], 23, 0.78, 75, 0.31),
  ]),
  rock: () => mergeGeometries([blob(1, [0, 0.25, 0], 31, 0.42, 0.72), blob(0.6, [0.85, 0.05, 0.4], 37, 0.45, 0.7, 1)]),
};
const COLOR: Record<Kind, string> = {
  cypress: 'vec3 leaf = mix(ink(30., 58., 48.), ink(74., 104., 56.), lit);',
  round: 'vec3 leaf = mix(ink(66., 82., 44.), mix(ink(168., 158., 62.), ink(226., 158., 66.), vTone), lit);',
  rock: 'vec3 leaf = mix(ink(104., 92., 108.), ink(196., 178., 158.), lit); leaf = mix(leaf, ink(112., 124., 58.), smoothstep(0.5, 0.7, noise(vWorld.xz * 1.1)) * smoothstep(0.55, 0.9, vColor.r) * 0.7);',
};

interface Look { shape: THREE.BufferGeometry; paint: THREE.Material }
const look = (shared: Shared, kind: Kind): Look => ({
  shape: SHAPES[kind](),
  paint: brush(shared, kind, {
    vertexHead: 'attribute float tone; varying float vTone;',
    vertex: `vTone = tone;
      ${kind === 'rock' ? '' : 'float sway = max(0.0, position.y - 2.0); transformed.xz += uWind.xy * uWind.z * sway * sway * 0.0022 * (1.0 + sin(uTime * 1.6 + tone * 30.0 + position.y * 0.4));'}
      vWorld = (instanceMatrix * vec4(transformed, 1.0)).xyz;`,
    fragmentHead: 'varying float vTone;', thin: kind !== 'rock',
    color: `float wood = step(vColor.b, 0.01) * step(0.3, vColor.r);
      float dab = noise(vWorld.xz * 2.6 + vWorld.y * vec2(1.9, 2.7)) * 0.6 + noise(vWorld.xz * 7.0 + vWorld.y * vec2(6.1, 5.3)) * 0.4;
      float lit = clamp(smoothstep(0.3, 1.05, vColor.r) + 0.75 * (dab - 0.5), 0.0, 1.0);
      ${COLOR[kind]}
      diffuseColor.rgb = mix(leaf * (0.72 + 0.5 * dab), ink(96., 68., 54.) * (0.6 + 0.7 * dab), wood) * (0.88 + 0.24 * vTone);`,
  }, { vertexColors: true, side: kind === 'rock' ? THREE.FrontSide : THREE.DoubleSide }),
});

export const createFlora = (terrain: HillTerrain, shared: Shared, rng: Rng, solids: Solids): THREE.Group => {
  const group = new THREE.Group(), sectors = new Map<string, Seat[]>();
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), seed = 77;
  for (let i = 0; i < TRIES; i++) {
    const x = rng.range(-1, 1) * WORLD_HALF * EDGE, z = rng.range(-1, 1) * WORLD_HALF * EDGE, y = terrain.heightAt(x, z), roll = rng.next(), size = rng.next();
    if (y < LAKE_LEVEL + 1.2 || Math.hypot(x, z) < CLEARING) continue;
    const grove = fbm2(x * 0.009, z * 0.009, seed, 3), steep = 1 - terrain.normalAt(x, z, n).y;
    let kind: Kind;
    if (steep > 0.1 ? roll < 0.35 : roll < 0.05) kind = 'rock';
    else if (steep > 0.2 || roll > 0.12 + Math.max(0, grove + 0.05) * 2.6) continue;
    else kind = noise2(x * 0.006, z * 0.006, seed + 9) > 0.05 ? 'cypress' : 'round';
    const scale = kind === 'rock' ? 0.5 + size * size * 2.6 : kind === 'cypress' ? 0.75 + size * 0.8 : 0.8 + size * 0.75;
    q.setFromAxisAngle(up, roll * 91);
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.12 * scale, z), q, new THREE.Vector3(scale, scale * (0.9 + 0.25 * rng.next()), scale));
    const key = `${kind}|${Math.floor(((x / WORLD_HALF + 1) / 2) * SECTORS)}|${Math.floor(((z / WORLD_HALF + 1) / 2) * SECTORS)}`;
    const list = sectors.get(key) ?? [];
    list.push({ kind, matrix, tone: rng.next() });
    sectors.set(key, list);
    if (kind === 'rock') solids.add({ x, z, bottom: y - 1, top: y + 0.78 * scale, radius: 0.85 * scale }); else solids.add({ x, z, bottom: y - 1, top: y + 3 * scale, radius: 0.32 * scale });
  }
  const paints: Record<Kind, Look> = { cypress: look(shared, 'cypress'), round: look(shared, 'round'), rock: look(shared, 'rock') };
  for (const seats of sectors.values()) {
    const { shape, paint } = paints[seats[0]!.kind], g = shape.clone();
    g.setAttribute('tone', new THREE.InstancedBufferAttribute(new Float32Array(seats.map((s) => s.tone)), 1));
    const mesh = new THREE.InstancedMesh(g, paint, seats.length);
    seats.forEach((s, i) => mesh.setMatrixAt(i, s.matrix));
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
};
