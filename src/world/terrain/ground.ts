/** Boyalı zemin katmanları ve kaya kabartması: tek doku dizisi. Zeminin rgb'si renk, alfası yükseklik; üretimi `assets-src/zemin/uret.mjs`. */
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import type { GameContext, Quality } from '../../contracts';
import { breath } from '../../core/assets';

/** Şeridin yukarıdan aşağı sırası; en sonda ayrı dosyadan gelen kaya kabartması durur. */
const LAYERS = ['SOIL', 'STONE', 'MEADOW', 'FOREST', 'ASH', 'SAND', 'SNOW', 'LITTER', 'CLIFF'] as const;
const FACE = LAYERS.length - 1, LITTER = FACE - 1;
/** Dosyadaki karo boyu ve ekran kartına giden boy, piksel. */
const SOURCE = 1024, SIZE: Record<Quality, number> = { low: 512, mid: 1024, high: 1024, ultra: 1024 }, ANISOTROPY: Record<Quality, number> = { low: 1, mid: 2, high: 4, ultra: 16 };
/** Karoların ortalama baytı; rengi okurken kare alınır ve buna bölünür, ton çarpanının ortalaması 1 çıkar. */
const MEAN_BYTE = 129, HALF = 128;

function layered(data: Uint8Array<ArrayBuffer>, size: number): DataArrayTexture {
  const t = new DataArrayTexture(data, size, size, LAYERS.length);
  t.format = RGBAFormat; t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
/** Doku gelene kadar zemin düz tonuyla durur; döküntü görünmez. */
const plain = new Uint8Array(LAYERS.length * 4);
for (let i = 0; i < LAYERS.length; i++) plain.set([...Array<number>(3).fill(i === FACE ? HALF : MEAN_BYTE), i === LITTER ? 0 : HALF], i * 4);
export const groundUniforms: { uGround: { value: DataArrayTexture } } = { uGround: { value: layered(plain, 1) } };

/** Aynı birleştirici işçide kesintisiz, eski tarayıcıda katman katman çalışır. */
function* pack(canvas: HTMLCanvasElement | OffscreenCanvas, images: CanvasImageSource[], source: number, layers: number): Generator<void, Uint8Array<ArrayBuffer>> {
  const [colour, height, face] = images, size = canvas.width, pen = canvas.getContext('2d', { willReadFrequently: true })!;
  const all = new Uint8Array(size * size * 4 * layers);
  const read = (image: CanvasImageSource, layer: number): Uint8ClampedArray => {
    pen.drawImage(image, 0, layer * source, source, source, 0, 0, size, size);
    return pen.getImageData(0, 0, size, size).data;
  };
  for (let layer = 0; layer < layers - 1; layer++) {
    const from = layer * size * size * 4, h = read(height!, layer);
    all.set(read(colour!, layer), from);
    for (let k = 0; k < h.length; k += 4) all[from + k + 3] = h[k]!;
    yield;
  }
  all.set(read(face!, 0), (layers - 1) * size * size * 4);
  return all;
}

async function offscreen(images: CanvasImageSource[], size: number): Promise<Uint8Array<ArrayBuffer>> {
  const code = `onmessage = ({ data: { tiles, edge, source, layers } }) => {
    const job = (${pack})(new OffscreenCanvas(edge, edge), tiles, source, layers);
    let step = job.next();
    while (!step.done) step = job.next();
    postMessage(step.value, [step.value.buffer]);
  };`;
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  const tiles: ImageBitmap[] = [];
  let worker: Worker | undefined;
  try {
    for (const image of images) tiles.push(await createImageBitmap(image));
    worker = new Worker(url);
    const task = worker;
    return await new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
      task.onmessage = (event) => resolve(event.data);
      task.onerror = task.onmessageerror = reject;
      task.postMessage({ tiles, edge: size, source: SOURCE, layers: LAYERS.length }, tiles);
    });
  } finally {
    worker?.terminate();
    URL.revokeObjectURL(url);
    for (const tile of tiles) tile.close();
  }
}

