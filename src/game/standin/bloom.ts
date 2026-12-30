/** Ejderhanın yattığı yerde açan çiçekler: kıvrılmış gövdenin izinde sık, çevresinde seyrek. */
import * as THREE from 'three';
import { fuse, put, tint } from '../../player/sculpt';
import type { SetPieceMaker } from '../setpieces';

const { sin, cos, PI, sqrt, exp } = Math;
const COUNT = { high: 900, mid: 600, low: 340, ultra: 900 } as const;
/** Açılmanın süresi (sn) ve ortadan kenara yayılışı. */
const OPENS = 5.5, SPREAD = 0.62;
/** Yatan gövdenin omurgası: başı içeri kıvrık yarım halka; `r` izin yarı eni, m. */
const COIL = { radius: 8.4, from: -0.5, turn: 4.7, wide: 3.1 }, EDGE = 17;
/** Çiçek türleri: taç yaprağının ucu ve dibi, sayısı, boyu, sapın boyu ve payı. */
const KINDS = [
  { tip: '#fff6dc', root: '#f3b64a', petals: 7, long: 0.17, wide: 0.042, stem: 0.52, share: 0.5 },
  { tip: '#ffd65c', root: '#d9772a', petals: 9, long: 0.13, wide: 0.03, stem: 0.4, share: 0.22 },
  { tip: '#c9b4f4', root: '#6b57b8', petals: 5, long: 0.15, wide: 0.055, stem: 0.62, share: 0.28 },
] as const;
const LEAF = ['#8fb566', '#2f5b41'] as const, HEART = ['#f7c948', '#a8571f'] as const;

/** İnce kıvrık yaprak: en geniş yeri ucuna yakın; normali enine yuvarlak, yüzü pürüzsüz görünür. */
const ROWS = [[0, 0.3], [0.45, 0.94], [0.84, 0.8], [1, 0.08]] as const;
const blade = (long: number, wide: number, bend: number): THREE.BufferGeometry => {
  const at: number[] = [], normal: number[] = [], index: number[] = [];
  for (const [k, w] of ROWS) for (const side of [-1, 1]) { at.push(side * wide * w, long * k, bend * k * k); normal.push(side * 0.42 * w, 0.1, 0.9); }
  for (let o = 0; o < ROWS.length * 2 - 2; o += 2) index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)).setIndex(index);
};
const leaf = (long: number, wide: number, bend: number, up: string, down: string): THREE.BufferGeometry => tint(blade(long, wide, bend), up, down);

const flower = ({ tip, root, petals, long, wide, stem }: (typeof KINDS)[number]): THREE.BufferGeometry => {
  const parts: THREE.BufferGeometry[] = [];
  // Bir kökten üç sap: tek tek değil, öbek öbek durur.
  for (const [n, [x, z, tall]] of ([[0, 0, 1], [0.15, 0.08, 0.76], [-0.1, 0.14, 0.58]] as const).entries()) {
    const y = stem * tall, lean = 0.32 + n * 0.12, a = n * 2.2, size = 1 - n * 0.14;
    parts.push(put(leaf(y * 1.03, 0.014, 0.05, ...LEAF), { at: [x, 0, z], turn: [0, a, 0] }));
    const head = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean * cos(a), 0, lean * sin(a))).setPosition(x + 0.05 * sin(a), y, z + 0.05 * cos(a));
    parts.push(tint(put(new THREE.ConeGeometry(0.032 * size, 0.03 * size, 7, 1, true), { at: [0, 0.012, 0] }), ...HEART).applyMatrix4(head));
    for (let i = 0; i < petals; i++) { const open = -1.12 - 0.12 * sin(i * 2.4); parts.push(put(put(leaf(long * size, wide * size, -0.04, tip, root), { turn: [open, 0, 0] }), { turn: [0, (i / petals) * PI * 2, 0] }).applyMatrix4(head)); }
  }
  for (let i = 0; i < 5; i++) parts.push(put(put(leaf(0.3 + 0.08 * sin(i * 3), 0.03, 0.12, ...LEAF), { turn: [0.6, 0, 0] }), { turn: [0, i * 1.26 + 0.4, 0] }));
  return fuse(parts);
};

/** İzin yoğunluğu, 0..1: omurgaya yakınken 1. */
export const trail = (x: number, z: number): number => {
  const a = Math.atan2(z, x), r = Math.hypot(x, z), along = ((a - COIL.from + PI * 4) % (PI * 2)) / COIL.turn, thick = COIL.wide * (along > 1 ? 0 : 0.35 + 0.65 * sin(PI * Math.min(1, along * 0.9 + 0.12)));
  const coil = thick ? exp(-(((r - COIL.radius * (1 - 0.28 * along)) / thick) ** 2) * 1.6) : 0;
  return Math.max(coil, 0.13 * Math.max(0, 1 - r / EDGE));
};

export const makeBloom: SetPieceMaker = (ctx, _stage, at, fresh) => {
  const rng = ctx.rng.fork('cicek'), object = new THREE.Group(), grown = { value: fresh ? 0 : 1 }, time = { value: 0 }, whole = COUNT[ctx.quality], spot = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), place = new THREE.Vector3(), tone = new THREE.Color();
  // Yaprak birkaç piksel: fırça izi seçilmez, yalın boya yeter.
  const skin = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  skin.onBeforeCompile = (s) => {
    // Işık ince yapraktan geçer: altı da üstü kadar aydınlıktır.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    Object.assign(s.uniforms, { grown, time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float late; uniform float grown, time;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float up = smoothstep(late * ${SPREAD.toFixed(2)}, late * ${SPREAD.toFixed(2)} + ${(1 - SPREAD).toFixed(2)}, grown), bend = position.y * position.y;
        vec2 root = instanceMatrix[3].xz;
        transformed *= up; transformed.xz += bend * up * 0.16 * vec2(sin(time * 1.7 + root.x * 0.6 + root.y * 0.3), cos(time * 1.3 + root.y * 0.7));`);
  };
  skin.customProgramCacheKey = () => 'boya-cicek';
  const meshes = KINDS.map((kind, k) => {
    const count = Math.round(whole * kind.share), mesh = new THREE.InstancedMesh(flower(kind), skin, count), late = new Float32Array(count);
    for (let i = 0; i < count;) {
      const r = EDGE * sqrt(rng.next()), a = rng.next() * PI * 2, x = cos(a) * r, z = sin(a) * r;
      if (rng.next() > trail(x, z)) continue;
      place.set(x, ctx.terrain.heightAt(at.x + x, at.z + z) - at.y - 0.02, z);
      turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rng.next() * PI * 2); const s = 0.85 + 0.8 * rng.next(); size.set(s, s * (0.85 + 0.35 * rng.next()), s);
      mesh.setMatrixAt(i, spot.compose(place, turn, size)); mesh.setColorAt(i, tone.setHSL(0.1 + 0.03 * k, 0.25, 0.86 + 0.14 * rng.next())); late[i] = Math.min(1, r / EDGE); i++;
    }
    mesh.geometry.setAttribute('late', new THREE.InstancedBufferAttribute(late, 1));
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  });
  object.add(...meshes); object.position.copy(at);
  return { object, update: (dt) => { time.value += dt; grown.value = Math.min(1, grown.value + dt / OPENS); }, dispose: () => { for (const m of meshes) { m.geometry.dispose(); m.dispose(); } skin.dispose(); } };
};
