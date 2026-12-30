/** Kademenin beden çevresindeki süsü, yüklemede ve düşüşte: 1 yok · 2 altın kıvrım, uydu yıldız, rüzgâr halkası · 3 kılıç, kristal, kanat · 4 yıldız çemberi, yörünge, dev kılıç. */
import * as THREE from 'three';
import type { Weapon } from '../../contracts';
import type { Act } from '../act';
import { TAU, ramp } from '../kit';
import { SHAPE, cardSpec, cards, type Cards } from './cards';
import { Grip } from './grip';
import type { Rank } from './palette';
import { ribbonSpec, ribbons, type Ribbons } from './ribbon';
import { sigil } from './sigil';
import { UP } from './strike';

/** `grown`: 0 yeni basıldı, 1 birinci, 2 ikinci basamak doldu; düşerken 2. */
export type Wear = (t: number, dt: number, grown: number) => void;
/** Süsün çizildiği el: konumlar başlangıca göredir, `shift` bedenin yolunu ekler */
interface Dress { a: Act; sky: Cards; belts: Ribbons; grip: Grip; falling: boolean }
/** Bir adımın boyanması; `t` adımın anı */
type Paint = (t: number, grown: number) => void;

const p = new THREE.Vector3();
const out = new THREE.Vector3();
const top = new THREE.Vector3();
/** Kartlar bu arayla yenilenir (sn); ömürleri örtüşür, hareket kesintisiz görünür */
const RENEW = 0.1;
const HOVER = cardSpec({ ease: 1, draw: 0.13, hold: 0, fade: 0.04 });
/** Kahramanın göğsü, m */
const CHEST = 1.05;

/** Bedenin çevresinde dönen kartların halkası; uzunluklar m, `turn` rad/sn, `lean` dışa yatıklık, `tilt` halkanın eğimi */
interface Carousel { shape: number; n: number; r: number; high: number; long: number; wide: number; turn: number; lean?: number; tilt?: number; heat?: number; night?: number; down?: boolean }
const carousel = ({ a, sky }: Dress, c: Carousel, t: number, size = 1): void => {
  for (let i = 0; i < c.n; i++) {
    const s = (i / c.n) * TAU + t * c.turn, x = Math.cos(s), z = Math.sin(s), rise = c.tilt ?? 0; out.set(x, 0, z); HOVER.at.copy(a.origin).addScaledVector(out, c.r); HOVER.at.y += c.high + rise * x * c.r + 0.06 * Math.sin(t * 2.4 + i * 2);
    HOVER.move.set(-z, -rise * z, x).multiplyScalar(c.turn * c.r * HOVER.draw); HOVER.axis.copy(UP).multiplyScalar(c.down ? -1 : 1).addScaledVector(out, c.lean ?? 0).normalize();
    sky.add(Object.assign(HOVER, { shape: c.shape, long: c.long * size, wide: c.wide * size, heat: c.heat ?? 0.8, night: c.night ?? 0, spin: 0 }));
  }
};
const star = ({ sky }: Dress, at: THREE.Vector3, size: number): void => { HOVER.at.copy(at); HOVER.move.set(0, 0, 0); sky.add(Object.assign(HOVER, { shape: SHAPE.star, long: size, wide: size, heat: 0.9, night: 0, spin: 0 })); };

// --- 2. kademe ---

const CURL = ribbonSpec({ draw: 0.2, hold: 0.12, fade: 0.34, belly: 0.4, ink: 0.35 });
const CURL_ARM = 1.35;
/** Bedenin çevresinde açılan altın kıvrımlar. */
const curls = ({ a, belts }: Dress): Paint => (t, grown) => {
  const { rng } = a; for (let k = 0; k < 1 + grown; k++) { const s = t * 3.3 + (k * TAU) / 3, r = rng.range(0.24, 0.42); out.set(Math.cos(s), 0, Math.sin(s)); CURL.center.copy(a.origin).addScaledVector(out, CURL_ARM); CURL.center.y += 0.5 + k * 0.45 + rng.range(-0.1, 0.2); CURL.x.copy(out); CURL.y.copy(UP); belts.add(Object.assign(CURL, { r0: r * 1.5, r1: r * 0.12, from: -1.4, sweep: 6.4, width: 0.12, heat: rng.range(0.6, 1.3) })); }
};
const TAIL = ribbonSpec({ draw: 0.1, hold: 0.04, fade: 0.4, belly: 0.85, ink: 0.3 });
/** Uydu yıldızların yörüngesi: yarıçap, yükseklik (m), hız (rad/sn) */
const MOONS = { r: 1.25, high: 1.35, turn: 4.4, tilt: 0.22 } as const;
/** Kuyruklu üç küçük yıldız bedenin çevresinde döner. */
const moons = (d: Dress): Paint => (t, grown) => {
  const n = 1 + Math.min(2, Math.floor(grown + 0.35)); carousel(d, { shape: SHAPE.star, n, r: MOONS.r, high: MOONS.high, long: 0.34, wide: 0.34, turn: MOONS.turn, tilt: MOONS.tilt }, t, 0.8 + 0.2 * grown); const { a, belts } = d;
  for (let i = 0; i < n; i++) { const s = (i / n) * TAU + t * MOONS.turn; TAIL.center.copy(a.origin); TAIL.center.y += MOONS.high; TAIL.x.set(1, MOONS.tilt, 0); TAIL.y.set(0, 0, 1); belts.add(Object.assign(TAIL, { r0: MOONS.r, r1: MOONS.r, from: s - 1.1, sweep: 1.1 + MOONS.turn * RENEW, width: 0.16, heat: 0.9 })); }
};
const GUST = ribbonSpec({ draw: 0.16, hold: 0.04, fade: 0.26, belly: 0.5, ink: 0.5, spin: 3 });
/** Gerilen okun önünde iç içe açılan rüzgâr halkaları. */
const gusts = ({ a, belts, grip, falling }: Dress): Paint => (_t, grown) => {
  const { rng } = a, r = rng.range(0.22, 0.4) + 0.12 * grown, down = falling ? 1 : 0; top.copy(UP).addScaledVector(a.dir, down).normalize(); GUST.center.copy(grip.tip).sub(belts.shift).addScaledVector(falling ? UP : a.dir, (falling ? -1 : 1) * rng.range(0.2, 1.5)); GUST.x.copy(a.right); GUST.y.copy(falling ? a.dir : top);
  belts.add(Object.assign(GUST, { r0: r * 0.8, r1: r * 1.3, from: rng.range(0, TAU), sweep: rng.range(3.6, 5.6), rise: rng.range(-0.3, 0.1), width: 0.07 + 0.05 * grown, heat: rng.range(0.4, 1.1) }));
};

