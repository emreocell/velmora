/** Yeni kalite ölçüsü: hedef resimden kurulan köy evi, oyunun ışığında.
 *  model=ev|atolye|degirmen|kucuk|han|besli|koy-ev|koy-dukkan|dis-ev|dis-can, don=1 (kanat ve tabela hareketi), seri=1 (ilk kare hedef).
 *  kare=ad:hedef;ad:açı;ad:açı,eğim,uzaklık,x,y,z tek yüklemede birçok yapının kareleri, saniyede dört; altı sayılı kare oyuncu gözüdür.
 *  bolge=<ad>: yapılar yerleşimde, sıkıştırılmış modeller de inmiş olarak; öbür sorgular `yerlesim` labınındır.
 *  Sorgular: angle (virgülle birden çok), pitch (derece), uzaklik (m), bak=x,y,z, saat, tabla=1 (ışık kamerayla döner), uzak=1 (uzak model), hedef=1 (hedef resmin kamerası). */
import * as T from 'three';
import type { Lab } from '../contracts';
import { Assets } from '../core/assets';
import { Painter, paintMaterial, paintModel } from '../render';

/** Çözülen kamera; `python assets-src/ev/kamera.py` yazar. Resim ölçüsü piksel, konum evin kendi ekseninde. */
const HOUSE_CAMERA = { width: 1536, height: 864, focal: 2134.2, horizon: 449.7, eye: [11.81, 3.375, 19.25], yaw: 32.05 } as const;
/** Bölge evlerinin resimleri 2560 piksel; kamerayı `shots/<ad>/model.json` verir. */
const COAST_CAMERA = { width: 2560, height: 1446, focal: 4300, horizon: 619, eye: [12.10694, 3.01777, 16.34365], yaw: 36.6 } as const;
const cameras = {
  ev: HOUSE_CAMERA,
  han: { ...HOUSE_CAMERA, focal: 2644.71, horizon: 520, eye: [13.8576, 3.48358, 31.41543], yaw: 23.90046 },
  degirmen: { ...HOUSE_CAMERA, focal: 2275.23, horizon: 485, eye: [16.9786, 4.759845, 31.5967], yaw: 28.629 },
  atolye: { ...HOUSE_CAMERA, focal: 2475, horizon: 505, eye: [11.8728, 3.09068, 26.749], yaw: 23.224 },
  kucuk: { ...HOUSE_CAMERA, focal: 2238.7, horizon: 530, eye: [12.5505, 2.5136, 21.1002], yaw: 28.825 },
  'koy-ev': COAST_CAMERA,
  'koy-dukkan': { width: 2560, height: 1446, focal: 3028, horizon: 1042, eye: [11.19356, 1.92021, 19.08503], yaw: 29.9 },
  'dis-can': { width: 2560, height: 1446, focal: 2050, horizon: 1060, eye: [13.50608, 3.18088, 20.01805], yaw: 33.7 },
  'dis-ev': { width: 2560, height: 1446, focal: 2075, horizon: 1003, eye: [-16.78360, 3.15456, 16.20892], yaw: -47.6 },
} as const;
/** Işık resimdeki gibi sol üstten gelsin diye evin güneşe göre duruşu. */
const HOUR = 16.3, HOUSE_YAW = -154;
/** `tabla=1`: ev döner tablada; her yüz, 25 derecelik bakışta aldığı ışığı alır. */
const TABLE_LIGHT = 25;
const HOUSE = { brush: 0.35, rim: 0.3 } as const;
/** `kare` listesi hızlı geçer; aralık, gölgelerin zaman atlamasında yenilendiği 0,2 saniyenin üstünde kalır. */
const FRAME_RATE = 4;
const LAB_FOV = 32, PLAYER_FOV = 50;
const BACKDROP = '#e6e6ea', GROUND = '#8c9a4c';
const rad = T.MathUtils.degToRad;

