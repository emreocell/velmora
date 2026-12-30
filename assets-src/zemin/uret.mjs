// Zemin dokularını kurar: public/world/doga/zemin.webp (renk) ve zemin-yukseklik.webp. Bakmak için shots/zemin-katman.png.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

mkdirSync('shots', { recursive: true });
const r = spawnSync('python', [fileURLToPath(new URL('./zemin.py', import.meta.url))], { stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1', PYTHONPATH: fileURLToPath(new URL('../doga', import.meta.url)) } });
process.exit(r.status ?? 1);
