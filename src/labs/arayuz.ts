/**
 * Arayüz denemesi, sahte veriyle: lab.html?lab=arayuz&view=oyun&zemin=acik|koyu&dil=tr|en&boy=375x812&azalt=1
 * view: acilis | oyun | savas | bolge | konusma | harita | duraklat | ayar | foto | afis | dokunmatik
 */
import * as THREE from 'three';
import type { GameContext, Lab, RegionId, Terrain, Weapon } from '../contracts';
import { DIALOGUE } from '../story/dialogue';
import { initialState, objective } from '../story/machine';
import { VOICES } from '../story/npcs';
import { NO_BAG, Ui, createModel, type Finale, type Screen, type UiModel } from '../ui';
import { REGIONS, REGION_CENTERS } from '../ui/horizon';
import { markVisited } from '../ui/map';

const PAINT = /* glsl */ `
varying vec2 vUv; uniform float dark; uniform float aspect;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }
float ridge(float x,float y,float tall,float s){ return y+tall*(fbm(vec2(x*s,s*3.7))-.5)*2.; }
vec3 world(vec2 p){
  vec3 top=mix(vec3(.30,.50,.74),vec3(.075,.085,.20),dark), mid=mix(vec3(.62,.75,.82),vec3(.20,.17,.36),dark), low=mix(vec3(1.,.88,.66),vec3(.42,.30,.45),dark);
  float y=p.y; vec3 c=mix(low,mid,smoothstep(.36,.62,y)); c=mix(c,top,smoothstep(.55,1.,y));
  float cl=fbm(vec2(p.x*1.7,y*3.4)+vec2(3.,1.)), up=fbm(vec2(p.x*1.7+.05,y*3.4+.16)+vec2(3.,1.));
  vec3 lit=mix(vec3(1.,.96,.86),vec3(.40,.34,.56),dark), shd=mix(vec3(.62,.66,.80),vec3(.13,.11,.27),dark);
  c=mix(c,mix(shd,lit,clamp(.5+(cl-up)*5.,0.,1.)),smoothstep(.47,.62,cl)*smoothstep(.36,.5,y));
  float a=ridge(p.x,.42,.13,2.1); if(y<a) c=mix(mix(vec3(.60,.70,.86),vec3(.20,.18,.38),dark),mix(vec3(.93,.95,.98),vec3(.33,.30,.50),dark),smoothstep(.09,.0,a-y)*step(.5,fbm(p*vec2(16.,7.))));
  a=ridge(p.x,.335,.07,2.8); if(y<a) c=mix(mix(vec3(.42,.53,.42),vec3(.10,.12,.25),dark),mix(vec3(.66,.70,.44),vec3(.15,.16,.31),dark),fbm(p*vec2(14.,26.)));
  a=ridge(p.x,.25,.06,1.3); if(y<a) c=mix(mix(vec3(.80,.60,.26),vec3(.11,.10,.22),dark),mix(vec3(1.,.85,.50),vec3(.20,.17,.30),dark),clamp(fbm(p*vec2(20.,9.))*1.5-.2+(y-.1)*1.2,0.,1.));
  return c;
}
void main(){
  vec2 p=vec2(vUv.x*aspect,vUv.y); vec3 col=world(p);
  for(int l=0;l<3;l++){
    float n=l==0?16.:l==1?34.:66.; vec2 g=floor(p*n), at=p; float best=-1.;
    for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){
      vec2 cell=g+vec2(i,j), o=(cell+vec2(h1(cell),h1(cell+9.1)))/n; float pr=h1(cell+3.7);
      float t=o.y<.30?1.35+.4*vn(o*9.):.5*(fbm(o*3.)-.5)*3.; vec2 d=(p-o)*n; d=vec2(d.x*cos(t)+d.y*sin(t),d.y*cos(t)-d.x*sin(t));
      float hair=vn(vec2(d.x*.8+pr*40.,d.y*17.)); float m=smoothstep(1.75,1.2,abs(d.x)+hair*.7)*smoothstep(.52,.34,abs(d.y)+hair*.12);
      if(m>.5&&pr>best&&(l<2||pr>.45)){ best=pr; at=o; }
    }
    if(best>=0.) col=world(at)*(.93+.14*h1(at*77.));
  }
  gl_FragColor=vec4(pow(col,vec3(2.2)),1.);
  #include <colorspace_fragment>
}`;
const PANORAMA_W = 4096, PANORAMA_H = 1300, HEADING_SHIFT = 0.16;

