/** Ekranlar gerçek oda, gerçek savaş ve en küçük sayfayla: çizim dışında bütün yol koşar. */
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Lang, Localized } from '../../contracts';
import { STEP } from '../../core/loop';
import { createRng } from '../../core/rng';
import type { Panel, Shell, UiModel, View } from '../../ui';
import type { Bout } from '../bout';
import { openBlind } from '../open';
import { Pilot } from '../pilot';
import { DEFAULT_GEAR, PEOPLE, USUAL_PLAN, type Plan } from '../protocol';
import { TeamSession } from '../session';
import { Showcase } from '../showcase';
import { ARENAS, meetOf } from '../spots';
import { Stub, page } from './dom.testkit';
import type { Front } from './front';
import { TEAM } from './front';
import { Marks } from './marks';
import { ResultScreen } from './result';
import { RoomScreen } from './room';
import { Score, reach } from './score';

vi.setConfig({ testTimeout: 120_000 });
afterEach(() => { vi.unstubAllGlobals(); });

async function stage(lang: Lang, change: Partial<Plan>) {
  vi.stubGlobal('document', page()); vi.stubGlobal('devicePixelRatio', 1);
  const root = new Stub('div'), v: View = { w: 1600, h: 900, k: 1, narrow: false, touch: false }, rng = createRng(5), session = new TeamSession({ server: '', clock: () => 0, dial: () => { throw new Error('ağ yok'); }, rng }), { client } = session, plan = { ...USUAL_PLAN, ...change };
  const table = await openBlind({ client, clock: session.now, seed: 5 }), { bout, game } = table, pilot = new Pilot(table, rng.fork('ben')), model = { screen: TEAM.room, settings: { lang, reducedMotion: false }, touch: false } as unknown as UiModel;
  const front: Front = { session, bout, moving: false, profile: { name: 'Ada', gear: { ...DEFAULT_GEAR }, plan }, invited: '', link: (c) => c, keep: () => client.wear(front.profile.gear, false), arrange: (p) => client.propose(p), clear: () => undefined, home: () => undefined };
  const shell = { root, model, ctx: game.ctx, text: (l: Localized) => l[lang], go: () => undefined, back: () => undefined } as unknown as Shell, score = new Score(shell, front), panels: Panel[] = [new Marks(shell, front), score, new RoomScreen(shell, front), new ResultScreen(shell, front)];
  bout.hooks = { ...session.heard, down: (s, by) => score.fell(s, by), match: (view, was) => { if (view.phase === 'fight' && was.phase === 'count') score.begin(); } }; for (const p of panels) p.layout(v); session.spar('Ada', plan, 5);
  const run = (seconds: number): void => { for (let i = 0; i < seconds / STEP; i++) { session.step(STEP); pilot.step(STEP); game.advance(STEP); model.screen = bout.meeting ? TEAM.room : client.view.phase === 'done' ? TEAM.end : 'play'; for (const p of panels) p.update(STEP, v); } };
  const until = (done: () => boolean, most: number): void => { for (let i = 0; i < most * 10 && !done(); i++) run(0.1); expect(done()).toBe(true); };
  return { root, front, client, bout, game, run, until };
}

describe('takım ekranları', () => {
  it('hazırlık, dövüş ve sonuç baştan sona yazılır', async () => {
    const { root, client, bout, game, run, until } = await stage('tr', { kind: 'muhur', arena: 'halka' }); run(1);
    expect(root.read()).toContain('Mor takım'); expect(root.read()).toContain('Sarı takım'); expect(root.read()).toContain('Ada'); expect(root.read()).toContain('robot gelecek'); expect(root.read()).toContain('Mührü tut · 2’ye 2 · Halka Tepesi');
    root.press('rules'); run(0.1); root.press('people-6'); run(0.3); expect(client.plan.people).toBe(6); expect(root.read()).toContain('3’e 3'); root.press('people-4'); run(0.3);
    root.press('side-1'); run(0.3); expect(client.seat).toBe(1); expect(client.side).toBe(1); root.press('side-0'); run(0.3); expect(client.seat).toBe(0);
    root.press('rules'); run(0.1); root.press('weapon-sword'); root.press('element-fire'); run(0.2); expect(client.gear).toMatchObject({ weapon: 'sword', element: 'fire' });
    root.press('ready'); until(() => client.view.phase === 'count', 3); run(0.3); expect(root.read()).toMatch(/[123]/); until(() => bout.fighting, 5); run(0.3); expect(root.read()).toContain('Başla!'); expect(root.read()).toMatch(/Mühür (boşta|sizde|rakipte|çekişmede)/);
    run(3); expect(root.read()).toContain('Robot 3'); until(() => root.read().includes('✕'), 120); until(() => client.view.phase === 'done', 260); run(1);
    expect(root.read()).toMatch(/Kazandınız|Kaybettiniz|Berabere/); for (const word of ['Ada', 'Robot 2', 'Robot 3', 'Robot 4', 'hasar', 'düşürme', 'mühürde']) expect(root.read()).toContain(word);
    root.press('change'); run(0.3); expect(bout.meeting).toBe(true); root.key('ready'); game.dispose();
  });
  it('İngilizcede Türkçe söz kalmaz', async () => {
    const { root, game, run } = await stage('en', {}); run(1); root.press('rules'); run(0.2); const said = root.read().replaceAll('Ada', ''); expect(said).not.toMatch(/[çğışöüÇĞİŞÖÜ]/); expect(said).toContain('Purple team'); game.dispose();
  });
});

/** Kahramanın silahıyla yarı eni ve boyu, m; en-boy oranı ve yazının payı. */
const HALF = 0.5, TALL = 2.02, WINDOWS = { '16:9': [16 / 9, 0.45], '21:9': [2560 / 1080, 0.36] } as const;
describe.each(PEOPLE)('hazırlık kadrajı, %i kişi', (people) => {
  it.each(Object.entries(WINDOWS))('%s', (_, [aspect, text]) => {
    for (const arena of ARENAS) {
      const showcase = new Showcase({ client: { plan: { people, arena } }, figures: [{ puppet: { view: { ground: () => 0 } } }] } as unknown as Bout), camera = new PerspectiveCamera(50, aspect, 0.1, 100), p = new Vector3(); showcase.text = text; let left = 1, right = 0, top = -1, low = 1;
      for (let t = 0; t < 24; t += 0.25) { showcase.direct(camera, 0.25); camera.updateMatrixWorld(); for (let s = 0; s < people; s++) for (const side of [-HALF, HALF]) for (const y of [0, TALL]) { const spot = meetOf(arena, s, people); p.set(spot.x + side, y, spot.z).project(camera); left = Math.min(left, (p.x + 1) / 2); right = Math.max(right, (p.x + 1) / 2); top = Math.max(top, p.y); low = Math.min(low, p.y); } }
      expect(left, arena).toBeGreaterThan(text); expect(right, arena).toBeLessThan(1); expect(top, arena).toBeLessThan(0.8); expect(low, arena).toBeGreaterThan(-1);
    }
  });
});

it('skor çizgisi hiçbir pencerede can çubuğuna girmez', () => {
  for (const [wide, k] of [[1920, 1.5], [1280, 1], [1024, 0.8], [960, 0.75], [844, 0.56]] as const) {
    const digit = wide / 2 - (74 + reach(wide, k) + 38) * k;
    expect(digit, `${wide}`).toBeGreaterThanOrEqual(300 * Math.max(1, k) - 0.01);
  }
  expect(reach(1920, 1.5)).toBe(176);
});
