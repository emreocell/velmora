/** Yüklü yay: delip geçen ışık çizgisi; ikinci kademede yaydan hedefe uzanan burgulu ışık koridoru. */
import * as THREE from 'three';
import type { Particles } from '../../fx/particles/particles';
import type { Act, Stage } from '../act';
import { MOTE, TAU, arrow, motes, part, ramp } from '../kit';
import { across, aim } from '../spells/bow';
import { drip, embers, puff } from './flourish';
import { orb } from './orb';
import { toneOf, type Tone } from './palette';
import { ribbonSpec, ribbons, type Ribbons } from './ribbon';

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const PIERCE_SPEED = 150;
const STUCK_SECONDS = 3;
/** Deldiği her hedefte kalan güç ve en azı */
const LEFT = 0.8;
const LEAST = 0.5;
/** Hedefe nişan alınınca ok onun arkasına da bu kadar uçar, m */
const BEYOND = 26;
/** Göz kahramanın arkasındadır: ok izi uçtan başlar ki ekranı kapatmasın, m */
const CLEAR = 0.6;

interface Light { belts: Ribbons; dust: Particles; tone: Tone }
const light = (a: Act): Light => ({ belts: ribbons(a), dust: motes(a), tone: toneOf(a) });

/** `heart`: çiçeğin açılacağı yer; nişandaki hedef, yoksa çizginin sonu */
interface Line { from: THREE.Vector3; end: THREE.Vector3; heart: THREE.Vector3; way: THREE.Vector3; side: THREE.Vector3; top: THREE.Vector3; length: number; lands: number; meets: number; /** Hiçbir şeye değmeden göğe gitti. */ gone: boolean; unit: boolean }
/** Nişandan geçip duvarda, toprakta ya da menzilde biten çizgi. */
const line = (a: Act): Line => {
  const { from, way, length, unit } = aim(a), side = new THREE.Vector3(), top = new THREE.Vector3(), most = unit ? Math.min(a.num.range, length + BEYOND) : a.num.range, far = a.reach(from, way, most), near = unit ? Math.min(length, far) : far; across(way, side, top);
  return { from, way, side, top, end: from.clone().addScaledVector(way, far), heart: from.clone().addScaledVector(way, near), length: far, unit: unit !== null, gone: far >= most, lands: a.num.impactAt + far / PIERCE_SPEED, meets: a.num.impactAt + near / PIERCE_SPEED };
};

