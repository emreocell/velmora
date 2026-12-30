/** Camsırt'ın malzemeleri: tebeşir ve deri ortak boyayla, karın yıldızlı ayna, yüzgeç ucu ışık geçiren cam. */
import { AdditiveBlending, Color, FrontSide, type MeshLambertMaterial, ShaderMaterial, type Texture, Vector2 } from 'three';
import { paintMaterial } from '../../render/paintMaterial';
import { FOG, LIGHT } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

export interface SkinUniforms { /** 0..1 uyanış ışığı. */ uGlass: { value: number } }

const once = (source: string, from: string, to: string): string => { if (!source.includes(from)) throw new Error(`gölgelendiricide yok: ${from}`); return source.replace(from, to); };

/** `pay` dokusu: rg teğet normal, b > .5 cam payı, b < .5 yıldız payı. */
export function skinMaterial(map: Texture, pay: Texture, own: SkinUniforms): MeshLambertMaterial {
  const m = paintMaterial({ map, normalMap: pay, space: 'object', brush: 0.55, brushScale: 1.4, rim: 0.7 }), base = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.normalScale = new Vector2(1, 1);
  m.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, own);
    s.fragmentShader = once(once(once(s.fragmentShader, 'void main() {', 'uniform float uGlass;\nvoid main() {'), '#include <normal_fragment_maps>', /* glsl */`
      vec4 share = texture2D(normalMap, vNormalMapUv); vec2 tilt = share.xy * 2. - 1.;
      normal = normalize(tbn * vec3(tilt * normalScale, sqrt(max(.05, 1. - dot(tilt, tilt)))));
      float glassy = smoothstep(.06, .6, share.b * 2. - 1.), starry = smoothstep(.05, .32, 1. - share.b * 2.);
      float star = smoothstep(.42, .95, 1. - share.b * 2.);`), 'vec3 outgoingLight = painted + totalEmissiveRadiance;', /* glsl */`
      float fresnel = pow(1. - clamp(dot(paintN, paintV), 0., 1.), 3.); vec3 mirror = reflect(-paintV, paintN);
      vec3 sky = skyTone(normalize(vec3(mirror.x, abs(mirror.y) + .02, mirror.z)), abs(mirror.y));
      // Karın: göğü tutan koyu ayna; yıldızlar kendi ışığıyla kırpışır.
      float blink = .75 + .25 * sin(uTime * 1.7 + vnoise(vPaintAt.xz * 1.3 + vPaintAt.y) * 40.);
      painted = mix(painted, painted * .5 + sky * (.05 + .6 * fresnel), starry * (.6 + .4 * uGlass));
      painted += albedo * starry * (.45 + 1.1 * uGlass) + (albedo + .25) * star * blink * (2.4 + 2.6 * uGlass);
      // Cam: gün ışığını arkadan geçirir, kenarda göğü tutar.
      float behind = pow(clamp(dot(-paintV, uSunDir) * .5 + .5, 0., 1.), 2.);
      painted += glassy * (albedo * uSunColor * (.1 + .35 * behind) * (.4 + .6 * sunlit) + sky * (.06 + .5 * fresnel) + albedo * uGlass * .5);
      float glint = pow(max(0., dot(reflect(-paintV, paintN), uSunDir)), 90.) * sunlit;
      painted += uSunColor * glint * (glassy * .9 + starry * .35);
      vec3 outgoingLight = painted + totalEmissiveRadiance;`);
  };
  m.customProgramCacheKey = () => `${key}-camsirt`;
  return m;
}

/** Göz: ıslak parıltı ve uyanınca içten yanan iris. */
export function eyeMaterial(map: Texture, own: SkinUniforms): MeshLambertMaterial {
  const m = paintMaterial({ map, space: 'object', brush: 0.12, rim: 0 }), base = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, own);
    s.fragmentShader = once(once(s.fragmentShader, 'void main() {', 'uniform float uGlass;\nvoid main() {'), 'vec3 outgoingLight = painted + totalEmissiveRadiance;', /* glsl */`
      float wet = 1. - smoothstep(.06, .11, length(vMapUv - vec2(.0625, .9375)) ), high = smoothstep(.35, .75, paintN.y);
      vec3 mirror = reflect(-paintV, paintN); painted *= mix(1., .6, high * wet);
      painted += wet * (skyTone(normalize(vec3(mirror.x, abs(mirror.y) + .05, mirror.z)), abs(mirror.y)) * .05 + uSunColor * .7 * smoothstep(.9, .93, dot(paintN, normalize(paintV + vec3(0, .85, 0)))));
      painted += albedo * wet * (.12 + .3 * uGlass);
      vec3 outgoingLight = painted + totalEmissiveRadiance;`);
  };
  m.customProgramCacheKey = () => `${key}-camsirt-goz`;
  return m;
}

