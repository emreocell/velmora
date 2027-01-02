import { loadEnv, type Connect, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const cfg = JSON.parse(readFileSync(new URL('./game.config.json', import.meta.url), 'utf8'));
/** SITE_URL sitenin tam adresi (https://ad.com/ ya da https://ad.com/klasor/); canonical, hreflang, sitemap, robots ve llms.txt ondan çıkar. SITE_BASE yalnız klasördür. */
const slash = (path: string): string => path.replace(/\/*$/, '/');
const home = process.env.SITE_URL ? slash(process.env.SITE_URL) : '', base = slash(process.env.SITE_BASE ?? (home ? new URL(home).pathname : ''));
/** Kaynak dosya ve yayındaki adresi; `langs`: sayfa ?dil=tr ve ?dil=en ile de açılır. */
const PAGES: Record<string, { path: string; langs?: boolean }> = { 'index.html': { path: '', langs: true }, 'oyun.html': { path: 'oyun' }, 'geri-bildirim.html': { path: 'geri-bildirim', langs: true }, 'haftanin-koruyucusu.html': { path: 'haftanin-koruyucusu', langs: true }, 'kaynaklar.html': { path: 'kaynaklar', langs: true } };
/** Dışarıya verilmiş eski adres: aynı sayfa orada da durur, adres çubuğunu kendisi düzeltir. */
const OLD = 'oyun.html';

/** Oyun dosyalarının klasör özetleri (tools/yayin-surum.mjs); yalnız yayında dolu. */
const SURUM: Record<string, string> = JSON.parse(process.env.OYUN_SURUM ?? '{}'), FONTS = 'ui/yazi/fonts.css';
const versioned = (path: string): string => { const hash = SURUM[posix.dirname(path)]; return base + (hash ? `v/${hash}/` : '') + path; };
/** `src/surum.ts` indirmeleri çevirir; HTML'deki ön yüklemeyi ve yazı tipinin stil bağını derleme çevirir. */
const versions = (): Plugin => ({
  name: 'versions',
  transformIndexHtml: { order: 'post', handler: (html) => html.replace(/(<link rel="preload"[^>]* href=")([^"]+)/g, (_, head: string, href: string) => head + versioned(href.slice(base.length))) },
  renderChunk: (code) => (SURUM[posix.dirname(FONTS)] && code.includes(base + FONTS) ? { code: code.replaceAll(base + FONTS, versioned(FONTS)), map: null } : null),
});

const alternates = (path: string): [string, string][] => [['tr', `${home}${path}?dil=tr`], ['en', `${home}${path}?dil=en`], ['x-default', home + path]];
function meta(file: string, html: string): string {
  const { path, langs } = PAGES[file]!, title = /<title[^>]*>([^<]*)/.exec(html)![1]!, about = /name="description"[^>]* content="([^"]*)"/.exec(html)![1]!;
  const og: [string, string][] = [['type', 'website'], ['site_name', cfg.name], ['title', title], ['description', about], ['image', `${home || base}site/paylasim.jpg`], ['image:width', '1200'], ['image:height', '630'], ['locale', 'tr_TR'], ['locale:alternate', 'en_US']]; if (home) og.push(['url', home + path]);
  const links = home ? `<link rel="canonical" href="${home}${path}">${langs ? alternates(path).map(([lang, href]) => `<link rel="alternate" hreflang="${lang}" href="${href}">`).join('') : ''}` : '';
  return `<script>if(location.pathname!=="${base}${path}")history.replaceState(null,"","${base}${path}"+location.search+location.hash)</script>${links}${og.map(([k, v]) => `<meta property="og:${k}" content="${v}">`).join('')}<meta name="twitter:card" content="summary_large_image"><link rel="icon" type="image/svg+xml" href="/site/ikon.svg">`;
}
/** Sayfalardaki %GAME_NAME%, %GAME_TAGLINE%, %BASE_URL% ve %SITE_META% yer tutucularını doldurur. */
const words = (): Plugin => ({
  name: 'words',
  transformIndexHtml: { order: 'pre', handler: (raw, { filename }) => {
    const html = raw.replaceAll('%GAME_NAME%', cfg.name).replaceAll('%GAME_TAGLINE%', cfg.tagline.tr).replaceAll('%BASE_URL%', base); return html.replace('%SITE_META%', () => meta(basename(filename), html));
  } },
});
/** Temiz adresler: /oyun ve /oyun/ aynı sayfadır. Çıktı düz klasörlerdir, ayarsız sunucuda da çalışır. */
const addresses = (pages: boolean): Plugin => {
  const route = (file: (path: string) => string): Connect.NextHandleFunction => (req, _res, next) => {
    const [address, query] = req.url!.split(/\?(.*)/s), page = Object.values(PAGES).find(({ path }) => path && (address === base + path || address === `${base}${path}/`)); if (page) req.url = base + file(page.path) + (query === undefined ? '' : `?${query}`); next();
  };
  return {
    name: 'addresses', enforce: 'post',
    configureServer: ({ middlewares }) => { middlewares.use(route((path) => `${path}.html`)); },
    configurePreviewServer: ({ middlewares, config }) => {
      const out = join(config.root, config.build.outDir); middlewares.use(route((path) => `${path}/index.html`));
      return () => { middlewares.use((req, res, next) => { if (existsSync(join(out, decodeURI(req.url!.split('?')[0]!)))) { next(); return; } res.statusCode = 404; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(readFileSync(join(out, '404.html'))); }); };
    },
    generateBundle(_options, bundle) {
      // Pages, oyun.html dosyasını /oyun adresinde sunar. İkinci bir /oyun/ üretme.
      if (!pages) for (const [file, { path }] of Object.entries(PAGES)) { const page = bundle[file]; if (!path || page?.type !== 'asset') continue; this.emitFile({ type: 'asset', fileName: `${path}/index.html`, source: page.source }); if (file !== OLD) delete bundle[file]; }
      if (!home) return; const all = Object.values(PAGES);
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${home}sitemap.xml\n` });
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: readFileSync(new URL('./src/llms.txt', import.meta.url), 'utf8').replaceAll('%HOME%', home) });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${all.map(({ path, langs }) => `<url><loc>${home}${path}</loc>${langs ? alternates(path).map(([lang, href]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>`).join('') : ''}</url>`).join('\n')}\n</urlset>\n` });
    },
  };
};

export default defineConfig(({ mode }) => ({
  base, appType: 'mpa',
  define: { 'import.meta.env.MEDYA_URL': JSON.stringify(process.env.MEDYA_URL ?? loadEnv(mode, process.cwd(), 'MEDYA_URL').MEDYA_URL ?? ''), 'import.meta.env.SURUM': JSON.stringify(SURUM) },
  plugins: [words(), versions(), addresses(mode === 'pages')],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { host: '127.0.0.1' },
  // Oyunu baştan sona oynayan testler yoğun makinede uzar; süre hata sayılmasın.
  test: { maxWorkers: 2, testTimeout: 120_000, hookTimeout: 120_000 },
  // lab.html yalnız geliştirme sunucusunda açılır.
  // three ayrı parçadır: oyun değişen yayında özeti değişmez, dönen oyuncu onu yeniden indirmez.
  build: { target: 'es2022', rollupOptions: { input: ['index.html', 'oyun.html', 'kaynaklar.html', 'geri-bildirim.html', 'haftanin-koruyucusu.html', '404.html'], output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } } } },
}));
