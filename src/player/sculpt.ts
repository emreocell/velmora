import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Yer tutucu bedenin boyalı parçaları: her parça köşe renkli, eklem başına tek ağda birleşir. */
export const PAINT = {
  cape: '#5d6e34', capeDeep: '#3b4a29', stitch: '#d8923a', linen: '#e9dcc0', linenShade: '#b9a68c', leather: '#7a4a2a', leatherDark: '#4d2f22',
  trousers: '#6b4632', trousersDark: '#4a3029', boot: '#5a3826', sole: '#2f2230', skin: '#f3c49d', blush: '#e59a80', hair: '#d9b27c', hairDark: '#9c6f4c', hairLight: '#f2d9a4',
  eye: '#35502c', white: '#fff8ea', brass: '#d9a441', wood: '#6d4a34', woodDark: '#43302c', wrap: '#cdb48c', paper: '#f1e3bf',
} as const;

const top = new THREE.Color(), bottom = new THREE.Color(), mixed = new THREE.Color();
/** Parçayı aşağıdan yukarı iki renk arasında boyar; ışıktan bağımsız elle gölgeleme. */
export const tint = (g: THREE.BufferGeometry, up: string, down = up): THREE.BufferGeometry => {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute('uv');
  const p = flat.attributes.position!, colors = new Float32Array(p.count * 3);
  flat.computeBoundingBox();
  const { min, max } = flat.boundingBox!;
  top.set(up); bottom.set(down);
  for (let i = 0; i < p.count; i++) mixed.lerpColors(bottom, top, (p.getY(i) - min.y) / Math.max(1e-5, max.y - min.y)).toArray(colors, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
};
export interface Put { at?: [number, number, number]; turn?: [number, number, number]; size?: [number, number, number] }
const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), euler = new THREE.Euler();
export const put = (g: THREE.BufferGeometry, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] }: Put): THREE.BufferGeometry =>
  g.applyMatrix4(matrix.compose(new THREE.Vector3(...at), quaternion.setFromEuler(euler.set(...turn)), new THREE.Vector3(...size)));

export const ball = (r: number, detail = 16): THREE.BufferGeometry => new THREE.SphereGeometry(r, detail, Math.ceil(detail * 0.7));
/** Yukarıdan aşağı [yarıçap, y] kesitlerinden döner yüzey; uçlar kapalı ve yumuşak. */
export const turned = (profile: [number, number][], segments = 14): THREE.BufferGeometry => {
  const curve = new THREE.CatmullRomCurve3(profile.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
  const points = curve.getPoints(profile.length * 4).map((p) => new THREE.Vector2(Math.max(0.0005, p.x), p.y)).reverse();
  return new THREE.LatheGeometry(points, segments);
};
/** Ucu kıvrık saç tutamı: tabanı başlangıçta, ucu +y yönünde. */
export const tuft = (length: number, width: number, bend: number): THREE.BufferGeometry => {
  const g = new THREE.ConeGeometry(width, length, 7, 5, false).translate(0, length / 2, 0), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / length, belly = 1 + 0.55 * Math.sin(Math.min(1, k * 1.25) * Math.PI);
    p.setXYZ(i, p.getX(i) * belly, p.getY(i), p.getZ(i) * belly * 0.62 + bend * k * k);
  }
  g.computeVertexNormals();
  return g;
};
export const fuse = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
};

const BRUSH = /* glsl */ `
float brushHash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float brushNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(brushHash(i), brushHash(i + vec3(1,0,0)), f.x), mix(brushHash(i + vec3(0,1,0)), brushHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(brushHash(i + vec3(0,0,1)), brushHash(i + vec3(1,0,1)), f.x), mix(brushHash(i + vec3(0,1,1)), brushHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

/** Mat, fırça izli malzeme: gövdede hafif ton oynaması, kenarda sıcak ışık. `color` diffuseColor'a son dokunuş. */
export const painted = (o: THREE.MeshStandardMaterialParameters, color = ''): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBrush; varying vec2 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrush = position; vCloth = vec2(0.0);\n#ifdef CLOTH\nvCloth = uv;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBrush; varying vec2 vCloth;${BRUSH}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${color}
        #ifdef CLOTH
          vec3 grain = vec3(vCloth * vec2(9.0, 5.0), 1.0);
        #else
          vec3 grain = vBrush * vec3(19.0, 9.0, 19.0);
        #endif
        float stroke = brushNoise(grain) * 0.6 + brushNoise(grain * vec3(2.7, 1.6, 2.7) + 4.0) * 0.4;
        diffuseColor.rgb *= mix(vec3(0.80, 0.78, 0.90), vec3(1.16, 1.12, 1.02), smoothstep(0.25, 0.75, stroke));`)
      .replace('#include <opaque_fragment>', `float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.72, 0.45) * rim * 0.55;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `boya${color}`;
  return m;
};
