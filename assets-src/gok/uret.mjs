/** Göğün dokularını üretir: node assets-src/gok/uret.mjs. */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), PYTHON = process.env.PYTHON ?? 'python';
for (const script of ['bulut.py', 'tuy.py']) {
  const done = spawnSync(PYTHON, [join(HERE, script)], { encoding: 'utf8', timeout: 200_000, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  console.log(done.stdout + done.stderr);
  if (done.status) process.exit(done.status);
}