// --- 3. kademe ---

/** Uçları yere bakan ışık kılıçları bedenin çevresinde nöbet tutar. */
const guard = (d: Dress): Paint => (t, grown) => carousel(d, { shape: SHAPE.sword, n: 3 + Math.floor(grown + 0.1) * 2, r: d.falling ? 2 : 1.4, high: d.falling ? 2.4 : 2.15, long: d.falling ? 2.2 : 1.5, wide: d.falling ? 0.4 : 0.28, turn: d.falling ? 5 : 1.5, lean: 0.12, heat: 0.7, night: 0.7, down: true }, t, ramp(t, 0, 0.3));
/** Asanın çevresinde yükselen kırık kristaller. */
const shards = (d: Dress): Paint => (t, grown) => carousel(d, { shape: SHAPE.crystal, n: 4 + Math.floor(grown + 0.1) * 2, r: 1.2 + 0.12 * grown, high: d.falling ? 1.2 : 0.75 + 0.3 * grown, long: 0.62, wide: 0.12, turn: -2, lean: 0.3, tilt: 0.12, heat: 0.7, night: 0.5 }, t, 0.8 + 0.25 * grown);
/** Kanadın tüyleri: dikten açı (rad) ve boy (m); omuz bedenin biraz arkasındadır */
const PLUMES = [{ angle: 0.5, long: 1.25 }, { angle: 0.86, long: 1.5 }, { angle: 1.2, long: 1.4 }, { angle: 1.55, long: 1.05 }, { angle: 1.92, long: 0.72 }] as const;
const SHOULDER = { side: 0.2, back: -0.35, high: 1.3 } as const;
/** Okçunun ardında açılan ışıktan kanat; düşerken yukarı toplanır. */
const wings = ({ a, sky, falling }: Dress): Paint => (t, grown) => {
  const open = ramp(t, 0.05, 0.4) * (0.62 + 0.2 * grown), beat = 0.06 * Math.sin(t * 5);
  for (const s of [-1, 1]) for (const { angle, long } of PLUMES) { const g = (falling ? 0.62 : 1) * angle * (0.55 + 0.45 * Math.min(1, grown)) + beat; HOVER.at.copy(a.origin).addScaledVector(a.right, s * SHOULDER.side).addScaledVector(a.dir, SHOULDER.back); HOVER.at.y += SHOULDER.high; HOVER.axis.copy(UP).multiplyScalar(Math.cos(g)).addScaledVector(a.right, s * Math.sin(g)).addScaledVector(a.dir, -0.25).normalize(); HOVER.move.set(0, 0, 0); sky.add(Object.assign(HOVER, { shape: SHAPE.feather, long: long * open * (falling ? 1.5 : 1), wide: 0.17 * (falling ? 1.4 : 1), heat: 0.6, night: 0.25, spin: 0 })); }
};

// --- 4. kademe ---

