/** Nal izinde açan çiçekler: gelincik, peygamber çiçeği ve papatya. Açılır, bir süre durur, solarak iner. */
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paintMaterial } from '../../render/paintMaterial';

const EACH = 56, OPEN = 0.9, STAY = 13, FADE = 2.2;
/** Öbekteki sap sayısı ve boyları, m. */
const STEMS = [[0, 0, 0.46], [0.11, 0.07, 0.35], [-0.09, 0.1, 0.4]] as const;
interface Look { petals: number; long: number; wide: number; cup: number; inner: string; outer: string; heart: string; layers: number }
const LOOKS: readonly Look[] = [
  { petals: 5, long: 0.085, wide: 0.105, cup: 0.75, inner: '#5a1420', outer: '#ef4a26', heart: '#2c2030', layers: 1 },
  { petals: 9, long: 0.075, wide: 0.032, cup: 0.5, inner: '#5a4fc0', outer: '#4f7fe6', heart: '#6a3f9e', layers: 2 },
  { petals: 12, long: 0.08, wide: 0.026, cup: 0.12, inner: '#f3e3c0', outer: '#fff6e6', heart: '#f0ac22', layers: 1 },
];

const colored = (g: T.BufferGeometry, from: string, to: string, share: (x: number, y: number, z: number) => number): T.BufferGeometry => {
  const p = g.attributes.position!, a = new T.Color(from), b = new T.Color(to), out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) mix.lerpColors(a, b, T.MathUtils.clamp(share(p.getX(i), p.getY(i), p.getZ(i)), 0, 1)).toArray(out, i * 3);
  return g.setAttribute('color', new T.BufferAttribute(out, 3));
};
const petal = (l: Look, layer: number): T.BufferGeometry => {
  const g = new T.PlaneGeometry(1, 1, 2, 3).translate(0, 0.5, 0), p = g.attributes.position!, long = l.long * (1 - 0.3 * layer);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), wide = l.wide * Math.sin(Math.PI * Math.min(0.94, 0.12 + y * 0.82)) ** 0.7, lift = l.cup + 0.5 * layer;
    p.setXYZ(i, x * wide, 0.012 + Math.sin(y * lift) * long * 0.9 + x * x * wide * 0.9 + 0.006 * Math.sin(x * 9 + y * 5), Math.cos(y * lift * 0.8) * y * long + 0.006);
  }
  g.computeVertexNormals();
  return colored(g, l.inner, l.outer, (_, __, z) => (z / long) * 1.7 - 0.15);
};
const flower = (l: Look): T.BufferGeometry => {
  const parts: T.BufferGeometry[] = [];
  STEMS.forEach(([x, z, tall], s) => {
    const path = new T.CatmullRomCurve3([new T.Vector3(x * 0.3, -0.05, z * 0.3), new T.Vector3(x * 0.6 + 0.012, tall * 0.5, z * 0.6), new T.Vector3(x, tall, z)]);
    parts.push(colored(new T.TubeGeometry(path, 4, 0.006, 4), '#5a6b1e', '#96a83a', (_, y) => y / tall));
    const leaf = petal({ ...l, long: 0.16, wide: 0.03, cup: 0.9, inner: '#51651d', outer: '#a3b244' }, 0).rotateY(s * 2.3 + 0.5).translate(x * 0.45, tall * 0.28, z * 0.45);
    parts.push(leaf);
    const head: T.BufferGeometry[] = [];
    for (let layer = 0; layer < l.layers; layer++) for (let i = 0; i < l.petals; i++) head.push(petal(l, layer).rotateY(((i + layer * 0.5) / l.petals) * Math.PI * 2));
    head.push(colored(new T.SphereGeometry(l.wide > 0.05 ? 0.016 : 0.019, 7, 4).scale(1, 0.62, 1).translate(0, 0.016, 0), l.heart, '#ffd05a', (_, y) => y * 18 - 0.1));
    for (const g of head) parts.push(g.scale(1.15, 1.15, 1.15).rotateX(0.28 + s * 0.16).rotateY(s * 2.1).translate(x, tall, z));
  });
  const flat = parts.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }), all = mergeGeometries(flat);
  for (const g of [...parts, ...flat]) g.dispose();
  return all;
};

interface Bloom { age: number; x: number; y: number; z: number; turn: number; size: number }

export class Blooms {
  readonly object = new T.Group();
  private readonly paint = paintMaterial({ vertexColors: true, side: T.DoubleSide, through: 0.7, brush: 0.35, brushScale: 0.4, space: 'object', rim: 0.3 });
  private readonly beds: { mesh: T.InstancedMesh; blooms: Bloom[]; next: number }[];

  constructor(private readonly random: () => number) {
    this.beds = LOOKS.map((look) => {
      const mesh = new T.InstancedMesh(flower(look), this.paint, EACH);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true;
      this.object.add(mesh);
      return { mesh, next: 0, blooms: Array.from({ length: EACH }, () => ({ age: Infinity, x: 0, y: 0, z: 0, turn: 0, size: 1 })) };
    });
  }

  plant(x: number, y: number, z: number): void {
    const bed = this.beds[Math.floor(this.random() * this.beds.length)]!, b = bed.blooms[bed.next]!;
    b.age = -this.random() * 0.25; b.x = x; b.y = y; b.z = z; b.turn = this.random() * Math.PI * 2; b.size = 0.95 + this.random() * 0.5;
    bed.next = (bed.next + 1) % EACH; bed.mesh.count = Math.max(bed.mesh.count, bed.next || EACH);
  }

  update(dt: number): void {
    for (const { mesh, blooms } of this.beds) {
      let moved = false, alive = false;
      for (let i = 0; i < mesh.count; i++) {
        const b = blooms[i]!;
        if (b.age === Infinity) continue;
        const was = b.age;
        b.age += dt; alive = true;
        if (was > OPEN && b.age < STAY) continue;
        const open = T.MathUtils.clamp(b.age / OPEN, 0, 1), gone = T.MathUtils.smoothstep(b.age, STAY, STAY + FADE), spring = 1 - (1 - open) ** 3 * Math.cos(open * 7);
        if (gone >= 1) b.age = Infinity;
        const k = Math.max(1e-4, spring * (1 - gone)) * b.size;
        mesh.setMatrixAt(i, place.compose(at.set(b.x, b.y - gone * 0.1, b.z), turn.setFromAxisAngle(UP, b.turn + (1 - open) * 1.4), size.set(k, k * (0.6 + 0.4 * open), k)));
        moved = true;
      }
      if (moved) mesh.instanceMatrix.needsUpdate = true;
      if (!alive) { mesh.count = 0; }
    }
  }
  clear(): void { for (const bed of this.beds) { bed.mesh.count = bed.next = 0; for (const b of bed.blooms) b.age = Infinity; } }
  dispose(): void { this.object.removeFromParent(); this.paint.dispose(); for (const { mesh } of this.beds) { mesh.geometry.dispose(); mesh.dispose(); } }
}
const UP = new T.Vector3(0, 1, 0), at = new T.Vector3(), size = new T.Vector3(), turn = new T.Quaternion(), place = new T.Matrix4(), mix = new T.Color();
