// Tarayıcı açamayan işçiler için: isteği shots/ içine bırakır, dışarıdaki aracı yapar.
// node tools/istek.mjs shot --lab <ad> --t 0,1.5 [--q high] [--size 1600x900] [--query "a=1&b=2"] [--bench]
// node tools/istek.mjs olc --is acilis|site [--kez 3] [--q high] [--size 1280x720] [--dpr 1] [--profil] [--taban]
// node tools/istek.mjs commit "mesaj"
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';

const [kind, ...args] = process.argv.slice(2);
if (!['shot', 'olc', 'commit'].includes(kind)) { console.error('shot, olc ya da commit'); process.exit(2); }
mkdirSync('shots', { recursive: true });
const id = `${Date.now()}-${process.pid}`;
const answer = `shots/cevap-${id}.json`;
writeFileSync(`shots/istek-${id}.tmp`, JSON.stringify({ kind, args }));
renameSync(`shots/istek-${id}.tmp`, `shots/istek-${id}.json`);
for (const t0 = Date.now(); !existsSync(answer); await new Promise((r) => setTimeout(r, 400))) {
  if (Date.now() - t0 > 600000) { console.error('aracı 10 dakikada cevap vermedi'); process.exit(3); }
}
const { code, text } = JSON.parse(readFileSync(answer, 'utf8'));
rmSync(answer, { force: true });
console.log(text);
process.exit(code);
