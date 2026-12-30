/** Kahramanın hareketi, film şeridi gibi: her satır bir senaryo, her sütun onun eşit aralıklı bir anı. Gerçek `Player` sürülür.
 *  `&serit=kalkis,fren,donus` senaryolar, `&bak=arka|yan|uc|on` açı, `&sutun=8`, `&silah=sword|staff|bow|yok` ya da kademesi 1-4, `&tur=staff` kademe gösterilirken eldeki,
 *  `&yokus=0.4` ileri doğru eğim, `&giysi=gezgin|gokcizer|pelerinli`, `&sirt=1` öteki silahlar sırtta, `&yakin=0.4` yaklaşma, `&boy=1.2` bakılan yükseklik, `&beliren=0.5` silahın çizilmiş payı.
 *  `&raf=sword|staff|bow` kademeleri yan yana dizer; `&kademe=3` tekini, `&don=0.5` döndürür, `&cek=1` kirişi çeker. */
import * as THREE from 'three';
import type { GameContext, Lab, Terrain, Weapon } from '../contracts';
import type { Action } from '../core/actions';
import { Game } from '../core/game';
import { STEP } from '../core/loop';
import { createSave } from '../core/save';
import { Player } from '../player';
import type { ActName } from '../player/anim';
import type { Outfit } from '../player/outfits';
import { Arsenal, TIERS, type Tier } from '../player/hero/arsenal';
import { createHeroBody, type HeroFigure } from '../player/hero/body';

