import * as T from 'three';
import type { Lab } from '../contracts';
import { NPCS } from '../story/npcs';
import { createPerson, type PersonView } from '../world/people';
import { clips, type Clip } from '../world/people/routines';

function paper() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const pen = canvas.getContext('2d')!;
  const g = pen.createRadialGradient(506, 347, 12, 510, 356, 700);
  g.addColorStop(0, '#fff0d3');
  g.addColorStop(.7, '#f4d7b2');
  g.addColorStop(1, '#d09a74');
  pen.fillStyle = g;
  pen.fillRect(0, 0, 1024, 768);
  const pixels = pen.getImageData(0, 0, 1024, 768);
  let seed = 157;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = Math.imul(seed, 16807);
    const ink = seed / 2147483648 * 8;
    for (let j = 0; j < 3; j++) pixels.data[i + j] += ink;
  }
  pen.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

const lab: Lab = {
  duration: 24,
  async start(host) {
    const { ctx, query } = host;
    const view = query.get('view') ?? 'sergi';
    if (view === 'koy') {
      const { default: village } = await import('./yerlesim');
      const x = Number(query.get('x') ?? -2), z = Number(query.get('z') ?? 586);
      query.set('bak', [x + 1.2, z + 3, 1.32, x, z, 1].join(','));
      const scene = await village.start(host);
      const speed = 1.1;
      const actors = ['tibb', 'oda', 'rukka', 'pelda'].map((id, i) => {
        const npc = NPCS.find(person => person.id === id)!;
        const body = createPerson(npc, ctx);
        const position = body.object.position;
        const walking = i < 2;
        const pose: PersonView = { position, yaw: 0, speed: walking ? speed : 0, talking: 0,
          routine: npc.routine[0], time: 0, clip: walking ? 'walk' : i === 2 ? 'hammer' : 'work' };
        ctx.scene.add(body.object);
        return { body, pose };
      });
      await Promise.all(actors.map(person => person.body.ready));
      const tour = query.has('gez');
      const pairOffset = tour ? 2.4 : 1.08;
      const eyes: [number, number, number] = [0,0,0], target: [number, number, number] = [0,0,0];
      function track(t: number) {
        const work = t >= 1.3;
        const cx = x + (work ? pairOffset : -pairOffset);
        const cz = z + (work ? -.2 : (t-1)*speed);
        const floor = ctx.terrain.heightAt(cx,cz);
        const angle = .55 * Math.cos(3*t);
        const distance = work ? 2.87 : 2.44;
        eyes[0] = cx + distance*Math.sin(angle);
        eyes[1] = floor + 1.32 + .36*Math.sin(t*4);
        eyes[2] = cz + distance*Math.cos(angle);
        target[0] = cx;
        target[1] = floor + (work ? 1.11 : .97);
        target[2] = cz;
        host.setView(eyes,target,51);
      }
      for (const { body } of actors) body.object.getObjectByName('near')!.castShadow = true;
      const update = (dt: number, t: number) => {
        for (let i = 0; i < actors.length; i++) {
          const { body, pose } = actors[i];
          const px = x + (i < 2 ? -pairOffset : pairOffset) + (i%2 ? .54 : -.54);
          const pz = z + (i < 2 ? (t - 1) * pose.speed : -.2);
          pose.position.set(px, ctx.terrain.heightAt(px, pz), pz);
          pose.yaw = body.object.rotation.y = Math.PI + (i === 2 ? -.6 : i === 3 ? -1.3 : .35);
          pose.time = t;
          body.update(dt, pose);
        }
        if (tour) track(t);
        scene.update(dt, t);
      };
      update(0, 0);
      return { ...scene, update, reset() { scene.reset?.(); update(0, 0); } };
    }
    const group = query.get('people') ?? 'human';
    const id = query.get('id') ?? 'oda';
    const ids = query.get('ids')?.split(',');
    const people = ids ? ids.map(key => NPCS.find(npc => npc.id === key)!) : NPCS.filter(npc => view === 'dizi' ? npc.people === group : view !== 'kisi' || npc.id === id);
    if (!people.length) throw new Error('Bilinmeyen id ya da halk');
    if (view === 'sergi' && !ids) people.sort((a,b) => a.people.localeCompare(b.people));
    if (query.has('count')) people.splice(Number(query.get('count')));
    const count = Math.max(1, people.length);
    const cols = view === 'sergi' ? Math.min(8, Math.ceil(count / Math.round(Math.sqrt(count / 2)))) : count;
    const rows = Math.ceil(count / cols);
    const portrait = view === 'portre';
    const spacing = Number(query.get('gap') ?? (portrait ? .77 : 1.17)), height = portrait ? .85 : 2.26;
    const aspect = innerWidth / innerHeight;
    const frame = Math.max(rows * height, (cols * spacing + (view === 'dizi' ? .39 : 0)) / aspect) / Number(query.get('zoom') ?? 1);
    const camera = new T.OrthographicCamera(-frame * aspect / 2, frame * aspect / 2, frame / 2, -frame / 2, .1, 64);
    camera.position.set(0, Number(query.get('focus') ?? 1.04), 16);
    ctx.camera.position.set(0, 1, Number(query.get('distance') ?? 4));
    const stage = query.get('stage') !== 'off';
    ctx.scene.background = stage ? paper() : new T.Color('#edcca6');
    const shade = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `varying vec2 v;
        void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 v;
        void main(){ gl_FragColor=vec4(.29,.19,.26,.52*pow(max(0.,1.-dot(v,v)),2.)); }`,
    });
    const floor = new T.InstancedMesh(new T.PlaneGeometry(1.17, .125), shade, people.length);
    if (stage && !portrait) ctx.scene.add(floor);
    const override = query.get('clip') as Clip;
    const cast = people.map((npc, i) => {
      const body = createPerson(npc, ctx);
      const position = body.object.position;
      position.x = (i % cols - (cols - 1) / 2) * spacing;
      position.y = ((rows - 1) / 2 - Math.floor(i / cols)) * height;
      floor.setMatrixAt(i, new T.Matrix4().makeTranslation(position.x, position.y, -.72));
      const angles = query.get('yaw')?.split(',');
      const yaw = Math.PI + Number(angles?.[i] ?? angles?.[0] ?? -.25);
      const pose: PersonView = {
        position, yaw, time: 0, talking: Number(override?.startsWith('talk') ?? false),
        speed: override === 'walk' ? 1.24 : 0,
        clip: clips.includes(override) ? override : query.has('slot') ? undefined : 'idle',
        routine: npc.routine[Number(query.get('slot') ?? 0)],
      };
      body.object.rotation.y = yaw;
      ctx.scene.add(body.object);
      return { body, pose };
    });
    await Promise.all(cast.map(actor => actor.body.ready));
    if (portrait) {
      const anchor = new T.Vector3();
      for (const { body } of cast) {
        body.object.getObjectByName('head')!.getWorldPosition(anchor);
        body.object.position.y = camera.position.y - anchor.y;
      }
    }
    function update(dt: number, time: number) {
      for (let i = 0; i < cast.length; i++) {
        const entry = cast[i];
        entry.pose.time = time;
        entry.body.update(dt, entry.pose);
      }
    }
    const reset = () => update(0, 0);
    reset();
    return { update, reset, render() { ctx.renderer.render(ctx.scene, camera); } };
  },
};
export default lab;