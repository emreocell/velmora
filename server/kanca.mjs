/** Oyunun kaynaklarını derlemeden çalıştırır: uzantısız içe aktarmalar `.ts`e bağlanır, tipler Node'un kendi çeviricisiyle soyulur. */
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

/** Oyunun kaynağı; paketleri sunucunun klasöründen gelir. */
const GAME = new URL('../src/', import.meta.url).href, read = (url) => readFileSync(fileURLToPath(url), 'utf8');
/** Vite'ın sayfaya yazdığı ayarların buradaki karşılığı. */
const ENV = "({ BASE_URL: '/', DEV: false })";

registerHooks({
  resolve(name, context, next) {
    if (!context.parentURL) return next(name, context);
    if (!name.startsWith('.')) { try { return next(name, context); } catch (e) { if (!context.parentURL.startsWith(GAME)) throw e; return next(name, { ...context, parentURL: import.meta.url }); } }
    if (name.endsWith('.json')) return { url: new URL(name, context.parentURL).href, format: 'module', shortCircuit: true };
    for (const tail of ['.ts', '/index.ts']) { const url = new URL(name + tail, context.parentURL); if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true }; }
    return next(name, context);
  },
  load(url, context, next) {
    if (url.startsWith(GAME) && url.endsWith('.json')) return { format: 'module', source: `export default ${read(url)}`, shortCircuit: true };
    if (!url.startsWith(GAME) || !url.endsWith('.ts')) return next(url, context);
    return { format: 'module', source: stripTypeScriptTypes(read(url).replaceAll('import.meta.env', ENV), { mode: 'transform' }), shortCircuit: true };
  },
});
