/** Köy evi, baştan sona: node assets-src/ev/uret.mjs [yakin] [uzak]. Ara dosyalar shots/ev, sonuç public/models/koy2/ev.glb */
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BLENDER = process.env.BLENDER ?? 'blender', PYTHON = process.env.PYTHON ?? 'python';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '../..'), WORK = join(ROOT, 'shots/ev'), OUT = join(ROOT, 'public/models/koy2');
const wanted = process.argv.slice(2), models = wanted.length ? wanted : ['yakin', 'uzak'];

function run(program, args) {
  const done = spawnSync(program, args, { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (done.error || done.status !== 0) { console.error(done.stdout, done.stderr, done.error?.message ?? `${program} çıkışı ${done.status}`); process.exit(1); }
  console.log((done.stdout ?? '').split('\n').filter((l) => /üçgen|KB|örnek/.test(l)).join('\n'));
}
mkdirSync(WORK, { recursive: true }); mkdirSync(OUT, { recursive: true });
run(PYTHON, [join(HERE, 'resim.py')]);
run(BLENDER, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', join(HERE, 'ev.py'), '--', ...models]);
run(process.execPath, [join(HERE, 'paket.mjs'), join(OUT, 'ev.glb'), join(WORK, 'atlas.webp'), join(WORK, 'yakin.bin'), join(WORK, 'uzak.bin')]);