/** Mantar ve mektup; ışığı şişenin payından alır. */
export function paperMaterial(own: SkinUniforms): MeshLambertMaterial {
  const m = paintMaterial({ vertexColors: true, space: 'object', brush: 0.6, brushScale: 0.4 }), base = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    base(s, r); Object.assign(s.uniforms, own);
    s.vertexShader = once(once(s.vertexShader, 'void main() {', 'attribute vec2 aBottle; varying float vLight;\nvoid main() {'), '#include <begin_vertex>', '#include <begin_vertex>\nvLight = aBottle.y * smoothstep(.95, .6, position.y);');
    s.fragmentShader = once(once(s.fragmentShader, 'void main() {', 'varying float vLight; uniform float uGlass;\nvoid main() {'), 'vec3 outgoingLight = painted + totalEmissiveRadiance;', `painted += albedo * vec3(1.9, 1.15, .5) * vLight * (.8 + uGlass);
      vec3 outgoingLight = painted + totalEmissiveRadiance;`);
  };
  m.customProgramCacheKey = () => `${key}-camsirt-ic`;
  return m;
}

/** Şişe camı: rengi payından, ortasındaki ışık bakış doğrusunun çekirdeğe uzaklığından. */
export function bottleMaterial(own: SkinUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...paintUniforms, ...own, uTones: { value: [new Color(0.07, 0.19, 0.11), new Color(0.2, 0.085, 0.025), new Color(0.17, 0.27, 0.24)] } },
    transparent: true, depthWrite: false, side: FrontSide,
    vertexShader: /* glsl */`
      attribute vec2 aBottle; varying vec3 vWorld, vN, vLocal, vRay; varying vec2 vBottle;
      void main() {
        mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.);
        vWorld = w.xyz; vN = normalize(mat3(m) * normal); vLocal = position; vBottle = aBottle;
        vRay = (w.xyz - cameraPosition) * mat3(m) / dot(m[1].xyz, m[1].xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vWorld, vN, vLocal, vRay; varying vec2 vBottle; uniform vec3 uTones[3]; uniform float uGlass, uTime;
      float vnoise(vec2 p) { return .5 + .5 * sin(p.x * 3.1 + sin(p.y * 2.3)); }
      ${FOG}${LIGHT}
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vWorld), r = reflect(-v, n), ray = normalize(vRay);
        vec3 tone = uTones[int(vBottle.x + .5)]; float edge = pow(1. - clamp(dot(n, v), 0., 1.), 2.);
        float lit = .35 + .65 * smoothstep(-.3, .6, dot(n, uSunDir));
        vec3 c = tone * (uAmbientSky * 1.2 + uSunColor * .3 * lit) * (1. - .75 * smoothstep(.25, .8, edge));
        // Boyacının iki dik fırça parlaması.
        vec3 side = normalize(cross(v, vec3(0, 1, 0))); float across = dot(n, side);
        float shine = smoothstep(.07, .03, abs(across - .52 - .02 * sin(vLocal.y * 30.))) * smoothstep(.06, .12, vLocal.y) * smoothstep(.62, .5, vLocal.y) + .5 * smoothstep(.035, .015, abs(across + .66)) * smoothstep(.5, .4, vLocal.y);
        c += skyTone(normalize(vec3(r.x, abs(r.y) + .03, r.z)), abs(r.y)) * (.05 + .3 * edge) + (uSunColor * .16 + .06) * shine;
        vec3 off = vec3(0, .3, 0) - vLocal; float gap = length(off - ray * dot(off, ray)), beat = .9 + .1 * sin(uTime * 2.3 + vWorld.x * 3. + vWorld.z);
        float glow = vBottle.y * beat * (exp(-gap * gap * 700.) * 2.4 + exp(-gap * gap * 70.) * .55) * (1. + .7 * uGlass) * smoothstep(.8, .55, vLocal.y);
        c += vec3(1.9, 1.05, .38) * glow;
        float a = clamp(.6 + .38 * edge + .5 * shine + glow * .7 + .25 * smoothstep(.12, 0., vLocal.y), 0., .97);
        gl_FragColor = vec4(paintFog(c, vWorld), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Işıklı şişenin çevresindeki hale; mektup şişeleri uzaktan bununla bulunur. */
export function haloMaterial(own: SkinUniforms): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...paintUniforms, ...own }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec2 aBottle; varying vec2 vAt; varying float vLight; uniform float uTime;
      void main() {
        vec4 c = viewMatrix * modelMatrix * instanceMatrix * vec4(0, .35, 0, 1); float size = length(instanceMatrix[1].xyz);
        vAt = position.xy * 2.; vLight = aBottle.y * (.85 + .15 * sin(uTime * 1.9 + instanceMatrix[3].x));
        c.xyz += normalize(-c.xyz) * size * .4; c.xy += position.xy * size * 2.6; gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt; varying float vLight; uniform float uGlass;
      void main() { float r = length(vAt), k = max(0., 1. - r); gl_FragColor = vec4(vec3(1., .58, .2) * k * k * k * vLight * vLight * (.55 + .8 * uGlass), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
