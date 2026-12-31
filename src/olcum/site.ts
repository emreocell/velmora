import { createMeter } from '.';

/** Sitenin sayfaları yalnız ziyaret sayar. Oyundaki kapatma bu kökende de geçerli. */
export function visit(): void {
  if (!import.meta.env.PROD) return;
  try {
    const saved = JSON.parse(localStorage.getItem('kayit') ?? 'null');
    createMeter({ site: true, enabled: saved?.slices?.ayarlar?.stats !== false,
      mod: 'hikaye', dil: 'tr', kalite: 'low', screen: () => 'title' });
  } catch { return; }
}
