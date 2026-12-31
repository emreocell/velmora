import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { LAND } from './land';
import { bake, ISLANDS, type Paint } from './paintData';
import type { ArenaPlan } from './plan';

type Layer = Uint8Array<ArrayBuffer>;
const RGBA = 4;

/** Dört parçayı satır satır birleştir. Tek işçinin çıktısı doğrudan kullanılır. */
function join(tiles: Layer[][]): Layer[] {
  if (tiles.length === 1) return tiles[0]!;
  return tiles[0]!.map((sample, index) => {
    const side = Math.sqrt(sample.length / RGBA), stride = side * RGBA;
    const result = new Uint8Array(sample.length * tiles.length);
    tiles.forEach((tile, i) => {
      const start = Math.floor(i / 2) * side * 2 * stride + (i % 2) * stride;
      for (let j = 0; j < side; j++) result.set(tile[index]!.subarray(j * stride, (j + 1) * stride), start + j * 2 * stride);
    });
    return result;
  });
}

function unpack(layers: Layer[]): Paint {
  const sheet = ({ half, res }: typeof LAND) => {
    const texture = () => {
      const t = new DataTexture(layers.shift()!, res, res);
      t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter;
      t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
      return t;
    };
    return { a: texture(), b: texture(), land: texture(), x: -half, z: -half, size: half * 2 };
  };
  return { land: sheet(LAND), ...(layers.length && { islands: sheet(ISLANDS) }) };
}

/** Bir milyon örneği ana döngüden ayır. İşçi açılamazsa aynı hesap burada yapılır. */
export async function paintGround(plan: ArenaPlan, split: boolean): Promise<Paint> {
  const workers: Worker[] = [];
  const run = async (row?: 0 | 1) => {
    const task = new Worker(new URL('./paint.worker.ts', import.meta.url), { type: 'module' });
    workers.push(task);
    return new Promise<Layer[][]>((resolve, reject) => {
      task.onmessage = (e) => { task.terminate(); resolve(e.data); };
      task.onerror = task.onmessageerror = reject;
      task.postMessage({ id: plan.field.id, row });
    });
  };
  try {
    const layers = join(split ? (await Promise.all([run(0), run(1)])).flat() : await run());
    return unpack(layers);
  } catch { return bake(plan); }
  finally { for (const worker of workers) worker.terminate(); }
}