const BEAM = ribbonSpec({ sweep: 0, belly: 0.05 });
/** Çizginin katları: koyu kenarlı alev gövde, altın, ak öz */
const BEAMS = [{ width: 1, heat: 0.45, ink: 0.85, fade: 0.5 }, { width: 0.62, heat: 1.2, ink: 0.1, fade: 0.4 }, { width: 0.24, heat: 2.2, ink: 0, fade: 0.3 }] as const;
/** Yaydan `far` metreye kesintisiz ışık; `wide` en, m. */
const beam = (a: Act, { belts }: Light, l: Line, far: number, wide: number, hold: number, thin = 1): void => {
  for (const { width, ...look } of BEAMS) { BEAM.center.copy(l.from).addScaledVector(l.way, CLEAR); BEAM.x.copy(l.way); BEAM.y.copy(l.top); belts.add(Object.assign(BEAM, look, { r0: far - CLEAR, r1: a.rng.range(-0.08, 0.08) * wide, width: width * wide * thin, draw: far / PIERCE_SPEED, hold })); }
};
const TWINE = ribbonSpec({ belly: 0.6 });
/** Çizgiye dolanan burgu: `at` metreden başlar, `long` metre sürer. */
const twine = (a: Act, { belts }: Light, l: Line, at: number, long: number, r: number, draw: number, wide: number): void => {
  const { rng } = a, turn = rng.next() < 0.5 ? -1 : 1; TWINE.center.copy(l.from).addScaledVector(l.way, at); TWINE.x.copy(l.side); TWINE.y.copy(l.top);
  belts.add(Object.assign(TWINE, { r0: r * rng.range(0.5, 0.9), r1: r * rng.range(0.9, 1.25), from: rng.range(0, TAU), sweep: turn * long * rng.range(0.45, 0.75), rise: -long, width: wide, heat: rng.range(0.3, 1.1), ink: rng.range(0.3, 0.9), draw, hold: 0.06, fade: rng.range(0.3, 0.5), spin: turn * 2 }));
};
const HOOP = ribbonSpec({ draw: 0.1, hold: 0.02, fade: 0.28, belly: 0.55 });
/** Okun geçtiği yerde açılan yırtık halka: birbirini tutmayan üç kavis. */
const hoop = (a: Act, { belts }: Light, l: Line, at: THREE.Vector3, size: number, delay = 0): void => {
  const { rng } = a, turn = rng.range(0, TAU); for (let i = 0; i < 3; i++) { const r = size * rng.range(0.6, 0.95); HOOP.center.copy(at); HOOP.x.copy(l.side); HOOP.y.copy(l.top); belts.add(Object.assign(HOOP, { r0: r, r1: r * rng.range(1.2, 1.6), from: turn + i * 2.2, sweep: (i === 1 ? -1 : 1) * rng.range(1.8, 3), rise: size * rng.range(0.2, 0.8), width: size * rng.range(0.1, 0.24), heat: rng.range(0.4, 1.2), ink: 0.6, delay: delay + i * 0.02 })); }
};
/** Yoldaki herkes sırayla vurulur, her seferinde ok biraz güç yitirir. Vurulan sayısı. */
const pierce = (a: Act, light: Light, l: Line, share: number, kick: number): number => {
  let left = 1, met = 0;
  a.along(l.from, l.end, a.num.radius, (u, at) => {
    p.copy(l.from).addScaledVector(l.way, at); hoop(a, light, l, p, 1); embers(a, light.dust, light.tone, p, 20, 6, 0.7); drip(a, light.dust, p, l.way, 8, 9); a.sound('bow_hit', p, met ? 0.6 : 1, 0, 0.85 + met * 0.08);
    a.hurt(u, share * left, l.way.x, l.way.z); left = Math.max(LEAST, left * LEFT); met++;
  });
  if (met) { a.kick(l.way, kick, 0.28); a.ctx.cameraFx.shake(0.12 + kick * 4, 0.16); } return met;
};
/** Ok toprağa saplanır: saman, kıvılcım ve kuru toprak geri sıçrar. */
const stick = (a: Act, { dust, tone }: Light, l: Line): void => {
  const { rng } = a; a.sound('step_wood', l.end, 0.8, 0, 1.1); embers(a, dust, tone, l.end, 12, 4); puff(a, dust, l.end, 5, 0.1, 2);
  for (let i = 0; i < a.count(12); i++) { const v = rng.range(1, 5); MOTE.straw.roll = i; MOTE.straw.size = rng.range(0.12, 0.32); dust.fling(MOTE.straw, l.end.x, l.end.y, l.end.z, -l.way.x * v + rng.range(-1.5, 1.5), rng.range(0.5, 3.5), -l.way.z * v + rng.range(-1.5, 1.5), rng.range(0.4, 1)); } MOTE.straw.size = 0.4;
};

/** Çiçeğin açılma ve dağılma süresi, sn */
const PETAL = { open: 0.16, gone: 0.42 } as const;
/** Hedefte açılan ışık çiçeği; `size` yarıçap, m. */
const blossom = (a: Act, l: Line, size: number): ((t: number) => void) => {
  const flower = orb(a, 'bloom'), turn = a.rng.range(0, TAU);
  return (t) => { const age = t - l.meets; if (age < 0 || age > PETAL.open + PETAL.gone) return; flower.show(l.heart, size, 1, { phase: age < PETAL.open ? ramp(age, 0, PETAL.open) : 1 + (age - PETAL.open) / PETAL.gone, spin: turn + age * 1.4, pull: 1.1 }); };
};

