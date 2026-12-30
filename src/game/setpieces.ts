/**
 * Hikâyenin yerinde duran, kimsenin söz etmediği eşyaları: Oda'nın masasındaki bardaklar ve ejderhanın yattığı yerdeki çiçekler.
 *
 * **Sözleşme:** yer bir çapadır, `stage` hikâyenin o andaki hâlini sayıyla söyler (null: ortada yok). Gövde `SetPieceBody` yüzünü uygular;
 * sayı değişince yeniden kurulur, `fresh` oyuncunun gözü önünde değiştiğini bildirir.
 */
import { Vector3, type Object3D } from 'three';
import type { GameContext, RegionId } from '../contracts';
import type { Journey } from './journey';
import { standOn, type Places } from './places';
import { makeBloom } from './standin/bloom';
import { makeTea } from './standin/tea';

export interface SetPieceBody { readonly object: Object3D; update?(dt: number, time: number): void; dispose(): void }
export type SetPieceMaker = (ctx: GameContext, stage: number, at: Vector3, fresh: boolean) => SetPieceBody;
interface SetPiece { region: RegionId; anchor: string; /** Bu uzaklıkta kurulur, m. */ shown: number; stage(j: Journey): number | null; make: SetPieceMaker }

export const SET_PIECES: Readonly<Record<'tea' | 'bloom', SetPiece>> = {
  // İkinci bardak: dolapta kalır; gök tamamlanınca masada üç bardak vardır.
  tea: { region: 'goldenfield', anchor: 'tea', shown: 120, stage: (j) => (j.has('sky.complete') ? 3 : 2), make: makeTea },
  bloom: { region: 'ashcrown', anchor: 'last-guardian-crown', shown: 420, stage: (j) => (j.has('sky.complete') ? 1 : null), make: makeBloom },
};

export class SetPieces {
  private readonly list: { piece: SetPiece; at: Vector3; stage: number | null; body: SetPieceBody | null }[];

  constructor(private readonly host: { ctx: GameContext; places: Places; journey: Journey; make?: Partial<Record<keyof typeof SET_PIECES, SetPieceMaker>> }) {
    const { ctx, places, make } = host;
    this.list = (Object.entries(SET_PIECES) as [keyof typeof SET_PIECES, SetPiece][]).flatMap(([id, piece]) => { const place = places.anchor(piece.region, piece.anchor); return place ? [{ piece: { ...piece, make: make?.[id] ?? piece.make }, at: standOn(ctx, place, new Vector3()), stage: null, body: null }] : []; });
  }
  /** Ortadaki parçaların hâli. */
  stageOf(id: keyof typeof SET_PIECES): number | null { return this.list.find((s) => s.piece.anchor === SET_PIECES[id].anchor && s.body)?.stage ?? null; }

  update(dt: number, time: number, player: Vector3): void {
    for (const s of this.list) {
      const { piece, at } = s, far = at.distanceTo(player), stage = far < (s.body ? piece.shown * 1.2 : piece.shown) ? piece.stage(this.host.journey) : null;
      if (stage !== s.stage) {
        const fresh = this.seen && far < piece.shown / 2;
        this.clear(s); s.stage = stage;
        if (stage !== null) { s.body = piece.make(this.host.ctx, stage, at, fresh); this.host.ctx.scene.add(s.body.object); }
      }
      s.body?.update?.(dt, time);
    }
    this.seen = true;
  }
  /** Oyun başladıktan sonraki değişiklik gözün önünde olur. */ private seen = false;
  reset(): void { for (const s of this.list) { this.clear(s); s.stage = null; } this.seen = false; }
  dispose(): void { this.reset(); }
  private clear(s: { body: SetPieceBody | null }): void { s.body?.object.removeFromParent(); s.body?.dispose(); s.body = null; }
}
