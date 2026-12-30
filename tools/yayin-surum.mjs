import { hash } from 'node:crypto';
import { cpSync, existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { files, streaming } from './yayin-denetim.mjs';

/** Oyunun istediği klasörler. `site/` sayfalarındır; film ve müzik medya kökünden akar. */
const GAME = /^(?:audio|img|models|ui|world)\//;

/** Klasör → doğrudan içindeki dosyaların ad ve içerik özeti. Göreli bağlar (fonts.css, GLB resimleri) aynı klasörde kaldığı için çalışır. */
export function versions(root) {
  const parts = {};
  for (const file of files(root)) {
    if (!GAME.test(file) || streaming(file)) continue;
    (parts[posix.dirname(file)] ??= []).push(posix.basename(file), hash('sha256', readFileSync(join(root, file))));
  }
  return Object.fromEntries(Object.entries(parts).map(([dir, list]) => [dir, hash('sha256', list.join('\n')).slice(0, 10)]));
}

/** Sabit adlar da yerinde kalır: eski sekmeler ve geri alınan sürüm onları ister. */
export function place(root, table) {
  for (const file of files(root)) {
    const version = GAME.test(file) && !streaming(file) && table[posix.dirname(file)];
    if (version) cpSync(join(root, file), join(root, 'v', version, file));
  }
}

/** Bir önceki yayının özetli dosyaları: açık kalmış sekme kendi sürümünü bulsun. Yalnız o yayının kendi kuralları okunur, daha eskiler birikmez. */
export function carry(root, before) {
  const own = readFileSync(join(before, '_headers'), 'utf8').split('\n').filter((line) => /^\/(?:assets|v)\//.test(line)).map((line) => line.slice(1).replace(/\*$/, ''));
  const kept = files(before).filter((file) => own.some((rule) => file === rule || (rule.endsWith('/') && file.startsWith(rule))) && !existsSync(join(root, file)));
  for (const file of kept) cpSync(join(before, file), join(root, file));
  return kept;
}
