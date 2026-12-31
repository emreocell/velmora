/** Yük sınaması: `node server/yuk.mjs --oda 20 --insan 1 --saniye 60`; `--birlikte` koruyucu odalarını ölçer. Kendi sunucusunu bu makinede boş bir kapıda açar, dışarıya bağlanmaz. */
import './kanca.mjs';

const arg = (name, usual) => { const i = process.argv.indexOf(`--${name}`), n = i < 0 ? usual : Number(process.argv[i + 1]); if (!Number.isInteger(n) || n < 1) { console.error(`--${name} pozitif tam sayı olmalı`); process.exit(2); } return n; };
// Ölçülen sunucu ayrı süreçtir; ölçen öldürülürse o da kapanır.
if (process.argv.includes('--sunucu')) { process.once('disconnect', () => process.exit(0)); (await import('./index.ts')).serve(); }
else { const coop = process.argv.includes('--birlikte'), { load } = await import('./yuk.ts'); process.exit(await load({ rooms: arg('oda', coop ? 10 : 20), people: Math.min(coop ? 4 : 6, arg('insan', coop ? 4 : 1)), seconds: arg('saniye', 60), coop }) ? 0 : 1); }
