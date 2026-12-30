/** Diyar: gerçek arazi, su ve bitki tek boyada. lab.html?lab=diyar
 *  Sorgular: yer=altinova|ayna|dis|kok|ayaz|kul|gozlemevi|ufuk, cam=yol|genis|uc|tur, hour=0..24, storm=0..1, bak=x,z,yükseklik,x,z,yükseklik (serbest bakış).
 *  uyar=1: iç çözünürlük kare süresine uyar. tavan=30: kare tavanı.
 *  olcum=1|yer|tur: yedi bölge ve uçuş için geçiş geçiş süre tablosu basar; yer ya da tur yalnız birini ölçer. */
import { CatmullRomCurve3, type PerspectiveCamera, Vector3 } from 'three';
import type { Lab } from '../contracts';
import { Painter } from '../render';
import { GpuTimer } from '../render/gpuTimer';
import { openRealm } from '../world/realm';

/** x, z ve yerden (ya da sudan) yükseklik, metre. */
type Spot = readonly [number, number, number];
type Shot = readonly [from: Spot, to: Spot];
interface Place { hour: number; wind: number; yol: Shot; genis: Shot; uc: Shot }

const PLACES: Record<string, Place> = {
  altinova: { hour: 17.6, wind: 0.7, yol: [[-12, 636, 1.8], [4, 496, 7]], genis: [[40, 776, 12], [-8, 496, 4]], uc: [[150, 856, 62], [-20, 406, 0]] },
  ayna: { hour: 16.8, wind: 0.6, yol: [[584, 336, 2], [732, 368, 0]], genis: [[538, 92, 12], [682, 342, 0]], uc: [[842, 542, 74], [552, 302, 0]] },
  dis: { hour: 17, wind: 1.4, yol: [[-496, 216, 2.2], [-654, 284, -22]], genis: [[-374, 54, 26], [-594, 234, 0]], uc: [[-284, 344, 90], [-604, 154, 0]] },
  kok: { hour: 16.2, wind: 0.3, yol: [[-420, -270, 1.8], [-514, -376, 9]], genis: [[-396, -242, 14], [-544, -406, 8]], uc: [[-294, -156, 70], [-534, -386, 0]] },
  ayaz: { hour: 19.6, wind: 1.1, yol: [[496, -60, 1.8], [608, -192, 6]], genis: [[458, -4, 12], [668, -212, 0]], uc: [[428, -24, 70], [698, -222, 0]] },
  kul: { hour: 17.4, wind: 0.8, yol: [[86, -560, 1.8], [66, -668, 16]], genis: [[20, -550, 26], [102, -673, 6]], uc: [[158, -500, 70], [58, -673, 0]] },
  gozlemevi: { hour: 10, wind: 0.6, yol: [[122, 176, 1.8], [10, 10, 6]], genis: [[-96, 172, 14], [6, 0, 4]], uc: [[210, 300, 60], [0, 0, 0]] },
  ufuk: { hour: 18.2, wind: 0.6, yol: [[-44, 14, 2], [-564, 204, 60]], genis: [[336, 700, 120], [1200, 1360, 0]], uc: [[48, 208, 260], [-880, -1200, 0]] },
};
/** Yedi bölgeyi gezen uçuş: x, z, yerden yükseklik. */
const TOUR: readonly Spot[] = [
  [30, 150, 26], [60, 312, 20], [6, 536, 26], [118, 714, 18], [312, 530, 26], [522, 414, 30], [732, 412, 16], [792, 214, 40], [644, -6, 30], [650, 134, 26], [550, 42, 24], [588, -122, 14], [748, -192, 22], [630, -414, 40],
  [374, -480, 40], [238, -520, 40], [72, -638, 46], [-136, -592, 40], [-402, -476, 30], [-494, -376, 22], [-462, -170, 30], [-430, -48, 30], [-436, 104, 40], [-574, 204, 26], [-624, 344, 60], [-392, 362, 30], [-264, 198, 26], [-80, 110, 24],
];
/** Ölçümde her bakış için ısınma, bütün kare ve ayrıntılı kare sayısı; uçuş bu adımla geçilir. */
const WARM = 24, WHOLE = 40, SPLIT = 24, TOUR_STEP = 1 / 60;
/** Uçuşun üçte biri ölçülür: bu kadar saniye uç, iki katını atla. Kart en çok bu kadar kare geriden gelir. */
const CHUNK = 3, BACKLOG = 2;
const rank = (v: readonly number[], k: number): number => [...v].sort((a, b) => a - b)[Math.floor((v.length - 1) * k)] ?? 0;
const SPEED = 38, LEAST_CLEAR = 12, LOOK_AHEAD = 46, GAZE_DROP = 5, BANK = 0.5, SMOOTHING = 40;

