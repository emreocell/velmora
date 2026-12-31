import * as THREE from 'three';
import { modelLoader } from './modelLoader';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { GameContext, Quality } from '../contracts';

const ANISOTROPY: Record<Quality, number> = { low: 8, mid: 8, high: 8, ultra: 16 };
const KTX2_WORKERS = 2;
const PHONE_EDGE = 1024;

/** Hazırlık dilimleri arasındaki boşluk, iç içe zamanlayıcıların beklemesine takılmasın. */
export function breath(): Promise<void> {
  const { scheduler } = globalThis as { scheduler?: { yield?(): Promise<void> } };
  if (scheduler?.yield) return scheduler.yield();
  return new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => { port1.close(); port2.close(); done(); };
    port2.postMessage(null);
  });
}

/** Yalnız bu yükleyicinin sahip olduğu renk atlasları. Ters çevrilmiş resmin yönü korunur. */
export async function phoneBitmap(image: ImageBitmap): Promise<ImageBitmap> {
  const scale = PHONE_EDGE / Math.max(image.width, image.height);
  if (scale >= 1) return image;
  const small = await createImageBitmap(image, {
    resizeWidth: Math.round(image.width * scale), resizeHeight: Math.round(image.height * scale),
    resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none',
  });
  image.close();
  return small;
}

/** Aynı adres bir kez iner. Modeller her istekte iskeletiyle kopyalanır; geometri ve malzeme paylaşılır. */
export class Assets implements Pick<GameContext, 'loadModel' | 'loadTexture'> {
  private readonly ktx2: KTX2Loader;
  private readonly gltf: ReturnType<typeof modelLoader>;
  private readonly images = new THREE.TextureLoader();
  private readonly sheets = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  private readonly skins = new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  private readonly models = new Map<string, Promise<THREE.Object3D>>();
  private readonly atlases = new Map<string, THREE.Texture['source']>();
  private readonly textures = new Map<string, Promise<THREE.Texture>>();
  private anisotropy = 0;
  private refresh = 0;
  private closed = false;
  private readonly maxAnisotropy: number;

  constructor(renderer: THREE.WebGLRenderer, private readonly phone = false, quality: Quality = 'high') {
    this.ktx2 = new KTX2Loader().setWorkerLimit(KTX2_WORKERS).detectSupport(renderer);
    this.gltf = modelLoader().setKTX2Loader(this.ktx2);
    this.maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    this.setQuality(quality);
  }

  setQuality(q: Quality): void {
    const old = this.anisotropy;
    this.anisotropy = Math.min(ANISOTROPY[q], this.maxAnisotropy);
    if (old === this.anisotropy) return;
    if (this.textures.size) void this.refilter(++this.refresh);
  }

  /** Büyük atlasların yeniden yüklenmesini ayrı karelere yay. */
  private async refilter(version: number): Promise<void> {
    for (const pending of this.textures.values()) {
      const t = await pending.catch(() => null);
      if (version !== this.refresh) return;
      if (!t || t.anisotropy === this.anisotropy || t.anisotropy < Math.min(ANISOTROPY.high, this.maxAnisotropy)) continue;
      await new Promise(requestAnimationFrame);
      if (version !== this.refresh) return;
      t.anisotropy = this.anisotropy;
      t.needsUpdate = true;
    }
  }

  loadModel = async (url: string): Promise<THREE.Object3D> => clone(await once(this.models, url, async () => {
    const { scene, animations } = await this.gltf.loadAsync(url);
    // Aynı dizinin tekne, sandık ve yapı GLB'leri aynı boya.jpg'yi ayrı ayrı çözer.
    // Kaynağı paylaşınca UV ve örnekleyici korunur, kuru yatakta iki atlas tekrar yüklenmez.
    if (!this.closed && /models\/(koy|bolge\/mirrorcove)\//.test(url)) {
      const key = new URL('boya.jpg', new URL(url, document.baseURI)).href;
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const map = (o.material as THREE.MeshStandardMaterial).map;
        if (map?.name !== 'boya.jpg') return;
        const source = this.atlases.get(key);
        if (source) map.source = source;
        else this.atlases.set(key, map.source);
      });
    }
    scene.animations = animations;
    return scene;
  }));

  /** ImageBitmap yönü yüklemede sabitlenir. UV yönü sonradan değişebilen dokular eski yoldan gider. */
  private async image(url: string): Promise<THREE.Texture> {
    if (url.endsWith('.ktx2')) return this.ktx2.loadAsync(url);
    if (typeof createImageBitmap !== 'undefined') {
      // Şeritler işçide yukarıdan aşağı okunur. HTMLImageElement'i sonradan
      // ImageBitmap'e çevirmek iki büyük WebP'yi ana iş parçacığında çözüyor.
      if (/^world\/doga\/(zemin|zemin-yukseklik|kaya)\.webp$/.test(url)) {
        try { return new THREE.Texture(await this.skins.loadAsync(url)); }
        catch { return this.images.loadAsync(url); }
      }
      const skin = url.startsWith('models/kahraman2/') && !url.endsWith('/gece.webp');
      const sheet = /^(world\/gok\/|img\/doga\/|world\/doga\/(dal|kabuk|basak|cicek)\.|\/?models\/halk\/)/.test(url);
      // Koyda 22 MiB'lık aktarıma WebP çözme ve ters çevirme de binmesin.
      const whale = /(^|\/)models\/camsirt\/(boya|pay)\.webp$/.test(url);
      if (skin || sheet || whale) {
        try {
          const bitmap = await (skin ? this.skins : this.sheets).loadAsync(url);
          return new THREE.Texture(this.phone && !whale ? await phoneBitmap(bitmap) : bitmap);
        }
        catch { /* Tarayıcının normal resim çözücüsünü dene. */ }
      }
    }
    return this.images.loadAsync(url);
  }

  loadTexture = (url: string, o: { srgb?: boolean; repeat?: boolean } = {}): Promise<THREE.Texture> =>
    once(this.textures, `${url}|${o.srgb !== false}|${!!o.repeat}`, async () => {
      const t = await this.image(url);
      if (!t.name) t.name = url.split('/').pop()!;
      t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = this.anisotropy;
      t.needsUpdate = true;
      return t;
    });

  dispose(): void {
    this.closed = true; this.refresh++; this.ktx2.dispose();
    for (const t of this.textures.values()) void t.then((x) => {
      x.dispose();
      if (typeof ImageBitmap !== 'undefined' && x.image instanceof ImageBitmap) x.image.close();
    }, () => {});
    this.models.clear(); this.textures.clear(); this.atlases.clear();
  }
}

/** Başarısız indirme bellekte kalmaz; sonraki istek yeniden dener. */
const once = <T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> => {
  let hit = cache.get(key);
  if (!hit) {
    hit = load();
    cache.set(key, hit);
    hit.catch(() => cache.delete(key));
  }
  return hit;
};
