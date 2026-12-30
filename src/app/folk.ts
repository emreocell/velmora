import type { Mesh, Object3D } from 'three';
import type { GameContext } from '../contracts';
import type { NpcBodyMaker } from '../game';
import { NPCS } from '../story/npcs';
import { createPerson } from '../world/people';
import { acquire } from '../world/people/paint';

/** Gölgeyi yalnız yakın model düşürür. */
const NEAR = 'near', HANDS = ['handL', 'handR'];

/** Halkın gerçek gövdeleri: gelince yerine oturur, uzaklaşınca bırakılır. */
export async function openFolk(ctx: GameContext): Promise<NpcBodyMaker> {
  // Ortak dokular oyun boyunca elde kalır; köyden çıkıp girince yeniden inmez.
  await acquire(ctx).maps;
  let first = true;
  return (npc) => {
    // İlk kişinin malzemesi bırakılmaz: köy boşalınca gölgelendirici silinip dönüşte yeniden derlenmesin.
    const kept = first;
    first = false;
    const person = createPerson(npc, ctx), { object } = person;
    const palms: Object3D[] = [];
    let loading = true, tall: number | undefined;
    object.name = `kisi-${npc.id}`;
    void person.ready.then(() => {
      const near = object.getObjectByName(NEAR) as Mesh | undefined;
      if (!near) return;
      near.castShadow = true;
      for (const name of HANDS) { const palm = object.getObjectByName(name); if (palm) palms.push(palm); }
      near.geometry.computeBoundingBox();
      tall = near.geometry.boundingBox!.max.y;
    }).finally(() => { loading = false; });
    return {
      object,
      get tall() { return tall; },
      get loading() { return loading; },
      update: (dt, v) => { object.position.copy(v.position); object.rotation.y = v.yaw; person.update(dt, v); },
      hands: (out) => { for (const [i, palm] of palms.entries()) palm.getWorldPosition(out[i]!); },
      dispose: () => { if (kept) object.removeFromParent(); else person.dispose(); },
    };
  };
}

/** Açılıştan sonra boş anlarda bütün modelleri tarayıcı belleğine indirir. */
export const folkFiles = (): string[] => NPCS.map((npc) => `${import.meta.env.BASE_URL}models/halk/${npc.id}.glb`);
