import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE } from '../../render/glsl';
import { paintMaterial } from '../../render/paintMaterial';
import { paintUniforms } from '../../render/uniforms';

const LONG = 4.6, FAT = 0.95, RINGS = 18, SIDES = 14;
/** Ateş topu: önü küt, arkasında alevden kuyruk; +z öndür. */
export function cometShape(): T.BufferGeometry {
  const at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SIDES; i++) {
    const u = j / RINGS, a = i / SIDES * Math.PI * 2, r = FAT * Math.min(Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, u * 5)) ** 2)), (1 - u) ** 0.55 * 1.08), v = at.length / 3;
    at.push(Math.cos(a) * r, Math.sin(a) * r, FAT - u * LONG); uv.push(i / SIDES, u);
    if (i < SIDES && j < RINGS) index.push(v, v + SIDES + 1, v + 1, v + 1, v + SIDES + 1, v + SIDES + 2);
  }
  const g = new T.BufferGeometry().setIndex(index);
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
const VERTEX = /* glsl */ `
  uniform float clock; varying vec3 n, world, rock; varying vec2 st;
  void main() {
    rock = position; st = uv; vec3 p = position;
    p.xy += .5 * uv.y * vec2(sin(clock * 21. + uv.y * 9.), cos(clock * 18. + uv.y * 8.));
    vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); world = w.xyz; n = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAGMENT = /* glsl */ `
  uniform float clock; varying vec3 n, world, rock; varying vec2 st;
  ${NOISE}
  void main() {
    float facing = abs(dot(normalize(n), normalize(cameraPosition - world))), k = fract(st.x), y = st.y * 3. - clock * 4.;
    float flow = mix(vnoise(vec2(k * 4., y)), vnoise(vec2((k - 1.) * 4., y)), k) * .7 + .3 * mix(vnoise(vec2(k * 9., y * 2.2)), vnoise(vec2((k - 1.) * 9., y * 2.2)), k);
    float d = facing * .75 + (flow - .5) * (1. + 1.7 * st.y) - st.y * .8 + .2;
    if (d < .06) discard;
    float crack = abs(vnoise(rock.xy * 2.1 + rock.z * 1.6) + .45 * (vnoise(rock.yx * 5.3 + rock.z * 4.) - .5) - .5), crust = smoothstep(.015, .09, crack) * (1. - smoothstep(.13, .30, st.y + .22 * (flow - .5)));
    vec3 c = mix(vec3(.5, .05, .02), vec3(2.1, .55, .06), smoothstep(.05, .4, d)); c = mix(c, vec3(3.1, 1.9, .6), smoothstep(.4, .85, d)); c = mix(c, vec3(.07, .03, .032) * (.7 + .9 * vnoise(rock.xy * 6. + rock.z)), crust);
    gl_FragColor = vec4(c, smoothstep(.06, .2, d));
    #include <colorspace_fragment>
  }`;
export const cometPaint = (): T.ShaderMaterial => new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, uniforms: { ...paintUniforms, clock: { value: 0 } } });

/** Yerden sökülen kaya: yontulmuş ama normali yumuşak; altı koyu, tepesi açık. */
export function boulder(): T.BufferGeometry {
  const ball = new T.IcosahedronGeometry(1, 6), p = ball.getAttribute('position'), v = new T.Vector3(), color = new Float32Array(p.count * 3), cut = [[0.6, 0.7, 0.4, 0.72], [-0.8, 0.3, 0.5, 0.78], [0.1, -0.9, 0.4, 0.7], [0.4, 0.1, -0.9, 0.74], [-0.5, -0.4, -0.75, 0.72], [0.9, -0.35, 0.1, 0.8], [-0.2, 0.95, -0.2, 0.8], [0.7, 0.2, -0.6, 0.8], [-0.6, 0.6, -0.5, 0.82], [0.3, -0.6, 0.75, 0.8]] as const;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const [x, y, z, d] of cut) { const l = Math.hypot(x, y, z), over = (v.x * x + v.y * y + v.z * z) / l - d; if (over > 0) v.addScaledVector(CUT.set(x / l, y / l, z / l), -over * 0.92); }
    v.multiplyScalar(1 + 0.05 * Math.sin(v.x * 9 + v.z * 7) * Math.sin(v.y * 8));
    p.setXYZ(i, v.x * 1.1, v.y * 0.86, v.z);
    const k = 0.55 + 0.35 * v.y + 0.12 * Math.sin(v.x * 11 + v.y * 5);
    color.set([0.17 * k + 0.015, 0.145 * k + 0.015, 0.15 * k + 0.025], i * 3);
  }
  ball.setAttribute('color', new T.BufferAttribute(color, 3));
  ball.deleteAttribute('uv'); ball.deleteAttribute('normal');
  const smooth = mergeVertices(ball, 1e-3);
  smooth.computeVertexNormals();
  return smooth;
}
const CUT = new T.Vector3();
export const boulderPaint = (): T.Material => paintMaterial({ vertexColors: true, space: 'object', brush: 0.8, brushScale: 1.6, rim: 0.6 });
