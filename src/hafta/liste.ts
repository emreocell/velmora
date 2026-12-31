import type { Save } from '../core/save';
import { isTicket, listName, PATH, uuid, type Entry, type List, type Score, type Ticket } from './hat';
import { weekOf, type Challenge } from './kural';

const WAIT = 5000;
const LOCAL = { mode: 'same-origin', redirect: 'error', credentials: 'omit' } as const;
function rows(data: unknown, max: number): data is Score[] {
  return Array.isArray(data) && data.length <= max && data.every((r: Score) => r && uuid(r.id) &&
    Number.isSafeInteger(r.ms) && r.ms > 0 && typeof r.name === 'string' && r.name.length <= 32 && !!r.name && listName(r.name) === r.name);
}

export async function readList(): Promise<List | null> {
  try {
    const r = await fetch(PATH, { ...LOCAL, signal: AbortSignal.timeout(WAIT) });
    if (!r.ok) return null;
    const data = await r.json() as List;
    return data && Number.isSafeInteger(data.now) && rows(data.top, 50) && rows(data.previous, 3) ? data : null;
  } catch { return null; }
}

async function post(path: string, data: unknown): Promise<Response | null> {
  try {
    return await fetch(PATH + path, { ...LOCAL, method: 'POST', body: JSON.stringify(data),
      headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(WAIT) });
  } catch { return null; }
}

interface RecordBook { week: number; player: string; best: number; name: string }
export class League {
  state: 'local' | 'invalid' | 'saved' | 'sending' | '' = '';
  list: List | null = null;
  private readonly book: RecordBook;
  private run: { entry: Entry; ticket: Ticket } | null = null;
  private offset = 0;
  get now(): number { return Date.now() + this.offset; }
  get name(): string { return this.book.name; }
  get best(): number { return this.book.best; }

  constructor(readonly round: Challenge, private readonly save: Save, list: List | null = null) {
    const book = save.read<RecordBook>('sure');
    this.book = book?.week === round.week && uuid(book.player) && Number.isSafeInteger(book.best) && typeof book.name === 'string'
      ? book : { week: round.week, best: 0, name: '', player: crypto.randomUUID() };
    this.receive(list);
  }
  private receive(list: List | null): void {
    if (list) this.offset = list.now - Date.now();
    this.list = list && weekOf(list.now) === this.round.week ? list : null;
  }

  /** Adsız ya da hatsız deneme de oynanır. */
  async start(raw: string): Promise<boolean> {
    this.run = null;
    const name = listName(raw);
    if (raw.trim() && !name) { this.state = 'invalid'; return false; }
    this.book.name = name; this.save.put('sure', this.book);
    this.state = 'local';
    if (!name) return true;
    const entry = { ...this.round, name, player: this.book.player };
    const response = await post('/basla', entry);
    if (response?.ok) {
      const ticket: unknown = await response.json().catch(() => null);
      if (isTicket(ticket) && weekOf(ticket.at) === entry.week) { this.run = { entry, ticket }; this.state = ''; }
    }
    return true;
  }

  async finish(ms: number, hits: number): Promise<void> {
    const { run, book } = this;
    this.run = null;
    if (!book.best || ms < book.best) { book.best = ms; this.save.put('sure', book); }
    if (!run) return;
    this.state = 'sending';
    const response = await post('/bitir', { ...run.entry, ticket: run.ticket, won: true, ms, hits });
    this.state = response?.ok ? 'saved' : 'local';
    if (response?.ok) this.receive(await readList());
  }
}