/** Elle tutulur ok: çizgiyi uçar, sonunda saplanır ya da göğe karışır. Bırakış sesi, lambası ve vuruş işareti de buradadır; kareyi dönen işlev sürer. */
const dart = (a: Act, paints: Light, l: Line, rate = 0.86, strong = 30): ((t: number) => void) => {
  const shaft = arrow(a), glow = a.lamp(paints.tone.lamp), { num } = a; a.end = l.lands + STUCK_SECONDS;
  a.at(0, () => { a.sound('bow_loose', a.origin, 1, 0, rate); shaft.tint('#ffe2a3'); shaft.object.visible = true; embers(a, paints.dust, paints.tone, l.from, 14, 4, 0.5); });
  a.at(num.impactAt, () => { if (!l.gone || l.unit) a.impact(p.copy(l.gone ? l.heart : l.end)); });
  a.at(l.lands, () => { if (l.gone) shaft.object.visible = false; else stick(a, paints, l); });
  return (t) => { glow.position.copy(t < l.meets ? l.from : l.heart); glow.intensity = t < l.meets ? 10 : strong * Math.exp(-(t - l.meets) * 7); shaft.aim(p.lerpVectors(l.from, l.end, part(t, num.impactAt, l.lands)), l.way); shaft.heat = t < l.lands ? 0.5 : 0.5 * Math.exp(-(t - l.lands) * 6); };
};

const needle: Stage = (a) => {
  const paints = light(a), l = line(a), { num } = a, fly = dart(a, paints, l), petals = blossom(a, l, 1.5), seen = Math.min(SEEN, l.length);
  a.at(0, () => { a.sound('sword_swing', a.origin, 0.5, 0.02, 1.5); beam(a, paints, l, l.length, 0.55, 0.06); hoop(a, paints, l, p.copy(l.from).addScaledVector(l.way, 1.6), 0.6); for (let i = 0; i < 4; i++) twine(a, paints, l, 1, seen * a.rng.range(0.5, 1), 0.35, seen / PIERCE_SPEED + 0.06, 0.16); });
  a.at(num.impactAt, () => { if (!pierce(a, paints, l, 1, 0.022)) a.sound('sword_swing', l.from, 0.3, 0.05, 1.8); });
  return (t) => { petals(t); fly(t); };
};

// --- Koridor: hava okun ardından yürür, yoldakileri bir kez daha iter ---

/** Süre (sn), yarıçap (m), itişlerin anı ve toplam payı, itiş hızı (m/s) */
const LANE = { seconds: 1.25, wide: 1.5, beats: [0.45, 0.95], share: 0.25, push: 5 } as const;
/** Koridorun boyanmaya değer boyu, m; ötesini göz seçmez */
const SEEN = 34;
/** Yeni burgu ve yeni öz aralığı, sn: ışık koridor boyunca hiç kesilmez */
const TWINE_GAP = 0.045;
const BEAM_GAP = 0.2;
/** Gövdenin eni, m */
const THICK = 1.9;
/** Otun iki yana yatırıldığı aralık, m */
const FURROW = 5;

