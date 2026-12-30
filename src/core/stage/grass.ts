import * as THREE from 'three';
import type { Quality, Rng } from '../../contracts';
import { MAX_IMPULSES } from '../atmosphere';
import { brush, type Shared } from './paint';

/** İç halka sık ve ince, dış halka seyrek ve geniş. `levels` yaprağın kesit yükseklikleri; başak 0,8 dolayında en geniştir. */
const RINGS = [
  { size: 34, blades: 7, width: 0.017, tall: 1, levels: [0, 0.34, 0.62, 0.8, 1], count: { low: 2600, mid: 9000, high: 16000, ultra: 16000 } },
  { size: 120, blades: 6, width: 0.055, tall: 1.12, levels: [0, 0.74, 1], count: { low: 2400, mid: 11000, high: 21000, ultra: 21000 } },
] as const;

const VERTEX = /* glsl */ `
  vec2 eye = cameraPosition.xz + uAhead * uSize * 0.32;
  vec2 root = mod(seat.xy * uSize - eye, uSize) - uSize * 0.5 + eye;
  float gone = length(root - eye) / (uSize * 0.5), roll = seat.z;
  float ground = groundAt(root), wheat = wheatAt(root);
  vec3 up = normalize(vec3(ground - groundAt(root + vec2(1.0, 0.0)), 1.0, ground - groundAt(root + vec2(0.0, 1.0))));
  vec4 mark = marksAt(root);
  float bare = smoothstep(0.62, 0.78, fbm(root * 0.045 + 40.0)) * (1.0 - wheat);
  float size = smoothstep(1.0, 0.72, gone) * smoothstep(0.2, 1.4, ground - LAKE) * (1.0 - smoothstep(0.13, 0.24, 1.0 - up.y)) * (1.0 - 0.8 * bare);
  size *= uInner > 0.0 ? smoothstep(uInner * 0.36, uInner * 0.5, length(root - cameraPosition.xz - uAhead * uInner * 0.32)) : 1.0;
  size *= mix(0.42, 0.86, wheat) * (0.6 + 0.65 * seat.w) * (0.75 + 0.5 * noise(root * 0.25)) * (1.0 - 0.85 * max(mark.r, mark.b));
  float k = position.y, a = roll * 6.2832; mat2 spin = mat2(cos(a), -sin(a), sin(a), cos(a));
  // Başak ve ara sıra çiçek: uç genişler.
  float flower = step(0.982, seat.w) * step(wheat, 0.1) * step(uInner, 0.0), head = smoothstep(0.6, 0.78, k) * (1.0 - smoothstep(0.84, 1.0, k));
  float slim = mix(1.0 - k * k, 0.42 * (1.0 - 0.7 * k) + head * 1.25, wheat);
  slim = mix(slim, k > 0.6 ? 3.6 * (1.05 - k) * 2.5 : 0.35, flower);
  vec2 flat_ = spin * vec2(position.x * slim, position.z);
  vec2 bow = spin * vec2(lean.x, lean.y) * k * k * mix(0.55, 0.42, wheat);
  float gust = fbm(root * 0.045 - uWind.xy * uTime * 0.36) - 0.32, flick = sin(uTime * 5.0 + roll * 40.0 + root.x) * 0.05;
  bow += uWind.xy * uWind.z * (gust * 1.25 + flick) * k * k;
  vec2 away = root - uFeet.xy; float near = length(away);
  bow += normalize(away + 1e-4) * smoothstep(uFeet.w, 0.12, near) * uFeet.z * 1.5 * k;
  for (int i = 0; i < ${MAX_IMPULSES}; i++) { vec2 o = root - uPush[i].xy; float l = length(o); bow += o / (l + 0.01) * smoothstep(uPush[i].z, 0.0, l) * uPush[i].w * 1.4 * k; }
  float bend = min(1.35, length(bow)); vec2 way = bow / (length(bow) + 1e-4);
  vec3 blade = vec3(flat_.x + way.x * sin(bend) * k * size, k * size * cos(bend * 0.85), flat_.y + way.y * sin(bend) * k * size);
  transformed = vec3(root.x, ground - 0.03, root.y) + blade * step(0.03, size) + vec3(lean.z, 0.0, lean.w) * uSpread;
  transformed.y += groundAt(transformed.xz) - groundAt(root);
  vWorld = transformed;
  vec3 soil = fieldColor(root, 0.0), tip = mix(ink(196., 190., 92.), ink(255., 214., 122.), wheat);
  vTint = mix(soil * mix(0.66, 0.95, gone), mix(soil * 1.25, tip, 0.45), smoothstep(0.05, 1.0, k)) * (0.84 + 0.32 * fract(roll * 7.0));
  float far = smoothstep(14.0, 62.0, distance(cameraPosition, vWorld));
  vTint = mix(vTint, soil * 1.12, far * 0.82);
  vec3 petal = fract(roll * 13.0) > 0.55 ? ink(214., 62., 40.) : fract(roll * 13.0) > 0.25 ? ink(92., 104., 214.) : ink(255., 244., 222.);
  vTint = mix(vTint, petal, flower * step(0.6, k));
  // Yanan ot kömürleşir, donan ağarır, ıslanan koyulur.
  vTint = mix(vTint, ink(58., 44., 48.) * (0.7 + 0.6 * k), smoothstep(0.05, 0.6, mark.r));
  vTint = mix(vTint, mix(ink(150., 186., 214.), ink(236., 246., 252.), k), mark.g * 0.9) * (1.0 - 0.4 * mark.a);
  vGlow = k * k * size * (1.0 - mark.r);
  // Dışarıdaki halka iç halkanın hacmini taklit etsin diye normal zeminden alınır.
  vNormal = normalize(normalMatrix * normalize(up + vec3(bow.x, 0.0, bow.y) * 0.08));`;

