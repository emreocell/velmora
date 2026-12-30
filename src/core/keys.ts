import type { Action, ActionState } from './actions';

/** Aynı eyleme bağlı iki tuştan biri bırakılınca eylem sürer. Saf: olay nesnesi değil kod alır. */
export class KeyMapper {
  private readonly codes = new Set<string>();
  constructor(private readonly state: ActionState, private readonly actionOf: (code: string) => Action | undefined) {}

  /** Kod bağlıysa true; çağıran varsayılan davranışı engeller. */
  change(code: string, on: boolean): boolean {
    const action = this.actionOf(code);
    if (!action) return false;
    if (on) this.codes.add(code); else this.codes.delete(code);
    let any = false;
    for (const c of this.codes) if (this.actionOf(c) === action) { any = true; break; }
    this.state.set('keys', action, any);
    return true;
  }
  clear(): void { this.codes.clear(); this.state.releaseAll('keys'); }
}
