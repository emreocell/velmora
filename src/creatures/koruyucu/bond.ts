/** Birlikte dövüşte koruyucunun bağı: kime baktığını ve hamlenin nereden geldiğini söyler. Tek kişilik dövüşte bağ yoktur. */
import type { Vector3 } from 'three';
import type { Combatant } from '../../contracts';

/** Başlayan hamle; bir başka ekrandaki beden aynısını oynar. */
export interface Cue { clip: string; /** Bedenin kendi saati: yağan taşların dizilişi buna bakar. */ clock: number; phase: number; crown: boolean; /** Bedene özel dönüşler, bit bit. */ turns: number }
/** Yerin yarılması; `drift` hedefin gidişi. */
export interface Rift { at: Vector3; drift: Vector3; n: number; tall: boolean; turn: number }
/** Ev sahibindeki bedenin şu anki hâli. */
export interface Lead { readonly position: Vector3; readonly velocity: Vector3; readonly target: Vector3; yaw: number }

export interface Bond {
  /** Doluysa bu beden sürülür: hamle seçmez, ölmez, yalnız oynatır. */ readonly lead: Lead | null;
  /** Bakılan kahraman ve kalabalık hamlede ikinci hedef. */ aim(): Combatant | undefined; mate(): Combatant | undefined;
  /** Hamle bitti: başkasına dönebilir. */ turn(): void;
  /** Ayaktakilerin sırası ve sayısı: uzakta bekleyen, havada duran herkes sayılır. */ readonly crowd: readonly (Combatant | undefined)[];
  /** Hamle arasının katı. */ readonly haste: number;
  rift(r: Rift): void;
}