export interface Meadow { group: THREE.Group; setQuality(q: Quality): void; aim(camera: THREE.Camera): void }

export const createGrass = (shared: Shared, rng: Rng): Meadow => {
  const group = new THREE.Group(), ahead = { value: new THREE.Vector2() }, look = new THREE.Vector3();
  const fields = RINGS.map((ring, n) => {
    const g = tuftGeometry(ring, rng.fork(`tutam${n}`));
    const seats = new Float32Array(ring.count.high * 4);
    for (let i = 0; i < seats.length; i++) seats[i] = rng.next();
    g.setAttribute('seat', new THREE.InstancedBufferAttribute(seats, 4));
    const own: Shared = { ...shared, uSize: { value: ring.size }, uInner: { value: n ? RINGS[0].size : 0 }, uSpread: { value: n ? 1.5 : 0.55 }, uAhead: ahead };
    const m = brush(own, `ot${n}`, {
      vertexHead: 'attribute vec4 seat, lean; uniform float uSize, uInner, uSpread; uniform vec2 uAhead; varying vec3 vTint; varying float vGlow;', vertex: VERTEX,
      fragmentHead: 'varying vec3 vTint; varying float vGlow;', color: 'diffuseColor.rgb = vTint;',
      // Güneşe karşı bakınca uçlardan ışık sızar.
      light: 'outgoingLight += vTint * ink(255., 196., 110.) * vGlow * pow(max(dot(normalize(vWorld - cameraPosition), uSun), 0.0), 3.0) * 1.7;',
      thin: true,
    }, { side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return { g, ring };
  });
  return {
    group,
    setQuality(q) { for (const { g, ring } of fields) g.instanceCount = ring.count[q]; },
    aim(camera) { camera.getWorldDirection(look); ahead.value.set(look.x, look.z); },
  };
};

/** Bir öbek: her yaprak ayrı eğilir; `lean` = eğim xz, öbek içindeki yer xz. */
const tuftGeometry = ({ blades, width, tall, levels }: (typeof RINGS)[number], rng: Rng): THREE.InstancedBufferGeometry => {
  const position: number[] = [], lean: number[] = [], index: number[] = [];
  for (let b = 0; b < blades; b++) {
    const base = position.length / 3, height = tall * rng.range(0.72, 1.08), lx = rng.range(-0.8, 0.8), lz = rng.range(-0.8, 0.8), ox = rng.range(-0.5, 0.5), oz = rng.range(-0.5, 0.5);
    for (const level of levels) for (const side of level < 1 ? [-1, 1] : [0]) {
      position.push(side * width * 0.5, level * height, 0);
      lean.push(lx, lz, ox, oz);
    }
    for (let s = 0; s < levels.length - 1; s++) { const i = base + s * 2; index.push(i, i + 1, i + 2); if (s < levels.length - 2) index.push(i + 2, i + 1, i + 3); }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('lean', new THREE.Float32BufferAttribute(lean, 4));
  g.setIndex(index);
  return g;
};
