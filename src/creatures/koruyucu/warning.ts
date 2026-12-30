import * as T from 'three';

/** Uyarı halkasının tek bölmesi: kıvrık alev yaprağı, iç yay ve çengel. */
const SIGIL = ['M-87 -217 Q-54 -236 -17 -232 L0 -249 L13 -228 Q58 -230 79 -220', 'M0 -226 Q8 -205 0 -166 Q-12 -194 0 -226', 'M-98 -209 Q-51 -224 -19 -220', 'M-104 -198 Q-60 -217 0 -212 Q58 -216 90 -201', 'M-93 -184 Q-82 -208 -18 -205 Q-59 -188 -35 -175 Q-14 -171 -16 -184'];
const SIGIL_FOLDS = 7, INK = '#5b2a1e', GOLD = '#f2b862', CHALK = '#fff0cf';
/** Fırça üç kez geçer: koyu alt boya, altın gövde, kesik kesik tebeşir. */
const STROKES: readonly (readonly [string, number, number, readonly number[]])[] = [[INK, 17, 0.42, []], [GOLD, 9.5, 1, [58, 2, 31, 1]], [CHALK, 3.6, 0.95, [23, 9, 41, 14]]];

export function warning() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const g = canvas.getContext('2d')!;
  g.translate(256, 256);
  g.lineCap = g.lineJoin = 'round';
  for (const [color, width, alpha, dash] of STROKES) {
    g.strokeStyle = color;
    g.globalAlpha = alpha;
    g.setLineDash([...dash]);
    for (let i = 0; i < SIGIL_FOLDS; i++) {
      const sway = 0.018 * Math.sin(i * 2.6);
      g.rotate(sway);
      SIGIL.forEach((d, k) => {
        g.lineWidth = width * (k > 2 ? 0.55 : 1) * (1 + 0.22 * Math.sin(i * 4.1 + k * 2.3));
        g.lineDashOffset = i * 17 + k * 29;
        g.stroke(new Path2D(d));
      });
      g.rotate(2 * Math.PI / SIGIL_FOLDS - sway);
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const ring = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  ring.visible = false;
  return ring;
}
