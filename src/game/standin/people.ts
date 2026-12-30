import * as THREE from 'three';
import { ball, fuse, painted, put, tint, tuft, turned } from '../../player/sculpt';
import type { Npc, People as Folk } from '../../story/types';
import type { NpcBody, NpcView } from '../people';

const { sin, cos, PI, abs } = Math;
const CHILDREN = new Set(['minna', 'bako', 'cira']);
const CHILD = 0.68;
interface Look { height: number; wide: number; skin: readonly [string, string]; hair: readonly string[]; cloth: readonly (readonly [string, string])[]; shawl: readonly string[] }
const FOLK: Record<Folk, Look> = {
  human: { height: 1, wide: 1, skin: ['#efbf98', '#d68f74'], hair: ['#6b4a34', '#a5703f', '#d9b27c', '#c9c1b4'], cloth: [['#e6d6b6', '#a8906f'], ['#8f9a5a', '#525f3e'], ['#b8683c', '#74403a']], shawl: ['#a5532e', '#d9a441', '#6f8f3c'] },
  wavear: { height: 0.94, wide: 0.94, skin: ['#e9b48c', '#c98467'], hair: ['#c2763c', '#8a8a96', '#4c3a3a', '#e6d3b0'], cloth: [['#f1e8d2', '#9cb2bb'], ['#2fa7a0', '#1f5f74'], ['#e0b060', '#a06a44']], shawl: ['#2fa7a0', '#d8704a', '#f1e8d2'] },
  longlived: { height: 1.12, wide: 0.86, skin: ['#ecd0b4', '#c79c92'], hair: ['#e8dcc0', '#b9c4a0', '#7a5a4a', '#d5d9e4'], cloth: [['#8fa07a', '#3d5a4c'], ['#c7bd9a', '#7b8472'], ['#6d86a0', '#3a4668']], shawl: ['#5f7c4a', '#b89a56', '#cfd8c0'] },
  stonehorn: { height: 1.15, wide: 1.28, skin: ['#c99a78', '#94644e'], hair: ['#5a463c', '#8d7c6a', '#d8ccb8'], cloth: [['#a34a38', '#5c2c3a'], ['#8a8578', '#4a4a60'], ['#c2a06a', '#7a5a48']], shawl: ['#e6dcc6', '#b0a08a', '#d8c9a8'] },
  embereye: { height: 1.03, wide: 0.97, skin: ['#7a4a3a', '#4a2a30'], hair: ['#2c2028', '#3c2a2a', '#8d8790'], cloth: [['#5a4a5e', '#2b2540'], ['#8a4a36', '#4a2834'], ['#b89468', '#6a4c4a']], shawl: ['#d8723a', '#c9a05a', '#7a3a34'] },
};
const EMBER = new THREE.Color('#ff9a45').multiplyScalar(1.7), IRIS = '#3a3026';

/** Kişi modelleri gelene kadar: halkına ve adına göre boyanmış, entarili küçük figürler. */
export const standInBody = (npc: Npc): NpcBody => new Villager(npc);

const pick = <T>(list: readonly T[], seed: number): T => list[seed % list.length]!;
const seedOf = (id: string): number => { let h = 7; for (const c of id) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h; };

class Villager implements NpcBody {
  readonly object = new THREE.Group();
  private readonly rig = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly arms: THREE.Group[];
  private readonly skin = painted({ vertexColors: true, side: THREE.DoubleSide });
  private readonly glow = new THREE.MeshBasicMaterial({ color: EMBER });
  private readonly seed: number;
  private stride = 0;

