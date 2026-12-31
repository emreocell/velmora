/** Yük sınamasının gövdesi: ayrı süreçteki gerçek sunucuya gerçek hatlarla bağlanan, robotun sürdüğü oyuncular. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { CoopClient } from '../src/birlikte/client';
import { KINDS, type Kind } from '../src/birlikte/protocol';
import { createRng } from '../src/core/rng';
import type { Link } from '../src/net/link';
import { SocketLink } from '../src/net/socket';
import { Bot, type Eyes } from '../src/takim/bot';
import { TeamClient } from '../src/takim/client';
import { USUAL_PLAN, type ClientMsg, type Plan, type Pose } from '../src/takim/protocol';
import { ARENAS, homeOf } from '../src/takim/spots';
import { openGrounds } from './dunya';
import type { Health } from './pulse';

/** Oyuncuların adımı ve nabzın sorulduğu aralık, ms; sunucunun açılması beklenen süre, sn. */
const FRAME = 16, ASK = 5000, PATIENCE = 30;
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const clock = (): number => performance.now() / 1000;

/** Hattan geçen bayt. */
const meter = { down: 0, up: 0 };
function counted(link: Link): Link {
  return { get open() { return link.open; }, send: (t) => { meter.up += t.length; link.send(t); }, close: () => link.close(), listen: (on) => link.listen({ message: (t) => { meter.down += t.length; on.message(t); }, close: () => on.close() }) };
}

/** İnsan yerine oturan robot: duruşu 30 Hz yollar, sözünü istemciden geçirir. */
class Rider {
  readonly client = new TeamClient();
  private bot: Bot | null = null;
  private last: Pose | null = null;
  private readonly shots = new Map<number, number>();
  lost = 0; denied = 0; fights = 0;
  private readonly eyes: Eyes;
  private readonly seed: number;
  constructor(seed: number) {
    this.seed = seed; const { client } = this;
    this.eyes = { people: 6, mana: () => 100, pose: (s) => (client.up(s) ? (s === client.seat ? this.last : client.tracks[s]!.latest) : null), say: (m) => this.say(m) };
    client.events = { lost: () => { this.lost++; }, deny: () => { this.denied++; }, match: (v, was) => { if (v.phase === 'count' && was.phase !== 'count') { this.fights++; this.rise(); } }, rise: (s) => { if (s === client.seat) this.rise(); }, cast: (seat, _to, c) => client.seen(seat, c.n, 0.08) };
  }
  private rise(): void { const { client } = this, { plan, seat } = client; this.bot = new Bot(seat, plan.arena, plan.kind, createRng(this.seed + this.fights), client.gear); this.bot.rise(homeOf(plan.arena, seat, plan.people), client.server); this.last = null; }
  private say(m: ClientMsg): boolean {
    const { client } = this;
    switch (m.k) {
      case 'pose': this.last = m; return true;
      case 'cast': { const { k: _k, n, t: _t, ...rest } = m; this.shots.set(n, client.cast(rest)); return true; }
      case 'claim': { const n = this.shots.get(m.n); if (n !== undefined) client.claim(n, m.seat, m.share); return true; }
      case 'dodge': client.dodge(m.roll); return true;
      case 'swap': client.swap(m.weapon); return true;
      default: return false;
    }
  }
  step(now: number, dt: number): void {
    const { client } = this; client.update(now, dt); if (!client.inRoom) return;
    if (!client.playing) { if (!client.ready && client.crew.length) client.wear(client.gear, true); return; }
    if (client.view.phase === 'fight' && client.up(client.seat)) this.bot?.step(client.server, this.eyes);
    if (this.last && client.due) { const { t: _t, ...p } = this.last; client.pose({ ...p, act: p.act, an: p.an }); }
  }
}