export async function loadGround(ctx: Pick<GameContext, 'loadTexture' | 'quality'>): Promise<void> {
  const quality = ctx.quality, size = SIZE[quality];
  const images = (await Promise.all(['zemin', 'zemin-yukseklik', 'kaya'].map((n) => ctx.loadTexture(`world/doga/${n}.webp`, { srgb: false })))).map((t) => t.image as CanvasImageSource);
  let all: Uint8Array<ArrayBuffer> | undefined;
  if (typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined' && typeof createImageBitmap !== 'undefined') {
    all = await offscreen(images, size).catch(() => undefined);
  }
  if (!all) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const job = pack(canvas, images, SOURCE, LAYERS.length);
    let step = job.next();
    while (!step.done) {
      await breath();
      if (ctx.quality !== quality) return;
      step = job.next();
    }
    all = step.value;
  }
  if (ctx.quality !== quality) return;
  const t = layered(all, size); t.anisotropy = ANISOTROPY[ctx.quality];
  // Karta geçen verinin işlemci kopyası bırakılır.
  t.onUpdate = () => { (t.image as { data: unknown }).data = null; };
  groundUniforms.uGround.value.dispose(); groundUniforms.uGround.value = t;
}

export const GROUND_LAYERS = /* glsl */ `
#ifndef GROUND_LAYERS
#define GROUND_LAYERS
uniform highp sampler2DArray uGround;
${LAYERS.map((n, i) => `const float ${n} = ${i}.;`).join(' ')}
#endif
`;

/** `NOISE`dan sonra gelir. `groundStart` her parçada önce bir kez çağrılır. */
export const GROUND_GLSL = /* glsl */ `
${GROUND_LAYERS}
vec2 groundToSun; float groundTurn, groundBroad, groundFine;
/** Kabartı açıkken son okunan karonun güneşe doğru bir adım ötedeki yüksekliği. */
bool groundRelief = false; float groundAhead = .5;
const float GROUND_STEP = .028;
/** groundFine: pikselin yerde örttüğü boy, log2 metre. Yatık bakışta doku en çok GROUND_SHARP kademe keskin tutulur; yönlü süzgeçten ucuzdur. */
const float GROUND_SHARP = .8;
/** İki lekenin kilitlendiği bandın yarısı; yalnız orada karo iki kez okunur. */
const float GROUND_SEAM = .08;
void groundStart(vec2 p, vec3 sun){
  vec2 gx = dFdx(p), gy = dFdy(p); float wide = max(dot(gx, gx), dot(gy, gy)) + 1e-12, thin = abs(gx.x * gy.y - gx.y * gy.x) + 1e-12;
  groundFine = .5 * log2(wide) - min(GROUND_SHARP, .5 * log2(wide / thin));
  groundBroad = vnoise(p * .1 + 2.); groundTurn = groundBroad * 7.; groundToSun = normalize(sun.xz + 1e-5) * GROUND_STEP; }
/** ahead: karonun güneş yönündeki yüksekliği. */
vec4 groundTap(float layer, vec2 p, float size, float k, float spin, out float ahead){
  float a = k * spin, c = cos(a) / size, s = sin(a) / size; mat2 m = mat2(c, s, -s, c);
  vec3 at = vec3(m * p + k * vec2(.37, .61), layer); float lod = groundFine + log2(float(textureSize(uGround, 0).x) / size);
  vec4 t = textureLod(uGround, at, lod); ahead = t.a;
  if (groundRelief) ahead = textureLod(uGround, vec3(at.xy + m * groundToSun, layer), lod).a;
  return vec4(t.rgb * t.rgb * ${((255 / MEAN_BYTE) ** 2).toFixed(3)}, t.a);
}
/** Karo her lekede kaydırılıp döndürülür, komşu iki leke yükseklikle kilitlenir; tekrar görünmez. rgb ton çarpanı (ortalaması 1), a yükseklik. spin 0'a yakınsa yön korunur. */
vec4 ground(float layer, vec2 p, float size, float spin){
  #ifdef LITE
    float k = floor(groundTurn + .5), f = 0.;
  #else
    float k = floor(groundTurn), f = groundTurn - k; if (f > .5 + GROUND_SEAM) { k += 1.; f = 0.; }
  #endif
  vec4 a = groundTap(layer, p, size, k, spin, groundAhead);
  if (f > .5 - GROUND_SEAM) {
    float ahead; vec4 b = groundTap(layer, p, size, k + 1., spin, ahead); f = smoothstep(-.18, .18, (f - .5) * .66 / GROUND_SEAM + (b.a - a.a) * .5);
    a = mix(a, b, f); groundAhead = mix(groundAhead, ahead, f);
  }
  return a;
}
/** Yüksekliği payına yeten yer açığa çıkar: taşın arası toprakla dolar, ot tutam tutam biter. soft uzaklıkla 1 olur ve ortalama pay kalır. */
float reveal(float share, float h, float soft){ float from = 1.09 - share * 1.18; return mix(smoothstep(from - .07, from + .07, h), share, soft); }
`;
