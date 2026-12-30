/** Kahraman sergisi. ?view=on|arka|yan|yuz|uc|sac|ust|alt|sirt|el|tur, virgülle birden çok açı yan yana (view=on,yan,arka) &clip=<ad> &silah=staff|sword|bow &ifade=calm|smile|determined|surprised|joy|effort|pain &konus=1 &hiz=m/s &ruzgar=0..3 &giysi=cirak|gezgin|gokcizer|pelerinli
 *  &sahne=kos,kavis : gerçek oyuncu tuşlarla (kahramanSahne.ts)
 *  &serit=jump,land@sword : her satır bir klip (@silah), her sütun klibin eşit aralıklı bir anı; tek karede inceleme için. */
import * as THREE from 'three';
import type { Lab, Weapon } from '../contracts';
import { createHero, STRIDE_SPEED, type ClipName, type Expression, type Outfit } from '../player/hero';
import { scenes } from './kahramanSahne';

type V3 = [number, number, number];
const VIEWS: Record<string, { pos: V3; look: V3; fov: number }> = {
  on: { pos: [0.55, 1.35, -5.2], look: [0, 0.82, 0], fov: 21 }, arka: { pos: [-0.9, 1.55, 5.1], look: [0, 0.82, 0], fov: 21 },
  yan: { pos: [-5.2, 1.2, -0.2], look: [0, 0.82, 0], fov: 21 }, uc: { pos: [-2.6, 1.75, 4.3], look: [0, 0.86, 0], fov: 21 },
  yuz: { pos: [0.28, 1.50, -1.35], look: [0, 1.47, 0], fov: 17 }, sac: { pos: [-0.45, 1.62, 1.3], look: [0, 1.46, 0], fov: 19 },
  ust: { pos: [0.7, 1.25, -2.6], look: [0, 1.1, 0], fov: 21 }, alt: { pos: [0.9, 0.7, -2.6], look: [0, 0.42, 0], fov: 21 }, sirt: { pos: [-0.9, 1.35, 2.5], look: [0, 1.05, 0], fov: 23 }, el: { pos: [1.0, 1.05, -1.7], look: [0.25, 0.98, -0.12], fov: 12 },
  ref: { pos: [0, 0.78, -40], look: [0, 0.78, 0], fov: 2.476 }, refyan: { pos: [-40, 0.78, 0], look: [0, 0.78, 0], fov: 2.476 }, refarka: { pos: [0, 0.78, 40], look: [0, 0.78, 0], fov: 2.476 },
};
const SHOW: { clip: ClipName; at: number; weapon: Weapon | null; face: Expression }[] = [
  { clip: 'idle', at: 0, weapon: 'staff', face: 'calm' }, { clip: 'walk', at: 2.2, weapon: 'staff', face: 'smile' }, { clip: 'run', at: 4.2, weapon: null, face: 'determined' },
  { clip: 'cast_heavy', at: 6.2, weapon: 'staff', face: 'determined' }, { clip: 'sword_1', at: 8.4, weapon: 'sword', face: 'determined' }, { clip: 'sword_2', at: 8.95, weapon: 'sword', face: 'determined' },
  { clip: 'sword_3', at: 9.5, weapon: 'sword', face: 'determined' }, { clip: 'idle', at: 10.7, weapon: 'staff', face: 'smile' },
];
const DURATION = 12;
/** `olc=1`: ısınmadan sonra bu kadar karenin ortalama hesap süresi durum satırına yazılır; `gizle=1` kahramansız kare, farkı görmek için. */
const MEASURE = 240;
const isCycle = (c: string): boolean => ['idle', 'walk', 'run', 'fall', 'ride', 'talk'].includes(c);
const RIDE_SPEED = 9, paceOf = (c: string): number => (c in STRIDE_SPEED ? STRIDE_SPEED[c as keyof typeof STRIDE_SPEED] : c === 'ride' ? RIDE_SPEED : 0);

