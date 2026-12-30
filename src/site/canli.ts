/** Rüzgârlı resim: parçalarına ayrılmış tablo (assets-src/site/canli.py) kendi boyasıyla kıpırdar. Buğday kökünden tutulu tutamlardır; yele, kuyruk ve pelerin iğnelendiği yerden uca doğru dalgalanır. */
import plan from './canli.json';
import { film } from './film';

type Box = readonly number[];
interface Wave { pin: number[][]; erim: number; boy: number; yon: number[]; dalga: number; hiz: number; tutam?: number; etek?: number[]; golge?: number }
interface Stem { kok: number[]; boy: number; guc: number }
const [W, H] = plan.boy as [number, number], [SW, SH] = plan.yaprak as [number, number], HORIZON = plan.ufuk, BOXES = plan.parca as unknown as Record<string, Box>, WAVES = plan.dalgalar as unknown as Record<string, Wave>, STEMS = plan.sapli as unknown as Record<string, Stem>;

/** Parçanın oynama biçimi (gölgelendiricideki sayılar). */
const STILL = 0, WAVE = 1, STEM = 2, SPIN = 3, HUSK = 4, BIRD = 5;
/** Bir köşe: yer, yaprak yeri, biçim ve iki dörtlü ayar. */
const STRIDE = 13, CELL = { still: 400, wave: 9, stem: 14, hair: 5 };
/** Buğday tutamı: ufka ve ekrana en yakın sırada en, boy, sıra aralığı. */
const TUFT = { from: HORIZON + 26, near: [64, 124, 26], far: [17, 24, 7], segments: 4 } as const;
/** İmleç rüzgârı: tarlanın üstünde yaylı bir ızgara. */
const FIELD = { cols: 48, rows: 16, reach: 95, pull: 10, drag: 2.7, gain: 0.085, most: 58 };
const FRAME = 1000 / 62, SHARP = 1.5, LONGEST = 0.05;

const WIND = `#version 300 es
precision highp float;
uniform float t; uniform vec4 cam; uniform sampler2D push;
float hash(ivec2 p){ uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return float((h ^ (h >> 16)) & 65535u) / 65535.; }
float noise(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); ivec2 c = ivec2(i); return mix(mix(hash(c), hash(c + ivec2(1, 0)), f.x), mix(hash(c + ivec2(0, 1)), hash(c + ivec2(1, 1)), f.x), f.y); }
/* Sağdan sola geçen cepheler: ovada uzağa gittikçe sıkışır ve yavaşlar. */
float gust(vec2 p){ float near = mix(.2, 1., clamp((p.y - ${HORIZON - 30}.) / 330., 0., 1.)); vec2 q = vec2((p.x - 836.) / near + 120. * t, 520. / near);
  float n = noise(q / vec2(560., 300.) + vec2(0., t * .03)) * .62 + noise((q + vec2(60. * t, 0.)) / vec2(210., 130.) + 17.) * .28 + noise(q / vec2(74., 60.) + vec2(t * .5, 5.)) * .1; return smoothstep(.26, .78, n); }
vec2 clip(vec2 p){ return vec2(p.x * cam.x + cam.z, p.y * cam.y + cam.w); }
float shove(vec2 p){ return texture(push, vec2(p.x / ${W}., (p.y - ${HORIZON}.) / ${H - HORIZON}.)).r * smoothstep(${HORIZON - 20}., ${HORIZON + 40}., p.y); }
/* Eğilen buğday ışığı alır. */
vec3 sunny(vec3 c, float g){ return c * (1. + (g - .52) * vec3(.17, .15, .08)); }
`;
const BACK_V = `${WIND}out vec2 p; void main(){ p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * vec2(${W}., ${H}.); gl_Position = vec4(clip(p), 0., 1.); }`;
const BACK_F = `${WIND}in vec2 p; out vec4 o; uniform sampler2D back;
void main(){ vec2 d = vec2(0.); float high = smoothstep(${HORIZON - 60}., ${HORIZON - 260}., p.y);
  if (high > 0.) { vec2 a = p / 230. + vec2(t * .013, 0.), b = p / 84. + vec2(t * .03, t * .012); d = high * (vec2(24. * sin(t * .045), 0.) + (vec2(noise(a), noise(a + 31.)) - .5) * 17. + (vec2(noise(b), noise(b + 57.)) - .5) * 6.); }
  vec3 c = texture(back, (p + d) / vec2(${W}., ${H}.)).rgb; float field = smoothstep(${HORIZON - 34}., ${HORIZON + 6}., p.y) * smoothstep(.2, .34, c.r - c.b); o = vec4(field > 0. ? mix(c, sunny(c, gust(p)), field) : c, 1.); }`;