type Key = readonly [from: number, to: number, action: Action];
interface Scene { keys: readonly Key[]; acts?: readonly (readonly [at: number, act: ActName])[]; swap?: readonly [at: number, to: Weapon]; from: number; to: number; high?: number; ride?: boolean; /** Binişteki soluk, 0..1. */ breath?: number; /** Işıkla giyinme anı, sn. */ dress?: number; pace?: number; turn?: number; /** Bu yöne bakarak yürür. */ face?: number; /** Suyun zeminden yüksekliği, m. */ water?: number; /** Canın bittiği ve geri geldiği an, sn. */ fall?: number; rise?: number }
const RUN: Key = [0, 60, 'forward'];
const SCENES: Record<string, Scene> = {
  dur: { keys: [], from: 0.5, to: 4 }, uzun: { keys: [], from: 8, to: 14 },
  kos: { keys: [RUN], from: 2, to: 2.6 }, yuru: { keys: [RUN], pace: 0.2, from: 2, to: 2.88 },
  kalkis: { keys: [[0.5, 60, 'forward']], from: 0.5, to: 1.1 },
  fren: { keys: [[0, 1.5, 'forward']], from: 1.45, to: 2.3 },
  geri: { keys: [[0, 1.5, 'forward'], [1.5, 9, 'back']], from: 1.45, to: 2.2 },
  donus: { keys: [[0, 1.5, 'forward'], [1.5, 9, 'left']], from: 1.45, to: 2.2 },
  hafif: { keys: [RUN], pace: 0.5, from: 2, to: 2.7 }, hizlan: { keys: [[0.5, 60, 'forward']], from: 0.5, to: 2.1 },
  yanyuru: { keys: [[0, 60, 'right']], pace: 0.24, face: 0, from: 2, to: 3 }, solyuru: { keys: [[0, 60, 'left']], pace: 0.24, face: 0, from: 2, to: 3 }, geriyuru: { keys: [[0, 60, 'back']], pace: 0.24, face: 0, from: 2, to: 3 },
  yankos: { keys: [[0, 60, 'right']], pace: 0.85, face: 0, from: 2, to: 2.7 }, gerikos: { keys: [[0, 60, 'back']], pace: 0.85, face: 0, from: 2, to: 2.7 },
  sertin: { keys: [RUN], high: 14, from: 0.8, to: 1.9 }, diklemesine: { keys: [], high: 14, from: 0.8, to: 1.9 },
  yuz: { keys: [RUN], water: 1.3, from: 3, to: 4.4 }, suda: { keys: [], water: 1.3, from: 3, to: 5 },
  dusus: { keys: [], fall: 1, from: 1, to: 2.8 }, kalk: { keys: [], fall: 1, rise: 4, from: 4, to: 5.8 }, darbe: { keys: [], acts: [[1, 'hit']], from: 1, to: 1.6 },
  yavas: { keys: [RUN], from: 1.4, to: 2.4, pace: 1 },
  zipla: { keys: [RUN, [1.5, 1.7, 'jump']], from: 1.5, to: 2.5 }, yerinde: { keys: [[1, 1.2, 'jump']], from: 1, to: 2 },
  dus: { keys: [], high: 9, from: 0.6, to: 1.6 }, atil: { keys: [RUN, [1.5, 1.6, 'dash']], from: 1.5, to: 2.1 },
  zincir: { keys: [], acts: [[1, 'sword_1'], [1.4, 'sword_2'], [1.8, 'sword_3']], from: 1, to: 2.9 },
  kosarak: { keys: [RUN], acts: [[1.5, 'sword_1'], [1.9, 'sword_2'], [2.3, 'sword_3']], from: 1.5, to: 3.2 },
  kin: { keys: [], acts: [[0.2, 'sword_1']], from: 4.55, to: 5.8 }, kincek: { keys: [], acts: [[0.2, 'sword_1'], [8, 'sword_1'], [8.4, 'sword_2']], from: 8, to: 8.8 },
  kinkos: { keys: [RUN], acts: [[0.2, 'sword_1']], from: 2.5, to: 3.9 }, kosucek: { keys: [RUN], acts: [[0.2, 'sword_1'], [7, 'sword_1']], from: 7, to: 7.7 },
  buyu: { keys: [], acts: [[0.5, 'cast_light'], [1.1, 'cast_heavy']], from: 0.5, to: 2.2 }, yay: { keys: [], acts: [[0.5, 'bow_draw'], [1.4, 'bow_release']], from: 0.5, to: 1.8 },
  uc: { keys: [RUN], high: 12, ride: true, from: 2, to: 3.4 }, hizli: { keys: [RUN, [0.5, 60, 'dash']], high: 30, ride: true, from: 2.5, to: 3.5 }, kavis: { keys: [RUN, [1.5, 60, 'left']], high: 20, ride: true, from: 1.5, to: 3.3 },
  suzul: { keys: [[0, 1.5, 'forward']], high: 40, ride: true, from: 1.4, to: 5.5 }, kon: { keys: [[0, 1.2, 'forward']], high: 4, ride: true, from: 4, to: 5.6 },
  tuken: { keys: [RUN], high: 40, ride: true, breath: 0.04, from: 1.7, to: 3.4 }, toparlan: { keys: [RUN], high: 90, ride: true, breath: 0.001, from: 8, to: 9.4 },
  cekis: { keys: [RUN, [0.8, 2.2, 'descend'], [2.2, 3.4, 'jump']], high: 60, ride: true, from: 1, to: 3.6 },
  giyin: { keys: [], dress: 1, from: 0.98, to: 2.1 },
  bin: { keys: [[0.5, 1.6, 'jump']], from: 0.5, to: 2 },
  cozul: { keys: [], acts: [[0.2, 'cast_light']], from: 7.6, to: 8.6 }, halka: { keys: [], from: 10, to: 16 }, halkakos: { keys: [[9, 60, 'forward']], from: 10, to: 11 }, halkadon: { keys: [[9, 60, 'forward'], [10, 60, 'left']], from: 10, to: 11.6 },
  cagir: { keys: [], acts: [[10, 'cast_light']], from: 9.98, to: 10.24 }, birak: { keys: [], swap: [10, 'sword'], from: 10, to: 11 }, havalan: { keys: [[10, 11.2, 'jump']], from: 10, to: 11.2 },
  asaya: { keys: [], swap: [1, 'staff'], from: 0.95, to: 1.6 }, yaya: { keys: [RUN], swap: [1, 'bow'], from: 0.95, to: 1.6 }, kilica: { keys: [], swap: [1, 'sword'], from: 0.95, to: 1.7 },
};
const ANGLES: Record<string, { yaw: number; up: number; away: number }> = { arka: { yaw: 0.16, up: 0.62, away: 5.4 }, yan: { yaw: -Math.PI / 2, up: 0.3, away: 5.4 }, uc: { yaw: -0.62, up: 0.75, away: 5.2 }, on: { yaw: 2.85, up: 0.4, away: 5.2 }, sag: { yaw: 0.8, up: 0.75, away: 5.2 } };
const EYE = 0.86, FOV = 23, GRID = 300;

