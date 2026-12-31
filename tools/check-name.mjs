// Oyun ya da kahraman adı game.config.json dışında geçiyorsa hata verir; böylece ad tek yerden değişir.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pages } from '../assets-src/readme/metin.mjs';
const { name, heroName } = JSON.parse(readFileSync('game.config.json', 'utf8'));
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n')
  .filter((f) => f && f !== 'game.config.json' && f !== 'package-lock.json' && f !== 'assets-src/readme/ayar.json' && f !== 'public/duello.json' /* sunucunun adresi */ && !/\.(png|jpe?g|webp|glb|ktx2|mp3|ogg|woff2|blend|mp4)$/i.test(f));
const re = new RegExp(`(?<![\\p{L}])(${[name, heroName].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}])`, 'iu');
let bad = 0;
// README'ler addan üretilir: adı taşıyabilirler, ama yalnız üretilmiş hâlleriyle aynıysalar.
const made = pages();
for (const [f, text] of Object.entries(made)) if (readFileSync(f, 'utf8').replace(/\r/g, '') !== text) { console.error(`${f}: üretilmiş hâliyle aynı değil, şablonu değiştirip node assets-src/readme/uret.mjs çalıştır`); bad++; }
for (const f of files) {
  if (re.test(f)) { console.error(`dosya adı: ${f}`); bad++; }
  if (made[f]) continue;
  let text; try { text = readFileSync(f, 'utf8'); } catch { continue; }
  text.split('\n').forEach((l, i) => { if (re.test(l)) { console.error(`${f}:${i + 1}: ${l.trim().slice(0, 120)}`); bad++; } });
}
console.log(bad ? `✗ ${bad} hata: ad yalnız game.config.json içinde yazılır` : '✓ ad yalnız game.config.json içinde, README üretilmiş hâliyle aynı');
process.exit(bad ? 1 : 0);
