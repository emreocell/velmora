/** Tam ekran geçişleri için ortak üçgen. */
import { BufferAttribute, BufferGeometry, GLSL3, type IUniform, Mesh, NoBlending, OrthographicCamera, RawShaderMaterial, Scene, type WebGLRenderer, type WebGLRenderTarget } from 'three';

const VERTEX = /* glsl */`
in vec3 position; out vec2 vUv;
void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

export const triangle = (): BufferGeometry => new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

/** Yaşayan geçişler; açılışta topluca derlenir. */
const passes = new Set<Scene>();
export const compilePasses = (renderer: WebGLRenderer): void => { for (const s of passes) renderer.compile(s, camera); };

/** Ölçüm takılıyken her geçişin adı çizimden önce bildirilir. */
let watcher: ((name: string) => void) | null = null;
export const watchPasses = (f: typeof watcher): void => { watcher = f; };

export class Pass<U extends Record<string, IUniform>> {
  private readonly scene = new Scene();
  private readonly geometry = triangle();
  private readonly material: RawShaderMaterial;

  constructor(readonly name: string, readonly uniforms: U, fragment: string, defines: Record<string, number> = {}) {
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3, uniforms, defines, vertexShader: VERTEX, depthTest: false, depthWrite: false, blending: NoBlending,
      fragmentShader: `precision highp float; precision highp int; in vec2 vUv; out vec4 outColor;\n${fragment}`,
    });
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh); passes.add(this.scene);
  }

  /** layer: üç boyutlu hedefin dilimi. */
  draw(renderer: WebGLRenderer, target: WebGLRenderTarget | null, layer = 0): void {
    watcher?.(this.name);
    renderer.setRenderTarget(target, layer);
    renderer.render(this.scene, camera);
  }

  dispose(): void { passes.delete(this.scene); this.geometry.dispose(); this.material.dispose(); }
}
