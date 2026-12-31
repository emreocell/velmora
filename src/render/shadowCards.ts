/** Uzak ağaç kartları. Ana liste sabit kalır, her ışık yalnız kadrajına değen hücreleri çizer. */
import { Box3, DynamicDrawUsage, type DirectionalLight, type Frustum, type InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type Scene, Vector3 } from 'three';

/** FAR_VERTEX'in kökten köşeye payı, yuvarlama payı (m), hücre eni (m). */
const REACH = 1.7, PAD = 1, CELL = 96;
interface Cell { box: Box3; indices: number[] }

function partition(g: InstancedBufferGeometry): Cell[] {
  const root = g.getAttribute('aRoot'), card = g.getAttribute('aCard'), cells = new Map<string, Cell>(), p = new Vector3();
  for (let i = 0; i < g.instanceCount; i++) {
    const x = root.getX(i), y = root.getY(i), z = root.getZ(i), r = REACH * root.getW(i) * card.getY(i) + PAD;
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = { box: new Box3(), indices: [] });
    cell.box.expandByPoint(p.set(x - r, y - r, z - r)).expandByPoint(p.set(x + r, y + r, z + r));
    cell.indices.push(i);
  }
  return [...cells.values()];
}

function batch(source: Mesh<InstancedBufferGeometry>, cells: Cell[], view: Frustum): Mesh<InstancedBufferGeometry> {
  const g = source.geometry.clone(), mesh = new Mesh(g, source.material), kept = new Uint8Array(cells.length);
  const root = g.getAttribute('aRoot') as InstancedBufferAttribute, card = g.getAttribute('aCard') as InstancedBufferAttribute;
  const roots = source.geometry.getAttribute('aRoot') as InstancedBufferAttribute, cards = source.geometry.getAttribute('aCard') as InstancedBufferAttribute;
  const rootSpan = { start: 0, count: 0 }, cardSpan = { start: 0, count: 0 };
  root.setUsage(DynamicDrawUsage); card.setUsage(DynamicDrawUsage);
  mesh.name = source.name; mesh.castShadow = true; mesh.customDepthMaterial = source.customDepthMaterial;
  g.instanceCount = 0;
  mesh.intersectsFrustum = f => {
    if (f !== view) return false;
    let changed = false;
    for (let i = 0; i < cells.length; i++) {
      const keep = view.intersectsBox(cells[i]!.box) ? 1 : 0;
      if (kept[i] !== keep) { changed = true; kept[i] = keep; }
    }
    if (!changed) return g.instanceCount > 0;
    let n = 0;
    for (let i = 0; i < cells.length; i++) if (kept[i]) {
      for (const k of cells[i]!.indices) { root.copyAt(n, roots, k); card.copyAt(n, cards, k); n++; }
    }
    g.instanceCount = n;
    if (!n) return false;
    rootSpan.count = n * 4; cardSpan.count = n * 3;
    root.clearUpdateRanges(); root.updateRanges.push(rootSpan); root.needsUpdate = true;
    card.clearUpdateRanges(); card.updateRanges.push(cardSpan); card.needsUpdate = true;
    return true;
  };
  return mesh;
}

export function shadowCards(scene: Scene, lights: DirectionalLight[], detached: () => void): (() => void) | undefined {
  const source = scene.getObjectByName('uzak ağaç');
  if (!(source instanceof Mesh) || !source.castShadow || !source.customDepthMaterial) return;
  const g = source.geometry;
  if (!(g instanceof InstancedBufferGeometry) || !Number.isFinite(g.instanceCount) || g.getAttribute('aRoot')?.itemSize !== 4 || g.getAttribute('aCard')?.itemSize !== 3) return;
  const cells = partition(g), lists = lights.map(l => batch(source, cells, l.shadow.getFrustum()));
  source.castShadow = false;
  source.add(...lists);
  const release = (): void => {
    g.removeEventListener('dispose', release);
    source.castShadow = true;
    for (const m of lists) { m.removeFromParent(); m.geometry.dispose(); }
    detached();
  };
  g.addEventListener('dispose', release);
  return release;
}
