/**
 * Sesi kaydedilmemiş replikleri `docs/ses-eksik.md` dosyasına yazar. Depo kökünden: `node assets-src/ses/eksik.mjs`
 * Kayıt, söyleyenin ve metnin özetiyle bulunduğundan değişen her satır da burada görünür.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const OUT = 'docs/ses-eksik.md', LANGS = ['tr', 'en'];
const server = await createServer({ server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
const load = (path) => server.ssrLoadModule(path);
try {
  const [{ spokenLines }, { speechKey }, { NPCS, VOICES }, { fill }] = await Promise.all(['/src/story/spoken.ts', '/src/audio/speech.ts', '/src/story/npcs.ts', '/src/config.ts'].map(load));
  const have = new Set(JSON.parse(await readFile('public/audio/konusma/dizin.json', 'utf8')));
  // Kahramanın adı ayarlardan gelir; özet dolu metinden, liste yer tutucuyla yazılır.
  const nameOf = (who) => VOICES[who]?.tr ?? NPCS.find((n) => n.id === who).name;
  const cell = (text) => text.replaceAll('|', '\\|');
  const rows = spokenLines().flatMap(({ id, who, text }) => LANGS.map((lang) => ({ id, who, lang, text: text[lang] })))
    .filter((r) => !have.has(speechKey({ who: r.who, text: fill(r.text) }))).sort((a, b) => a.who.localeCompare(b.who));
  const people = Map.groupBy(rows, (r) => r.who);
  await writeFile(OUT, [
    '# Sesi eksik satırlar', '',
    `Bu dosyayı \`node assets-src/ses/eksik.mjs\` yazar, elle düzenlenmez. ${people.size} kişi, ${rows.length} kayıt.`, '',
    '| Kişi | Kimlik | Dil | Metin |', '|---|---|---|---|',
    ...rows.map((r) => `| ${nameOf(r.who)} (\`${r.who}\`) | \`${r.id}\` | ${r.lang} | ${cell(r.text)} |`), '',
  ].join('\n'));
  console.log(`${OUT}: ${rows.length} kayıt eksik`);
} finally { await server.close(); }
