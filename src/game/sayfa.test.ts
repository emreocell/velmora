/** Kök Kütüphane'nin kaçan son sayfası: salona uçar, yaklaşandan kaçar, yorulur, ayaz ve rüzgârla durur, eski kayıtta da çalışır. */
import { describe, expect, it } from 'vitest';
import { MAX_FRAME } from '../core/loop';
import { STUCK } from './nudge';
import { flatDistance } from './places';
import { memory, open, playTo, skipTo } from './testing';
import type { Spot } from './things';

type Setup = Awaited<ReturnType<typeof open>>;
const run = (s: Setup, seconds: number, stop = (): boolean => false): void => { for (let t = 0; t < seconds && !stop(); t += MAX_FRAME) { s.flow.journey.talks.length = 0; s.game.advance(MAX_FRAME); } };
const page = (s: Setup): Spot => s.flow.things.left[0]!;
/** İki sayfa toplanmış, sonuncusu salona konmuş; oyuncu uzakta. */
async function chasing(): Promise<Setup> {
  const s = await open(memory().save()); skipTo(s, 'root.2');
  const door = s.flow.places.anchor('rootlibrary', 'door')!;
  s.player.spawn(door.x + 12, door.z + 14, 0);
  for (let i = 0; i < 2; i++) { const at = page(s); s.flow.things.taken.push(at.key); s.game.ctx.events.emit('story:collect', { item: at.id }); run(s, MAX_FRAME * 2); }
  run(s, 8);
  return s;
}

describe('kaçan sayfa', () => {
  it('yalnız sonuncusu kaçar, okuma salonuna konar; hedef cümlesi değişir', async () => {
    const s = await chasing(), hall = s.flow.places.anchor('rootlibrary', 'root-mother')!;
    expect(s.flow.things.left).toHaveLength(1);
    expect(flatDistance(page(s).position, hall)).toBeLessThan(20);
    expect(s.flow.view.objective!.goal.tr).toContain('Son sayfa');
    expect(flatDistance(s.flow.whereIs(s.flow.journey.waiting('collect', 'root-page')!)!, page(s).position)).toBe(0);
  }, 60_000);

  it('yaklaşınca başka yere kaçar, birkaç kaçışta yorulup bekler', async () => {
    const s = await chasing(), { chase } = s.flow;
    for (let i = 0; i < 12 && !chase.still; i++) { const { hops } = chase, { x, z } = page(s).position; s.player.spawn(x + 1.5, z, 0); run(s, 4, () => chase.hops > hops); expect(chase.hops).toBe(hops + 1); run(s, 3); }
    expect(chase.still).toBe(true);
    const { x, y, z } = page(s).position; s.player.spawn(x + 1.5, z, Math.PI / 2); run(s, 1);
    expect(page(s).position.x).toBe(x); expect(Math.abs(page(s).position.y - y)).toBeLessThan(0.5);
    expect(s.flow.things.focus?.id).toBe('root-page');
  }, 60_000);

  it.each(['staff-frost', 'sword-wind', 'bow-frost'])('%s yakınından geçince durur, sonra yine uçar', async (id) => {
    const s = await chasing(), { chase } = s.flow, { x, z } = page(s).position, { events } = s.game.ctx;
    s.player.spawn(x + 9, z, Math.PI / 2); run(s, 0.1);
    events.emit('spell:impact', { id: id.replace(/frost|wind/, 'fire'), point: page(s).position.clone() } as never); expect(chase.still).toBe(false);
    const past = page(s).position.clone(); past.x -= 8;
    events.emit('spell:impact', { id, point: past } as never); expect(chase.still).toBe(true);
    s.player.spawn(x + 1.5, z, Math.PI / 2); run(s, 2);
    expect(chase.hops).toBe(0); expect(s.flow.things.focus?.id).toBe('root-page');
    run(s, 8, () => chase.hops > 0); expect(chase.hops).toBe(1);
  }, 60_000);

  it('hikâyenin başka bir yerinde ilerlemek sayfayı başa döndürmez; takılana ipucu gelir', async () => {
    const s = await chasing(), { chase } = s.flow, { x, z } = page(s).position;
    s.player.spawn(x + 1.5, z, 0); run(s, 2, () => chase.hops > 0); run(s, 3);
    const at = page(s).position.clone(); s.player.spawn(at.x, at.z + 14, 0); s.flow.journey.version++; run(s, 0.2);
    expect(flatDistance(page(s).position, at)).toBeLessThan(0.1); expect(chase.hops).toBe(1);
    run(s, STUCK + 1); expect(s.flow.view.hint?.tr).toContain('Sayfa');
  }, 60_000);

  it('iki sayfası toplanmış eski kayıt salondaki sayfadan sürer', async () => {
    const disk = memory(), s = await open(disk.save()); skipTo(s, 'root.2');
    for (let i = 0; i < 2; i++) { const at = page(s); s.flow.things.taken.push(at.key); s.game.ctx.events.emit('story:collect', { item: at.id }); s.game.advance(MAX_FRAME); }
    s.flow.store();
    const next = await open(disk.save()); run(next, 8);
    expect(next.flow.journey.waiting('collect', 'root-page')).toMatchObject({ have: 2 });
    expect(flatDistance(page(next).position, next.flow.places.anchor('rootlibrary', 'root-mother')!)).toBeLessThan(20);
  }, 60_000);

  it('robot sayfayı kovalayıp alır', async () => {
    const s = await playTo('root.3', memory().save(), ['root', 'wind', 'frost']);
    expect(s.flow.journey.waiting('talk', 'orvan')).toBeDefined();
  }, 300_000);
});
