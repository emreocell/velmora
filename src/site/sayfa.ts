/** Kaynak ve 404 sayfalarının ortak dil düğmesi. */
import { language, translate } from './metin';

export function page(english: Record<string, string>): void {
  const button = document.querySelector<HTMLButtonElement>('#dil')!, label = (): void => { const other = language() === 'tr' ? 'en' : 'tr'; button.textContent = other.toUpperCase(); button.lang = other; button.setAttribute('aria-label', other === 'en' ? 'English' : 'Türkçe'); };
  button.onclick = () => { translate(language() === 'tr' ? 'en' : 'tr', true, english); label(); }; translate(undefined, false, english); label();
}
