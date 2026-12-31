import { PerspectiveCamera, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { Gaze, type GazeHost } from '../game/gaze';
import type { CameraWorld } from './camera';
import { ChatShot } from './chat';

const open: CameraWorld = { heightAt: () => 0, sweep: (_, __, far) => far };
const deg = Math.PI / 180, step = 1 / 60;

function setup(aspect = 16 / 9, side = 1, tall = 1.75, rise = 0, world = open, gap = 2) {
  const chat = new ChatShot(), camera = new PerspectiveCamera(50, aspect);
  const hero = new Vector3(0, 0, gap / 2), seat = new Vector3(0, rise, -gap / 2), own = new Vector3(side, 2, 5);
  chat.aim(seat, hero, tall);
  function frame(x = 0, y = 0, calm = 0, dt = step) {
    camera.position.copy(own); camera.lookAt(hero); camera.fov = 50;
    chat.update(dt, camera, world, x, y, calm);
    camera.updateMatrixWorld();
  }
  for (let i = 0; i < 180; i++) frame();
  const start = camera.position.clone();
  return { camera, chat, frame, start, hero, seat, own };
}

it.each([1, -1])('iki yandan da sağa ve aşağı bakar, bekleyip geri döner (%i)', (side) => {
  const { frame, camera, start } = setup(undefined, side);
  const yaw = () => Math.atan2(camera.position.z, camera.position.x * side) * side;
  const first = yaw();
  frame(1, 1);
  expect(yaw() - first).toBeGreaterThan(0);
  expect(yaw() - first).toBeLessThan(7 * deg);
  for (let i = 0; i < 40; i++) frame();
  expect((yaw() - first) / deg).toBeCloseTo(22, 0);
  expect(camera.position.y - start.y).toBeCloseTo(0.53, 1);
  for (let i = 0; i < 260; i++) frame();
  expect(camera.position.distanceTo(start)).toBeLessThan(0.01);
});

it('dikey ve yatay ekranda, basamakta ve uzun konuşanda iki yüzü içeride tutar', () => {
  for (const aspect of [9 / 16, 16 / 9]) for (const rise of [-0.55, 0.55]) for (const sign of [-1, 1]) {
    const { frame, hero, seat, camera, start } = setup(aspect, 1, 2.05, rise);
    for (let i = 0; i < 60; i++) {
      frame(sign * 0.04, sign * 0.02);
      for (const face of [hero.clone().setY(1.55), seat.clone().setY(rise + 1.85)]) {
        face.project(camera);
        expect(Math.max(Math.abs(face.x), Math.abs(face.y))).toBeLessThan(0.95);
      }
    }
    expect(camera.position.distanceTo(start)).toBeGreaterThan(0.1);
  }
});

it('az hareketle daha küçük döner, seçimde donup çıkışta omuza akar', () => {
  const { frame, camera, chat, start, hero, own } = setup();
  for (let i = 0; i < 60; i++) frame(0.05, 0, 1);
  const held = camera.position.clone();
  expect(held.distanceTo(start)).toBeGreaterThan(0.1);
  expect(held.distanceTo(start)).toBeLessThan(0.55);
  chat.choosing = true;
  for (let i = 0; i < 120; i++) frame(-0.1, 0, 1);
  expect(camera.position.distanceTo(held)).toBeLessThan(0.001);
  chat.aim(null, hero); frame();
  expect(camera.position.distanceTo(held)).toBeLessThan(0.1);
  for (let i = 0; i < 150; i++) frame();
  expect(camera.position.equals(own)).toBe(true);
});

it('duvarı ve kalabalığı geçmez, yere dalmaz', () => {
  for (const wall of [true, false]) {
    const { frame, camera, chat, start } = setup(undefined, 1, 1.75, 0, {
      ...open, heightAt: () => 0.6, walls: () => ({ open: (lens) => !wall || lens.z < 1.6 }),
    });
    if (!wall) chat.crowd.push(new Vector3(2.35, 0, 2.05));
    for (let i = 0; i < 60; i++) {
      frame(0.04, -0.04);
      expect(camera.position.z).toBeLessThan(wall ? 1.6 : 1.8);
      expect(camera.position.y).toBeGreaterThanOrEqual(1.3);
    }
    expect(camera.position.z).toBeGreaterThan(start.z + 0.1);
  }
});

it('sonradan merceğe yaklaşan kişi için çevrilmiş açıyı da yoklar', () => {
  const { frame, chat, camera } = setup();
  for (let i = 0; i < 80; i++) frame(0.02);
  const at = camera.position.clone().setY(0);
  chat.crowd.push(at);
  for (let i = 0; i < 28; i++) frame();
  expect(Math.hypot(camera.position.x - at.x, camera.position.z - at.z)).toBeGreaterThan(0.55);
});

it('yön tuşları kare hızından bağımsızdır, sıfırlanınca bakış kalmaz', () => {
  const run = (hz: number) => {
    const { camera, chat, start, seat, hero, frame } = setup();
    for (let i = 0; i < hz / 2; i++) chat.update(1 / hz, camera, open, 0, 0, 0, { x: -1, y: 1 });
    const end = camera.position.clone();
    expect(end.z).toBeLessThan(start.z - 0.7);
    expect(end.y).toBeLessThan(start.y - 0.4);
    chat.reset(); chat.aim(seat, hero);
    for (let i = 0; i < 180; i++) frame();
    expect(camera.position.distanceTo(start)).toBeLessThan(1e-4);
    return end;
  };
  expect(run(30).distanceTo(run(120))).toBeLessThan(0.025);
});

it('dönüş yolunda duvar varsa çıkış kesilmez', () => {
  let blocked = false;
  const { chat, camera, frame, hero, own } = setup(undefined, 1, 1.75, 0, {
    ...open, sweep: (a, b, far) => blocked && a.x > 2 && b.z > 0.5 ? 0 : far,
  });
  blocked = true; chat.aim(null, hero);
  for (let i = 0; i < 150; i++) {
    const before = camera.position.clone(); frame();
    expect(camera.position.distanceTo(before)).toBeLessThan(0.6);
  }
  expect(camera.position.equals(own)).toBe(true);
});

it.each([[0.65, 2, 0.04], [1.78, 3.2, -0.04]])('kol kısaldığında yüzler sığar (%s, %s m)', (aspect, gap, dy) => {
  const world: CameraWorld = {
    ...open, sweep: (p, d, far) => Math.abs(p.x + d.x * far) > 2 ? far * 0.4 : far,
  };
  const { frame, camera, hero, seat } = setup(aspect, 1, 1.75, -0.6, world, gap);
  for (let i = 0; i < 60; i++) {
    frame(0.05, dy);
    for (const p of [hero, seat]) {
      const face = p.clone().setY(p.y + 1.55).project(camera);
      expect(Math.max(Math.abs(face.x), Math.abs(face.y))).toBeLessThan(0.96);
    }
  }
});

it('seçenekte yalnız serbest fare imleci bakışı durdurur', () => {
  const chat = new ChatShot(), page = { pointerLockElement: null as unknown }, pointer = { matches: true };
  vi.stubGlobal('document', page); vi.stubGlobal('matchMedia', () => pointer);
  try {
    const gaze = new Gaze({
      player: { chat, position: new Vector3(), rig: { turnTo() {} } },
      input: { look: { x: 0, y: 0 } }, journey: { blocking: true, talk: { choice: {} } },
      people: { speaker: 'a', find: () => ({}), list: [] }, whoIs: () => new Vector3(0, 0, -2),
    } as unknown as GazeHost);
    gaze.update(step, false); expect(chat.choosing).toBe(true);
    page.pointerLockElement = {}; gaze.update(step, false); expect(chat.choosing).toBe(false);
    page.pointerLockElement = null; pointer.matches = false;
    gaze.update(step, false); expect(chat.choosing).toBe(false);
  } finally { vi.unstubAllGlobals(); }
});