/** Göğü bir kez boyar, sonra yalnız kaydırır; böylece ölçülen süre arayüzün süresidir. */
function backdrop(ctx: GameContext, dark: boolean, aspect: number): (heading: number) => void {
  const target = new THREE.WebGLRenderTarget(PANORAMA_W, PANORAMA_H, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.MirroredRepeatWrapping }), quad = new THREE.PlaneGeometry(2, 2), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const paint = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: { dark: { value: dark ? 1 : 0 }, aspect: { value: PANORAMA_W / PANORAMA_H } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: PAINT }));
  ctx.renderer.setRenderTarget(target); ctx.renderer.render(paint, flat); ctx.renderer.setRenderTarget(null);
  const map = target.texture;
  map.repeat.set((aspect * PANORAMA_H) / PANORAMA_W, 1);
  ctx.scene.background = map;
  return (heading) => { map.offset.x = 0.3 + heading * HEADING_SHIFT; };
}

const bump = (x: number, z: number, cx: number, cz: number, r: number, tall: number): number => tall * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
const wave = (x: number, z: number, s: number): number => Math.sin(x * s + 1.7 * Math.sin(z * s * 0.7)) * Math.cos(z * s * 0.9 + Math.sin(x * s * 1.3));
const terrain: Pick<Terrain, 'heightAt' | 'waterAt'> = {
  heightAt(x, z) {
    const crags = (cx: number, cz: number, r: number): number => bump(x, z, cx, cz, r, 1) * (70 + 95 * Math.abs(wave(x, z, 0.021)) + 45 * wave(x, z, 0.047));
    const river = 34 * Math.exp(-(((x - 330 - 90 * Math.sin(z * 0.006)) / 46) ** 2)) * (z < 596 ? 1 : 0);
    return 24 + 13 * wave(x, z, 0.0085) + 5 * wave(x, z, 0.023) + bump(x, z, 0, 0, 190, 46) + crags(-574, 214, 300) + crags(112, -688, 280) + crags(784, -608, 210) + bump(x, z, -524, -336, 300, 22) - bump(x, z, 822, 452, 330, 120) - bump(x, z, 558, -152, 210, 92) - bump(x, z, 948, 8, 260, 80) - river;
  },
  waterAt: () => 0,
};
const ROUTE: RegionId[] = ['goldenfield', 'observatory', 'windteeth', 'observatory', 'mirrorcove'];
function travel(cells: Uint8Array): void {
  const ease = 60;
  for (let leg = 1; leg < ROUTE.length; leg++) for (let i = 0; i <= ease; i++) {
    const a = REGION_CENTERS[ROUTE[leg - 1]!], b = REGION_CENTERS[ROUTE[leg]!], u = i / ease, reach = leg === ROUTE.length - 1 ? 0.62 : 1;
    markVisited(cells, a.x + (b.x - a.x) * u * reach + 70 * Math.sin(u * 7 + leg), a.z + (b.z - a.z) * u * reach + 60 * Math.cos(u * 6 + leg));
  }
}

/** Elle çekilmiş gibi: ilmekli tek çizgi. */
const lastLine = Array.from({ length: 160 }, (_, i) => { const t = i / 159; return { x: 300 + 420 * t - 74 * Math.sin(t * 9.2), y: 400 - 190 * Math.sin(t * 2.7) + 62 * Math.cos(t * 9.2) + 24 * Math.sin(t * 17) }; });
const finale: Finale = { line: lastLine, spells: ['staff.storm', 'staff.wind', 'bow.frost', 'sword.fire'], seconds: 5760, firstLine: 'wind', date: new Date(2025, 5, 14, 19, 30) };

type Drive = (m: UiModel, t: number, ui: Ui) => void;
const SPELL_SECONDS = 3.2;
const cooling = (t: number, at: number): number => (t < at ? 0 : Math.max(0, 1 - (t - at) / SPELL_SECONDS));
const wander: Drive = (m, t) => { m.player.heading = 0.12 + 0.3 * Math.sin(t * 0.22); m.player.z = 446 - t * 3; };
const weaponAt = (t: number): Weapon => (t < 6 ? 'staff' : t < 9 ? 'sword' : 'bow');
const holdTab = (t: number, from: number, to: number, held: { on: boolean }): void => {
  const on = t >= from && t < to;
  if (on !== held.on) { held.on = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: 'Tab', cancelable: true })); }
};