const TUFT_V = `${WIND}layout(location=0) in vec2 at; layout(location=1) in vec4 root; layout(location=2) in vec2 own; out vec2 uv; out vec2 side; out float g;
void main(){ float s = at.y, tall = root.w; vec2 rest = root.xy + vec2(at.x * root.z * .5, -tall * s); float w = gust(root.xy); g = gust(rest);
  float sway = sin(t * (1.7 + own.x * 1.3) + own.y * 6.28 + root.x * .011) * (.25 + w); float bend = -((w - .3) * (.24 + .12 * own.x) + sway * .045) * tall + shove(root.xy) * tall / 105.;
  float up = pow(s, 1.6); uv = rest / vec2(${W}., ${H}.); side = vec2(at.x, s); gl_Position = vec4(clip(rest + vec2(bend * up, bend * bend / tall * .45 * s * s)), 0., 1.); }`;
const TUFT_F = `${WIND}in vec2 uv; in vec2 side; in float g; out vec4 o; uniform sampler2D back;
void main(){ float a = smoothstep(0., .4, 1. - abs(side.x)) * smoothstep(0., .14, side.y) * smoothstep(1., .68, side.y); o = vec4(sunny(texture(back, uv).rgb, g) * a, a); }`;
const PART_V = `${WIND}layout(location=0) in vec2 at; layout(location=1) in vec2 leaf; layout(location=2) in float kind; layout(location=3) in vec4 a; layout(location=4) in vec4 b; out vec2 uv; out float show; out float lit; out float g;
vec2 turn(vec2 v, float r){ float c = cos(r), s = sin(r); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
void main(){ vec2 p = at; uv = leaf / vec2(${SW}., ${SH}.); show = 1.; lit = 1.; g = -1.; int k = int(kind + .5);
  if (k == ${WAVE}) { /* a: ağırlık, iğneden uzaklık (tur), enine yer, boy; b: yön, hız, tutam ya da eksi gölge */
    float w = a.x, wind = gust(vec2(at.x, ${HORIZON + 60}.)), run = a.y * 6.283 - t * b.z, lag = noise(vec2(a.z * .021, t * .11)) * 2.4;
    float d = sin(run + lag) + .42 * sin(run * 1.9 - t * .6 + a.z * .03) + (b.w > 0. ? (noise(vec2(a.z * .085, a.y * 2.2 - t * .75)) - .5) * 1.7 : 0.);
    p += b.xy * a.w * w * (d * (.42 + .55 * wind) - (wind - .45) * .9); p.x -= w * a.w * (.35 * wind + .16 * cos(run + lag)); if (b.w < 0.) lit = 1. + .13 * min(w, 1.) * cos(run + lag + .7); }
  else if (k == ${STEM}) { /* a: kök, ağırlık, güç; b: orta, boy, sıra */
    float wind = gust(b.xy), r = -a.w * ((wind - .4) * .085 + sin(t * (1.05 + .2 * sin(b.w * 2.)) + b.w * 2.4) * .014 * (.6 + wind)) + shove(b.xy) / b.z * .8, nod = -a.w * sin(t * 1.5 + b.w * 1.7 - a.z * 1.6) * .012 * (.4 + wind);
    p = a.xy + turn(at - a.xy, r * pow(a.z, .8) + nod * a.z * a.z); g = gust(at); }
  else if (k == ${SPIN}) p = a.xy + turn(at - a.xy, t * .42);
  else if (k == ${HUSK}) { /* a: orta, hız, ilk yaş; b: ömür, sıra */
    float age = t + a.w, lap = floor(age / b.x), own = hash(ivec2(int(lap), int(b.y) * 7 + 3)) - .5; age -= lap * b.x; if (lap < .5) own = 0.;
    vec2 c = vec2(a.x + (a.w - age) * a.z + own * 90., a.y + own * 110. + (${HORIZON + 26}. - a.y) * exp(-age / 3.6) + sin(age * .8 + b.y) * 9. - sin(a.w * .8 + b.y) * 9.); float grown = mix(.6, 1., smoothstep(0., 7., age));
    vec2 v = at - a.xy; v.y *= .72 + .28 * cos((age - a.w) * 1.3); p = c + turn(v, sin((age - a.w) * .62) * .32) * grown; show = smoothstep(0., 2.2, age); }
  else if (k == ${BIRD}) { vec2 v = at - a.xy; float beat = smoothstep(.5, .72, noise(vec2(t * .35, a.z * 9.))); v.y *= mix(1., .25 + .75 * cos(t * 7. + a.z), beat); p = a.xy + v + vec2(-54. * sin(t * .031 + a.z * .2), 13. * sin(t * .047 + a.z)); }
  else if (a.x > 0.) p += a.x * vec2(-2.4, .5) * (sin(t * 1.9 + at.x * .06) * .5 + gust(vec2(at.x, ${HORIZON + 60}.)) - .4);
  gl_Position = vec4(clip(p), 0., 1.); }`;
