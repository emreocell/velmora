/** Ekransız çalışma: tuvali olmayan yerde (sunucu, sınama) modeller ve boyalar yine kurulur, hiçbir şey çizilmez. */

const inert = (): unknown => new Proxy(function none() { /* çizim yok */ }, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : inert()), apply: () => inert(), set: () => true });
export const stubCanvas = (): void => { Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: inert }) } }); };

/** Resmi olan modelin resimsiz kopyası: ekransız yerde resim çözülmez. */
export function pictureless(file: Uint8Array): ArrayBuffer {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength), size = view.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + size)));
  if (!json.images) return new Uint8Array(file).buffer as ArrayBuffer;
  delete json.images; delete json.textures; delete json.samplers;
  for (const m of json.materials ?? []) { delete m.normalTexture; delete m.emissiveTexture; delete m.occlusionTexture; delete m.pbrMetallicRoughness?.baseColorTexture; delete m.pbrMetallicRoughness?.metallicRoughnessTexture; }
  let text = JSON.stringify(json); while (new TextEncoder().encode(text).length % 4) text += ' ';
  const head = new TextEncoder().encode(text), rest = file.subarray(20 + size), out = new Uint8Array(20 + head.length + rest.length), to = new DataView(out.buffer);
  out.set(file.subarray(0, 20)); out.set(head, 20); out.set(rest, 20 + head.length); to.setUint32(8, out.length, true); to.setUint32(12, head.length, true);
  return out.buffer;
}
