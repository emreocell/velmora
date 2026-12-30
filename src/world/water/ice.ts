/** Ayaz Boğazı'nın kırık buz örtüsü. Her levha dışbükey bir Voronoi hücresidir; çizilen ve üstünde yürünen aynı çokgendir. */
import * as THREE from 'three';
import type { Quality, Rng } from '../../contracts';
import { ANCHORS, DISCOVERIES, ICE_LEVEL, PADS, shiftOf, type Point } from '../layout';
import type { HeightField, Overlay } from '../terrain/field';
import { WATER_GLSL, waterMaterial, type WaterUniforms } from './paint';

const [DX, DZ] = shiftOf('froststrait');
const CELL = 25, WEST = 408 + DX, EAST = 1130 + DX, NORTH = -724 + DZ, SOUTH = -352 + DZ, COLS = Math.ceil((EAST - WEST) / CELL), ROWS = Math.ceil((SOUTH - NORTH) / CELL);
const THICK = 2.6, LIP = 1.1, EDGE_STEP = 3.6, HAIRLINE = 0.16, HEAVIEST = 330;
/** Buz bu noktaların çevresinde ve aralarında kesintisizdir; hikâye yolları buradan geçer. */
const TRAILS = ([[[622, -404], [650, -500], [612, -520], [545, -560]], [[650, -500], [706, -512], [785, -560], [850, -478], [905, -500]], [[785, -560], [720, -600], [676, -536]], [[690, -484], [706, -512]], [[905, -500], [980, -420], [1030, -350]]] as const)
  .map((trail) => trail.map(([x, z]): Point => [x + DX, z + DZ]));
const TRAIL_WIDTH = 21;

const toLine = (x: number, z: number, a: Point, b: Point): number => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const solid = [...PADS.filter((p) => p.ice).map((p) => [p.x, p.z, p.r + CELL * 0.7] as const), ...[...ANCHORS, ...DISCOVERIES].filter((p) => p.ice).map((p) => [p.x, p.z, CELL * 0.7] as const)];
const isTrail = (x: number, z: number): boolean => solid.some((p) => Math.hypot(x - p[0], z - p[1]) < p[2]) || TRAILS.some((t) => t.some((p, i) => i > 0 && toLine(x, z, t[i - 1]!, p) < TRAIL_WIDTH));

interface Floe { x: number; z: number; y: number; trail: boolean; /** Büyük ağırlık büyük levha */ weight: number; /** nx, nz, d, görünen boşluk: içerisi n·p < d */ sides: number[] }

function breakIce(field: HeightField, rng: Rng): (Floe | null)[] {
  const seeds = Array.from({ length: COLS * ROWS }, (_, k): Floe => { const x = WEST + ((k % COLS) + 0.5 + rng.range(-0.4, 0.4)) * CELL, z = NORTH + (((k / COLS) | 0) + 0.5 + rng.range(-0.4, 0.4)) * CELL, trail = isTrail(x, z); return { x, z, y: ICE_LEVEL + (trail ? 0 : rng.range(-0.22, 0.2)), trail, weight: rng.next() ** 2 * HEAVIEST, sides: [] }; });
  const thin = seeds.map((s) => rng.range(0, 1) + Math.max(0, (s.x - 820) / 420) * 0.5 + (Math.sin(s.x * 0.021 + s.z * 0.017) + Math.sin(s.z * 0.034 - s.x * 0.009)) * 0.12); const drift = rng.range(0, 9);
  const kept = seeds.map((s, k) => field.groundAt(s.x, s.z) < 1.2 && (s.trail || thin[k]! < 0.84) ? s : null);
  kept.forEach((s, k) => {
    if (!s) return;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const i = (k % COLS) + di, j = ((k / COLS) | 0) + dj; if ((!di && !dj) || i < 0 || j < 0 || i >= COLS || j >= ROWS) continue;
      const o = seeds[j * COLS + i]!, dx = o.x - s.x, dz = o.z - s.z, l = Math.hypot(dx, dz), mx = (s.x + o.x) / 2, mz = (s.z + o.z) / 2; const lead = Math.sin(mx * 0.031 + drift) + Math.sin(mz * 0.043 - mx * 0.012) + Math.sin(mx * 0.017 + mz * 0.029 + drift);
      const gap = (s.trail && o.trail) || lead < -0.35 ? HAIRLINE : lead > 0.55 ? 1.6 + lead * 1.9 : 0.35 + Math.max(0, lead) * 0.6; s.sides.push(dx / l, dz / l, l / 2 + (s.weight - o.weight) / (2 * l), gap);
    }
  });
  return kept;
}

