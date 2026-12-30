/** `assets-src/dunya/paket.mjs` çıktısını çözer. */
export interface Plane { n: number; data: Uint8Array | Uint16Array }
export interface Packed { head: Record<string, unknown>; planes: Record<string, Plane> }

export async function unpack(file: ArrayBuffer): Promise<Packed> {
  const headLength = new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, headLength))) as { planes: { name: string; n: number; bits: 8 | 16 }[] };
  const body = new Blob([new Uint8Array(file, 4 + headLength)]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw = new Uint8Array(await new Response(body).arrayBuffer());
  const planes: Record<string, Plane> = {};
  let at = 0;
  for (const { name, n, bits } of head.planes) {
    const size = n * n; const hi = bits === 16 ? raw.subarray(at, at + size) : null; if (hi) at += size;
    planes[name] = { n, data: undelta(raw.subarray(at, at + size), hi, n) };
    at += size;
  }
  return { head: head as unknown as Record<string, unknown>, planes };
}

function undelta(lo: Uint8Array, hi: Uint8Array | null, n: number): Uint8Array | Uint16Array {
  const d = hi ? new Uint16Array(n * n) : new Uint8Array(n * n);
  const residual = (k: number): number => { const z = lo[k]! | (hi ? hi[k]! << 8 : 0); return z & 1 ? -((z + 1) >> 1) : z >> 1; };
  for (let i = 0; i < n; i++) d[i] = (i ? d[i - 1]! : 0) + residual(i);
  for (let k = n; k < d.length; k++) d[k] = k % n ? d[k - 1]! + d[k - n]! - d[k - n - 1]! + residual(k) : d[k - n]! + residual(k);
  return d;
}