  constructor(npc: Npc) {
    const f = FOLK[npc.people], s = (this.seed = seedOf(npc.id)), small = CHILDREN.has(npc.id) ? CHILD : 1;
    const cloth = pick(f.cloth, s), shawl = pick(f.shawl, s >> 3), hair = pick(f.hair, s >> 5), ember = npc.people === 'embereye';
    this.object.add(this.rig);
    this.rig.scale.set(f.wide * small, f.height * small, f.wide * small);
    this.rig.add(this.mesh(gown(cloth, shawl, npc.people, s)), this.head);
    this.head.position.y = 1.27;
    this.head.scale.set(1 / f.wide, 1 / f.height, 1 / f.wide).multiplyScalar(small < 1 ? 1.2 : 1);
    this.head.add(this.mesh(face(f, hair, npc.people, s)));
    if (ember) this.head.add(new THREE.Mesh(eyes(), this.glow));
    this.arms = [-1, 1].map((side) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.19, 1.16, 0);
      arm.add(this.mesh(sleeve(cloth, f.skin)));
      if (ember) { const palm = new THREE.Mesh(ball(0.026, 10), this.glow); palm.position.set(0, -0.5, -0.03); arm.add(palm); }
      this.rig.add(arm);
      return arm;
    });
  }

  update(dt: number, v: NpcView): void {
    this.object.position.copy(v.position);
    this.object.rotation.y = v.yaw;
    this.stride += v.speed * dt * 4.6;
    const own = this.seed % 100, t = v.time + own, walk = Math.min(1, v.speed), step = sin(this.stride), talk = v.talking, breath = sin(t * 1.5);
    this.rig.position.y = abs(cos(this.stride)) * 0.03 * walk;
    this.rig.rotation.set(-0.05 * walk, step * 0.06 * walk, sin(t * 0.5) * 0.015 + cos(this.stride) * 0.03 * walk);
    this.head.rotation.set(0.03 * breath + talk * sin(t * 3.1) * 0.06, sin(t * 0.4) * 0.28 * (1 - talk) * (1 - walk), sin(t * 0.33) * 0.05 + talk * sin(t * 2.2) * 0.05);
    // Uğraşırken eller önde küçük işler görür; konuşurken biri havaya kalkar.
    const busy = (1 - walk) * (1 - talk), [l, r] = this.arms as [THREE.Group, THREE.Group];
    l.rotation.set(-step * 0.5 * walk + busy * (0.5 + 0.12 * sin(t * 2.3)) + talk * 0.3, 0, -0.12);
    r.rotation.set(step * 0.5 * walk + busy * (0.62 + 0.16 * sin(t * 2.3 + 1.2)) + talk * (1.05 + 0.28 * sin(t * 2.7)), 0, 0.12 + talk * 0.15);
  }
  dispose(): void {
    this.object.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    this.skin.dispose(); this.glow.dispose();
  }
  private mesh(g: THREE.BufferGeometry): THREE.Mesh { const m = new THREE.Mesh(g, this.skin); m.castShadow = m.receiveShadow = true; return m; }
}