/** Karenin yarım düzlemlerle kesilmesi; yerel xz çiftleri döner. */
function outline(f: Floe): [number, number][] {
  let poly: [number, number][] = [[-CELL * 1.5, -CELL * 1.5], [CELL * 1.5, -CELL * 1.5], [CELL * 1.5, CELL * 1.5], [-CELL * 1.5, CELL * 1.5]];
  for (let s = 0; s < f.sides.length; s += 4) {
    const nx = f.sides[s]!, nz = f.sides[s + 1]!, d = f.sides[s + 2]! - f.sides[s + 3]! / 2, next: [number, number][] = [];
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]!, da = a[0] * nx + a[1] * nz - d, db = b[0] * nx + b[1] * nz - d; if (da <= 0) next.push(a); if (da * db < 0) { const t = da / (da - db); next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } });
    poly = next;
  }
  return poly;
}

function build(floes: (Floe | null)[], rng: Rng): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], kind: number[] = [], index: number[] = []; const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number): number => { pos.push(x, y, z); nor.push(nx, ny, nz); kind.push(k); return pos.length / 3 - 1; };
  for (const f of floes) {
    if (!f) continue; const poly = outline(f); if (poly.length < 3) continue; const rim: [number, number, number, number][] = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.6) return; const n = Math.max(1, Math.round(l / EDGE_STEP)), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
      for (let s = 0; s < n; s++) { const t = s ? (s + rng.range(-0.3, 0.3)) / n : 0.04, dent = f.trail ? 0.05 : rng.range(0, 0.75); rim.push([a[0] + (b[0] - a[0]) * t - nx * dent, a[1] + (b[1] - a[1]) * t - nz * dent, nx, nz]); }
    });
    const tilt = rng.next(), centre = put(f.x, f.y, f.z, 0, 1, 0, tilt); const rows = rim.map(([x, z, nx, nz]) => {
      const r = Math.hypot(x, z), k = Math.max(0.4, 1 - LIP / r); return [put(f.x + x * k, f.y, f.z + z * k, 0, 1, 0, tilt), put(f.x + x, f.y - 0.14, f.z + z, nx * 0.45, 0.9, nz * 0.45, tilt), put(f.x + x, f.y - 0.14, f.z + z, nx, 0.1, nz, 2 + tilt), put(f.x + x * 0.97, f.y - THICK, f.z + z * 0.97, nx, -0.2, nz, 2 + tilt)] as const;
    });
    rows.forEach((a, i) => { const b = rows[(i + 1) % rows.length]!; index.push(centre, b[0], a[0], a[0], b[0], a[1], a[1], b[0], b[1], a[2], b[2], a[3], a[3], b[2], b[3]); });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1)); g.setIndex(index);
  return g;
}

