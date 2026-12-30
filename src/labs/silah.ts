/** On iki silah. sayfa=kilic-12|kilic-34|asa-12|asa-34|yay-12|yay-34 hedef resmin dizilişi (önden ve yandan), virgülle birden çoksa her saniye sıradaki;
 *  silah=<dosya> tek silah: angle (virgülle birden çok, her saniye sıradaki), pitch, uzaklik (m), bak=y (silah boyunca), yatik=1, cek=0..1 (yay); sira=1 on iki silah yan yana. */
import * as T from 'three';
import { modelLoader } from '../core/modelLoader';
import type { Lab } from '../contracts';
import { paintMaterial } from '../player/hero/material';
import { Painter, paintUniforms } from '../render';

const DIR = 'models/kahraman2/';
const FILES = ['kilic', 'kilic2', 'kilic3', 'kilic4', 'asa', 'asa2', 'asa3', 'asa4', 'yay', 'yay2', 'yay3', 'yay4'] as const;
/** Hedef resimdeki yeri: metre başına piksel, tutma noktasının sütunu, ön ve yan görünüşün satırı. assets-src/silah ile aynı. */
interface Place { file: string; scale: number; column: number; front: number; side: number }
const SHEETS: Record<string, readonly Place[]> = {
  'kilic-12': [{ file: 'kilic', scale: 1643.1, column: 221.2, front: 143.5, side: 349 }, { file: 'kilic2', scale: 1643.1, column: 221.2, front: 560, side: 772.5 }],
  'kilic-34': [{ file: 'kilic3', scale: 1659.7, column: 216.2, front: 160, side: 376.5 }, { file: 'kilic4', scale: 1659.7, column: 216.2, front: 564.5, side: 771 }],
  'asa-12': [{ file: 'asa', scale: 932.8, column: 952.8, front: 143, side: 362 }, { file: 'asa2', scale: 944.5, column: 963.5, front: 566, side: 778 }],
  'asa-34': [{ file: 'asa3', scale: 834.7, column: 881.7, front: 181, side: 402 }, { file: 'asa4', scale: 888.5, column: 935.5, front: 585, side: 787 }],
  'yay-12': [{ file: 'yay', scale: 1187.1, column: 767, front: 61, side: 330.5 }, { file: 'yay2', scale: 1290.6, column: 767.5, front: 491, side: 775.5 }],
  'yay-34': [{ file: 'yay3', scale: 950, column: 768, front: 118, side: 412 }, { file: 'yay4', scale: 950, column: 768, front: 600, side: 838 }],
};
const SHEET = { width: 1536, height: 864, unit: 1 / 1600, distance: 14 } as const;
const kindOf = (file: string): 'kilic' | 'asa' | 'yay' => (file.startsWith('asa') ? 'asa' : file.startsWith('yay') ? 'yay' : 'kilic');
/** Silahın x, y, z ekseninin sayfadaki yönü. */
const VIEWS = {
  kilic: { front: [[0, 0, -1], [1, 0, 0], [0, -1, 0]], side: [[0, 1, 0], [1, 0, 0], [0, 0, -1]] },
  asa: { front: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], side: [[0, 0, 1], [1, 0, 0], [0, 1, 0]] },
  yay: { front: [[0, 0, -1], [1, 0, 0], [0, -1, 0]], side: [[0, 1, 0], [1, 0, 0], [0, 0, -1]] },
} as const;
const HOUR = 15.5, BACKDROP = '#dcdce0', rad = T.MathUtils.degToRad;

/** Kahramanın boyasına pay dokusunu ekler: r metal, g pürüz, b gece; boyanın alfası kendi ışığı. */
const METAL = /* glsl */ `
  vec4 share = texture2D(uShare, vMapUv); float metal = share.r, gloss = 1.0 - share.g, ember = clamp((1.0 - texture2D(map, vMapUv).a) * 2.0, 0.0, 1.0);
  vec3 mirror = reflect(-heroV, heroN); float gleam = pow(max(0.0, dot(mirror, uSunDir)), mix(5.0, 42.0, gloss * gloss)) * sun;
  painted += occl * gleam * uSunColor * mix(vec3(0.05), albedo, metal) * gloss * mix(0.25, 1.15, metal);
  painted += metal * occl * (albedo * 0.75 + 0.03) * uAmbientSky * 0.60 * smoothstep(0.0, 0.9, mirror.y);
  painted += share.b * vec3(0.20, 0.14, 0.40) * edge * edge * edge;
  painted += diffuseColor.rgb * ember * (0.75 + 0.35 * sin(uTime * 2.6 - vHeroWorld.y * 16.0));
  vec3 outgoingLight = painted;`;
function weaponMaterial(map: T.Texture, share: T.Texture): T.Material {
  const m = paintMaterial(map, 'cloth'), paint = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    paint.call(m, s, r); s.uniforms.uShare = { value: share }; s.uniforms.uTime = paintUniforms.uTime;
    s.fragmentShader = s.fragmentShader.replace('vec3 outgoingLight = painted;', METAL).replace('albedo, 1.30)', 'albedo, 1.08)').replace('#include <common>', '#include <common>\nuniform sampler2D uShare; uniform float uTime;');
  };
  m.customProgramCacheKey = () => 'silah';
  return m;
}