const gown = ([up, down]: readonly [string, string], shawl: string, folk: Folk, s: number): THREE.BufferGeometry => {
  const flare = 0.23 + (s % 5) * 0.012, parts = [
    tint(put(turned([[0.02, 1.27], [0.08, 1.25], [0.17, 1.17], [0.165, 1.0], [0.145, 0.84], [0.175, 0.66], [flare, 0.24], [flare + 0.012, 0.13], [flare - 0.03, 0.12], [0.02, 0.2]], 26), { size: [1, 1, 0.82] }), up, down),
    tint(put(turned([[0.15, 0.885], [0.163, 0.87], [0.163, 0.83], [0.15, 0.815]], 22), { size: [1, 1, 0.84] }), '#7a4a2a', '#4d2f22'),
  ];
  for (const x of [-1, 1]) parts.push(tint(put(ball(0.062, 12), { at: [x * 0.085, 0.05, -0.03], size: [0.9, 0.78, 1.6] }), '#6a4632', '#3c2a2c'));
  // Önlük, şal ya da yün pelerin.
  if (folk === 'stonehorn') parts.push(tint(put(turned([[0.07, 1.28], [0.2, 1.18], [0.25, 1.0], [0.27, 0.72], [0.25, 0.7], [0.18, 0.98]], 26), { size: [1, 1, 0.94] }), shawl, '#8f8390'));
  else if (folk === 'longlived') for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2, row = i % 2; parts.push(tint(put(tuft(0.34, 0.075, 0.05), { at: [cos(a) * 0.165, 0.86 - row * 0.12, sin(a) * 0.135], turn: [PI - sin(a) * 0.22, 0, cos(a) * 0.22] }), shawl, up)); }
  else {
    parts.push(tint(put(new THREE.TorusGeometry(0.115, 0.04, 10, 26), { at: [0, 1.2, 0.0], turn: [PI / 2 - 0.16, 0, 0], size: [1.12, 0.95, 1.1] }), shawl, down));
    if (s % 2) parts.push(tint(put(turned([[0.02, 0.34], [0.1, 0.33], [0.125, 0.1], [0.11, 0], [0.02, 0]], 18), { at: [0, 0.48, -0.115], turn: [-0.13, 0, 0], size: [1, 1, 0.42] }), '#efe4cb', '#b7a68c'));
    else parts.push(tint(put(tuft(0.4, 0.05, 0.07), { at: [0.08, 1.2, -0.13], turn: [PI - 0.12, 0, 0.05] }), shawl, down));
  }
  if (folk === 'wavear') for (let i = 0; i < 6; i++) parts.push(tint(put(ball(0.062 - abs(i - 3) * 0.008, 12), { at: [sin(i * 0.6) * 0.07, 0.5 - i * 0.035 + i * i * 0.013, 0.2 + i * 0.075] }), i === 5 ? '#f4e8d2' : '#c2763c', '#8d5236'));
  return fuse(parts);
};
const sleeve = ([up, down]: readonly [string, string], skin: readonly [string, string]): THREE.BufferGeometry => fuse([
  tint(turned([[0.02, 0.05], [0.062, 0.03], [0.064, -0.12], [0.07, -0.3], [0.082, -0.42], [0.05, -0.43], [0.02, -0.4]], 16), up, down),
  tint(put(ball(0.042, 12), { at: [0, -0.475, -0.01], size: [0.78, 1.15, 0.95] }), ...skin),
]);
const eyes = (): THREE.BufferGeometry => fuse([-1, 1].map((x) => tint(put(ball(0.021, 12), { at: [x * 0.055, 0.135, -0.139], size: [0.85, 1.25, 0.5] }), '#ffffff')));
const face = (f: Look, hair: string, folk: Folk, s: number): THREE.BufferGeometry => {
  const [skin, blush] = f.skin, dark = '#3b2a30', parts = [
    tint(put(ball(0.15, 24), { at: [0, 0.145, 0], size: [0.95, 1.03, 0.96] }), skin, blush), tint(put(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 12), { at: [0, 0, 0] }), blush),
    tint(put(ball(0.022, 10), { at: [0, 0.108, -0.147], size: [0.8, 0.8, 0.8] }), skin, blush),
    tint(put(ball(0.163, 22), { at: [0, 0.178, 0.028], size: [1.02, 0.98, 1] }), hair, dark),
  ];
  if (folk !== 'embereye') parts.push(eyesDark());
  parts.push(tint(put(new THREE.TorusGeometry(0.026, 0.0045, 6, 14, PI * 0.75), { at: [0, 0.088, -0.139], turn: [0.35, 0, PI * 1.13] }), '#9c4f3e'));
  for (const x of [-1, 1]) {
    parts.push(tint(put(new THREE.CapsuleGeometry(0.0055, 0.034, 3, 7), { at: [x * 0.057, 0.183, -0.142], turn: [0, 0, PI / 2 - x * 0.2] }), hair, dark));
    if (folk === 'wavear') parts.push(tint(put(tuft(0.19, 0.062, 0.03), { at: [x * 0.095, 0.29, 0.0], turn: [0.1, 0, x * -0.3] }), hair, skin));
    else if (folk === 'longlived') parts.push(tint(put(new THREE.ConeGeometry(0.03, 0.24, 10), { at: [x * 0.235, 0.165, 0.03], turn: [0.35, 0, x * -1.25], size: [1, 1, 0.45] }), skin, blush));
    else parts.push(tint(put(ball(0.032, 10), { at: [x * 0.148, 0.135, 0.005], size: [0.5, 1, 0.8] }), skin, blush));
    if (folk === 'stonehorn') {
      const curl = new THREE.CatmullRomCurve3([[0.09, 0.27, -0.03], [0.17, 0.33, 0.02], [0.245, 0.29, 0.08], [0.25, 0.19, 0.07], [0.2, 0.15, 0.0]].map(([a, b, c]) => new THREE.Vector3(a! * x, b, c)));
      const horn = new THREE.TubeGeometry(curl, 28, 0.034, 9), p = horn.attributes.position!, at = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { const k = Math.floor(i / 10) / 28, w = (1 - k * 0.8) * (1 + 0.1 * sin(k * 70)); curl.getPointAt(k, at); p.setXYZ(i, at.x + (p.getX(i) - at.x) * w, at.y + (p.getY(i) - at.y) * w, at.z + (p.getZ(i) - at.z) * w); }
      horn.computeVertexNormals();
      parts.push(tint(horn, '#d8c8a6', '#7d6a5c'));
    }
  }
  // Saç tutamları: tepeden enseye; bazılarında topuz ya da sakal.
  for (let i = 0; i < 30; i++) {
    const a = i * 2.39996, y = 1 - i / 22, r = Math.sqrt(Math.max(0, 1 - y * y));
    if (-sin(a) * r > 0.25 && y < 0.55) continue;
    parts.push(tint(put(tuft(0.12 + 0.03 * sin(i * 7.1), 0.045, 0.035), { at: [cos(a) * r * 0.14, 0.185 + y * 0.135, sin(a) * r * 0.14 + 0.02], turn: [sin(a) * r * 1.9 + 0.5, 0, -cos(a) * r * 1.9] }), hair, dark));
  }
  if (s % 3 === 0) parts.push(tint(put(ball(0.07, 14), { at: [0, 0.31, 0.11] }), hair, dark));
  if (s % 4 === 1 && folk !== 'longlived') for (let i = -2; i <= 2; i++) parts.push(tint(put(tuft(0.11, 0.035, 0.02), { at: [i * 0.035, 0.075, -0.115 + abs(i) * 0.016], turn: [PI + 0.25, 0, i * 0.12] }), hair, dark));
  return fuse(parts);
};
const eyesDark = (): THREE.BufferGeometry => { const g = eyes(), c = g.attributes.color!, k = new THREE.Color(IRIS); for (let i = 0; i < c.count; i++) c.setXYZ(i, k.r, k.g, k.b); return g; };
