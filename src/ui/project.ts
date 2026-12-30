/** Dünyadaki noktanın ekrandaki yeri ve üst üste binen yazıların aralanması. Karede yeni nesne üretmez. */
import { Vector3, type Camera } from 'three';
import type { View } from '.';

const BEHIND = -0.1, GAP = 3;
/** Pikselle; `far` kameraya uzaklık, arkadaysa 0. */
export const seen = { x: 0, y: 0, far: 0 };
const spot = new Vector3();
export function project(camera: Camera, v: View, x: number, y: number, z: number): typeof seen {
  spot.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  seen.far = spot.z > BEHIND ? 0 : -spot.z;
  if (seen.far > 0) { spot.applyMatrix4(camera.projectionMatrix); seen.x = (0.5 + spot.x / 2) * v.w; seen.y = (0.5 - spot.y / 2) * v.h; }
  return seen;
}

export interface Box { /** Orta. */ x: number; /** Alt kenar. */ y: number; w: number; h: number; /** Yukarı itilen pay. */ push: number; on: boolean }
/** Kutuları aralar: ekranda aşağıda olan yerinde kalır, üstüne binen yukarı itilir. Diziyi `y`ye göre sıralar. */
export function part(boxes: Box[]): void {
  for (let i = 1; i < boxes.length; i++) for (let j = i; j > 0 && boxes[j]!.y > boxes[j - 1]!.y; j--) { const b = boxes[j]!; boxes[j] = boxes[j - 1]!; boxes[j - 1] = b; }
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i]!;
    a.push = 0;
    // İtilen kutu bir başkasına değebilir: yer bulana dek yeniden bakılır.
    for (let turn = 0, moved = a.on; moved && turn < boxes.length; turn++) {
      moved = false;
      for (let j = 0; j < i; j++) {
        const b = boxes[j]!, foot = a.y - a.push, base = b.y - b.push;
        if (!b.on || Math.abs(a.x - b.x) * 2 >= a.w + b.w || foot <= base - b.h || foot - a.h >= base) continue;
        a.push = a.y - (base - b.h - GAP); moved = true;
      }
    }
  }
}
