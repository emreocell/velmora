const keyOf = (cx: number, cz: number): number => cx * 65536 + cz;

/** Bölünmüş ızgara. Boşalan diziler yeni hücrelerde kullanılır. */
export class Grid<T> {
  private readonly cells = new Map<number, T[]>();
  private readonly spare: T[][] = [];
  readonly cellSize: number;
  constructor(cellSize: number) { this.cellSize = cellSize; }

  key(x: number, z: number): number { return keyOf(Math.floor(x / this.cellSize), Math.floor(z / this.cellSize)); }

  clear(): void {
    for (const c of this.cells.values()) { c.length = 0; this.spare.push(c); }
    this.cells.clear();
  }

  /** Nesneyi değdiği bütün hücrelere koyar. `reach` 0 ise tek hücre. */
  insert(item: T, x: number, z: number, reach = 0): void {
    const s = this.cellSize;
    const x1 = Math.floor((x + reach) / s), z1 = Math.floor((z + reach) / s);
    for (let cx = Math.floor((x - reach) / s); cx <= x1; cx++) for (let cz = Math.floor((z - reach) / s); cz <= z1; cz++) {
      const key = keyOf(cx, cz);
      let cell = this.cells.get(key);
      if (!cell) this.cells.set(key, cell = this.spare.pop() ?? []);
      cell.push(item);
    }
  }

  /** `insert` ile aynı yer ve `reach` verilmelidir. */
  remove(item: T, x: number, z: number, reach = 0): void {
    const s = this.cellSize, x1 = Math.floor((x + reach) / s), z1 = Math.floor((z + reach) / s);
    for (let cx = Math.floor((x - reach) / s); cx <= x1; cx++) for (let cz = Math.floor((z - reach) / s); cz <= z1; cz++) {
      const key = keyOf(cx, cz), cell = this.cells.get(key);
      if (!cell) continue;
      const i = cell.indexOf(item);
      if (i >= 0) cell.splice(i, 1);
      if (!cell.length) { this.cells.delete(key); this.spare.push(cell); }
    }
  }

  at(x: number, z: number): readonly T[] | undefined {
    return this.cells.get(this.key(x, z));
  }

  /** Kare alana değen hücreleri gezer. `insert` ile `reach` verildiyse aynı nesne birden çok gelebilir. */
  collect(x: number, z: number, reach: number, out: T[]): void {
    let n = 0;
    const s = this.cellSize;
    const x1 = Math.floor((x + reach) / s), z1 = Math.floor((z + reach) / s);
    for (let cx = Math.floor((x - reach) / s); cx <= x1; cx++) for (let cz = Math.floor((z - reach) / s); cz <= z1; cz++) {
      const cell = this.cells.get(keyOf(cx, cz));
      if (cell) for (let i = 0; i < cell.length; i++) out[n++] = cell[i]!;
    }
    if (out.length !== n) out.length = n;
  }
}