const lab: Lab = {
  duration: 4,
  async start({ ctx, query }) {
    const { renderer, scene } = ctx, grade = Number(query.get('yokus') ?? 0), camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200); let water = -Infinity;
    if (query.has('raf')) return rack(ctx, query.get('raf') as Weapon, query);
    const terrain: Terrain = {
      heightAt: (_x, z) => 10 - z * grade, normalAt: (_x, _z, out) => out.set(0, 1, grade).normalize(), waterAt: () => water, regionAt: () => null, raycast: () => null,
    };
    const game = new Game({ renderer, scene, camera: ctx.camera as THREE.PerspectiveCamera, quality: ctx.quality, seed: 1, save: createSave(null) });
    game.provide('terrain', terrain);
    const player = new Player(game);
    await game.systems.add(player);
    const clothes = (query.get('giysi') ?? 'cirak') as Outfit; player.wear(await createHeroBody(ctx, player.motionView, clothes)); player.motion.canFly = true;
    const asked = query.get('silah') ?? 'sword', tier = Number(asked), weapon = (tier ? query.get('tur') ?? 'sword' : asked) as Weapon | 'yok', body = player.body as HeroFigure;
    if (tier) await Promise.all((['sword', 'staff', 'bow'] as const).map((w) => body.rank(w, tier as Tier)));
    if (query.has('beliren') && weapon !== 'yok') body.reveal(weapon, Number(query.get('beliren')));
    if (query.has('sirt')) player.carry(['sword', 'staff', 'bow']);
    const held = weapon === 'yok' ? null : weapon;
    const sun = studio(renderer, scene, grade);

    const names = (query.get('serit') ?? 'kos').split(','), columns = Number(query.get('sutun') ?? 8), angle = ANGLES[query.get('bak') ?? 'arka']!, spin = query.has('takip'), near = Number(query.get('yakin') ?? 1), eye = Number(query.get('boy') ?? EYE);
    if (names.includes('giyin')) { await player.dress(NEW_CLOTHES, true); await player.dress(clothes, true); }
    const play = (s: Scene, shot: (i: number) => void): void => {
      if (s.dress) void player.dress(clothes, true);
      let bare = s.dress !== undefined; game.input.releaseAll('script'); game.rewind();
      player.spawn(0, 0, 0, s.high ? 10 + s.high : undefined); player.pace = s.pace ?? 1; player.face = s.face ?? null; player.hp = player.maxHp; water = s.water ? 10 + s.water : -Infinity; player.hold(held);
      player.motion.lungs.reset(); if (s.ride) player.motion.mount();
      if (s.breath !== undefined) player.motion.lungs.value = s.breath;
      const last = Math.round(s.to / STEP), first = Math.round(s.from / STEP); let next = 0, act = 0;
      for (let tick = 0; tick <= last; tick++) {
        const t = tick * STEP;
        for (const action of new Set(s.keys.map((k) => k[2]))) game.input.set('script', action, s.keys.some(([a, b, k]) => k === action && t >= a && t < b));
        if (s.acts?.[act] && t >= s.acts[act]![0]) player.anim.play(s.acts[act++]![1]);
        if (s.fall && t >= s.fall) player.hp = s.rise && t >= s.rise ? player.maxHp : 0;
        if (bare && t >= s.dress!) { bare = false; void player.dress(NEW_CLOTHES); }
        if (s.swap && t >= s.swap[0]) player.hold(s.swap[1]);
        game.advance(STEP);
        while (next < columns && tick >= Math.round(first + ((last - first) * next) / (columns - 1))) shot(next++);
      }
    };
    return {
      update() {}, reset() {},
      render() {
        const w = innerWidth / columns, h = innerHeight / names.length;
        renderer.setScissorTest(true); camera.aspect = w / h; camera.updateProjectionMatrix();
        names.forEach((name, row) => play(SCENES[name] ?? SCENES.kos!, (i) => {
          const p = player.body.object.position, a = angle.yaw + (spin ? player.motion.yaw : 0);
          camera.position.set(p.x + Math.sin(a) * angle.away * near, p.y + eye + angle.up * near, p.z + Math.cos(a) * angle.away * near); camera.lookAt(p.x, p.y + eye, p.z);
          sun.position.set(p.x + 3.4, p.y + 5, p.z + 1.6); sun.target.position.copy(p);
          renderer.setViewport(i * w, innerHeight - (row + 1) * h, w, h); renderer.setScissor(i * w, innerHeight - (row + 1) * h, w, h); renderer.render(scene, camera);
        }));
        renderer.setScissorTest(false);
      },
    };
  },
};
export default lab;