/** Birlikte oyuncusu: koruyucunun çevresinde döner, atar, vurduğunu söyler; canı bitmez. Gövdesi yoktur, yük sunucudadır. */
class Hunter {
  readonly client = new CoopClient();
  private readonly home: { x: number; y: number; z: number };
  private readonly k: number;
  private shotAt = 0;
  lost = 0; denied = 0; fights = 0; acts = 0; guards = 0;
  constructor(kind: Kind, home: { x: number; y: number; z: number }, k: number) {
    this.home = home; this.k = k; const { client } = this; client.wish = kind; client.loaded(kind); client.events = { lost: () => { this.lost++; }, act: () => { this.acts++; }, guard: () => { this.guards++; }, match: (phase) => { if (phase === 'fight') this.fights++; } };
  }
  step(now: number, dt: number): void {
    const { client, home, k } = this; client.update(now, dt); if (!client.inRoom) return;
    if (client.phase === 'lobby') { if (!client.ready && client.crew.some((m) => m)) client.wear(client.gear, true); return; }
    if (!client.playing) { if (!client.ready) client.again(); return; }
    const a = now * 0.5 + k * 1.6, r = 9 + 3 * Math.sin(now * 0.7 + k), x = home.x + Math.cos(a) * r, z = home.z + Math.sin(a) * r;
    if (client.due) client.pose({ p: [x, home.y, z], v: [-Math.sin(a) * r * 0.5, 0, Math.cos(a) * r * 0.5], r: [a, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0, hp: 1, w: 0 });
    if (client.phase === 'fight' && now > this.shotAt) { this.shotAt = now + 0.42; client.hurt({ a: 6, e: null, w: 'staff', s: 0.1, p: [home.x, home.y + 1, home.z], d: [0, 0, 1] }); }
  }
}
interface Player { client: { join(link: Link, code: string, name: string, now: number): void; leave(): void; code: string }; step(now: number, dt: number): void; lost: number; denied: number; fights: number }

export async function load({ rooms, people, seconds, coop = false }: { rooms: number; people: number; seconds: number; coop?: boolean }): Promise<boolean> {
  const sites = coop ? (await openGrounds()).sites! : null;
  const probe = createServer().listen(0, '127.0.0.1'); await once(probe, 'listening'); const { port } = probe.address() as AddressInfo; probe.close(); await once(probe, 'close');
  const env = { ...process.env, DUELLO_PORT: String(port), DUELLO_HOST: '127.0.0.1', DUELLO_ORIGINS: '', TAKIM_ODA: String(rooms), BIRLIKTE_ODA: coop ? String(rooms) : '0', DUELLO_BAGLANTI: String(rooms * people + 4) }, child = spawn(process.execPath, [fileURLToPath(new URL('./yuk.mjs', import.meta.url)), '--sunucu'], { env, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  let over = false; child.once('exit', (code, signal) => { if (!over) console.error(`sunucu kendiliğinden kapandı: kod ${code}, sinyal ${signal}, ${process.uptime().toFixed(1)}. sn`); });
  type Said = Health & Record<'takim' | 'birlikte', { rooms: number; guests: number }>; const path = coop ? 'birlikte' : 'takim', ask = async (): Promise<Said> => (await fetch(`http://127.0.0.1:${port}/saglik`)).json() as Promise<Said>;
  try {
    for (let k = 0; ; k++) { try { if ((await ask())[path]) break; throw new Error(`${path} açılmadı`); } catch (e) { if (k > PATIENCE * 10) throw e; await wait(100); } }
    const riders: Player[] = [], hunters: Hunter[] = [], open = (r: Player, code: string): void => r.client.join(counted(new SocketLink(`ws://127.0.0.1:${port}/${path}`)), code, 'Yük', clock());
    let last = clock(); const beat = setInterval(() => { const now = clock(), dt = now - last; last = now; for (const r of riders) r.step(now, dt); }, FRAME);
    const hunt = async (at: NonNullable<typeof sites>): Promise<void> => {
      const crews = Array.from({ length: rooms }, (_, i) => { const kind = KINDS[i % KINDS.length]!, crew = Array.from({ length: people }, (__, k) => new Hunter(kind, at.get(kind)!.home, k)); riders.push(...crew); hunters.push(...crew); open(crew[0]!, ''); return crew; }); await wait(1000);
      for (const [first, ...rest] of crews) for (const r of rest) open(r, first!.client.code); await wait(8000); for (const h of hunters) h.acts = h.guards = 0;
    }, muster = async (): Promise<void> => {
      const heads = Array.from({ length: rooms }, (_, i) => { const r = new Rider(i * 100), plan: Plan = { ...USUAL_PLAN, people: 6, arena: ARENAS[i % ARENAS.length]!, kind: i % 2 ? 'muhur' : 'dovus' }; r.client.building(true); r.client.propose(plan); riders.push(r); open(r, ''); return r; }); await wait(1000);
      heads.forEach((h, i) => { for (let k = 1; k < people; k++) { const r = new Rider(i * 100 + k); riders.push(r); open(r, h.client.code); } }); await wait(1000); for (const h of heads) h.client.building(false); await wait(4000);
    };
    await (sites ? hunt(sites) : muster());
    await ask(); meter.down = meter.up = 0; const from = clock(), said: Awaited<ReturnType<typeof ask>>[] = [];
    while (clock() - from < seconds) { await wait(ASK); said.push(await ask()); }
    clearInterval(beat); const spent = clock() - from, end = said.at(-1)!, cpu = said.reduce((n, h) => n + h.cpu, 0) / said.length, kb = (n: number): string => (n / riders.length / spent / 1024).toFixed(1), lost = riders.reduce((n, r) => n + r.lost, 0), idle = riders.filter((r) => r.fights === 0).length;
    console.log(JSON.stringify({ oyun: path, oda: end[path].rooms, hat: end[path].guests, ...(!coop && { robot: rooms * (6 - people) }), ...(coop && { hamleKisiSn: Number((hunters.reduce((n, h) => n + h.acts, 0) / hunters.length / spent).toFixed(2)), halKisiSn: Number((hunters.reduce((n, h) => n + h.guards, 0) / hunters.length / spent).toFixed(1)) }), saniye: Math.round(spent), cekirdek: Number(cpu.toFixed(3)), cekirdekEnCok: Math.max(...said.map((h) => h.cpu)), bellekMB: end.mb, tikGecikmesiP95ms: Math.max(...said.map((h) => h.tick.late95)), tikSuresiP95ms: Math.max(...said.map((h) => h.tick.work95)), tikEnUzunMs: Math.max(...said.map((h) => h.tick.most)), asagiKBsn: kb(meter.down), yukariKBsn: kb(meter.up), kopan: lost, baslamayan: idle, geriCevrilenAtis: riders.reduce((n, r) => n + r.denied, 0) }, null, 1));
    for (const r of riders) r.client.leave(); return lost === 0 && idle === 0 && end.ok;
  } finally { over = true; child.kill('SIGTERM'); }
}
