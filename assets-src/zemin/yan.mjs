// Resimleri yan yana dizer ve şerit ölçer: shots/zemin-yan.json = [{ out, cols, width, images: [...], strips }]
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const r = spawnSync('python', [fileURLToPath(new URL('./yan.py', import.meta.url)), process.argv[2] ?? 'shots/zemin-yan.json'], { stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
process.exit(r.status ?? 1);
