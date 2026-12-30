import { ShaderMaterial, Vector4, type Texture } from 'three';
import type { GameContext } from '../../contracts';
import { FOG, LIGHT, NOISE, SHADOW } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const library = new WeakMap<GameContext, { refs: number; maps: Promise<Texture[]> }>();

export function acquire(ctx: GameContext) {
  let entry = library.get(ctx);
  if (!entry) {
    entry = { refs: 0, maps: Promise.all(['iplik', 'yuz'].map(name =>
      ctx.loadTexture(`${import.meta.env.BASE_URL}models/halk/${name}.webp`, { srgb: false }))) };
    library.set(ctx, entry);
  }
  entry.refs++;
  return {
    maps: entry.maps,
    release() {
      if (--entry.refs === 0) {
        library.delete(ctx);
        void entry.maps.then(maps => maps.forEach(map => map.dispose()), () => {});
      }
    },
  };
}

export function paint(maps: Texture[], index: number, ember: boolean) {
  const face = new Vector4(index % 8, Math.floor(index / 8), 0, 0);
  const material = new ShaderMaterial({
    vertexColors: true,
    uniforms: {
      ...paintUniforms,
      cloth: { value: maps[0] }, portraits: { value: maps[1] },
      face: { value: face }, ember: { value: ember ? 1 : 0 },
    },
    vertexShader: `
      #include <skinning_pars_vertex>
      varying vec2 st;
      varying vec3 pigment, n, at;
      void main() {
        mat4 skin = getBoneMatrix(skinIndex.x) * skinWeight.x;
        if(skinWeight.y>0.) skin += getBoneMatrix(skinIndex.y) * skinWeight.y;
        if(skinWeight.z>0.) skin += getBoneMatrix(skinIndex.z) * skinWeight.z;
        if(skinWeight.w>0.) skin += getBoneMatrix(skinIndex.w) * skinWeight.w;
        skin = bindMatrixInverse * skin * bindMatrix;
        st = uv;
        pigment = color.rgb;
        n = mat3(modelMatrix) * mat3(skin) * normal;
        vec4 pt = modelMatrix * (skin * vec4(position, 1.));
        at = pt.xyz;
        gl_Position = projectionMatrix * viewMatrix * pt;
      }`,
    fragmentShader: `
      uniform sampler2D cloth, portraits;
      uniform vec4 face;
      uniform float ember;
      varying vec2 st;
      varying vec3 pigment, n, at;
      ${NOISE}${LIGHT}${SHADOW}${FOG}
      void main() {
        vec3 N = normalize(n), V = cameraPosition - at;
        float far = length(V);
        V /= far;
        float light = dot(N, uSunDir), skin = step(.75, min(st.x, st.y));
        float wash = .58*smoothstep(-.33,.12,light)+.42*max(light,0.);
        float edge = 1.-abs(dot(N,V));
        vec3 c;
        vec3 glow = vec3(0.);
        if(min(st.x,st.y)>.75){
          vec2 local = ((st-.75)*4.-.015)/.97;
          float page = local.y>.75 ? face.w : face.z;
          vec2 cell = (clamp(local,.006,.994)+face.xy+vec2(0.,4.*page))/vec2(8.,16.);
          c = textureGrad(portraits,vec2(cell.x,1.-cell.y),dFdx(st)*vec2(.515,-.258),dFdy(st)*vec2(.515,-.258)).rgb;
          glow = ember*vec3(.84,.29,.03)*smoothstep(.39,.63,c.g)*smoothstep(.27,.43,c.r-c.b);
          wash = .36+.64*wash;
          c *= mix(vec3(.85,.81,.89),vec3(1.,.98,.95),wash);
        } else {
          vec3 ink = texture2D(cloth,vec2(st.x,1.-st.y)).rgb;
          vec3 dye = mix(vec3(.86,.87,1.06), vec3(1.06,1.01,.94), wash);
          c = pigment * dye * (ink.r/.695);
          c = mix(c,vec3(.99,.73,.36),ink.g);
          c = mix(c,vec3(.27,.119,.14),ink.b);
          glow = vec3(.63,.17,.023)*smoothstep(.78,.96,pigment.r)*step(pigment.b,.29);
        }
        c *= 1.-.36*smoothstep(.59,.98,edge)*(1.-.5*skin);
        // Işık dünyanın ışığıdır: güneş, gölge, sis ve şimşek kahramanla aynı yerden gelir.
        float shade = sunShadow(at, N, far, vec2(0.), hash12(gl_FragCoord.xy)*6.283);
        vec3 pigmentLit = pow(max(c,vec3(0.)),vec3(2.2))*1.2;
        vec3 amb = mix(uAmbientGround, uAmbientSky, N.y*.5+.5), own = max(vec3(0.), mix(vec3(luma(pigmentLit)), pigmentLit, 1.18));
        vec3 painted = mix(own*mix(vec3(luma(amb)), amb, .45)*1.42, paintShade(pigmentLit, N, 1.), .14);
        painted += pigmentLit*uSunColor*wash*mix(.5*skin, 1., shade)*.31;
        float behind = smoothstep(-.1,.75,dot(-V,uSunDir))*smoothstep(-.45,.35,light);
        painted += (pigmentLit*.8+.1)*uSunColor*smoothstep(.38,.85,edge)*behind*mix(.35,1.,shade)*.6;
        painted += flashLight(pigmentLit, N, at)+glow;
        gl_FragColor = vec4(paintFog(painted, at), 1.);
        #include <colorspace_fragment>
      }`,
  });
  return { material, face };
}