const village = [
  ['kucuk', -21, 3, 3], ['han', -11, -6, -11], ['degirmen', 0, -9, -27],
  ['ev', 10, -6, -35], ['atolye', 20, 3, -41],
] as const;
const folder = (name: string): string => /^(koy|dis)-/.test(name) ? 'koy3' : 'koy2';
type Model = keyof typeof cameras;
const framing: Record<Model | 'besli', [number, number]> = {
  ev: [3.3, 20], kucuk: [3.9, 26], atolye: [3.9, 26], han: [4.8, 26], degirmen: [6, 29], 'koy-ev': [2.9, 21], 'dis-ev': [5.4, 34], 'dis-can': [7.2, 42], 'koy-dukkan': [4.2, 33], besli: [4.5, 60],
};

interface Frame { model: Model; reference: boolean; angle: number; close?: [number, number, number, number, number] }
const frames = (text: string): Frame[] => text.split(';').filter(Boolean).map((item) => {
  const [model, view = ''] = item.split(':') as [Model, string];
  const [angle = 0, ...close] = view.split(',').map(Number);
  return { model, reference: view === 'hedef', angle: view === 'hedef' ? 0 : angle, ...(close.length === 5 ? { close: close as Frame['close'] } : {}) };
});

/** Son inişten bu kadar sonra yeni istek yoksa yerleşim tamdır, ms. */
const QUIET = 1500;
/** `yerlesim` labını oyunun yükleyicisiyle açar ve bütün modeller inene dek bekler. */
async function settled(setup: Parameters<Lab['start']>[0]): Promise<Awaited<ReturnType<Lab['start']>>> {
  const assets = new Assets(setup.ctx.renderer), query = new URLSearchParams(setup.query); let open = 0, last = performance.now();
  query.set('yer', query.get('bolge')!);
  Object.assign(setup.ctx, { loadModel: async (url: string) => { open++; try { return await assets.loadModel(url); } finally { open--; last = performance.now(); } } });
  const running = await (await import('./yerlesim')).default.start({ ...setup, query });
  while (open || performance.now() - last < QUIET) await new Promise((next) => { setTimeout(next, 100); });
  return running;
}