const play = (): Drive => {
  const tab = { on: false };
  return (m, t, ui) => {
    wander(m, t, ui);
    m.weapon = weaponAt(t); m.cooldowns[0] = cooling(t, 1.6); m.cooldowns[2] = cooling(t, 2.4); m.cooldowns[1] = cooling(t, 9.6);
    m.mana = 100 - 22 * m.cooldowns[0] - 30 * m.cooldowns[2] - 20 * m.cooldowns[1]; m.grand = Math.min(1, 0.4 + t * 0.06);
    holdTab(t, 10.4, 13, tab);
  };
};
const fight: Drive = (m, t, ui) => {
  wander(m, t, ui);
  const blows = Math.min(8, Math.floor(t / 1.1));
  m.combat = true; m.weapon = weaponAt(t + 3); m.guardian = t > 0.4 ? { name: VOICES.sentinel!, hp: 1 - blows * 0.115 } : null;
  m.hp = t < 2 ? 100 : t < 4.5 ? 71 : t < 8 ? 46 : 21; m.mana = 34 + 9 * Math.sin(t);
  m.cooldowns = [cooling(t, 1.2), cooling(t, 2.6), cooling(t, 0.2), 0]; m.affordable[3] = t > 6; m.grand = Math.min(1, t * 0.17);
};
const talk = (): Drive => {
  let step = 0;
  const cues: [number, (m: UiModel, ui: Ui) => void][] = [
    [0.2, (m) => { m.talk = { lines: DIALOGUE['goldenfield.hounds']!, murmur: false }; }],
    ...[4, 4.2, 8, 8.2, 12, 12.2].map((at): [number, (m: UiModel, ui: Ui) => void] => [at, (_, ui) => { ui.root.dispatchEvent(new CustomEvent('advance')); }]),
    [13, (m) => { m.talk = { lines: DIALOGUE['enter.goldenfield']!, murmur: true }; }],
  ];
  return (m, t, ui) => { wander(m, t, ui); while (step < cues.length && t >= cues[step]![0]) cues[step++]![1](m, ui); };
};
const enter = (ctx: GameContext): Drive => {
  let last = -1;
  return (m, t, ui) => { wander(m, t, ui); const i = Math.floor(t / 5); if (i !== last) { last = i; ctx.events.emit('region:enter', { region: REGIONS[(i + 1) % REGIONS.length]! }); } };
};
const still = (screen: Screen): Drive => (m, t) => { if (t < 0.1) m.screen = screen; };

const lab: Lab = {
  duration: 18,
  async start({ ctx, setView, query }) {
    const view = query.get('view') ?? 'oyun', touch = view === 'dokunmatik', canvas = ctx.renderer.domElement;
    const [w, h] = (query.get('boy') ?? (touch ? '375x812' : `${innerWidth}x${innerHeight}`)).split('x').map(Number) as [number, number];

    const frame = document.createElement('div'), fit = Math.min(1, innerWidth / w, innerHeight / h);
    Object.assign(frame.style, { position: 'absolute', left: '50%', top: '50%', width: `${w}px`, height: `${h}px`, overflow: 'hidden', transform: `translate(-50%, -50%) scale(${fit})` });
    canvas.parentElement!.append(frame); frame.append(canvas);
    ctx.renderer.setSize(w, h); setView([0, 2, 0], [0, 2, -1]);
    const turn = backdrop(ctx, query.get('zemin') === 'koyu', w / h);

    const model = createModel({
      start() {}, toTitle() {}, screen() {}, settings() {}, talkDone() {}, photo() {}, move() {}, look() {}, press() {}, bag: NO_BAG,
      capture: () => new Promise((done) => { ctx.renderer.render(ctx.scene, ctx.camera); canvas.toBlob((b) => done(b!), 'image/png'); }),
    });
    model.settings.lang = query.get('dil') === 'en' ? 'en' : 'tr'; model.settings.reducedMotion = query.has('azalt');
    Object.assign(model, { screen: view === 'acilis' ? 'title' : 'play', touch, hasSave: query.has('kayit'), objective: objective(initialState()), goalAt: { x: 90, z: 306 }, finale });
    if (view === 'harita') { Object.assign(model, { player: { x: 350, z: 140, heading: 2.3 }, goalAt: { x: 632, z: 302 } }); travel(model.visited); }

    const ui = new Ui(frame, model);
    await ui.init({ ...ctx, terrain: { ...ctx.terrain, ...terrain } });
    const drives: Record<string, () => Drive> = {
      acilis: () => (m, t) => { m.loading = Math.min(1, t / 3); }, oyun: play, dokunmatik: play, savas: () => fight, konusma: talk, bolge: () => enter(ctx),
      harita: () => still('map'), duraklat: () => still('pause'), ayar: () => still('settings'), foto: () => still('photo'), afis: () => still('poster'),
    };
    const drive = (drives[view] ?? play)();
    return { update: (dt, time) => { drive(model, time, ui); turn(model.player.heading); ui.update(dt); } };
  },
};
export default lab;