const lab: Lab = {
  duration: 185,
  async start({ ctx, setView, query }) {
    const place = PLACES[query.get('yer') ?? ''] ?? PLACES.altinova!, cam = query.get('cam') ?? 'yol', storm = Number(query.get('storm') ?? 0), air = ctx.atmosphere, began = performance.now();
    const painter = new Painter(ctx), realm = await openRealm(ctx, painter), { terrain } = realm;
    Object.assign(ctx, { terrain });
    air.hour = Number(query.get('hour') ?? place.hour); air.darken = 0.88 * storm; air.tint.setRGB(1 - 0.28 * storm, 1 - 0.4 * storm, 1 - 0.08 * storm);
    air.wind.x = 0.9; air.wind.z = -0.42; air.wind.strength = place.wind + 1.2 * storm; air.rain = Math.max(0, storm - 0.55) * 1.6; air.gather.amount = storm;

    const floor = (x: number, z: number): number => Math.max(terrain.heightAt(x, z), terrain.waterAt(x, z), 0);
    const free = query.get('bak')?.split(',').map(Number), [from, to] = free?.length === 6 ? [free.slice(0, 3) as unknown as Spot, free.slice(3) as unknown as Spot] : place[cam === 'genis' || cam === 'uc' ? cam : 'yol'];
    const stand = ([a, b]: Shot): void => setView([a[0], floor(a[0], a[1]) + a[2], a[1]], [b[0], floor(b[0], b[1]) + b[2], b[1]], 54);
    stand([from, to]);
    air.gather.x = to[0]; air.gather.z = to[1];
    await painter.init();
    for (const part of realm.parts) await part.init?.(ctx);
    const ready = performance.now() - began;

    const path = new CatmullRomCurve3(TOUR.map(([x, z, up]) => new Vector3(x, floor(x, z) + up, z)), true, 'centripetal'), length = path.getLength(), at = new Vector3(), ahead = new Vector3(), turn = new Vector3();
    path.arcLengthDivisions = 2000; path.updateArcLengths();
    /** Yamaca çarpmasın diye yol boyunca en yüksek yer yumuşatılır. */
    const lift = (u: number): number => { let y = 0; for (let s = -2; s <= 3; s++) { path.getPointAt((u + (s * SMOOTHING) / length + 1) % 1, turn); y = Math.max(y, floor(turn.x, turn.z) + LEAST_CLEAR - turn.y); } return y; };
    const STEPS = 400, rise = Array.from({ length: STEPS }, (_, i) => lift(i / STEPS)), smooth = rise.map((_, i) => { let sum = 0; for (let k = -6; k <= 6; k++) sum += rise[(i + k + STEPS) % STEPS]!; return Math.max(sum / 13, rise[i]! * 0.8); });
    const point = (u: number, out: Vector3): Vector3 => { path.getPointAt(u, out); const k = u * STEPS, i = Math.floor(k), f = k - i; out.y += smooth[i % STEPS]! * (1 - f) + smooth[(i + 1) % STEPS]! * f; return out; };
    const fly = (time: number): void => {
      const u = ((Math.max(0, time) * SPEED) / length) % 1, c = ctx.camera as PerspectiveCamera;
      point(u, at); point((u + LOOK_AHEAD / length) % 1, ahead); path.getTangentAt((u + (LOOK_AHEAD * 1.6) / length) % 1, turn); ahead.y -= GAZE_DROP;
      setView([at.x, at.y, at.z], [ahead.x, ahead.y, ahead.z], 60);
      const e = c.matrixWorld.elements; c.updateMatrixWorld(); c.rotateZ(-(turn.x * e[0]! + turn.z * e[2]!) * BANK);
    };
    /** Her bakışta önce bütün kareler, sonra etiketli kareler ölçülür. */
    async function measure(): Promise<string> {
      const timer = new GpuTimer(ctx.renderer, ctx.scene), columns: { name: string; parts: Map<string, number>; whole: number; cpu: number }[] = [], cpu: number[] = [];
      let time = 0;
      const frame = async (dt: number, split: boolean): Promise<void> => {
        time += dt; timer.begin(split); const start = performance.now(); advance(dt, time); painter.render(); cpu.push(performance.now() - start); timer.end();
        await new Promise(requestAnimationFrame);
      };
      const settle = async (): Promise<ReturnType<GpuTimer['take']>> => { await settled(); return timer.take(); };
      const wanted = query.get('olcum'), settled = async (backlog = 0): Promise<void> => { while (timer.poll() > backlog) await new Promise(requestAnimationFrame); };
      if (wanted !== 'tur') for (const [name, spot] of Object.entries(PLACES)) for (const view of ['yol', 'genis'] as const) {
        air.hour = spot.hour; air.wind.strength = spot.wind; stand(spot[view]); painter.reset();
        for (let i = 0; i < WARM; i++) await frame(1 / 60, false);
        timer.tag(); await settle(); cpu.length = 0;
        for (let i = 0; i < WHOLE; i++) await frame(1 / 60, false);
        const { samples } = await settle(), busy = rank(cpu, 0.5);
        for (let i = 0; i < SPLIT; i++) await frame(1 / 60, true);
        columns.push({ name: `${name.slice(0, 5)} ${view}`, parts: new Map((await settle()).rows.map((r) => [r.label, r.ms])), whole: rank(samples, 0.5), cpu: busy });
      }
      const lines: string[] = [], mean = (label: string): number => columns.reduce((a, c) => a + (c.parts.get(label) ?? 0), 0) / columns.length, row = (label: string, values: number[]): void => { lines.push(label.padEnd(20) + values.map((v) => v.toFixed(2).padStart(7)).join('')); };
      if (columns.length) {
        lines.push(''.padEnd(20) + '   ort.' + columns.map((c) => c.name.slice(0, 3).padStart(5) + c.name.slice(-5, -3).trim().padStart(1) + c.name.slice(-1)).join(''));
        for (const label of [...new Set(columns.flatMap((c) => [...c.parts.keys()]))].sort((a, b) => mean(b) - mean(a))) row(label, [mean(label), ...columns.map((c) => c.parts.get(label) ?? 0)]);
        for (const [label, key] of [['BÜTÜN KARE', 'whole'], ['işlemci', 'cpu']] as const) row(label, [columns.reduce((a, c) => a + c[key], 0) / columns.length, ...columns.map((c) => c[key])]);
      }
      if (wanted !== 'yer') {
        const samples: number[] = [], busy: number[] = [];
        air.hour = place.hour; painter.reset();
        for (let start = 0; start < length / SPEED; start += CHUNK * 3) {
          time = start;
          for (let i = 0; i < WARM; i++) { fly(time); await frame(TOUR_STEP, false); }
          await settle(); cpu.length = 0;
          for (const end = time + CHUNK; time < end;) { fly(time); await frame(TOUR_STEP, false); await settled(BACKLOG); }
          samples.push(...(await settle()).samples); busy.push(...cpu);
        }
        for (const [label, v] of [['uçuş kartı', samples], ['uçuş işlemcisi', busy]] as const) lines.push(`${label.padEnd(20)} orta ${rank(v, 0.5).toFixed(2)}  %95 ${rank(v, 0.95).toFixed(2)}  %99 ${rank(v, 0.99).toFixed(2)}  en çok ${rank(v, 1).toFixed(2)}`);
      }
      timer.dispose();
      return lines.join('\n');
    }
    const cost: number[] = [];
    painter.pace.adaptive = query.has('uyar'); painter.pace.cap = Number(query.get('tavan') ?? 0);
    Object.assign(window, { __olcum: { pace: painter.pace, toJSON: () => { const s = [...cost].sort((a, b) => a - b), pick = (k: number): string => (s[Math.floor((s.length - 1) * k)] ?? 0).toFixed(2); return { islemci: `orta ${pick(0.5)} yüzde99 ${pick(0.99)} en çok ${pick(1)} ms`, acilis: `${ready.toFixed(0)} ms`, tur: `${(length / SPEED).toFixed(0)} sn` }; } } });
    const advance = (dt: number, time: number): void => { painter.update(dt, time); for (const part of realm.parts) part.update?.(dt, time); };

    if (query.has('olcum')) {
      void measure().then((table) => { console.info(table); Object.assign(window, { __tablo: table }); });
      return { update: () => {}, render: () => {} } as Awaited<ReturnType<Lab['start']>>;
    }
    return {
      update(dt, time) {
        if (cam === 'tur') fly(time);
        air.flash = storm > 0.85 ? Math.max(0, 1 - ((time + 1.4) % 3.4) * 5) : 0;
        const start = performance.now();
        advance(dt, time);
        // İlk karede bütün halkalar birden kurulur; ölçüye girmez.
        if (time > 0.1) cost.push(performance.now() - start);
      },
      reset: () => painter.reset(),
      render: () => painter.render(), parts: [painter, ...realm.parts],
    } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
