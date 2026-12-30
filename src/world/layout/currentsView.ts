/** Hava akımlarının görünen hâli: yol boyunca burulan, havada boya izi gibi akan ince şeritler. Tek çizim çağrısı. */
import * as THREE from 'three';
import type { Quality } from '../../contracts';
import { BRUSH_GLSL } from '../terrain/brush';
import { LIGHT_GLSL, type WorldUniforms } from '../terrain/light';
import { CURRENT_LINES } from './currents';

const RIBBONS: Record<Quality, number> = { low: 3, mid: 5, high: 6, ultra: 6 }, STEP = 1, TWIST = 0.012, STRIDE = 6;

const VERTEX = /* glsl */ `
attribute vec3 aAlong; attribute vec4 aTrack; varying vec4 vTrack; varying vec3 vWorld; uniform float uTime;
void main() {
  vec3 p = position, toEye = normalize(cameraPosition - p), across = normalize(cross(aAlong, toEye)); float dist = distance(cameraPosition, p);
  p += across * aTrack.y * (.7 + aTrack.w * 1.3) * (1. + dist * .0022); vTrack = aTrack; vWorld = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
/** vTrack: boyunca metre, enine -1..1, uçlardaki sönme, şerit tohumu */
const FRAGMENT = /* glsl */ `
varying vec4 vTrack; varying vec3 vWorld; ${BRUSH_GLSL}${LIGHT_GLSL}
void main() {
  float run = vTrack.x - uTime * (15. + vTrack.w * 9.), dash = fract(run / (46. + vTrack.w * 34.) + vTrack.w * 7.), body = smoothstep(.0, .5, dash) * smoothstep(.98, .8, dash);
  float hair = texture(uBrush, vec2(run * .011, vTrack.y * .11 + vTrack.w)).r, edge = 1. - vTrack.y * vTrack.y; float a = smoothstep(.18, 1., edge * .7 * (.35 + .65 * dash) + (hair - .42) * .75) * body * vTrack.z; float dist = distance(cameraPosition, vWorld); a *= smoothstep(1., 14., dist) * smoothstep(900., 250., dist) * .62;
  if (a < .012) discard;
  gl_FragColor = vec4(mix(vec3(1., .965, .84), vec3(.78, .93, 1.), vTrack.w * .55) * (uSkyLight * .8 + uSunColor * .34 + .12), a);
  #include <colorspace_fragment>
}`;

export function makeCurrentsView(world: WorldUniforms, quality: Quality): THREE.Mesh {
  const pos: number[] = [], along: number[] = [], track: number[] = [], index: number[] = [], ribbons = RIBBONS[quality];
  for (const { pts, count, plan, length } of CURRENT_LINES) for (let r = 0; r < ribbons; r++) {
    const seed = (r * 0.618 + plan.radius * 0.13) % 1, away = plan.radius * (0.2 + 0.62 * ((r * 0.382 + 0.2) % 1)); let run = 0, first = true;
    for (let i = 0; i < count; i += STEP) {
      const k = i * STRIDE, dx = pts[k + 3]!, dy = pts[k + 4]!, dz = pts[k + 5]!, flat = Math.hypot(dx, dz) || 1, sx = -dz / flat, sz = dx / flat, ux = dy * sz, uy = dz * sx - dx * sz, uz = -dy * sx; if (i) run += Math.hypot(pts[k]! - pts[k - STEP * STRIDE]!, pts[k + 1]! - pts[k - STEP * STRIDE + 1]!, pts[k + 2]! - pts[k - STEP * STRIDE + 2]!);
      const a = seed * Math.PI * 2 + run * TWIST * (0.7 + seed * 0.6), c = Math.cos(a) * away, s = Math.sin(a) * away, fade = Math.min(1, run / 45, (length - run) / 45); const at = pos.length / 3;
      for (const e of [-1, 1]) { pos.push(pts[k]! + sx * c - ux * s, pts[k + 1]! - uy * s, pts[k + 2]! + sz * c - uz * s); along.push(dx, dy, dz); track.push(run + seed * 300, e, Math.max(0, fade), seed); }
      if (!first) index.push(at - 2, at - 1, at, at, at - 1, at + 1); first = false;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 3)); g.setAttribute('aTrack', new THREE.Float32BufferAttribute(track, 4)); g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: world, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide })); mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.name = 'hava-akimlari';
  return mesh;
}
