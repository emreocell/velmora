/** Tanıtım sitesinin bölge resimleri: oyunu açar, kahramanı uzağa koyar, sahneyi verilen noktadan çizer. `assets-src/site/diyar.mjs` sürer. */
import type { PerspectiveCamera } from 'three';
import type { App } from '../app';
import type { Lab, RegionId } from '../contracts';
import { STEP } from '../core/loop';
import { cutaway } from '../render/cutaway';
import { carried } from '../world/layout/plan';
import { sightline } from '../world/vegetation/sightline';
import game from './oyun';

/** Göz ve bakılan nokta bölgenin kendi ölçüsünde; `up` ve `high` yerden metre. */
export interface View { region: RegionId; eye: [x: number, z: number, up: number]; look: [x: number, z: number, high: number]; fov: number; hour: number }
/** Yer inerken bekleme turu; havanın ve köylünün yerleşmesi, sn. Gözün yere en yakın hâli, m. */
const ROUNDS = 12, SETTLE = 2.5, FLOOR = 1.2;

const lab: Lab = {
  duration: 1,
  async start(stage) {
    await game.start({ ...stage, query: new URLSearchParams({ an: 'serbest', adim: 'heart.1', yer: '0,0,0,0' }) });
    const app = (window as unknown as { __oyun: App }).__oyun, { flow, player, world, game: play } = app, { terrain } = play.ctx; let view: View | null = null;
    player.direct = (camera: PerspectiveCamera) => {
      if (!view) return; cutaway.hero.value.w = cutaway.giant.value.w = sightline.value.w = 0;
      const e = carried(view.region, { x: view.eye[0], z: view.eye[1] }), l = carried(view.region, { x: view.look[0], z: view.look[1] }), low = (p: { x: number; z: number }): number => Math.max(terrain.heightAt(p.x, p.z), terrain.waterAt(p.x, p.z));
      camera.position.set(e.x, low(e) + Math.max(FLOOR, view.eye[2]), e.z); camera.fov = view.fov; camera.up.set(0, 1, 0); camera.lookAt(l.x, low(l) + view.look[2], l.z);
    };
    const shoot = async (v: View): Promise<void> => {
      view = v; const at = carried(v.region, { x: v.eye[0], z: v.eye[1] }); player.spawn(at.x, at.z, Math.atan2(v.eye[0] - v.look[0], v.eye[1] - v.look[1])); player.body.object.visible = false; play.air.hour = v.hour;
      for (let i = 0; i < ROUNDS; i++) { app.advance(STEP); world.snap(); void world.homes.rest(); await world.homes.settled; await flow.arrived(); await new Promise((next) => { setTimeout(next, 60); }); }
      for (let t = 0; t < SETTLE; t += STEP) { flow.journey.talks.length = 0; player.body.object.visible = false; app.advance(STEP); }
      app.render(); app.render();
    };
    Object.assign(window, { __diyar: shoot });
    return { update: () => {}, reset: () => {}, render: () => {} } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
