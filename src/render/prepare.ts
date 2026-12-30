import { BackSide, DoubleSide, FrontSide, Group, type Material, Mesh, MeshDepthMaterial, type Object3D, type WebGLRenderer } from 'three';

type Program = NonNullable<WebGLRenderer['info']['programs']>[number];
const POLL_MS = 12;

/** Derlemeleri önce gönder. KHR hazır demeden LINK_STATUS ve uniform konumları sürücüyü bekletir. */
export async function prepare(renderer: WebGLRenderer, programs: readonly Program[], tick: (k: number) => void, pause?: () => Promise<void>): Promise<void> {
  const gl = renderer.getContext(), ext = gl.getExtension('KHR_parallel_shader_compile');
  const pending = new Set(programs);
  gl.flush();
  while (pending.size) {
    await new Promise((done) => setTimeout(done, POLL_MS));
    for (const p of pending) {
      if (p.program && ext && !gl.getProgramParameter(p.program as WebGLProgram, ext.COMPLETION_STATUS_KHR)) continue;
      pending.delete(p);
      tick(1 - pending.size / programs.length);
      // İlk kullanımda öznitelikler de okunur. Kaydırırken hepsi aynı kareye yığılmasın.
      if (pause && p.program) { p.getUniforms(); await pause(); }
    }
  }
}

/** Gölge kamerasının kullandığı yüz ve alfa ayarları. Asıl ağ ve malzemeler yerinde kalır. */
const REVERSE = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide } as const;
export function shadowList(root: Object3D, temporary: Material[]): Group {
  const list = new Group();
  root.traverse((mesh) => {
    if (!(mesh instanceof Mesh) || !mesh.castShadow || Array.isArray(mesh.material)) return;
    const paint = mesh.material, depth = mesh.customDepthMaterial ?? new MeshDepthMaterial();
    if (!mesh.customDepthMaterial) temporary.push(depth);
    depth.side = paint.shadowSide ?? REVERSE[paint.side as Material['side']];
    depth.alphaTest = paint.alphaToCoverage ? 0.5 : paint.alphaTest;
    if (depth instanceof MeshDepthMaterial) {
      depth.map = paint.map; depth.alphaMap = paint.alphaMap;
    }
    list.children.push(Object.create(mesh, { material: { value: depth }, children: { value: [] } }) as Mesh);
  });
  return list;
}
