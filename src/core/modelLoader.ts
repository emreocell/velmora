import type { LoadingManager } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Bütün yükleyiciler tek çözücüyü ve aynı işçileri paylaşır.
const WORKERS = 2, SMALL_BLOCK = 32 * 1024, BUDGET_MS = 1;
let started = false;
let deadline = 0;

// Küçük parçaları tek tek işçiye kopyalamak çözmekten pahalı. Aynı turda
// süre dolarsa küçükler de büyük bloklarla birlikte işçilere gider.
const decoder: typeof MeshoptDecoder = {
  ...MeshoptDecoder,
  async decodeGltfBufferAsync(count, stride, source, mode, filter) {
    await MeshoptDecoder.ready;
    const size = count * stride, now = performance.now();
    if (size > SMALL_BLOCK || (deadline && now >= deadline)) {
      return MeshoptDecoder.decodeGltfBufferAsync(count, stride, source, mode, filter);
    }
    if (!deadline) {
      deadline = now + BUDGET_MS;
      setTimeout(() => { deadline = 0; }, 0);
    }
    const bytes = new Uint8Array(size);
    MeshoptDecoder.decodeGltfBuffer(bytes, count, stride, source, mode, filter);
    return bytes;
  },
};

export function modelLoader(manager?: LoadingManager): GLTFLoader {
  if (!started && typeof Worker !== 'undefined' && MeshoptDecoder.supported) {
    MeshoptDecoder.useWorkers(WORKERS);
    started = true;
  }
  return new GLTFLoader(manager).setMeshoptDecoder(decoder);
}
