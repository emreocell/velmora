import * as THREE from 'three';
import { CELL, LAKE_LEVEL, WORLD_HALF, type HillTerrain } from '../terrain';
import { brush, GLSL, type Shared } from './paint';

const CHUNKS = 12;
const PER_CHUNK = (WORLD_HALF * 2) / CELL / CHUNKS;

const GROUND_COLOR = /* glsl */ `
  vec3 n = normalize(vUp); vec2 p = vWorld.xz; float slope = 1.0 - n.y, d = length(vWorld - cameraPosition);
  // İki sabit yönde darbe; hangisinin göründüğünü yamacın baktığı yön seçer.
  float face = smoothstep(-0.25, 0.25, n.x + 0.3 * (noise(p * 0.02) - 0.5));
  vec2 q = mix(mat2(0.80, -0.6, 0.6, 0.8) * p, mat2(0.6, 0.8, -0.8, 0.6) * p, step(noise(p * 0.21 + 3.0), face));
  float stroke = noise(q * vec2(0.55, 2.3)) * 0.55 + noise(q * vec2(1.7, 7.0) + 4.0) * 0.45, coarse = noise(q * vec2(0.09, 0.32) + 9.0);
  // Otun bittiği yerde zemin kendisi öbek öbek boyanır; darbe uzaklıkla büyür, titremez.
  float tufts = mix(noise(p * vec2(1.1, 0.55)), noise(p * vec2(0.30, 0.16) + 5.0), smoothstep(70.0, 260.0, d)), clump = smoothstep(0.35, 0.7, tufts);
  float beyond = smoothstep(30.0, 70.0, d), crisp = 1.0 - smoothstep(60.0, 260.0, d);
  vec3 c = fieldColor(p, slope);
  float bare = smoothstep(0.62, 0.78, fbm(p * 0.045 + 40.0)) * (1.0 - wheatAt(p));
  vec3 earth = mix(ink(132., 96., 74.), ink(192., 148., 106.), stroke);
  c = mix(c, earth, bare * 0.75);
  float cliff = smoothstep(0.20, 0.34, slope + 0.10 * (noise(p * 0.12) - 0.5) + 0.05 * (stroke - 0.5));
  vec3 rock = mix(ink(122., 104., 104.), ink(202., 180., 152.), smoothstep(0.25, 0.8, noise(p * 0.045 + vWorld.y * vec2(0.035, 0.07)) * 0.6 + stroke * 0.4));
  c = mix(c, rock, cliff);
  float shore = 1.0 - smoothstep(0.1, 1.9, vWorld.y - LAKE + 0.7 * (stroke - 0.5));
  c = mix(c, ink(208., 178., 132.), shore * 0.85);
  c *= mix(1.0, 0.72 + 0.56 * stroke, 0.35 + 0.45 * crisp) * (0.88 + 0.24 * coarse);
  c *= mix(1.0, 0.80 + 0.36 * clump, beyond * (1.0 - cliff));
  vec4 mark = marksAt(p);
  c = mix(c, ink(44., 34., 48.) * (0.6 + stroke), mark.r * 0.92);
  c = mix(c, ink(206., 228., 244.), mark.g * 0.85);
  c = mix(c, earth * 0.8, mark.b * 0.8) * (1.0 - 0.38 * mark.a);
  diffuseColor.rgb = c;`;

const WATER_FRAGMENT = /* glsl */ `
varying vec3 vWorld;
${GLSL}
void main() {
  vec3 v = vWorld - cameraPosition; float dist = length(v); v /= dist;
  vec2 p = vWorld.xz; float t = uTime;
  float amp = 0.055 / (1.0 + dist * 0.012);
  vec2 e = vec2(0.35, 0.0);
  #define WAVES(q) (noise((q) * 0.55 + t * vec2(0.35, 0.22)) + 0.55 * noise((q) * 1.5 - t * vec2(0.5, -0.3)) + 0.25 * noise((q) * 4.1 + t * 0.7))
  float h = WAVES(p);
  vec3 n = normalize(vec3((h - WAVES(p + e.xy)) * amp / 0.12, 1.0, (h - WAVES(p + e.yx)) * amp / 0.12));
  vec3 r = reflect(v, n); r.y = abs(r.y);
  float f = 0.04 + 0.96 * pow(1.0 - max(dot(-v, n), 0.0), 4.0), depth = LAKE - groundAt(p);
  vec3 deep = mix(ink(76., 178., 168.), ink(30., 78., 112.), smoothstep(0.2, 6.0, depth));
  vec3 c = mix(deep * 0.62, skyTone(r), f);
  c += ink(255., 206., 140.) * smoothstep(0.9965, 0.9995, dot(r, uSun)) * 2.2;
  float foam = smoothstep(0.42, 0.02, depth + 0.4 * (noise(p * 1.3 + t * 0.25) - 0.5)) * (0.5 + 0.5 * noise(p * 5.0 - t * 0.5));
  c = mix(c, ink(255., 226., 200.), foam * 0.42);
  c = mix(c, ink(214., 234., 246.), marksAt(p).g * 0.85);
  gl_FragColor = vec4(aerial(c, vWorld, cameraPosition), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const createGround = (terrain: HillTerrain, shared: Shared): THREE.Group => {
  const group = new THREE.Group();
  const paint = brush(shared, 'zemin', {
    vertexHead: 'varying vec3 vUp;', vertex: 'vWorld = position; vUp = normal;', fragmentHead: 'varying vec3 vUp;', color: GROUND_COLOR,
  });
  const side = PER_CHUNK + 1, index: number[] = [], normal = new THREE.Vector3();
  for (let j = 0; j < PER_CHUNK; j++) for (let i = 0; i < PER_CHUNK; i++) {
    const a = j * side + i, b = a + 1, c = a + side;
    index.push(a, c, b, b, c, c + 1);
  }
  const shape = new THREE.BufferAttribute(new Uint16Array(index), 1);
  for (let cj = 0; cj < CHUNKS; cj++) for (let ci = 0; ci < CHUNKS; ci++) {
    const position = new Float32Array(side * side * 3), up = new Float32Array(side * side * 3);
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
      const x = (ci * PER_CHUNK + i) * CELL - WORLD_HALF, z = (cj * PER_CHUNK + j) * CELL - WORLD_HALF, k = (j * side + i) * 3;
      position.set([x, terrain.heightAt(x, z), z], k);
      terrain.normalAt(x, z, normal).toArray(up, k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(up, 3));
    g.setIndex(shape);
    const mesh = new THREE.Mesh(g, paint);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2).rotateX(-Math.PI / 2).translate(0, LAKE_LEVEL, 0),
    new THREE.ShaderMaterial({ uniforms: shared, vertexShader: 'varying vec3 vWorld; void main() { vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: WATER_FRAGMENT }),
  );
  group.add(water);
  return group;
};
