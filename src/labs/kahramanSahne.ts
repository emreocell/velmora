/** Kahraman sergisinin sahneleri: gerçek `Player` tuşlarla sürülür.
 *  `?lab=kahraman&sahne=kos,kavis&giysi=gezgin&silah=sword&bak=arka|yan|uc|on&sutun=8&yakin=0.8`.
 *  `bak=on,yan,arka,uc` her sütunu başka yönden çeker. */
import * as THREE from 'three';
import type { GameContext, Terrain, Weapon } from '../contracts';
import type { Action } from '../core/actions';
import { Game } from '../core/game';
import { STEP } from '../core/loop';
import { createSave } from '../core/save';
import { Player } from '../player';
import type { ActName } from '../player/anim';
import { createHeroBody } from '../player/hero/body';
import type { Outfit } from '../player/hero';

interface Scene { keys: readonly (readonly [from: number, to: number, action: Action])[]; acts?: readonly (readonly [at: number, act: ActName])[]; from: number; to: number; /** Başlangıç yüksekliği, m. */ high?: number; ride?: boolean; pace?: number; talk?: boolean }
const SCENES: Record<string, Scene> = {
  dur: { keys: [], from: 0.5, to: 6 }, konus: { keys: [], from: 0.5, to: 2.5, talk: true },
  kos: { keys: [[0, 60, 'forward']], from: 2, to: 2.6 }, yuru: { keys: [[0, 60, 'forward']], pace: 0.2, from: 2, to: 2.88 },
  fren: { keys: [[0, 1.5, 'forward']], from: 1.45, to: 2.3 }, donus: { keys: [[0, 1.5, 'forward'], [1.5, 9, 'left']], from: 1.45, to: 2.2 },
  zipla: { keys: [[0, 60, 'forward'], [1.5, 1.7, 'jump']], from: 1.5, to: 2.5 }, dus: { keys: [], high: 9, from: 0.6, to: 1.8 },
  zincir: { keys: [], acts: [[1, 'sword_1'], [1.4, 'sword_2'], [1.8, 'sword_3']], from: 1, to: 2.9 }, buyu: { keys: [], acts: [[0.5, 'cast_light'], [1.1, 'cast_heavy']], from: 0.5, to: 2.2 }, yay: { keys: [], acts: [[0.5, 'bow_draw'], [1.4, 'bow_release']], from: 0.5, to: 1.8 },
  uc: { keys: [[0, 60, 'forward']], high: 12, ride: true, from: 2, to: 3.4 }, hizli: { keys: [[0, 60, 'forward'], [0.5, 60, 'dash']], high: 30, ride: true, from: 2.5, to: 3.5 },
  kavis: { keys: [[0, 60, 'forward'], [1.5, 60, 'left']], high: 20, ride: true, from: 1.5, to: 3.3 }, dalis: { keys: [[0, 60, 'forward'], [0.8, 2.2, 'descend'], [2.2, 3.4, 'jump']], high: 60, ride: true, from: 1, to: 3.6 },
};
const ANGLES: Record<string, { yaw: number; up: number; away: number }> = { arka: { yaw: 0.16, up: 0.62, away: 5.4 }, yan: { yaw: -Math.PI / 2, up: 0.3, away: 5.4 }, uc: { yaw: -0.62, up: 0.75, away: 5.2 }, on: { yaw: 2.85, up: 0.4, away: 5.2 } };
const EYE = 0.86, FOV = 23, FLOOR = 10, SETTLED = 1;

export async function scenes(ctx: GameContext, query: URLSearchParams): Promise<{ update(dt: number): void; reset(): void; render(): void }> {
  const { renderer, scene } = ctx, camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200), sun = scene.children.find((o) => o instanceof THREE.DirectionalLight) as THREE.DirectionalLight;
  const ground = scene.children.find((o) => o instanceof THREE.Mesh)!; ground.position.y = FLOOR;
  const terrain: Terrain = { heightAt: () => FLOOR, normalAt: (_x, _z, out) => out.set(0, 1, 0), waterAt: () => -Infinity, regionAt: () => null, raycast: () => null };
  const game = new Game({ renderer, scene, camera: ctx.camera as THREE.PerspectiveCamera, quality: ctx.quality, seed: 1, save: createSave(null) }); game.provide('terrain', terrain);
  const player = new Player(game); await game.systems.add(player); player.motion.canFly = true;
  const body = await createHeroBody(ctx, player.motionView, (query.get('giysi') ?? 'cirak') as Outfit); player.body.object.removeFromParent(); player.body = body; scene.add(body.object);
  const weapon = query.get('silah') ?? 'staff', held = weapon === 'yok' ? null : (weapon as Weapon), names = query.get('sahne')!.split(','), columns = Number(query.get('sutun') ?? 8), angles = (query.get('bak') ?? 'arka').split(',').map((a) => ANGLES[a] ?? ANGLES.arka!), near = Number(query.get('yakin') ?? 1), eye = Number(query.get('boy') ?? EYE);

  const play = (s: Scene, shot: (column: number) => void): void => {
    game.input.releaseAll('script'); game.rewind(); player.spawn(0, 0, 0, s.high ? FLOOR + s.high : undefined); player.pace = s.pace ?? 1; player.hold(held); player.motion.lungs.reset(); if (s.ride) player.motion.mount();
    body.mood(s.talk ? 'smile' : 'calm', s.talk ?? false);
    const last = Math.round(s.to / STEP), first = Math.round(s.from / STEP); let next = 0, act = 0;
    for (let tick = 0; tick <= last; tick++) {
      const t = tick * STEP; for (const action of new Set(s.keys.map((k) => k[2]))) game.input.set('script', action, s.keys.some(([a, b, k]) => k === action && t >= a && t < b));
      if (s.acts?.[act] && t >= s.acts[act]![0]) player.anim.play(s.acts[act++]![1]);
      game.advance(STEP); while (next < columns && tick >= Math.round(first + ((last - first) * next) / (columns - 1))) shot(next++);
    }
  };
  let drawn = 0;
  return {
    update() {},
    reset() { drawn = 0; },
    render() {
      if (drawn++ > SETTLED) return; const rows = names.length, w = innerWidth / columns, h = innerHeight / rows; renderer.setScissorTest(true); camera.aspect = w / h; camera.updateProjectionMatrix();
      names.forEach((name, n) => {
        play(SCENES[name] ?? SCENES.kos!, (i) => {
          const angle = angles[i % angles.length]!, p = body.object.position, y = innerHeight - (n + 1) * h; camera.position.set(p.x + Math.sin(angle.yaw) * angle.away * near, p.y + eye + angle.up * near, p.z + Math.cos(angle.yaw) * angle.away * near); camera.lookAt(p.x, p.y + eye, p.z);
          sun.position.set(p.x + 3.4, p.y + 5, p.z + (angle.yaw > 2 ? -1.6 : 1.6)); sun.target.position.copy(p); sun.target.updateMatrixWorld(); ground.position.set(p.x, FLOOR, p.z);
          renderer.setViewport(i * w, y, w, h); renderer.setScissor(i * w, y, w, h); renderer.render(scene, camera);
        });
      });
      renderer.setScissorTest(false);
    },
  };
}
