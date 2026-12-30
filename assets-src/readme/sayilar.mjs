/** README'deki her sayı buradan çıkar: node assets-src/readme/sayilar.mjs [--test <vitest'in saydığı test>]. Sonucu `sayilar.json`a yazar; şablon {{sayi.ad}} ile okur.
 *  Süreler `docs/hiz.md` ölçümleridir (RTX 3060, Chrome); burada elle sayı yazılmaz. */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = new URL('./sayilar.json', import.meta.url), read = (file) => readFileSync(file, 'utf8'), at = process.argv.indexOf('--test');
const find = (file, re) => { const m = re.exec(read(file)); if (!m) throw new Error(`${file}: ${re} bulunamadı`); return m.slice(1).map((s) => Number(s.replace(',', '.'))); };
const speed = 'docs/hiz.md', heavy = (scene) => find(speed, new RegExp(`\\| ${scene}[^|]*\\| [\\d,]+ → ([\\d,]+) \\|[^|]*\\|[^|]*\\| \\d+ → (\\d+)`)), files = execFileSync('git', ['ls-files', 'public'], { encoding: 'utf8' }).split('\n');
const [village, calls] = heavy('Köy'), before = (() => { try { return JSON.parse(read(OUT)); } catch { return {}; } })();

const numbers = {
  /** docs/hiz.md, "Ağır sahneler · 1920×1080 high": kare süresi, ms */ koy: village, cagri: calls, kiyi: heavy('Ayna Koyu')[0], dortnal: heavy('Dörtnala')[0], mavi: heavy('Kırık Gök')[0],
  /** Aynı tablo ve altındaki tekrar: en ağır dövüş iki koşuda ayrı çıktı. */ kokEn: heavy('Kök Ana')[0], kokAz: find(speed, /Kök Ana tekrarında ([\d,]+) ms/)[0],
  /** "Son ölçüm · 1280×720 high": başlığa, sn */ soguk: find(speed, /Başlığa, soğuk sn \|[^|]*\| ([\d,]+)/)[0], sicak: find(speed, /Başlığa, sıcak sn \|[^|]*\| ([\d,]+)/)[0],
  /** Başlığa dek inen, MB */ inen: find(speed, /Başlık ([\d,]+) MB/)[0],
  model: files.filter((f) => f.endsWith('.glb')).length, film: files.filter((f) => /^public\/film\/.*\.mp4$/.test(f)).length,
  /** Arazinin kenarı, m */ kenar: find('src/world/layout/plan.ts', /EXTENT = (\d+)/)[0],
  bagimlilik: Object.keys(JSON.parse(read('package.json')).dependencies).length, three: JSON.parse(read('node_modules/three/package.json')).version,
  /** Uçuşun en yüksek hızı, m/sn */ ucus: find('src/player/tuning.ts', /cruise: \d+, boost: \d+, max: (\d+)/)[0],
  test: at > 0 ? Number(process.argv[at + 1]) : before.test,
};
writeFileSync(OUT, `${JSON.stringify(numbers, null, 1)}\n`); console.log(numbers);