const PART_F = `${WIND}in vec2 uv; in float show; in float lit; in float g; out vec4 o; uniform sampler2D leafs; void main(){ vec4 c = texture(leafs, uv); o = vec4((g < 0. ? c.rgb : sunny(c.rgb, g)) * lit, c.a) * show; }`;

const near = (p: number[], pin: number[][]): number => { let best = Infinity; for (let i = 1; i < pin.length; i++) { const [ax, ay] = pin[i - 1] as [number, number], [bx, by] = pin[i] as [number, number], dx = bx - ax, dy = by - ay, k = Math.min(1, Math.max(0, ((p[0]! - ax) * dx + (p[1]! - ay) * dy) / (dx * dx + dy * dy))); best = Math.min(best, Math.hypot(p[0]! - ax - k * dx, p[1]! - ay - k * dy)); } return best; };
const ease = (a: number, b: number, x: number): number => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Bütün parçalar arkadan öne tek ağda; ağırlıklar burada bir kez hesaplanır. */
export function mesh(): { points: Float32Array<ArrayBuffer>; faces: Uint16Array<ArrayBuffer> } {
  const points: number[] = [], faces: number[] = [];
  const add = (name: string, cell: number, kind: number, of: (x: number, y: number) => number[]): void => {
    const [x0, y0, x1, y1, sx, sy] = BOXES[name] as [number, number, number, number, number, number], nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell), first = points.length / STRIDE;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + ((x1 - x0) * i) / nx, y = y0 + ((y1 - y0) * j) / ny; points.push(x, y, x - x0 + sx, y - y0 + sy, kind, ...of(x, y)); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = first + j * (nx + 1) + i; faces.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1); }
  };
  const middle = (name: string): [number, number] => { const [x0, y0, x1, y1] = BOXES[name] as [number, number, number, number]; return [(x0 + x1) / 2, (y0 + y1) / 2]; }, none = [0, 0, 0, 0, 0, 0, 0, 0];
  const wave = (name: string): void => { const d = WAVES[name]!, [ux, uy] = d.yon as [number, number]; add(name, CELL.wave, WAVE, (x, y) => { const far = near([x, y], d.pin), hem = d.etek ? 1 - ease(d.etek[0]!, d.etek[1]!, y) : 1; return [Math.min(1.15, (far / d.erim) ** 1.35) * hem, far / d.dalga, x * ux + y * uy, d.boy, ux, uy, d.hiz, d.golge ? -d.golge : d.tutam ?? 0]; }); };
  add('halka', CELL.still, STILL, () => none); ['kus1', 'kus2', 'kus3'].forEach((k, i) => add(k, CELL.still, BIRD, () => [...middle(k), i * 2.1 + 0.7, 0, 0, 0, 0, 0])); add('kanat', CELL.still, SPIN, () => [...plan.gobek, 0, 0, 0, 0, 0, 0]);
  ['kabuk1', 'kabuk2', 'kabuk3', 'kabuk4'].forEach((k, i) => { const [x, y] = middle(k), speed = 33 + i * 4, born = 11 + i * 2.5; add(k, 24, HUSK, () => [x, y, speed, born, (x + 90) / speed + born, i, 0, 0]); });
  wave('yele'); add('sabit', CELL.hair, STILL, (x, y) => [plan.tutamlar.reduce((sum, { yer: [cx, cy], cap, pay }) => sum + pay * Math.exp(-(((x - cx!) ** 2 + (y - cy!) ** 2) / cap ** 2)), 0), 0, 0, 0, 0, 0, 0, 0]); wave('kuyruk'); wave('pelerin');
  Object.entries(STEMS).sort(([, a], [, b]) => a.kok[1]! - b.kok[1]!).forEach(([name, d], i) => add(name, CELL.stem, STEM, (x, y) => [d.kok[0]!, d.kok[1]!, Math.min(1.2, Math.hypot(x - d.kok[0]!, y - d.kok[1]!) / d.boy), d.guc, ...middle(name), d.boy, i]));
  return { points: new Float32Array(points), faces: new Uint16Array(faces) };
}
/** Tarlanın tutamları, uzaktan yakına. */
export function tufts(): Float32Array<ArrayBuffer> {
  const out: number[] = [], mix = (i: number, k: number): number => TUFT.far[i]! + (TUFT.near[i]! - TUFT.far[i]!) * k, rough = (n: number): number => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  for (let y = TUFT.from, row = 0; y < H + TUFT.near[1] * 0.75; row++) { const k = Math.min(1, (y - TUFT.from) / (H - TUFT.from)), wide = mix(0, k), tall = mix(1, k); for (let x = -wide * rough(row), i = 0; x < W + wide; x += wide * 0.5, i++) { const a = rough(row * 91 + i), b = rough(row * 57 + i * 3 + 11); out.push(x, y + (a - 0.5) * mix(2, k) * 0.7, wide, tall * (0.85 + 0.3 * b), a, b); } y += mix(2, k); }
  return new Float32Array(out);
}