const lab: Lab = {
  duration: 20,
  async start(setup) {
    const { ctx, query } = setup;
    if (query.has('bolge')) return settled(setup);
    const number = (name: string, fallback: number): number => Number(query.get(name) ?? fallback);
    const series = query.has('seri'), target = query.get('hedef') === '1', camera = ctx.camera as T.PerspectiveCamera;
    ctx.atmosphere.hour = number('saat', HOUR);
    const aspect = camera.aspect;
    const painter = new Painter(ctx), assets = new Assets(ctx.renderer);
    const id = query.get('model') ?? 'ev';
    const group = id === 'besli';
    const key = Object.hasOwn(cameras, id) ? id as Model : 'ev';
    const list = frames(query.get('kare') ?? '');
    await painter.init();
    const stand = new T.Group();
    stand.rotation.y = rad(HOUSE_YAW);
    ctx.scene.add(stand);
    const far = query.get('uzak') === '1';
    async function add(name: Model, x: number, z: number, angle: number): Promise<T.Object3D> {
      const [model, fine] = await Promise.all(['', '-yakin'].map((part) => assets.loadModel(`models/${folder(name)}/${name}${part}.glb`))) as [T.Object3D, T.Object3D];
      let skin: T.Material | null = null;
      model.traverse((o) => { if (o instanceof T.Mesh) skin = o.material as T.Material; });
      fine.traverse((o) => { if (o instanceof T.Mesh) o.material = skin; });
      model.add(...fine.children);
      paintModel(model, HOUSE);
      model.getObjectByName('yakin')!.visible = !far;
      model.getObjectByName('uzak')!.visible = far;
      model.position.set(x, 0, z);
      model.rotation.y = rad(angle);
      model.name = name;
      stand.add(model);
      return model;
    }
    if (group) await Promise.all(village.map(([name,x,z,yaw]) => add(name,x,z,yaw)));
    else await Promise.all((list.length ? [...new Set(list.map((f) => f.model))] : [key]).map((name) => add(name, 0, 0, 0)));
    const moving = query.has('don');
    const suffix = far ? '_uzak' : '';
    const wheel = stand.getObjectByName('kanat' + suffix), sign = stand.getObjectByName('tabela' + suffix);
    const wall = new T.Mesh(new T.SphereGeometry(70, 24, 12), new T.MeshBasicMaterial({ color: BACKDROP, side: T.BackSide, fog: false }));
    const ground = new T.Mesh(new T.CircleGeometry(400, 64).rotateX(-Math.PI / 2), paintMaterial({ color: GROUND, brush: 1.2 }));
    ground.receiveShadow = true;
    ctx.scene.add(ground, wall);

    const [height, distance] = framing[group ? 'besli' : key];
    const [lookX, lookY, lookZ] = (query.get('bak') ?? `0,${height},0`).split(',').map(Number) as [number, number, number];
    const table = query.get('tabla') === '1';
    const show = (frame: Frame): void => {
      for (const child of stand.children) child.visible = child.name === frame.model;
      const [y, r] = framing[frame.model];
      place(frame.angle, frame.reference, frame.close ?? [number('pitch', 14), r, 0, y, 0], frame.close ? PLAYER_FOV : LAB_FOV, frame.model);
    };
    const place = (angle: number, reference: boolean, [pitch, r, x, y, z] = [number('pitch', 14), number('uzaklik', distance), lookX, lookY, lookZ], fov = LAB_FOV, model = key): void => {
      const TARGET = cameras[model];
      ground.visible = !reference;
      wall.visible = reference;
      // Resimlerin hepsinde ışık sol üstten gelir; kapısı yana bakan yapı güneşe göre o kadar döner.
      const turned = TARGET.yaw < 0 ? HOUSE_CAMERA.yaw - TARGET.yaw : 0;
      stand.rotation.y = rad(HOUSE_YAW + (reference ? turned : table ? TABLE_LIGHT - angle : 0));
      if (reference) {
        camera.position.fromArray(TARGET.eye);
        camera.rotation.set(0, rad(TARGET.yaw), 0);
        // Ufuk resmin ortasında değil: daha uzun bir karenin içinden pencere alınır.
        const full = 2 * Math.max(TARGET.horizon, TARGET.height - TARGET.horizon);
        camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(full / 2 / TARGET.focal));
        camera.aspect = TARGET.width / full;
        camera.setViewOffset(TARGET.width, full, 0, full / 2 - TARGET.horizon, TARGET.width, TARGET.height);
      } else {
        const a = rad(angle), p = rad(pitch!);
        camera.aspect = aspect;
        camera.clearViewOffset();
        camera.fov = fov;
        camera.position.set(x! + Math.sin(a) * Math.cos(p) * r!, y! + Math.sin(p) * r!, z! + Math.cos(a) * Math.cos(p) * r!);
        camera.lookAt(x!, y!, z!);
      }
      camera.updateProjectionMatrix();
      camera.position.applyAxisAngle(T.Object3D.DEFAULT_UP, stand.rotation.y);
      camera.quaternion.premultiply(stand.quaternion);
    };
    // Birden çok açı virgülle: her saniye sıradakine geçer, tek çekimde hepsi alınır.
    const angles = (query.get('angle') ?? (group ? '0' : '32')).split(',').map(Number);
    let shown = -1;
    return {
      update(dt, time) {
        const k = Math.floor(time * (list.length ? FRAME_RATE : 1)) % (list.length || angles.length + Number(series));
        if (k !== shown) {
          if (list.length) show(list[k]!);
          else place(angles[k - Number(series)] ?? 32, target || (series && k === 0));
          shown = k;
        }
        if (moving && wheel) wheel.rotation.z = -time * Math.PI / 4;
        if (moving && sign) sign.rotation.x = 0.14 * Math.sin(time * 2);
        painter.update(dt, time);
      },
      reset: () => { shown = -1; painter.reset(); },
      render: () => { painter.render(); },
    } as { update(dt: number, time: number): void; reset(): void };
  },
};
export default lab;
