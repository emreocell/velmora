/** Suskun'un malzemeleri: iç ışıklı su, yırtık perde, ıslak mektup, çekirdeğin halesi. */
import { AdditiveBlending, DoubleSide, FrontSide, Matrix4, type MeshLambertMaterial, ShaderMaterial, type Texture, Vector3, Vector4 } from 'three';
import { FOG, LIGHT, NOISE, SHADOW } from '../../render/glsl';
import { paintMaterial } from '../../render/paintMaterial';
import { paintUniforms } from '../../render/uniforms';
import { TONES } from './tones';

const once = (source: string, from: string, to: string): string => { if (!source.includes(from)) throw new Error(`gölgelendiricide yok: ${from}`); return source.replace(from, to); };

export const makeOwn = () => ({
  /** Çekirdeğin yeri; gövdenin kendi uzayında ve dünyada. */ uHeart: { value: new Vector3(0, 1.372, -0.05) }, uHeartAt: { value: new Vector3() },
  uDeep: { value: TONES.none.deep.clone() }, uWater: { value: TONES.none.water.clone() }, uHue: { value: TONES.none.glow.clone() },
  uWasDeep: { value: TONES.none.deep.clone() }, uWasWater: { value: TONES.none.water.clone() },
  /** Yeni rengin göğüsten yayıldığı yarıçap, m. */ uSpread: { value: 9 },
  /** Ateş, ayaz, rüzgâr, yıldırım payı. */ uKind: { value: new Vector4() },
  /** Gerisinde kaldığı hız, gövdenin uzayında, m/sn. */ uLag: { value: new Vector3() },
  /** Kâğıtlar: x içeri çekiliş, y saçılış, z yeniden sarılış, w yere düşüş. */ uSheets: { value: new Vector4(0, 0, 1, 0) },
  /** x erime, y silinme, z çekirdeğin gücü, w yeni vuruş. */ uBody: { value: new Vector4(0, 0, 1, 0) },
  uSeed: { value: 0 },
  /** Sıkıştırılmış köşeden metreye. */ uRest: { value: new Matrix4() },
});
export type HushUniforms = ReturnType<typeof makeOwn>;

const OWN = /* glsl */`
uniform vec3 uHeart, uHeartAt, uDeep, uWater, uHue, uWasDeep, uWasWater, uLag; uniform vec4 uKind, uSheets, uBody; uniform float uSpread, uSeed; uniform mat4 uRest;`;
/** Suyun içinde salınma ve dağılırken eriyip yayılma; ikisi de gövdenin uzayındadır. */
const MOVE = /* glsl */`
vec3 swayed(vec3 p, float loose, float id) {
  float t = uTime * 1.25 + uSeed * 3.7 + id * 19.;
  vec3 trail = -uLag * .13 * loose; trail.y += length(uLag.xz) * .07 * loose;
  return p + trail + vec3(sin(t + p.y * 5.5), .4 * sin(t * .8 + p.x * 7.), cos(t * .87 + p.y * 4.6)) * .042 * loose;
}
vec3 melted(vec3 p) {
  float m = uBody.x, high = clamp(p.y / 1.85, 0., 1.), drop = smoothstep(high * .35, .55 + high * .45, m);
  float r = length(p.xz) + 1e-3, a = atan(p.z, p.x), pool = (.3 + .55 * high) * (.8 + .2 * sin(a * 3. + uSeed) + .1 * sin(a * 7. + 2.)); p.xz *= mix(1., pool * smoothstep(0., .16, r) / r, drop); p.xz += vec2(sin(p.y * 21. + uTime * 5.), cos(p.y * 17. + uTime * 4.)) * .025 * m * (1. - drop);
  p.y = mix(p.y, .012 + .035 * (1. - high), drop); return p;
}`;

