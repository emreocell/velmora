/** Baş üstü çubuklarının aralanması ve hasar yazılarının toplanması. */
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { HitMark } from '../game/foes';
import { GATHER, blankNotes, gather } from './numbers';
import { part, project, type Box } from './project';

const hit = (to: string, amount: number, over: Partial<HitMark> = {}): HitMark => ({ to, amount, element: 'fire', strong: false, x: 0, y: 1, z: 0, ...over });
const box = (x: number, y: number, on = true): Box => ({ x, y, w: 80, h: 12, push: 0, on });
const top = (b: Box): number => b.y - b.push - b.h;
const overlap = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) * 2 < a.w + b.w && top(a) < b.y - b.push && top(b) < a.y - a.push;

describe('hasar yazıları', () => {
  it('aynı hedefe peş peşe gelen vuruş tek sayıda toplanır', () => {
    const notes = blankNotes(), first = gather(notes, hit('it', 5), 0);
    notes[first]!.age = GATHER / 2;
    expect(gather(notes, hit('it', 7, { element: null, strong: true }), 1)).toBe(first);
    expect(notes[first]).toMatchObject({ amount: 12, element: 'fire', strong: true, age: 0, turn: 0 });
  });

  it('başka hedef ya da geç kalan vuruş ayrı yazılır', () => {
    const notes = blankNotes(), first = gather(notes, hit('it', 5), 0), other = gather(notes, hit('karga', 5), 1);
    expect(other).not.toBe(first);
    notes[first]!.age = GATHER;
    expect(gather(notes, hit('it', 5), 2)).not.toBe(first);
  });

  it('yer kalmayınca en eskisinin yerine geçer', () => {
    const notes = blankNotes();
    notes.forEach((n, i) => { n.age = i === 3 ? 0.8 : 0.6; });
    expect(gather(notes, hit('it', 5), 0)).toBe(3);
  });
});

describe('çubukların yeri', () => {
  it('üst üste binenler aralanır, en alttaki yerinde kalır', () => {
    const boxes = [box(100, 200), box(120, 205), box(90, 202), box(400, 203)];
    part(boxes);
    for (const a of boxes) for (const b of boxes) if (a !== b) expect(overlap(a, b)).toBe(false);
    expect(boxes.find((b) => b.y === 205)!.push).toBe(0);
    expect(boxes.find((b) => b.x === 400)!.push).toBe(0);
  });

  it('görünmeyen çubuk yer tutmaz', () => {
    const boxes = [box(100, 200), box(100, 205, false)];
    part(boxes);
    expect(boxes.every((b) => b.push === 0)).toBe(true);
  });

  it('kameranın arkasındaki nokta ekrana düşmez', () => {
    const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 100), view = { w: 1280, h: 720, k: 1, narrow: false, touch: false };
    camera.updateMatrixWorld();
    expect(project(camera, view, 0, 0, 5).far).toBe(0);
    expect(project(camera, view, 0, 0, -5)).toMatchObject({ x: 640, y: 360, far: 5 });
  });
});
