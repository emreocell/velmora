/**
 * Oyunun sabit adlı dosyaları yayında `/v/<klasörün içerik özeti>/…` altından gelir: tarayıcı bir yıl saklar, bir daha sormaz.
 * Tabloyu `tools/yayin.mjs` verir. Geliştirmede boştur, adresler olduğu gibi kalır.
 */
import { DefaultLoadingManager } from 'three';

const base: string = import.meta.env.BASE_URL, HOME = `${base}v/`, MISSING = 404;

export function versioned(url: string, table: Record<string, string> = import.meta.env.SURUM): string {
  const path = url.startsWith(base) ? url.slice(base.length) : url.replace(/^\.\//, ''), hash = table[path.slice(0, path.lastIndexOf('/'))];
  return hash ? `${HOME}${hash}/${path}` : url;
}

/** Yükleyiciler ve `fetch` aynı adresi ister. Sürüm sunucudan kalkmışsa (geri alma, eski sekme) dosyanın sabit adı denenir. */
export function useVersions(): void {
  DefaultLoadingManager.setURLModifier((url) => versioned(url));
  const plain = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input, init) => {
    const asked = typeof input === 'string' ? versioned(input) : input, answer = await plain(asked, init);
    if (answer.status !== MISSING) return answer;
    const { pathname } = new URL(asked instanceof Request ? asked.url : asked, location.href);
    return pathname.startsWith(HOME) ? plain(base + pathname.slice(HOME.length).replace(/^[^/]+\//, ''), init) : answer;
  };
}