const SKINNED = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec4 _pay; uniform float uTime; ${OWN}${MOVE}`;
const PLACE = /* glsl */`
  vec3 objectNormal = normal; vec3 transformed = position;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>`;

/** Suyun ortak boyası: derin gövde, kenarda ışık, iki dik fırça parlaması, göğün yansıması, içeriden vuran çekirdek. */
const WATER = /* glsl */`
uniform float uTime; ${NOISE}${LIGHT}${SHADOW}${FOG}${OWN}
varying vec3 vWorld, vN, vRest; varying vec4 vPay;
struct Wet { vec3 color; float edge, shine, heart; };
vec3 bright(vec3 c) { return c / max(.4, max(c.r, max(c.g, c.b))); }
Wet wetPaint(vec3 n, vec3 v, float body) {
  Wet w; float turned = smoothstep(uSpread, uSpread - .35, distance(vRest, uHeart) + (vnoise(vRest.xy * 14.) - .5) * .25);
  vec3 deep = mix(uWasDeep, uDeep, turned), water = mix(uWasWater, uWater, turned), glow = uHue;
  float facing = clamp(dot(n, v), 0., 1.), flow = vnoise(vRest.xy * vec2(21., 6.) + vec2(0, uTime * .55 + uSeed)), fine = vnoise(vRest.xy * vec2(60., 17.) + vec2(uSeed, uTime * .8));
  w.edge = pow(1. - facing, 2.2);
  float sun = landShade(vWorld), lit = smoothstep(-.25, .75, dot(n, uSunDir) + (flow - .5) * .5) * sun;
  vec3 light = uAmbientSky * 1.25 + uSunColor * .36 * lit;
  vec3 c = mix(deep, water, clamp(.1 + .5 * w.edge + .42 * lit * (.5 + flow) + .22 * smoothstep(.5, .75, flow), 0., 1.)) * light;
  // Işık gövdenin arkasından da süzülür.
  c += water * uSunColor * .12 * pow(clamp(dot(-v, uSunDir) * .5 + .5, 0., 1.), 3.) * sun;
  c += mix(bright(water), vec3(.8), .3) * light * (.3 * smoothstep(.5, .92, w.edge + (fine - .5) * .22));
  vec3 side = normalize(cross(v, vec3(0, 1, 0))); float across = dot(n, side), wob = (fine - .5) * .16;
  w.shine = smoothstep(.09, .02, abs(across - .46 + wob * 1.6)) * smoothstep(.5, .68, flow) + .4 * smoothstep(.05, .015, abs(across + .62 + wob)) * smoothstep(.52, .66, fine);
  vec3 r = reflect(-v, n); c += skyTone(normalize(vec3(r.x, abs(r.y) + .03, r.z)), abs(r.y)) * (.05 + .34 * w.edge);
  w.shine += .9 * smoothstep(.93, .985, dot(r, uSunDir) + (fine - .5) * .04) * sun;
  c += (uSunColor * .2 + .16) * w.shine;
  // Çekirdek: bakış doğrusunun ona en yakın geçtiği yer kadar parlar.
  vec3 ray = -v, off = uHeartAt - vWorld; float gap = length(off - ray * dot(off, ray)), beat = .88 + .12 * sin(uTime * 2.6 + uSeed * 5.) ;
  w.heart = (exp(-gap * gap * 1400.) * 1.5 + exp(-gap * gap * 170.) * .42 + exp(-gap * gap * 14.) * .07) * beat * uBody.z * body;
  // Göğüsten kollara dağılan ışık damarları.
  float vein = smoothstep(.055, .0, abs(vnoise(vRest.xy * 11. + vRest.z * 9. + uSeed) - .5)) * exp(-distance(vRest, uHeart) * 6.5);
  c += glow * (w.heart + vein * .7 * uBody.z * body);
  // Kor çatlağı, kırağı, yaprak yeşili ışık, altın yıldırım çizgisi.
  float crack = smoothstep(.04, .0, abs(vnoise(vRest.xy * vec2(15., 8.) + vRest.z * 13.) - .5)), low = smoothstep(.75, .1, vRest.y);
  c += glow * uKind.x * turned * (crack * (.35 + .5 * sin(uTime * 3. + vRest.y * 9.)) * (.35 + low) + .22 * low * w.edge);
  float rime = smoothstep(.5, .72, vnoise(vRest.xy * 34. + vRest.z * 20.) * .6 + vnoise(vRest.xy * 90.) * .25 + n.y * .28);
  c = mix(c, vec3(.78, .9, 1.) * (uAmbientSky * 1.1 + uSunColor * .3 * lit), uKind.y * turned * rime * .5);
  c += glow * uKind.z * turned * .2 * smoothstep(.62, .8, vnoise(vec2(vRest.y * 9. - uTime * 1.6, vRest.x * 22.)));
  float arc = smoothstep(.022, .0, abs(vnoise(vRest.xy * vec2(9., 13.) + floor(uTime * 7. + uSeed) * 7.3) - .5)) * step(.45, fract(uTime * 1.7 + uSeed * .3));
  c += vec3(1.9, 1.35, .6) * uKind.w * turned * arc * .9;
  c += glow * uBody.w * (.25 + w.edge) * .8;
  w.color = c; return w;
}`;

/** Beden, yüz, başlık ve cam kıymıkları. En yakın yüzey derinliğe yazılır; iç yüzler üst üste binmez. */
export function waterMaterial(own: HushUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...paintUniforms, ...own }, transparent: true, depthWrite: true, side: FrontSide,
    vertexShader: `${SKINNED}
      varying vec3 vWorld, vN, vRest; varying vec4 vPay;
      void main() {${PLACE}
        if (_pay.w > .9) {
          // Kıymıklar göğsün çevresinde ağır ağır döner; kâğıtlarla birlikte içeri çekilir.
          float a = uTime * (.16 + .1 * _pay.x) + _pay.x * 40., s = sin(a), c = cos(a); vec3 o = transformed - uHeart;
          transformed = uHeart + mix(vec3(o.x + .02 * s, o.y + .035 * c, o.z + .03 * s), vec3(o.x * c - o.z * s, o.y, o.x * s + o.z * c) * .45, uSheets.x) * (1. + 2.2 * uSheets.y);
        } else transformed = swayed(transformed, _pay.y * .22, .3);
        transformed = melted(transformed); objectNormal = normalize(mix(objectNormal, vec3(0, 1.4, 0), smoothstep(.1, .5, uBody.x)));
        vec4 w = modelMatrix * vec4(transformed, 1.); vWorld = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal); vRest = (uRest * vec4(position, 1.)).xyz; vPay = _pay;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${WATER}
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vWorld); float face = step(.2, vPay.w) * step(vPay.w, .5), hood = step(.5, vPay.w) * step(vPay.w, .8), glass = step(.9, vPay.w);
        Wet w = wetPaint(n, v, 1. - glass); vec3 c = w.color; float a = .8 + .18 * w.edge;
        if (face > .5) {
          // Koyu, ağızsız yüz; içeride iki ışık.
          c = mix(uDeep * (uAmbientSky + .15) + uWater * .16 * smoothstep(1.76, 1.66, vRest.y), c * .8, smoothstep(.25, .9, w.edge)); vec2 q = vec2(abs(vRest.x) - .0285, vRest.y - 1.727); q.y += q.x * .25;
          float lid = length(q * vec2(1., 1.75)), front = smoothstep(-.03, -.06, vRest.z), blink = smoothstep(.0, .06, abs(fract(uTime * .19 + uSeed * .37) - .5));
          c += (uHue * .5 + .5) * front * (smoothstep(.0125, .006, lid) * 1.7 * blink + exp(-lid * lid * 2600.) * .45) * (.55 + .45 * uBody.z);
          a = .96;
        }
        if (hood > .5) { a = mix(.7, .95, w.edge) + .3 * w.shine; if (vPay.z > .5) { c *= .45; a = .8; } }
        if (glass > .5) { c = mix(c, mix(bright(uWater), vec3(.8), .4) * (uAmbientSky + uSunColor * .2) * .7, .2 + .5 * vPay.z * vPay.z); a = .5 + .45 * vPay.z; }
        a = clamp(a + w.heart * .5, 0., 1.) * (1. - uBody.y); if (a < .02) discard;
        gl_FragColor = vec4(paintFog(c, vWorld), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Omuzdan ve bacakların ardından inen perde; ucu damla damla yırtılır. */
export function veilMaterial(own: HushUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...paintUniforms, ...own }, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: `${SKINNED}
      varying vec3 vWorld, vN, vRest; varying vec4 vPay; varying vec2 vCloth;
      void main() {${PLACE}
        transformed = swayed(transformed, _pay.y * 1.35, _pay.x); vec3 o = transformed - uHeart;
        transformed.xz -= o.xz * uSheets.x * .28 * _pay.y; transformed.xz += normalize(o.xz + 1e-3) * uSheets.y * .4 * _pay.y;
        // Etek ve su birikintisi yerde kalır; beden yükselse de su yerden kopmaz.
        vRest = (uRest * vec4(position, 1.)).xyz; float pool = step(.25, _pay.w), film = step(.75, _pay.w), low = pool * max(film, smoothstep(.3, .85, _pay.z)), t = uTime * 1.1 + uSeed * 3.;
        vec3 lies = vRest - uLag * vec3(.06, 0, .06) * _pay.z; lies.xz *= 1. + .035 * sin(t + atan(vRest.x, vRest.z) * 2.) * _pay.z + .7 * uBody.x * film;
        transformed = mix(transformed, lies, low); transformed.y = max(transformed.y, .012 * pool);
        transformed = mix(melted(transformed), transformed, film); objectNormal = normalize(mix(objectNormal, vec3(0, 1.4, 0), max(film, smoothstep(.1, .5, uBody.x))));
        vec4 w = modelMatrix * vec4(transformed, 1.); vWorld = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal); vPay = _pay; vCloth = uv;
        vec4 eye = viewMatrix * w; gl_Position = projectionMatrix * eye;
        // Yere serili su kum dalgasına gömülmesin: yalnız derinliği öne alınır.
        vec4 near = projectionMatrix * (eye - vec4(normalize(eye.xyz) * .12 * low, 0.)); gl_Position.z = near.z / near.w * gl_Position.w;
      }`,
    fragmentShader: `${WATER} varying vec2 vCloth;
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), v = normalize(cameraPosition - vWorld);
        float id = vPay.x * 31., pool = step(.25, vPay.w), film = step(.75, vPay.w), wide = mix(9., 15., pool);
        // Damlayan dil dil uç.
        float tongue = vnoise(vec2(vCloth.x * wide + id, uSeed)), drip = vnoise(vec2(vCloth.x * wide * 3.1 + id, 4.)), end = mix(.62 + .36 * smoothstep(.2, .75, tongue) + .06 * drip, .84 + .18 * smoothstep(.15, .8, tongue), pool), side = min(vCloth.x, 1. - vCloth.x) * mix(1., .55, pool) - .035 * vnoise(vec2(vCloth.y * 9., id));
        if (film > .5) { float turn = vCloth.x * 6.2832; end = .8 + .22 * vnoise(vec2(cos(turn), sin(turn)) * 2.6 + id + uSeed); side = 1.; }
        float left = min(end - vCloth.y, side); if (left < 0.) discard;
        Wet w = wetPaint(n, v, .25); float rim = smoothstep(.035, .006, left), fold = smoothstep(.45, .7, vnoise(vec2(vCloth.x * 26. + id, vCloth.y * 2.5 - uTime * .12)));
        vec3 c = w.color + mix(bright(uWater), vec3(.8), .3) * (uAmbientSky * .8 + uSunColor * .2) * (rim * mix(.32, .16, pool) + fold * .08);
        float a = (.24 + .3 * smoothstep(.15, .85, vCloth.y) + .36 * w.edge + .16 * fold + .4 * rim + .3 * w.shine) * mix(1., smoothstep(0., .14, side), pool) * smoothstep(0., .08, vCloth.y + .03) * (1. - uBody.y);
        // Sığ su: ayaklardan yayılan ince halkalar, ışıklı kıyı.
        if (film > .5) { float ring = smoothstep(.12, .0, abs(fract(vCloth.y * 2.6 - uTime * .22 + fold * .1) - .5)) * smoothstep(1., .5, vCloth.y); c += bright(uWater) * (uAmbientSky + uSunColor * .2) * ring * .12; a = (.34 + .3 * smoothstep(.1, .0, left) + .16 * ring) * (1. - uBody.y); }
        if (a < .01) discard;
        gl_FragColor = vec4(paintFog(c, vWorld), min(a, .95));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Mektup şeritleri: çekilişte sarmal çizip göğse girer, saçılır, yeniden dolanır; dağılınca yere serilir. */
export function sheetMaterial(map: Texture, own: HushUniforms): MeshLambertMaterial {
  const m = paintMaterial({ map, side: DoubleSide, space: 'object', brush: 0.12, brushScale: 0.35, rim: 0.6, through: 0.5 }), base = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, own);
    s.vertexShader = once(once(s.vertexShader, 'void main() {', `attribute vec4 _pay; varying vec4 vPay; varying vec2 vSheet; varying float vNear; ${s.vertexShader.includes('uniform float uTime') ? '' : 'uniform float uTime;'}${OWN}${MOVE}\nvoid main() {`), '#include <skinning_vertex>', /* glsl */`#include <skinning_vertex>
      {
        float id = _pay.x, word = _pay.w, rnd = fract(id * 47.31), angle = rnd * 6.283, end = _pay.z; vec3 rest = (uRest * vec4(position, 1.)).xyz, o;
        transformed = swayed(transformed, _pay.y, id);
        // İçeri: önce uçlar kalkar, sonra şerit göğse sarmal çizer.
        float pull = smoothstep(rnd * .3, .62 + rnd * .3, uSheets.x + (end - .5) * .16), lift = sin(pull * 3.1416);
        o = transformed - uHeart; float turn = pull * pull * (2.6 + rnd * 1.6), c = cos(turn), q = sin(turn); o = vec3(o.x * c - o.z * q, o.y, o.x * q + o.z * c);
        o.xz *= 1. + .55 * lift; transformed = uHeart + o * (1. - pull * .97);
        // Dışarı: her şerit kendi yönünde fırlar.
        float fly = uSheets.y; if (fly > 0.) { vec3 way = vec3(cos(angle), .1 + .35 * rnd, sin(angle)); float spin = fly * (5. + rnd * 7.); vec3 k = (rest - uHeart) * .8 * smoothstep(0., .25, fly); k.xy = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * k.xy; transformed = uHeart + k + way * (1. - (1. - fly) * (1. - fly)) * (2.1 + rnd); transformed.y -= fly * fly * 1.1; }
        // Dağılış: şeritler ayrılıp salınarak iner, kuma yayılır.
        float fall = smoothstep(rnd * .25, .72 + rnd * .28, uSheets.w), rock = sin(uTime * 2.2 + id * 30.) * (1. - fall) * uSheets.w;
        if (word < .5) { vec3 lying = vec3(transformed.x * 1.5 + cos(angle) * .75 * fall, .045 + rnd * .04, transformed.z * 1.5 + sin(angle) * .75 * fall + (transformed.y - 1.) * .55); transformed = mix(transformed, lying, fall) + vec3(cos(angle), 0, sin(angle)) * (rock * .16 + .25 * sin(fall * 3.1416)); }
        else {
          // Söz: en son iner, önünde durur.
          float down = smoothstep(.12, .95, uSheets.w), sway = sin(down * 11.) * (1. - down); vec3 k = rest - uHeart, flat_ = vec3(k.x, .0, k.y);
          transformed = mix(uHeart, vec3(.12, .07, -.62), vec3(down, down, down)) + mix(k, flat_, down) * smoothstep(0., .1, uSheets.w) * 1.15 + vec3(sway * .22, sway * k.x * 2., 0);
        }
        vPay = _pay; vSheet = uv; vNear = max(pull * (1. - step(.0001, uSheets.y)), word * .1);
      }`);
    s.fragmentShader = once(once(once(s.fragmentShader, 'void main() {', `varying vec4 vPay; varying vec2 vSheet; varying float vNear;${OWN}\nvoid main() {`), '#include <map_fragment>', /* glsl */`
      {
        float id = vPay.x * 63., along = vSheet.x * 2., wordy = step(.5, vPay.w), row = floor(mod(id + .5, 4.));
        // Yırtık kenar ve uç; saçılırken lif lif erir.
        float gnaw = vnoise(vec2(along * 80., id)) * .035 + smoothstep(.72, .95, vnoise(vec2(along * 17., id + 9.))) * .16, side = min(vSheet.y, 1. - vSheet.y) - gnaw * mix(1., .35, wordy);
        float jag = vnoise(vec2(vSheet.y * 5. + id, id)) * .6 + vnoise(vec2(vSheet.y * 14. + id, 3.)) * .4, end = min(1. - vPay.z, vPay.z + .02) - jag * mix(.05 + .05 * vPay.y, .03, wordy);
        float grown = uSheets.z * 1.15 - vPay.z - .12 * jag; if (min(side, end) < 0. || (wordy < .5 && grown < 0.) || (wordy > .5 && uSheets.w < .02)) discard;
        // Kopan şerit sayfa sayfa bölünür.
        if (wordy < .5 && uSheets.w + uSheets.y > .12 && fract(along * 4.4 + id + jag * .1) < .16) discard;
        if (uSheets.y > .55 && vnoise(vSheet * vec2(60., 6.) + id) < (uSheets.y - .55) * 2.4) discard;
        // Yazı yakından okunur; uzakta kâğıdın kendi rengine karışır, şerit temiz kalır.
        vec2 page = vec2(vSheet.x + id * .137, (row + .98 - .96 * vSheet.y * mix(1., 3.4, wordy)) * .25); float afar = smoothstep(.016, .042, fwidth(vSheet.y));
        diffuseColor.rgb = mix(texture2D(map, page).rgb, textureLod(map, page, 5.).rgb * 1.06, afar * .88);
        float wet = smoothstep(.45, 1., vPay.y) * .4; diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.33)) * vec3(1.03, 1., .93), .35) * 1.35;
        diffuseColor.rgb *= mix(vec3(1.), vec3(.7, .78, .8), wet) * (1. - .36 * smoothstep(.08, .0, min(side, end))) * (.93 + .07 * smoothstep(0., .3, side));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(.8, .9, 1.), .25), uKind.y * .7); diffuseColor.rgb *= 1. - uKind.x * .75 * smoothstep(.1, .0, min(side, end)) ;
      }`), 'vec3 outgoingLight = painted + totalEmissiveRadiance;', /* glsl */`
      float heartNear = exp(-dot(vPaintWorld - uHeartAt, vPaintWorld - uHeartAt) * 16.);
      painted += (albedo * .6 + .1) * uHue * (heartNear * .26 * uBody.z + vNear * 1.1); painted += uHue * uKind.x * .5 * smoothstep(.93, 1., vPay.z);
      vec3 outgoingLight = painted + totalEmissiveRadiance;`);
  };
  m.customProgramCacheKey = () => `${key}-suskun`;
  return m;
}

/** Çekirdeğin halesi; kâğıtlar içeri çekilirken büyür ve çevresinde daralan halkalar uzaktan okunur. */
export function haloMaterial(own: HushUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...paintUniforms, ...own }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 vAt; uniform float uTime; ${OWN}
      void main() { vec4 c = viewMatrix * vec4(uHeartAt, 1.); vAt = position.xy * 2.; c.xyz += normalize(-c.xyz) * .22; c.xy += position.xy * (1.1 + 2.1 * uSheets.x); gl_Position = projectionMatrix * c; }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt; uniform float uTime; ${OWN}
      void main() {
        float r = length(vAt), k = max(0., 1. - r), a = atan(vAt.y, vAt.x), pull = uSheets.x, size = 1.1 + 2.1 * pull;
        float core = exp(-r * r * size * size * 90.) * (.28 + 1.2 * pull), soft = k * k * k * (.07 + .42 * pull);
        float ray = pow(.5 + .5 * sin(a * 7. + uTime * .7 + uSeed), 6.) * k * k * (.12 + .5 * pull) * (.7 + .3 * sin(a * 3. - uTime));
        float fray = .5 + .5 * sin(a * 3. + uTime * 1.1) * sin(a * 5. - uTime * .7 + uSeed), ring = pull * smoothstep(.16, .0, abs(fract(r * 1.5 + uTime * 1.2 + fray * .09) - .5)) * smoothstep(.95, .4, r) * smoothstep(.1, .3, r) * .3 * fray * fray;
        gl_FragColor = vec4(uHue * (core + soft + ray + ring) * uBody.z * (1. - uBody.y), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Çevresindeki küçük şeyler: damla, kor, kar yıldızı, yel çizgisi, şimşek. Tek örgü, hepsi köşe gölgelendiricisinde yürür. */
export function moteMaterial(own: HushUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...paintUniforms, ...own }, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; varying vec2 vAt; varying vec4 vSeed; varying float vLife; varying vec3 vWorld; uniform float uTime; ${OWN}
      void main() {
        float a = aSeed.x * 6.283, t = fract(uTime * (.16 + .2 * aSeed.y) + aSeed.z), some = dot(uKind, vec4(1.)), up = uKind.x + uKind.z;
        float side = aSeed.x > .5 ? 1. : -1.; vec3 p, drop = vec3(side * (.14 + .2 * aSeed.y), .85 * (1. - t * t) * (.4 + aSeed.w * .8), .08 + .2 * (aSeed.z - .5));
        vec3 air = vec3(cos(a) * (.2 + .2 * aSeed.y), mix(1.05 + aSeed.w * .55, 1.2 + aSeed.w * .4 + (t - .5) * mix(-.3, 1., up), 1.), sin(a) * (.16 + .16 * aSeed.y));
        air.xz += vec2(sin(uTime * 1.3 + aSeed.w * 20.), cos(uTime * 1.1 + aSeed.z * 20.)) * .05; if (uKind.z > .5) { float g = a + uTime * (1.4 + aSeed.y); air = vec3(cos(g) * (.34 + .1 * aSeed.y), .15 + aSeed.w * 1.4, sin(g) * (.34 + .1 * aSeed.y)); }
        p = mix(drop, air, some); vLife = smoothstep(0., .15, t) * smoothstep(1., .75, t); vLife = mix(vLife, mix(vLife, 1., uKind.y * .8), some);
        p = mix(p, uHeart, uSheets.x * smoothstep(0., 1., fract(t + uSheets.x)) * .9);
        float gone = uBody.x; if (gone > 0.) { float f = clamp(gone * 2.2 - aSeed.w * .35, 0., 1.); p = vec3(cos(a) * f * (.4 + aSeed.y), (.4 + 1.1 * aSeed.z) + f * (1.4 * aSeed.w + .5) - f * f * 2.9, sin(a) * f * (.4 + aSeed.y)); p.y = max(p.y, .02); vLife = (1. - some * .5) * step(.001, f) * (1. - smoothstep(.8, 1., f)); }
        float size = mix(.022 + .02 * aSeed.y, dot(uKind, vec4(.05 + .05 * aSeed.y, .055 + .075 * aSeed.w, .11, .3)), some * step(gone, 0.) + step(.0001, gone) * some * .3);
        vec4 w = modelMatrix * vec4(p, 1.); vWorld = w.xyz; vec4 c = viewMatrix * w; float r = uKind.y * uTime * (.4 * side) + a * uKind.y + uKind.w * (aSeed.y - .5) * 1.6, co = cos(r), si = sin(r); vec2 q = position.xy * mix(vec2(1.), vec2(2.6, .5), uKind.z);
        c.xy += mat2(co, si, -si, co) * q * size; vAt = position.xy * 2.; vSeed = aSeed; gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt; varying vec4 vSeed; varying float vLife; varying vec3 vWorld; uniform float uTime; ${NOISE}${FOG}${LIGHT}${OWN}
      void main() {
        vec2 p = vAt; float r = length(p); vec4 c = vec4(0);
        float none = 1. - dot(uKind, vec4(1.)), drop = smoothstep(.5, .4, length(vec2(p.x, p.y + .15) * vec2(1.25, 1. - .35 * p.y)));
        c += none * vec4((uWater * 1.4 + .25 * smoothstep(.3, .0, length(p - vec2(-.12, .1)))) * (uAmbientSky + uSunColor * .3), drop * .85);
        vec2 f = p; f.x += .22 * sin(f.y * 4. + uTime * 9. + vSeed.x * 20.) * (f.y + 1.) * .5; float flame = smoothstep(.0, .22, .42 * (1. - f.y) * smoothstep(-1., -.35, f.y) - abs(f.x));
        c += uKind.x * vec4(mix(vec3(1.7, .25, .03), vec3(2.6, 1.3, .3), flame * smoothstep(.4, -.6, f.y)), flame);
        float s = abs(mod(atan(p.y, p.x) + .5236, 1.0472) - .5236); vec2 e = vec2(cos(s), sin(s)) * r; float arm = smoothstep(.055, .02, e.y) * step(e.x, .92), twig = smoothstep(.05, .015, abs(e.y - (e.x - .45) * .9)) * step(.45, e.x) * step(e.x, .72) + smoothstep(.05, .015, abs(e.y - (e.x - .22) * .9)) * step(.22, e.x) * step(e.x, .42);
        c += uKind.y * vec4(vec3(.85, .95, 1.05) * (uAmbientSky + uSunColor * .3), clamp(arm + twig, 0., 1.) * .95);
        float wisp = smoothstep(.16 * (1. - p.x * p.x), 0., abs(p.y - .45 * sin(p.x * 2.4 + vSeed.x * 9.)));
        c += uKind.z * vec4(uHue * .8, wisp * .7);
        float tick = floor(uTime * 9. + vSeed.x * 13.), bend = (vnoise(vec2(p.y * 3.2 + tick * 7., vSeed.y * 30.)) - .5) * .8 + (vnoise(vec2(p.y * 11. + tick * 3., 8.)) - .5) * .25, bolt = smoothstep(.06, .01, abs(p.x - bend)) * smoothstep(1., .6, abs(p.y)), haze = exp(-abs(p.x - bend) * 9.) * smoothstep(1., .3, abs(p.y));
        c += uKind.w * step(.62, fract(tick * .381 + vSeed.z)) * vec4(mix(vec3(.9, .45, 1.6), vec3(2.8, 2.1, 1.1), bolt), max(bolt, haze * .4));
        c.a *= vLife * (1. - uBody.y); if (c.a < .01) discard;
        gl_FragColor = vec4(paintFog(c.rgb / max(1., none + dot(uKind, vec4(1.))), vWorld), c.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
