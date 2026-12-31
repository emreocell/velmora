/** Odadaki yazışma: sözün temizliği, hızı ve bu ekranda duranlar. Kapı sözü odadakilere dağıtır; hiçbir yere yazılmaz, oda bitince silinir. */
import { cleanName, whole } from './check';

/** En uzun söz (harf); peş peşe en çok ve sonraki için beklenen, sn; ekranda tutulan. */
export const SAY = { most: 120, burst: 5, every: 1.5, kept: 40 } as const;
export interface SayMsg { k: 'say'; text: string }
/** Kapının dağıttığı: `from` koltuk ya da bilet, `name` kapıdan girerken söylenen ad. */
export interface SaidMsg { k: 'say'; from: number; name: string; text: string }

/** Görünmeyen, yönü çeviren ve üst üste binen işaretler atılır; satır tektir. Ekrana her zaman metin olarak basılır. */
export const cleanSay = (raw: string): string => [...raw.replace(/\s+/g, ' ').replace(/\p{C}/gu, '').normalize('NFC').replace(/(\p{M}{3})\p{M}+/gu, '$1').replace(/ +/g, ' ').trim()].slice(0, SAY.most).join('').trim();
export const readSay = (m: Record<string, unknown>): SayMsg | null => { const text = typeof m.text === 'string' ? cleanSay(m.text) : ''; return text ? { k: 'say', text } : null; };
export const isSaid = (m: SaidMsg): boolean => whole(m.from, 1e6) && typeof m.name === 'string' && cleanName(m.name) === m.name && typeof m.text === 'string' && cleanSay(m.text) !== '';

/** Bir kişinin söz hakkı. İstemci kapıdan bir söz eksik sayar: yolda sıkışan dürüst söz düşmez. */
export class Voice {
  private left: number; private at = -Infinity; private readonly burst: number;
  constructor(burst: number) { this.left = this.burst = burst; }
  spend(now: number): boolean {
    this.left = Math.min(this.burst, this.left + Math.max(0, now - this.at) / SAY.every); this.at = now;
    if (this.left < 1) return false; this.left--; return true;
  }
}

export interface Line { readonly mine: boolean; readonly name: string; readonly text: string; /** Ekrana geleli, sn. */ age: number }
/** Bu ekranda duran yazışma. */
export class Talk {
  lines: Line[] = [];
  /** Her değişmede artar. */ version = 0;
  /** Ötekiler susturuldu; odadan çıkınca kalkar. */ muted = false;
  hear(mine: boolean, name: string, raw: string): void {
    const text = cleanSay(raw); if (!text || (this.muted && !mine)) return;
    this.lines.push({ mine, name, text, age: 0 }); if (this.lines.length > SAY.kept) this.lines.shift(); this.version++;
  }
  /** Susturulanın eski sözleri de gider. */
  mute(on: boolean): void { this.muted = on; if (on) this.lines = this.lines.filter((l) => l.mine); this.version++; }
  clear(): void { this.lines = []; this.muted = false; this.version++; }
}
