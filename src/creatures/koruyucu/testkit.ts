import { readFile } from 'node:fs/promises';
import { Mesh, PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { modelLoader } from '../../core/modelLoader';
import { expect } from 'vitest';
import type { Combatant, Damage, GameContext } from '../../contracts';
import { Game } from '../../core/game';
import { createSave } from '../../core/save';
import { pictureless, stubCanvas } from '../../core/screenless';

export const DT = 1 / 60;
const NOWHERE = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const KNOWN: Record<string, unknown> = { extensions: { has: () => false }, capabilities: { isWebGL2: true, maxTextureSize: 4096, getMaxAnisotropy: () => 1 }, getRenderTarget: () => null };
// Parçacık atlasının ömrü çiziciye bağlı. Her sınamanın kendi çizicisi olsun.
const dumb = () => new Proxy({ ...KNOWN }, { get: (t, k) => (k in t ? t[k as string] : () => undefined) }) as unknown as WebGLRenderer;

export { pictureless };
/** Düz zeminli dünya: sesleri ve yenilgileri yazar, modelleri diskten okur. */
export function flatland() {
  stubCanvas();
  (globalThis as { Path2D?: unknown }).Path2D ??= class {};
  const scene = new Scene(), game = new Game({ renderer: dumb(), scene, camera: new PerspectiveCamera(50, 16 / 9, 0.1, 4000), seed: 3, save: createSave(NOWHERE) });
  game.provide('terrain', { ...game.ctx.terrain, heightAt: () => 0, waterAt: () => -Infinity });
  const sounds: string[] = [], falls: string[] = [], flags: string[] = [], mesh = { faces: 0 };
  game.ctx.events.on('combat:death', (e) => { falls.push(e.target.kind!); });
  game.ctx.events.on('story:flag', (e) => { flags.push(e.flag); });
  const ctx = Object.create(game.ctx, {
    audio: { value: { play: (id: string) => { sounds.push(id); }, duck: () => {} } },
    loadModel: { value: async (url: string) => {
      const file = await readFile(`public/${url.slice(url.indexOf('models/'))}`);
      const { scene: root } = await modelLoader().parseAsync(pictureless(file), '');
      expect(file.length).toBeLessThan(6e6);
      root.traverse((o) => { if (o instanceof Mesh) mesh.faces = Math.max(mesh.faces, o.geometry.index.count / 3); });
      return root;
    } },
  }) as GameContext;
  /** Yerinden kıpırdamayan kukla. */
  const puppet = (at: Vector3, hits: Damage[] = []): Combatant => {
    const player: Combatant = { id: 'kukla', team: 'player', position: at.clone(), radius: 0.4, height: 1.7, hp: 100, maxHp: 100, alive: true, hit: (d) => { hits.push({ ...d }); } };
    ctx.combat.register(player);
    return player;
  };
  return { ctx, scene, sounds, falls, flags, mesh, puppet };
}
export const blow = (amount: number, point: Vector3, element: Damage['element'] = null): Damage => ({ source: 'player', amount, element, stagger: 0, weapon: 'sword', point: point.clone(), dir: new Vector3(0, 0, 1) });
