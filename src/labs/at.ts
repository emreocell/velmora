/** Binek at. evre=1..5, klip=<ad>, cam=yan|on|arka|omuz|bas|ucg, saat=<0..24>. seri=evre: t basamak; seri=kare: t klibin sekizde biri.
 *  liste=evre:cam[:klip:0..1];... tek çekimde çok görünüş; t sıra numarasıdır. */
import * as T from 'three';
import type { Lab } from '../contracts';
import { createSteed, type Stage, type SteedClip } from '../creatures/at';
import { GAITS, type Gait } from '../creatures/at/gait';
import { Painter, paintUniforms } from '../render';

const DEG = Math.PI / 180, RANGE = 14, STEPS = 8;
/** Yatay açı (0 ön, 90 sağ yan), eğim, çerçeve yüksekliği (m), merkez y ve z. `yan` hedef resmin ölçeğidir. */
const VIEWS: Record<string, readonly [number, number, number, number, number]> = {
  yan: [90, 0, 2.286, 1.054, -0.0625], on: [0, 1, 2.45, 1.1, 0], arka: [180, 1, 2.45, 1.1, 0], omuz: [140, 14, 2.2, 1.35, -0.2],
  bas: [62, 4, 0.95, 1.78, -1.15], ucg: [42, 9, 2.75, 1.05, -0.05], ucar: [138, 12, 2.75, 1.05, 0.05], topuk: [70, 3, 0.75, 0.3, -0.6], sol: [-90, 0, 2.286, 1.054, -0.0625],
};

const lab: Lab = {
  duration: 12,
  async start({ ctx, query }) {
    const steed = await createSteed(ctx), cam = ctx.camera as T.PerspectiveCamera, series = query.get('seri');
    ctx.atmosphere.hour = Number(query.get('saat') ?? 15.2);
    const painter = new Painter(ctx);
    await painter.init();
    ctx.scene.add(steed.object);
    const wall = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: query.get('fon') ?? '#b9b6b8' }));
    wall.renderOrder = -10;
    const ground = new T.Mesh(new T.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: '#3a2c50', opacity: 0.34 }));
    ground.receiveShadow = true;
    ctx.scene.add(wall, ground);
    const list = query.get('liste')?.split(';').map((s) => s.split(':')) ?? null;
    let angle = 0, pitch = 0, tall = 1;
    const center = new T.Vector3(), sun = new T.Vector3();
    function frame(name: string) {
      const [turn, tilt, height, y, z] = VIEWS[name] ?? VIEWS.yan!;
      angle = Number(query.get('aci') ?? turn) * DEG; pitch = Number(query.get('egim') ?? tilt) * DEG; tall = Number(query.get('h') ?? height);
      center.set(0, Number(query.get('y') ?? y), Number(query.get('z') ?? z));
    }
    frame(query.get('cam') ?? 'yan');
    const clip = (query.get('klip') ?? 'dinlenme') as SteedClip, speed = query.has('hiz') ? Number(query.get('hiz')) : undefined, stage = Number(query.get('evre') ?? 5) as Stage;
    const motion = { speed, turn: Number(query.get('donus') ?? 0) };
    const natural = query.has('saat');
    let shown = -1;
    function pose(dt: number, t: number) {
      if (list) {
        const step = Math.min(list.length - 1, Math.round(t));
        if (step !== shown) {
          const [level, view = 'yan', move = clip, part = '0'] = list[step]!;
          shown = step;
          frame(view);
          steed.setStage(Number(level) as Stage, true);
          steed.hold(move as SteedClip, Number(part));
        }
      } else if (series) {
        const step = Math.round(t);
        if (step !== shown) {
          shown = step;
          if (series === 'evre') steed.setStage(Math.max(1, Math.min(5, step)) as Stage, true);
          steed.hold(clip, series === 'kare' ? step / STEPS : 0);
        }
      } else steed.update(dt, motion);
      cam.position.set(Math.sin(angle) * Math.cos(pitch), Math.sin(pitch), -Math.cos(angle) * Math.cos(pitch)).multiplyScalar(RANGE).add(center);
      cam.fov = (2 * Math.atan(tall / (2 * RANGE))) / DEG;
      cam.near = 4; cam.far = 600;
      cam.updateProjectionMatrix(); cam.lookAt(center);
      wall.quaternion.copy(cam.quaternion);
      wall.position.set(0, 0, -RANGE * 2).applyQuaternion(cam.quaternion).add(cam.position);
      wall.scale.setScalar(tall * 2.2 * cam.aspect);
      sun.set(-0.5, 0.74, 0.5).normalize().applyAxisAngle(T.Object3D.DEFAULT_UP, Math.PI - angle);
    }
    function update(dt: number, t: number) {
      pose(dt, t);
      painter.update(dt, t);
      if (!natural) paintUniforms.uSunDir.value.copy(sun);
      paintUniforms.uFogShape.value.w = 0;
    }
    /** `basis`: her adımda dört nalın yere değdiği ve kalktığı evre; `steed/hooves.ts` buradan ölçülür. */
    function steps() {
      const at = new T.Vector3(), COUNT = 200, NEAR = 0.035, bones = ['arttoynak.L', 'arttoynak.R', 'toynak.L', 'toynak.R'].map((n) => [n, steed.object.getObjectByName(T.PropertyBinding.sanitizeNodeName(n))!] as const);
      for (const gait of Object.keys(GAITS) as Gait[]) {
        const lines = bones.map(() => [] as { y: number; z: number }[]);
        for (let i = 0; i < COUNT; i++) { steed.hold(gait, i / COUNT); steed.object.updateMatrixWorld(true); bones.forEach(([, b], k) => { b.getWorldPosition(at); lines[k]!.push({ y: at.y, z: at.z }); }); }
        const text = bones.map(([name], k) => {
          const line = lines[k]!, low = Math.min(...line.map((p) => p.y)), down = line.map((p) => p.y < low + NEAR), hit = down.findIndex((on, i) => on && !down[(i + COUNT - 1) % COUNT]), off = down.findIndex((on, i) => !on && down[(i + COUNT - 1) % COUNT]);
          return `${name} ${(hit / COUNT).toFixed(3)}-${(off / COUNT).toFixed(3)} z${line[hit]!.z.toFixed(2)}`;
        });
        console.warn(`${gait} ${steed.duration(gait).toFixed(3)}sn: ${text.join(' | ')}`);
      }
    }
    function reset() { shown = -1; steed.resetMotion(); steed.setStage(stage, true); steed.play(clip, 0); painter.reset(); update(0, 0); }
    if (query.has('basis')) steps();
    reset();
    return { reset, update, render() { painter.render(); } };
  },
};
export default lab;