const VERTEX = 'attribute float aKind; varying vec3 vWorld, vNormal; varying float vKind; void main() { vWorld = position; vNormal = normal; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
const FRAGMENT = /* glsl */ `
varying vec3 vWorld, vNormal; varying float vKind; ${WATER_GLSL}
void main() {
  vec3 p = vWorld, n = normalize(vNormal); vec2 dx = dFdx(p.xz), dy = dFdy(p.xz); float dist = distance(cameraPosition, p), scale = brushScale(dist), side = step(1.5, vKind), tone = fract(vKind); vec4 stroke = brushAt(p.xz, dx, dy, scale);
  vec3 wide = texture(uNoise, p.xz / 118.).rgb, small = texture(uNoise, p.xz / 27. + tone).gbr; float sun = sunAt(p + vec3(0., 1.5, 0.));
  float bare = smoothstep(.52, .64, wide.r * .7 + small.r * .3 + (stroke.r - .5) * .2 + (tone - .5) * .16);
  vec3 snow = tone3(vec3(.42, .56, .8), vec3(.7, .8, .95), vec3(.96, .97, 1.), clamp(stroke.r * .95 + wide.g * .7 - .3 + (tone - .5) * .25, 0., 1.)), glass = tone3(vec3(.05, .2, .32), vec3(.12, .4, .52), vec3(.4, .7, .78), clamp(stroke.r * .7 + small.g * .4 - .05, 0., 1.));
  float vein = min(abs(small.b - .5), abs(wide.b - .5) * 1.6); glass = mix(glass, vec3(.75, .88, .92), smoothstep(.02, .002, vein) * smoothstep(.45, .7, stroke.a) * .4 * smoothstep(160., 40., dist));
  vec3 c = mix(snow, glass, bare); vec3 facet = normalize(n + vec3(stroke.g - .5, 0., stroke.b - .5) * .5); vec3 v = normalize(p - cameraPosition);
  vec3 lit = paintLight(c, facet, sun, 1.); float graze = pow(1. - clamp(dot(-v, facet), 0., 1.), 4.); lit = mix(lit, skyTone(reflect(v, n)), bare * graze * .6);
  if (side > .5) {
    vec2 wall = vec2(dot(p.xz, vec2(-n.z, n.x)), p.y * 2.); vec4 cut = texture(uBrush, wall.yx * .09 + tone); float up = clamp((p.y + .7) / 1.5, 0., 1.);
    c = mix(vec3(.02, .19, .25), vec3(.2, .62, .62), up) * (.7 + .6 * cut.r); c = mix(c, vec3(.8, .93, .92), smoothstep(.72, .95, up + (cut.r - .5) * .4)); lit = paintLight(c, normalize(n + vec3(0., cut.b - .5, 0.)), sun, 1.) + vec3(.02, .16, .16) * pow(max(dot(v, uSunDir), 0.), 2.) * sun;
  }
  gl_FragColor = vec4(applyAir(lit, p), 1.);
}`;

export interface Ice { mesh: THREE.Mesh; overlay: Overlay; dispose(): void }

/** Yürünen yüzey: noktayı içeren levhanın üstü. Kılcal çatlaklar kapalı sayılır, geniş yarıklar sudur. */
export function makeOverlay(field: HeightField, rng: Rng): { floes: (Floe | null)[]; overlay: Overlay } {
  const floes = breakIce(field, rng.fork('floes'));
  const overlay: Overlay = (x, z) => {
    const ci = Math.floor((x - WEST) / CELL), cj = Math.floor((z - NORTH) / CELL); if (ci < -1 || cj < -1 || ci > COLS || cj > ROWS) return -Infinity;
    for (let j = Math.max(0, cj - 2); j <= Math.min(ROWS - 1, cj + 2); j++) for (let i = Math.max(0, ci - 2); i <= Math.min(COLS - 1, ci + 2); i++) {
      const f = floes[j * COLS + i]; if (!f) continue; const px = x - f.x, pz = z - f.z; let inside = true;
      for (let s = 0; s < f.sides.length && inside; s += 4) { const gap = f.sides[s + 3]!; inside = px * f.sides[s]! + pz * f.sides[s + 1]! <= f.sides[s + 2]! - (gap > 1 ? gap / 2 : 0); }
      if (inside) return f.y;
    }
    return -Infinity;
  };
  return { floes, overlay };
}

export function makeIce(field: HeightField, rng: Rng, uniforms: WaterUniforms, quality: Quality): Ice {
  const { floes, overlay } = makeOverlay(field, rng); const mesh = new THREE.Mesh(build(floes, rng.fork('edges')), waterMaterial(uniforms, quality, VERTEX, FRAGMENT)); const m = mesh.material as THREE.ShaderMaterial; m.transparent = false; m.depthWrite = true; m.side = THREE.FrontSide;
  mesh.matrixAutoUpdate = false; mesh.name = 'buz';
  return { mesh, overlay, dispose: () => { mesh.geometry.dispose(); m.dispose(); } };
}