const THREAD = ribbonSpec({ draw: 0.12, hold: 0.16, fade: 0.16, ink: 0, belly: 0.5 });
const ORBITS = [{ r: 1, tilt: 0.2, turn: 2.2 }, { r: 1.5, tilt: -0.7, turn: -1.6 }, { r: 1.9, tilt: 0.9, turn: 1.2 }] as const;
/** Asanın başında ya da bedenin çevresinde iç içe dönen altın yörüngeler ve üstlerindeki yıldızlar. */
const orbits = (d: Dress, around: 'tip' | 'body', size: number): Paint => (t, grown) => {
  const { a, belts, grip } = d; if (around === 'tip') p.copy(grip.tip).sub(belts.shift); else p.copy(a.origin).setY(a.origin.y + CHEST);
  ORBITS.forEach(({ r, tilt, turn }, i) => { if (i > grown + 0.6) return; const far = r * size * (0.85 + 0.15 * grown), s = t * turn; THREAD.center.copy(p); THREAD.x.copy(a.right).addScaledVector(UP, tilt).normalize(); THREAD.y.copy(a.dir).addScaledVector(UP, -tilt * 0.4).normalize(); belts.add(Object.assign(THREAD, { r0: far, r1: far, from: s, sweep: TAU, width: 0.045 + 0.03 * size, heat: 1, spin: turn })); for (const half of [0, Math.PI]) { out.copy(p).addScaledVector(THREAD.x, Math.cos(s + half) * far).addScaledVector(THREAD.y, Math.sin(s + half) * far); star(d, out, (half ? 0.55 : 1) * 0.3 * (0.6 + 0.4 * size)); } });
};
/** Yayın üstünde kurulan yıldız kemeri: yıldız sayısı, yarıçap (m) ve uçların dikten açısı (rad) */
const ARCH = { n: 7, r: 1.75, wide: 1.85 } as const;
const LINE = ribbonSpec({ sweep: 0, draw: 0.05, hold: 0.12, fade: 0.1, ink: 0, belly: 0.5 });
const arch = (d: Dress): Paint => { const wild = Array.from({ length: ARCH.n }, () => d.a.rng.range(0.86, 1.14)); return (t, grown) => {
  const { a, belts } = d, lit = Math.min(ARCH.n, 2 + Math.floor(grown * 2.6)); for (let i = 0; i < lit; i++) { const g = (i / (ARCH.n - 1) - 0.5) * 2 * ARCH.wide, r = ARCH.r * wild[i]!; p.copy(a.origin).addScaledVector(a.right, Math.sin(g) * r).addScaledVector(UP, CHEST + Math.cos(g) * r).addScaledVector(a.dir, -0.3); star(d, p, 0.26 + 0.12 * wild[(i + 3) % ARCH.n]! + 0.04 * Math.sin(t * 9 + i * 2)); if (i) { LINE.center.copy(top); LINE.x.subVectors(p, top); const long = LINE.x.length(); LINE.x.divideScalar(long); LINE.y.copy(a.dir); belts.add(Object.assign(LINE, { r0: long, r1: 0, width: 0.05, heat: 1.2 })); } top.copy(p); }
}; };
/** Düşenin önünde uçan dev gece kılıcı: boy ve ayağın altına uzanan pay, m */
const TITAN = { long: 7, below: 2.6, ahead: 0.7 } as const;
const titan = ({ a, sky }: Dress): Paint => (t) => { const size = ramp(t, 0.02, 0.24); HOVER.at.copy(a.origin).addScaledVector(a.dir, TITAN.ahead).addScaledVector(UP, TITAN.long * size - TITAN.below); HOVER.axis.copy(UP).negate(); HOVER.move.set(0, 0, 0); sky.add(Object.assign(HOVER, { shape: SHAPE.sword, long: TITAN.long * size, wide: TITAN.long * 0.2 * size, heat: 0.8, night: 1, spin: 0 })); };

const SEQUENCE: Record<Weapon, Record<2 | 3 | 4, (d: Dress) => Paint>> = {
  sword: { 2: curls, 3: guard, 4: (d) => (d.falling ? titan(d) : orbits(d, 'body', 0.95)) },
  staff: { 2: moons, 3: shards, 4: (d) => (d.falling ? orbits(d, 'body', 1.25) : orbits(d, 'tip', 0.5)) },
  bow: { 2: gusts, 3: wings, 4: (d) => (d.falling ? orbits(d, 'body', 0.8) : arch(d)) },
};
/** Dördüncü kademede ayak altındaki gece gölü: yarıçap ve yeniden oturtulmadan kayabileceği yol, m */
const POOL = { radius: 3, slip: 0.35 } as const;
export const charm = (a: Act, weapon: Weapon, rank: Rank, falling = false): Wear => {
  if (rank === 1) return () => undefined;
  const d: Dress = { a, sky: cards(a), belts: ribbons(a), grip: new Grip(a, weapon), falling }, paint = SEQUENCE[weapon][rank](d), pool = rank === 4 && !falling ? sigil(a, 'night', POOL.radius) : null, at = new THREE.Vector3(Infinity, 0, 0); let next = 0;
  return (t, dt, grown) => {
    const { origin } = a.cast; d.belts.keep(); d.belts.shift.subVectors(origin, a.origin); d.sky.shift.copy(d.belts.shift); d.grip.update(dt); for (; next <= t; next += RENEW) paint(next, grown);
    if (!pool) return; if (Math.hypot(origin.x - at.x, origin.z - at.z) > POOL.slip) { at.set(origin.x, 0, origin.z); pool.place(a.ctx.terrain, at.x, at.z, a.cast.seed); } pool.show((0.55 + 0.2 * grown) * ramp(t, 0, 0.25), origin.y - a.ground(origin.x, origin.z) < 0.6 ? 0.9 : 0);
  };
};
