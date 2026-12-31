const BIAS = 1 << 15;
const keyOf = (cx: number, cz: number): number => (cx + BIAS) * 65536 + (cz + BIAS);

/** Bölünmüş ızgara. Boşalan hücre dizileri saklanır; her karede yeniden dolum çöp üretmez. */
export class Grid<T> {
  private readonly cells = new Map<number, T[]>();
  readonly cellSize: number;
  constructor(cellSize: number) { this.cellSize = cellSize; }

  clear(): void { for (const c of this.cells.values()) c.length = 0; }

  /** Nesneyi değdiği bütün hücrelere koyar. `reach` 0 ise tek hücre. */
  insert(item: T, x: number, z: number, reach = 0): void {
    const s = this.cellSize;
    const x1 = Math.floor((x + reach) / s), z1 = Math.floor((z + reach) / s);
    for (let cx = Math.floor((x - reach) / s); cx <= x1; cx++) for (let cz = Math.floor((z - reach) / s); cz <= z1; cz++) {
      const key = keyOf(cx, cz);
      const cell = this.cells.get(key);
      if (cell) cell.push(item); else this.cells.set(key, [item]);
    }
  }

  /** `insert` ile aynı yer ve `reach` verilmelidir. */
  remove(item: T, x: number, z: number, reach = 0): void {
const s = this.cellSize, x1 = Math.floor((x + reach) / s), z1 = Math.floor((z + reach) / s);
    for (let cx = Math.floor((x - reach) / s); cx <= x1; cx++) for (let cz = Math.floor((z - reach) / s); cz <= z1; cz++) {
      const cell = this.cells.get(keyOf(cx, cz)), i = cell?.indexOf(item) ?? -1;
      if (i >= 0) cell!.splice(i, 1);
    }
  }

  at(x: number, z: number): readonly T[] | undefined {
    return this.cells.get(keyOf(Math.floor(x / this.cellSize), Math.floor(z / this.cellSize)));
  }

  /** Kare alana değen hücreleri gezer. `insert` ile `reach` verildiyse aynı nesne birden çok gelebilir. */
  each(x: number, z: number, reach: number, visit: (item: T) => void): void {
    const s = this.cellSize;
    const x1 = Math.floor((x + reach) / s), z1 = Math.floor((z + reach) / s);
    for (let cx = Math.floor((x - reach) / s); cx <= x1; cx++) for (let cz = Math.floor((z - reach) / s); cz <= z1; cz++) {
      const cell = this.cells.get(keyOf(cx, cz));
      if (cell) for (let i = 0; i < cell.length; i++) visit(cell[i]!);
    }
  }
}