const lab: Lab = {
  duration: 30,
  async start({ ctx, query }) {
    const { scene } = ctx, camera = ctx.camera as T.PerspectiveCamera, loader = modelLoader(), num = (k: string, d: number): number => Number(query.get(k) ?? d);
    const painter = new Painter(ctx); ctx.atmosphere.hour = num('saat', HOUR); ctx.atmosphere.wind.strength = 0;
    await painter.init();
    const paints = new Map<string, Promise<{ paint: T.Material; glow: T.Material }>>();
    const paintOf = (kind: string): Promise<{ paint: T.Material; glow: T.Material }> => {
      let made = paints.get(kind);
      if (!made) paints.set(kind, made = Promise.all([ctx.loadTexture(`${DIR}${kind}.webp`), ctx.loadTexture(`${DIR}${kind}-pay.webp`, { srgb: false })]).then(([map, share]) => {
        for (const t of [map, share]) { t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; }
        return { paint: weaponMaterial(map, share), glow: new T.MeshBasicMaterial({ map, vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false }) };
      }));
      return made;
    };
    const load = async (file: string): Promise<T.Object3D> => {
      const [{ scene: root }, { paint, glow }] = await Promise.all([loader.loadAsync(`${DIR}${file}.glb`), paintOf(file.startsWith('kin') ? 'kilic' : kindOf(file))]);
      root.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        const kind = (o.material as T.Material).name, body = kind === 'silah';
        o.material = body ? paint : glow; o.castShadow = o.receiveShadow = body; o.visible = body || (kind === 'isik' && query.get('isik') !== '0'); o.frustumCulled = false;
        if (o.name === 'ok') o.visible = num('cek', 0) > 0;
        if (o.morphTargetInfluences) o.morphTargetInfluences[0] = num('cek', 0);
      });
      return root;
    };
    const stand = new T.Group(), pages: T.Group[] = []; scene.add(stand);
    const wall = new T.Mesh(new T.SphereGeometry(60, 24, 12), new T.MeshBasicMaterial({ color: BACKDROP, side: T.BackSide, fog: false }));
    const sheet = query.get('sayfa');
    const turned = (root: T.Object3D, axes: readonly (readonly number[])[]): void => { root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(...(axes.map((v) => new T.Vector3(...v)) as [T.Vector3, T.Vector3, T.Vector3]))); };
    const angles = (query.get('angle') ?? '25').split(',').map(Number); let shown = -1;
    let place = (_: number): void => {};
    if (sheet) {
      scene.add(wall);
      for (const name of sheet.split(',')) {
        const page = new T.Group(); pages.push(page); stand.add(page);
        for (const p of SHEETS[name]!) for (const view of ['front', 'side'] as const) {
          const root = await load(p.file); turned(root, VIEWS[kindOf(p.file)][view]);
          // Sarkan süs sayfada aşağı bakar.
          if (view === 'front') for (const n of ['tuy0', 'tuy1']) root.getObjectByName(n)?.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, 1));
          root.scale.setScalar(p.scale * SHEET.unit); root.position.set((p.column - SHEET.width / 2) * SHEET.unit, (SHEET.height / 2 - p[view]) * SHEET.unit, 0); page.add(root);
        }
      }
      camera.fov = 2 * T.MathUtils.radToDeg(Math.atan((SHEET.height * SHEET.unit) / 2 / SHEET.distance));
    } else {
      if (query.get('zemin') === '0') scene.add(wall); else { const grass = new T.DataTexture(new Uint8Array([140, 154, 76, 255]), 1, 1); grass.colorSpace = T.SRGBColorSpace; grass.needsUpdate = true; const g = new T.Mesh(new T.CircleGeometry(200, 48).rotateX(-Math.PI / 2), paintMaterial(grass, 'cloth')); const n = g.geometry.getAttribute('position').count; g.geometry.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 4).fill(1), 4)); g.position.y = -1.05; scene.add(g); }
      const names = query.get('sira') === '1' ? FILES : (query.get('silah') ?? 'kilic').split(',');
      for (const [i, file] of names.entries()) { const root = await load(file); root.position.x = (i - (names.length - 1) / 2) * num('ara', 0.42); if (query.get('yatik') === '1') root.rotation.z = -Math.PI / 2; stand.add(root); }
      camera.fov = 30;
    }
    camera.updateProjectionMatrix();
    /** Güneş hep kameranın sol üst arkasından gelsin diye sahne değil bakış döner; ışık yönü saatten gelir. */
    const sun = new T.Vector3();
    place = (angle): void => {
      sun.copy(paintUniforms.uSunDir.value).setY(0).normalize(); const lead = Math.atan2(sun.x, sun.z) + rad(28);
      if (sheet) { camera.position.set(Math.sin(lead) * SHEET.distance, 0, Math.cos(lead) * SHEET.distance); stand.rotation.y = lead; camera.lookAt(0, 0, 0); return; }
      const r = num('uzaklik', 2.2), p = rad(num('pitch', 8)), y = num('bak', 0.2);
      stand.rotation.y = lead - rad(angle); camera.position.set(Math.sin(lead) * Math.cos(p) * r, y + Math.sin(p) * r, Math.cos(lead) * Math.cos(p) * r); camera.lookAt(0, y, 0);
    };
    return {
      update(dt, time) {
        painter.update(dt, time);
        pages.forEach((g, i) => { g.visible = i === Math.floor(time) % pages.length; });
        const k = Math.floor(time) % angles.length; if (k !== shown || time < 0.1) { place(angles[k]!); shown = k; }
      },
      reset() { shown = -1; painter.reset(); },
      render() { painter.render(); },
    } as { update(dt: number, time: number): void; reset(): void };
  },
};
export default lab;
