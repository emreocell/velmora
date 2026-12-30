/** Node'un tip soymasıyla çalışır, derleme adımı yoktur. Oyunun uzantısız içe aktarmaları burada `.ts`e bağlanır. */
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('.') || !context.parentURL) return next(name, context);
    for (const tail of ['.ts', '/index.ts']) { const url = new URL(name + tail, context.parentURL); if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true }; }
    return next(name, context);
  },
});
const { serve } = await import('./index.ts');
if (process.argv.includes('--dene')) console.log('modüller yüklendi, dinleme açılmadı');
else serve();