/** Yaylı ızgara: imleç geçerken iter, bırakınca buğday ağır ağır doğrulur. */
export class Breeze {
  readonly bend = new Float32Array(FIELD.cols * FIELD.rows); private readonly speed = new Float32Array(FIELD.cols * FIELD.rows); awake = false;
  /** Resim ölçüsünde yer ve hız (px, px/s). */
  blow(x: number, y: number, vx: number, vy: number): void {
    this.awake = true; for (let j = 0, i = 0; j < FIELD.rows; j++) for (let k = 0; k < FIELD.cols; k++, i++) { const dx = ((k + 0.5) / FIELD.cols) * W - x, dy = (HORIZON + ((j + 0.5) / FIELD.rows) * (H - HORIZON) - y) * 1.5, near = Math.exp(-(dx * dx + dy * dy) / FIELD.reach ** 2); if (near > 0.01) this.speed[i]! += near * FIELD.gain * (vx + Math.abs(vy) * 0.35 * Math.tanh(dx / 40)); }
  }
  step(dt: number): void {
    let most = 0; for (let i = 0; i < this.bend.length; i++) { const v = this.speed[i]! + (-FIELD.pull * this.bend[i]! - FIELD.drag * this.speed[i]!) * dt; this.speed[i] = v; const b = Math.min(FIELD.most, Math.max(-FIELD.most, this.bend[i]! + v * dt)); this.bend[i] = b; most = Math.max(most, Math.abs(b), Math.abs(v)); }
    if (most < 0.02) { this.awake = false; this.bend.fill(0); this.speed.fill(0); }
  }
}

