/** `buyuler` sahnesi, oyundaki gibi: kamera atılan kahramanı izler. Ek sorgu: gece=1 (göğü karartır). Ötekiler `buyuler` ile aynı. */
import type { Combatant, Lab } from '../contracts';
import buyuler from './buyuler';

const NIGHT = 0.9;
const NIGHT_TINT = '#4a5aa8';
/** Kahramanın kameradan en çok uzaklığı, m */
const HERO_WITHIN = 42;

const lab: Lab = {
  duration: buyuler.duration,
  start({ ctx, setView, query }) {
    const found: Combatant[] = [], night = query.has('gece'); let home: { x: number; y: number; z: number } | null = null;
    return buyuler.start({ ctx, query, setView(eye, look, fov) {
      if (night) { ctx.atmosphere.darken = NIGHT; ctx.atmosphere.tint.set(NIGHT_TINT); }
      const me = ctx.combat.query(ctx.camera.position, HERO_WITHIN, 'player', found)[0]?.position; if (me) home ??= { x: me.x, y: me.y, z: me.z };
      const x = me && home ? me.x - home.x : 0, y = me && home ? me.y - home.y : 0, z = me && home ? me.z - home.z : 0; setView([eye[0] + x, eye[1] + y, eye[2] + z], [look[0] + x, look[1] + y, look[2] + z], fov);
    } });
  },
};
export default lab;
