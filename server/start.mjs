/** Node'un tip soymasıyla çalışır, derleme adımı yoktur. */
import './kanca.mjs';

const { serve } = await import('./index.ts');
if (process.argv.includes('--dene')) { await (await import('./dunya.ts')).openDens(); console.log('modüller ve koruyucular yüklendi, dinleme açılmadı'); }
else serve();
