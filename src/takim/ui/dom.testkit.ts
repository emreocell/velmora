/** Ekran sınamaları için en küçük sayfa: öğeler yazılarını, sınıflarını ve düğmelerini tutar; çizim yutulur, boylar sabittir. */
const inert = (): unknown => new Proxy(function none() { /* çizim yok */ }, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : inert()), apply: () => inert(), set: () => true });

export class Stub {
  readonly children: Stub[] = [];
  parentElement: Stub | null = null;
  readonly dataset: Record<string, string> = {};
  readonly style = { setProperty() {} } as Record<string, unknown>;
  readonly attributes: Record<string, string> = {};
  hidden = false; disabled = false; value = ''; width = 0; height = 0; onclick: (() => void) | null = null;
  readonly offsetWidth = 80; readonly offsetHeight = 24; readonly offsetLeft = 0; readonly offsetTop = 0;
  private said = ''; private names = new Set<string>();
  constructor(readonly tag: string) {}

  get className(): string { return [...this.names].join(' '); }
  set className(to: string) { this.names = new Set(to.split(' ').filter(Boolean)); }
  readonly classList = { add: (...c: string[]): void => { for (const x of c) this.names.add(x); }, remove: (c: string): void => { this.names.delete(c); }, contains: (c: string): boolean => this.names.has(c), toggle: (c: string, on = !this.names.has(c)): void => { if (on) this.names.add(c); else this.names.delete(c); } };
  get textContent(): string { return this.said + this.children.map((c) => c.textContent).join(''); }
  set textContent(to: string) { this.said = to; this.children.length = 0; }
  get lastElementChild(): Stub | undefined { return this.children.at(-1); }
  append(...all: Stub[]): void { for (const c of all) { c.remove(); c.parentElement = this; this.children.push(c); } }
  after(c: Stub): void { const list = this.parentElement!.children; c.remove(); c.parentElement = this.parentElement; list.splice(list.indexOf(this) + 1, 0, c); }
  remove(): void { const list = this.parentElement?.children; if (list) list.splice(list.indexOf(this), 1); this.parentElement = null; }
  replaceChildren(...all: Stub[]): void { this.children.length = 0; this.said = ''; this.append(...all); }
  setAttribute(k: string, v: string): void { this.attributes[k] = v; }
  contains(o: Stub | null): boolean { return !!o && (o === this || this.children.some((c) => c.contains(o))); }
  querySelector(q: string): Stub | null { return this.all().find((c) => c.classList.contains(q.slice(1))) ?? null; }
  addEventListener(): void {}
  focus(): void {}
  getContext(): unknown { return inert(); }
  getTotalLength(): number { return 10; }
  getPointAtLength(at: number): { x: number; y: number } { return { x: at, y: at }; }

  all(): Stub[] { return this.children.flatMap((c) => [c, ...c.all()]); }
  /** Görünen öğeler: gizlenenin altındakiler sayılmaz. */
  seen(): Stub[] { return this.hidden ? [] : [this, ...this.children.flatMap((c) => c.seen())]; }
  /** Görünen yazı. */
  read(): string { return this.hidden ? '' : [this.said, ...this.children.map((c) => c.read())].filter(Boolean).join(' '); }
  key(name: string): Stub { const b = this.seen().find((c) => c.dataset.key === name); if (!b) throw new Error(`düğme yok: ${name}`); return b; }
  press(name: string): void { const b = this.key(name); if (b.disabled) throw new Error(`düğme kapalı: ${name}`); b.onclick?.(); }
}
export const page = (): object => ({ createElement: (tag: string) => new Stub(tag), createElementNS: (_: string, tag: string) => new Stub(tag), activeElement: null, pointerLockElement: null });