const picture = async (name: string): Promise<ImageBitmap> => createImageBitmap(await (await fetch(`${film('canli/')}${name}.avif`)).blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' });

export class Living {
  private time = 0; private last = 0; private timer = 0; private on = false; private readonly breeze = new Breeze(); private readonly cam = [1, 1, 0, 0]; private view = { left: 0, top: 0, scale: 1 }; private hand: { x: number; y: number; t: number } | null = null; private readonly draw: () => void;
  private constructor(root: HTMLElement, private readonly still: HTMLImageElement, readonly canvas: HTMLCanvasElement, private readonly gl: WebGL2RenderingContext, back: ImageBitmap, leafs: ImageBitmap) {
    const program = (v: string, f: string): WebGLProgram => { const p = gl.createProgram()!; for (const [kind, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'gölgelendirici'); gl.useProgram(p); ['back', 'leafs', 'push'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(p, n), i)); return p; };
    const texture = (unit: number, load: () => void): WebGLTexture => { const x = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); load(); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; };
    const buffer = (data: AllowSharedBufferSource, where: number = gl.ARRAY_BUFFER): void => { gl.bindBuffer(where, gl.createBuffer()); gl.bufferData(where, data, gl.STATIC_DRAW); }, field = (at: number, size: number, stride: number, from: number, each = 0): void => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, from * 4); gl.vertexAttribDivisor(at, each); };
    const sky = program(BACK_V, BACK_F), wheat = program(TUFT_V, TUFT_F), parts = program(PART_V, PART_F), where = [sky, wheat, parts].map((p) => ({ p, t: gl.getUniformLocation(p, 't'), cam: gl.getUniformLocation(p, 'cam') }));
    texture(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, back)); texture(1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, leafs)); texture(2, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, FIELD.cols, FIELD.rows, 0, gl.RED, gl.FLOAT, this.breeze.bend)); back.close(); leafs.close();
    const plain = gl.createVertexArray(), field1 = gl.createVertexArray(), all = gl.createVertexArray(), blades = tufts(), { points, faces } = mesh(), strip: number[] = []; for (let i = 0; i <= TUFT.segments; i++) strip.push(-1, i / TUFT.segments, 1, i / TUFT.segments);
    gl.bindVertexArray(field1); buffer(new Float32Array(strip)); field(0, 2, 2, 0); buffer(blades); field(1, 4, 6, 0, 1); field(2, 2, 6, 4, 1);
    gl.bindVertexArray(all); buffer(points); field(0, 2, STRIDE, 0); field(1, 2, STRIDE, 2); field(2, 1, STRIDE, 4); field(3, 4, STRIDE, 5); field(4, 4, STRIDE, 9); buffer(faces, gl.ELEMENT_ARRAY_BUFFER);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const use = (i: number, vao: WebGLVertexArrayObject): void => { const u = where[i]!; gl.useProgram(u.p); gl.uniform1f(u.t, this.time); gl.uniform4fv(u.cam, this.cam); gl.bindVertexArray(vao); };
    this.draw = () => { gl.viewport(0, 0, canvas.width, canvas.height); use(0, plain); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); use(1, field1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, strip.length / 2, blades.length / 6); use(2, all); gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0); };
    new ResizeObserver(() => { this.frame(); this.draw(); }).observe(canvas); this.frame(); this.draw();
    root.addEventListener('pointermove', (e) => this.touch(e), { passive: true }); root.addEventListener('pointerleave', () => { this.hand = null; }); canvas.addEventListener('webglcontextlost', () => { this.run(false); canvas.remove(); });
  }
  static async open(root: HTMLElement): Promise<Living | null> {
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return null; canvas.setAttribute('aria-hidden', 'true');
    const zone = root.querySelector('.zemin')!, [back, leafs] = await Promise.all([picture('altlik-arka'), picture('altlik-ust')]); zone.append(canvas); return new Living(root, zone.querySelector('img')!, canvas, gl, back, leafs);
  }
  /** Tuval düz resmin kırpmasını (object-fit: cover, object-position) birebir izler. */
  private frame(): void {
    const { canvas } = this, w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; const scale = Math.max(w / W, h / H), [ox, oy] = getComputedStyle(this.still).objectPosition.split(' ').map((v) => parseFloat(v) / 100) as [number, number], left = (w - W * scale) * ox, top = (h - H * scale) * oy, dense = Math.min(devicePixelRatio, SHARP, SHARP / scale); this.view = { left, top, scale };
    canvas.width = Math.round(w * dense); canvas.height = Math.round(h * dense); this.cam.splice(0, 4, (2 * scale) / w, (-2 * scale) / h, (2 * left) / w - 1, 1 - (2 * top) / h);
  }
  private touch(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect(), { left, top, scale } = this.view, x = (e.clientX - r.left - left) / scale, y = (e.clientY - r.top - top) / scale, was = this.hand; this.hand = { x, y, t: e.timeStamp }; if (!was || !this.on) return; const dt = Math.max(8, e.timeStamp - was.t) / 1000; if (dt < 0.2) this.breeze.blow(x, y, (x - was.x) * Math.min(1, dt * 60) / dt, (y - was.y) * Math.min(1, dt * 60) / dt);
  }
  run(on: boolean): void { if (on === this.on) return; this.on = on; if (!on) { cancelAnimationFrame(this.timer); return; } this.last = performance.now(); this.timer = requestAnimationFrame((n) => this.tick(n)); }
  private tick(now: number): void {
    this.timer = requestAnimationFrame((n) => this.tick(n)); if (now - this.last < FRAME - 2) return; const dt = Math.min(LONGEST, Math.max(0, (now - this.last) / 1000)); this.last = now; this.time += dt; const { gl, breeze } = this;
    if (breeze.awake) { breeze.step(dt); gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, FIELD.cols, FIELD.rows, gl.RED, gl.FLOAT, breeze.bend); } this.draw();
  }
}