/** Bir silahın dört kademesi yan yana; hedef resimlerle karşılaştırmak için. */
async function rack(ctx: GameContext, w: Weapon, query: URLSearchParams): Promise<{ update(dt: number): void; render(): void }> {
  const { scene, renderer } = ctx, camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.1, 50), arsenal = new Arsenal(ctx, 'models/kahraman2/');
  const near = Number(query.get('yakin') ?? 1), eye = Number(query.get('boy') ?? 0), only = Number(query.get('kademe') ?? 0), turn = Number(query.get('don') ?? 0), sun = studio(renderer, scene, 0);
  const relics = await Promise.all(TIERS.filter((t) => !only || t === only).map((t) => arsenal.get(w, t)));
  relics.forEach((r, i) => { r.root.position.set((i - (relics.length - 1) / 2) * RACK.gap, 11.2, 0); r.root.rotation.y = (w === 'staff' ? 0 : -Math.PI / 2) + turn; scene.add(r.root); if (r.arrow) r.arrow.visible = false; });
  sun.position.set(2.5, 14.5, 4); sun.target.position.set(0, 11.2, 0); let time = 0;
  return {
    update(dt) { time += dt; for (const r of relics) r.update(dt, time, Number(query.get('cek') ?? 0)); },
    render() { camera.position.set(0, 11.2 + eye, RACK.away * near); camera.lookAt(0, 11.2 + eye, 0); renderer.render(scene, camera); },
  };
}
/** `giyin` şeridinde ışıkla giyilen kıyafet. */
const NEW_CLOTHES: Outfit = 'pelerinli';
const RACK = { gap: 0.62, away: 5.4 };

/** Gün ışığı ve ayağın kaydığını ele veren kareli zemin. */
function studio(renderer: THREE.WebGLRenderer, scene: THREE.Scene, grade: number): THREE.DirectionalLight {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
  scene.background = new THREE.Color('#a9b9cc');
  const sun = new THREE.DirectionalLight('#ffe6bd', 2.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.012; sun.shadow.bias = -0.0004; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -1.8, right: 1.8, top: 2.2, bottom: -1.8, near: 0.5, far: 14 });
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#949a5c'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#868d52'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(GRID, GRID); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(GRID, GRID).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map })); floor.receiveShadow = true;
  floor.position.y = 10; floor.rotation.x = Math.atan(grade); floor.scale.z = 1 / Math.cos(Math.atan(grade));
  scene.add(floor, sun, sun.target, new THREE.HemisphereLight('#b9c6ee', '#b9a585', 2.2));
  return sun;
}