const lab: Lab = {
  duration: DURATION,
  async start({ ctx, setView, query }) {
    const empty = query.has('gizle'), { scene, renderer } = ctx, view = query.get('view') ?? 'on', tour = view === 'tur', flat = view.startsWith('ref'), panels = view.split(',');
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;
    scene.background = backdrop(flat);
    const sun = new THREE.DirectionalLight('#ffe6bd', 2.6); sun.position.set(3.4, 4.2, flat ? -1.2 : -0.5); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3; sun.shadow.normalBias = 0.012; sun.shadow.bias = -0.0004;
    Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 2.2, bottom: -1.4, near: 0.5, far: 14 });
    scene.add(sun, new THREE.HemisphereLight('#b9c6ee', '#b9a585', 2.2));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(3.2, 96).rotateX(-Math.PI / 2), groundMaterial(ctx.rng.fork('zemin'))); ground.receiveShadow = true; ground.visible = !flat; scene.add(ground);
    if (query.has('sahne')) return scenes(ctx, query);

    const hero = await createHero(ctx, (query.get('giysi') ?? 'cirak') as Outfit); scene.add(hero.object);
    const clip = (query.get('clip') ?? 'idle') as ClipName, weapon = (query.get('silah') ?? 'staff') as Weapon | 'yok', velocity = new THREE.Vector3();
    const wind = { ...ctx.atmosphere.wind, strength: Number(query.get('ruzgar') ?? ctx.atmosphere.wind.strength) };
    const speed = Number(query.get('hiz') ?? paceOf(clip));
    const v = VIEWS[panels[0]!] ?? VIEWS.on!, cameras = panels.map((n) => panelCamera(VIEWS[n] ?? VIEWS.on!, innerWidth / panels.length / innerHeight));
    setView(v.pos, v.look, v.fov);
    let step = -1, clock = 0, spent = 0, updates = 0, rounds = 0;
    const reset = (): void => {
      step = -1; clock = 0; hero.object.rotation.y = 0; hero.setWeapon(weapon === 'yok' ? null : weapon); hero.face.reset(); hero.face.expression = (query.get('ifade') ?? 'calm') as Expression; hero.face.talking = query.has('konus');
      if (!tour && !flat) hero.play(clip, { fade: 0 }); hero.settle();
    };
    reset();
    const strips = (query.get('serit') ?? '').split(',').filter(Boolean).map((e) => { const [c, w = weapon] = e.split('@'); return { clip: c as ClipName, weapon: w as Weapon | 'yok' }; });
    const COLUMNS = Number(query.get('sutun') ?? 7), strip = (): void => {
      const w = innerWidth / COLUMNS, h = innerHeight / strips.length, c = panelCamera(v, w / h);
      renderer.setScissorTest(true);
      strips.forEach((s, row) => {
        const cycle = isCycle(s.clip), length = hero.duration(s.clip), start = cycle ? 1.2 : 0;
        velocity.set(0, 0, -paceOf(s.clip));
        hero.setWeapon(s.weapon === 'yok' ? null : s.weapon); hero.play(s.clip, { fade: 0 }); hero.settle(); let t = 0;
        for (let i = 0; i < COLUMNS; i++) {
          const at = start + (length * i) / (cycle ? COLUMNS : COLUMNS - 1);
          do { const dt = Math.min(1 / 60, at - t); hero.update(Math.max(dt, 0), { velocity, wind }); t += dt; } while (t < at - 1e-6);
          renderer.setViewport(i * w, innerHeight - (row + 1) * h, w, h); renderer.setScissor(i * w, innerHeight - (row + 1) * h, w, h); renderer.render(scene, c);
        }
      });
      renderer.setScissorTest(false);
    };
    const render = (): void => {
      const w = innerWidth / panels.length; renderer.setScissorTest(true);
      cameras.forEach((c, i) => { renderer.setViewport(i * w, 0, w, innerHeight); renderer.setScissor(i * w, 0, w, innerHeight); renderer.render(scene, c); });
      renderer.setScissorTest(false);
    };
    return {
      ...(strips.length ? { render: strip } : panels.length > 1 ? { render } : {}),
      reset,
      update(dt) {
        clock += dt; hero.object.visible = !empty; if (empty) return;
        if (tour) {
          while (step + 1 < SHOW.length && clock >= SHOW[step + 1]!.at) { const s = SHOW[++step]!; hero.setWeapon(s.weapon); hero.play(s.clip); hero.face.expression = s.face; }
          const a = (clock / DURATION) * Math.PI * 2; setView([Math.sin(a) * 5.2, 1.5, -Math.cos(a) * 5.2], [0, 0.84, 0], 22);
          const c = SHOW[Math.max(step, 0)]!.clip; velocity.set(0, 0, c === 'run' ? -STRIDE_SPEED.run : c === 'walk' ? -STRIDE_SPEED.walk : 0);
        } else {
          velocity.set(0, 0, -speed);
          if (hero.duration(clip) > 0 && !isCycle(clip) && clock > hero.duration(clip) + 0.5) { clock = 0; hero.play(clip); }
        }
        const from = performance.now(); hero.update(dt, { velocity, wind }); spent += performance.now() - from;
        if (++updates === MEASURE) { if (query.has('olc') && ++rounds === 2) ctx.audio.play(`hesap ${(spent / MEASURE).toFixed(3)} ms`); spent = updates = 0; }
      },
    };
  },
};
export default lab;

function panelCamera(v: { pos: V3; look: V3; fov: number }, aspect: number): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(v.fov, aspect, 0.1, 100); c.position.set(...v.pos); c.lookAt(...v.look); return c;
}

function backdrop(flat: boolean): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 16; c.height = 512; const g = c.getContext('2d')!, l = g.createLinearGradient(0, 0, 0, 512);
  for (const [t, col] of flat ? [[0, '#d2d3d5']] as const : [[0, '#7f9cc4'], [0.45, '#c9cdc6'], [0.62, '#f0d9ae'], [0.72, '#a9ab74'], [1, '#6f7f45']] as const) l.addColorStop(t, col);
  g.fillStyle = l; g.fillRect(0, 0, 16, 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function groundMaterial(rng: { range(a: number, b: number): number }): THREE.Material {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!; g.fillStyle = '#8d9450'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 5200; i++) {
    const x = rng.range(0, 1024), y = rng.range(0, 1024), l = rng.range(14, 60), a = rng.range(-0.5, 0.5);
    g.strokeStyle = `hsla(${rng.range(44, 88)},${rng.range(28, 46)}%,${rng.range(32, 60)}%,.35)`; g.lineWidth = rng.range(2, 7); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5, y + a * 20, x + l, y + a * 40); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshLambertMaterial({ map: t, transparent: true });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = 1.0 - smoothstep(0.30, 0.5, length(vMapUv - 0.5));'); };
  return m;
}