const corridor: Stage = (a) => {
  const shaft = arrow(a), paints = light(a), { dust, tone } = paints, l = line(a), { rng, num } = a, petals = blossom(a, l, 3.6), bow = orb(a, 'tip'), glow = a.lamp(tone.lamp), far = a.lamp(tone.lamp), seen = Math.min(SEEN, l.length), reach = seen / PIERCE_SPEED; a.end = Math.max(l.lands + STUCK_SECONDS, LANE.seconds + 1); let next = num.impactAt, again = num.impactAt + BEAM_GAP;
  a.at(0, () => {
    a.sound('bow_loose', a.origin, 1, 0, 0.7); a.sound('sword_wind_cast', a.origin, 0.7, 0, 0.9); shaft.tint('#ffe2a3'); shaft.object.visible = true; beam(a, paints, l, seen, THICK, 0.16); embers(a, dust, tone, l.from, 30, 6, 0.6);
    for (let i = 0; i < 7; i++) twine(a, paints, l, 0.8, seen * rng.range(0.6, 1), LANE.wide * rng.range(0.5, 0.95), reach + 0.03 * i, rng.range(0.22, 0.5));
    for (let i = 0; i < 6; i++) { const at = 1.8 + i * i * 1.1; if (at < seen) hoop(a, paints, l, p.copy(l.from).addScaledVector(l.way, at), 0.9 + i * 0.22, at / PIERCE_SPEED + i * 0.012); }
  });
  a.at(num.impactAt, () => {
    if (!l.gone || l.unit) a.impact(p.copy(l.gone ? l.heart : l.end)); pierce(a, paints, l, 1 - LANE.share, 0.03); a.ctx.cameraFx.punch(3, 0.24); const angle = Math.atan2(l.way.z, l.way.x);
    for (let at = 3; at < seen; at += FURROW) { p.copy(l.from).addScaledVector(l.way, at); const low = a.ground(p.x, p.z); a.ctx.atmosphere.impulse(p.x, p.z, 3.6, 2.1, 1.1); if (p.y - low < LANE.wide * 1.6) a.mark({ kind: 'cut', x: p.x, z: p.z, radius: 1.6, strength: 0.45, angle }); }
  });
  a.at(l.meets, () => { embers(a, dust, tone, l.heart, 50, 9, 0.7, 0.4); for (let i = 0; i < 3; i++) hoop(a, paints, l, l.heart, 1.6 + i * 0.7, i * 0.04); });
  a.at(l.lands, () => { if (l.gone) shaft.object.visible = false; else stick(a, paints, l); });
  LANE.beats.forEach((t, i) => a.at(num.impactAt + t, () => { let met = false; a.along(l.from, l.end, LANE.wide, (u) => { met = true; q.copy(u.position).setY(u.position.y + u.height * 0.5); hoop(a, paints, l, q, 1.3); embers(a, dust, tone, q, 10, 5); a.hurt(u, LANE.share / LANE.beats.length, l.way.x, l.way.z, LANE.push); }); if (met) a.sound('sword_wind_hit', q, 0.5, 0, 1.1 + i * 0.15); }));
  return (t) => {
    petals(t); shaft.aim(p.lerpVectors(l.from, l.end, part(t, num.impactAt, l.lands)), l.way); shaft.heat = t < l.lands ? 0.8 : 0.8 * Math.exp(-(t - l.lands) * 4); const old = part(t, num.impactAt, LANE.seconds);
    for (; again <= Math.min(t, LANE.seconds * 0.8); again += BEAM_GAP) beam(a, paints, l, seen, THICK, 0.12, 0.85 - 0.6 * old);
    for (; next <= Math.min(t, LANE.seconds); next += TWINE_GAP) {
      const s = rng.range(0, TAU), at = 0.8 + (seen - 8) * rng.next() ** 1.7, fresh = 1 - 0.6 * old; twine(a, paints, l, at, rng.range(6, 14), LANE.wide * rng.range(0.4, 0.95), rng.range(0.14, 0.26), rng.range(0.12, 0.42) * fresh);
      for (let i = 0; i < a.count(6); i++) { // saman ve kıvılcım koridorla akar
        const e = rng.range(1, seen), v = rng.range(7, 15); q.copy(l.side).multiplyScalar(Math.cos(s + i) * LANE.wide).addScaledVector(l.top, Math.sin(s + i) * LANE.wide * 0.7); p.copy(l.from).addScaledVector(l.way, e).add(q); p.y = Math.max(p.y, a.ground(p.x, p.z) + 0.15);
        if (i % 2) embers(a, dust, tone, p, 1, 2.5); else { MOTE.straw.roll = s + i; MOTE.straw.size = rng.range(0.16, 0.34); dust.fling(MOTE.straw, p.x, p.y, p.z, l.way.x * v + q.x * 2, l.way.y * v + 1.2, l.way.z * v + q.z * 2, rng.range(0.4, 0.9)); }
      } MOTE.straw.size = 0.4;
    }
    const age = Math.max(0, t - num.impactAt), burn = Math.exp(-age * 2.6) * (1 - old); bow.show(l.from, 1.2 * (0.5 + 0.5 * burn), burn, { spin: t * 3, pull: 0.2 }); glow.position.copy(l.from).addScaledVector(l.way, 2.4); glow.intensity = 26 * burn; far.position.copy(l.heart); far.intensity = t < l.meets ? 0 : 60 * Math.exp(-(t - l.meets) * 5);
  };
};

export { needle, corridor, light, line, beam, twine, hoop, pierce, dart, PIERCE_SPEED, SEEN, type Light, type Line };
