// Çekim sırası: aynı anda birden çok Chrome, süre ölçümü ise yalnız. Bellek azalınca yeni çekim açılmaz.
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { freemem, tmpdir } from 'node:os';
import { join } from 'node:path';

/** 'oyun-gpu.lock' eski betiklerin tek kilididir; yeni çekimler onu en son dener. */
const SLOTS = ['oyun-gpu-1.lock', 'oyun-gpu-2.lock', 'oyun-gpu.lock'].map((n) => join(tmpdir(), n)), GATE = join(tmpdir(), 'oyun-gpu-olcum.lock');
/** İkinci ve sonraki çekim için boş kalması gereken bellek; iki açılış arasındaki ara, ms (yeni Chrome belleğini alsın). */
const SPARE = 3.8e9, STAGGER = 9000, STARTING = 5000;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const age = (dir) => { try { return Date.now() - statSync(dir).mtimeMs; } catch { return Infinity; } };
const pidOf = (dir) => { try { return Number(readFileSync(join(dir, 'pid'), 'utf8')); } catch { return 0; } };
const running = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
/** Kilit bir sürecin elinde mi; sahibi ölmüşse kaldırır. */
function held(dir) {
  const life = age(dir); if (life === Infinity) return false;
  const pid = pidOf(dir); if (pid ? running(pid) : life < STARTING) return true;
  const grave = `${dir}.${process.pid}.${Date.now()}`; try { renameSync(dir, grave); rmSync(grave, { recursive: true, force: true }); } catch { /* başkası kaldırdı */ }
  return false;
}
function grab(dir) { if (held(dir)) return false; try { mkdirSync(dir); writeFileSync(join(dir, 'pid'), String(process.pid)); return true; } catch { return false; } }
const mine = (dir) => pidOf(dir) === process.pid;
const drop = (dir) => { if (mine(dir)) rmSync(dir, { recursive: true, force: true }); };
const waiting = (dir) => { try { return readdirSync(dir).includes('bekler'); } catch { return false; } };

/** Çekim yeri alır ve adını verir (her yerin Vite önbelleği ayrıdır); `limit` ms içinde bulamazsa null. */
export async function take(limit = 240000) {
  for (const t0 = Date.now(); Date.now() - t0 < limit; await pause(300 + Math.random() * 400)) {
    if (held(GATE)) continue;
    const busy = SLOTS.filter(held);
    if (busy.length && (freemem() < SPARE || Math.min(...busy.map(age)) < STAGGER)) continue;
    const got = SLOTS.find((dir) => !busy.includes(dir) && grab(dir)); if (got) return `yer${SLOTS.indexOf(got)}`;
  }
  return null;
}
/** Süre ölçümü: öbür çekimler bitene dek bekler, `work` sürerken yenisi başlamaz. `limit` ms içinde yalnız kalamazsa yine ölçer, `quiet` false döner. */
export async function alone(work, limit = 75000) {
  const own = SLOTS.find(mine), t0 = Date.now(), late = () => Date.now() - t0 > limit; let quiet = true;
  if (own) writeFileSync(join(own, 'bekler'), '');
  try {
    while (!grab(GATE)) { if (late()) { quiet = false; break; } await pause(200); }
    while (quiet && SLOTS.some((dir) => dir !== own && held(dir) && !waiting(dir))) { if (late()) quiet = false; else await pause(200); }
    return { value: await work(), quiet };
  } finally { drop(GATE); if (own) rmSync(join(own, 'bekler'), { force: true }); }
}
export function free() { drop(GATE); SLOTS.forEach(drop); }
/** Baştan sona ölçüm yapan betikler için: süreç bitene dek yalnız kalır. */
export async function hush(limit = 75000) {
  const t0 = Date.now(), wait = async (busy) => { while (busy() && Date.now() - t0 < limit) await pause(200); };
  await wait(() => !grab(GATE)); await wait(() => SLOTS.some((dir) => !mine(dir) && held(dir) && !waiting(dir)));
}
