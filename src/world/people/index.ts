import { Group, SkinnedMesh, type Object3D, type Vector3 } from 'three';
import type { GameContext, Localized } from '../../contracts';
import { acquire, paint } from './paint';
import { routineClip, type Clip } from './routines';

export interface PersonView {
  position: Vector3;
  yaw: number;
  speed: number;
  talking: number;
  time: number;
  routine: { from: number; spot: string; doing: Localized | string };
  clip?: Clip;
}

export interface NpcBody {
  object: Object3D;
  update(dt: number, view: PersonView): void;
  dispose(): void;
}

const lodDistance = { high: 22, mid: 14, low: 8, ultra: 22 };
const { sin, cos, max } = Math;

function spring() {
  let angle = 0, velocity = 0;
  return (dt: number, target: number) => {
    if (!dt) { angle = target; velocity = 0; }
    velocity += ((target - angle) * 106 - velocity * 15) * dt;
    angle += velocity * dt;
    return angle;
  };
}

function controller(ctx: GameContext, model: Object3D, maps: Awaited<ReturnType<typeof acquire>['maps']>, ember: boolean) {
  const near = model.getObjectByName('near') as SkinnedMesh;
  const far = model.getObjectByName('far') as SkinnedMesh;
  const index = near.userData.face as number;
  const strideAngle = near.userData.skirt < .49 ? .29 : .43;
  const hammer = near.userData.tool === 'hammer';
  const staff = ['staff', 'beacon', 'crook'].includes(near.userData.tool);
  const hanging = ['lamp', 'lantern', 'basket', 'jar', 'shell'].includes(near.userData.tool);
  const { material, face } = paint(maps, index, ember);
  if (!Array.isArray(near.material)) near.material.dispose();
  near.material = far.material = material;
  far.visible = false;
  const bones = Object.fromEntries(near.skeleton.bones.map(bone => [bone.name, bone]));
  const rest = bones.hips.position.y;
  const phase = index * 2.39996;
  const ear = spring(), tail = spring(), cape = spring();
  let previous = '', action: Clip = 'idle';
  let stride = phase, distant = false;
  const update = (dt: number, view: PersonView) => {
    const distance = ctx.camera.position.distanceToSquared(view.position);
    const threshold = lodDistance[ctx.quality] + (distant ? -1 : 1);
    distant = distance > threshold * threshold;
    far.visible = distant;
    near.visible = !distant;
    const doing = view.routine.doing;
    const key = typeof doing === 'string' ? doing : doing.tr;
    if (!dt || key !== previous) {
      previous = key;
      action = routineClip(key);
    }
    const clip = view.clip ?? (view.talking > 0 ? (index % 2 ? 'talk' : 'talk2')
      : view.speed > .03 ? 'walk' : action);
    const t = view.time;
    const talk = view.talking || Number(clip === 'talk' || clip === 'talk2');
    const relaxed = clip.startsWith('idle');
    const walk = clip === 'walk' || view.speed > .03;
    const sitting = clip === 'sit';
    const work = clip === 'work';
    const beat = sin(2.3 * t + phase), look = sin(t * .96 + phase);
    const gesture = sin(5 * t + phase), nod = talk * gesture;
    if (!dt) stride = phase;
    if (walk) stride += dt * (view.speed > .03 ? view.speed * 4.8 : 6);
    const step = walk ? sin(stride) : 0;
    const swing = walk ? cos(stride) : 0;
    const bend = work ? .56 + .16 * beat : clip === 'read' ? .14 : clip === 'hammer' ? .2 + .12 * gesture : 0;
    const springEar = ear(dt, .063 * gesture + nod * .14 + step * .12);
    const sway = tail(dt, .33 * beat + .23 * step);
    const flutter = cape(dt, .07 * beat + .15 * Math.abs(step) + bend * .25);
    const drop = walk ? (1 - cos(strideAngle * step)) * .85 : 0;
    bones.hips.position.y = rest * (sitting ? .604 : 1 - drop);
    bones.hips.rotation.y = step * .14;
    bones.spine.rotation.set(bend * .74, -.2 * step, .02 * beat);
    bones.chest.rotation.set(.017 * beat + bend * .26, .062 * look - .11 * step, .04 * nod);
    bones.neck.rotation.x = .026 * beat;
    bones.head.rotation.set(.037 * beat + .098 * nod + (clip === 'read' ? .42 : 0) - .33 * bend,
      look * (clip === 'idle2' ? .53 : .14) * (1 - talk), .042 * look + .047 * nod);
    bones.earL.rotation.z = springEar;
    bones.earR.rotation.z = -springEar;
    bones.tail.rotation.y = sway;
    bones.tip.rotation.z = -.64 * sway;
    bones.cape.rotation.x = sitting ? .38 : flutter;
    bones.hem.rotation.x = sitting ? .45 : .79 * flutter;
    bones.hair.rotation.x = flutter - .073 * nod;
    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1;
      const leg = i ? bones.legR : bones.legL;
      const shin = i ? bones.shinR : bones.shinL;
      const foot = i ? bones.footR : bones.footL;
      const arm = i ? bones.armR : bones.armL;
      const fore = i ? bones.foreR : bones.foreL;
      const hand = i ? bones.handR : bones.handL;
      const knee = sitting ? 1.48 : .46 * max(0, sign * swing);
      leg.rotation.x = sitting ? -1.48 : -strideAngle * step * sign - knee * .38;
      shin.rotation.x = knee;
      foot.rotation.x = -(leg.rotation.x + knee);
      let lift = .045 - sign * step * .37, elbow = .11 + beat * .046;
      let spread = .065, inward = 0;
      if (relaxed && i) {
        const style = index % 4;
        if (style === 0) { spread = .46; elbow = .83; inward = 1.08; }
        if (style === 1) { lift = .27; elbow = 1.17; inward = .85; }
        if (style === 2) { spread = .12; elbow = .28; }
      }
      switch (clip) {
        case 'idle3': if (i) { spread = .44; inward = .92; elbow = .49; } break;
        case 'talk': case 'talk2':
          if (i || clip === 'talk2') {
            lift += talk * (.35 + .13 * beat);
            elbow += talk * (.91 + .26 * gesture * sign);
            spread += .26 * talk;
          }
          break;
        case 'wave': if (i) { lift = .43; elbow = 1.57; spread = 1.32; inward = -.98 + .32 * gesture; } break;
        case 'sit': lift = .37; elbow = .69; inward = .35; break;
        case 'hammer': if (!i) { lift = .94 - gesture * .54; elbow = .62 - gesture * .48; } break;
        case 'work': lift = .89 - bend * .44; elbow = .35 + gesture * sign * .22; inward = .34; break;
        case 'read': lift = .64; elbow = 1.48 + .12 * beat; inward = .52; break;
        case 'net': lift = .53 + sign * .18 * gesture; elbow = 1.12 - sign * .34 * gesture; inward = .64; break;
        // İki el göğe: tuttuğu ipliklerin ağırlığıyla hafifçe titrer.
        case 'hold': lift = 2.36 + .03 * beat; elbow = .34 + .05 * beat * sign; spread = .5; break;
        case 'carry': lift = .57; elbow = 1.07; inward = .52; break;
      }
      if (!i && staff && clip !== 'hold') { lift = sitting ? 1.07 : .17 + step * .08; elbow = sitting ? .63 : .17; spread = .13; inward = 0; }
      if (!i && hammer) bones.gripL.rotation.x = clip === 'hammer' ? lift + elbow - bend + .65 + gesture * .68 : .6;
      if (!i && (staff || hanging)) {
        bones.gripL.rotation.set(lift + elbow - bend, 0, spread, 'XZY');
      }
      arm.rotation.set(-lift, 0, sign * spread, 'ZXY');
      fore.rotation.set(-elbow, -sign * inward, 0, 'YXZ');
      hand.rotation.z = i && clip === 'wave' ? .22 * gesture : 0;
    }
    const blink = (t + phase) % (3.26 + .17 * (index % 6)) < .135;
    const expression = clip === 'work' || clip === 'hammer' ? 2 : clip === 'wave' || talk > .3 ? 1 : 0;
    face.z = blink ? 3 : expression;
    face.w = talk > .04 && sin(t * 16 + phase) > -.25 ? (gesture > 0 ? 1 : 2) : 0;
  };
  return { update, material };
}

export function createPerson(npc: { id: string; people: string }, ctx: GameContext) {
  const object = new Group();
  const atlas = acquire(ctx);
  let disposed = false;
  let rig: ReturnType<typeof controller> | undefined;
  let model: Object3D | undefined;
  function release(root: Object3D) {
    root.traverse(child => {
      if (child instanceof SkinnedMesh) {
        child.skeleton.dispose();
        child.geometry.dispose();
        if (!rig) child.material.dispose();
      }
    });
  }
  const ready = Promise.all([ctx.loadModel(`${import.meta.env.BASE_URL}models/halk/${npc.id}.glb`), atlas.maps]).then(([root, maps]) => {
    if (disposed) return release(root);
    model = root;
    rig = controller(ctx, root, maps, npc.people === 'embereye');
    root.rotation.y = Math.PI;
    object.add(root);
  });
  return {
    object, ready,
    update(dt, view) { rig?.update(dt, view); },
    dispose() {
      if (disposed) return;
      disposed = true;
      object.removeFromParent();
      if (model) release(model);
      rig?.material.dispose();
      atlas.release();
    },
  } satisfies NpcBody & { ready: Promise<void> };
}