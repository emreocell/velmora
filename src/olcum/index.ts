import { campaign, counter, isId, isQuality, MAX_BYTES, MAX_EVENTS, MAX_MS, regions, settings, source, valid, type Name, type Props, type Sample } from './schema';
import { Frames } from './frames';

type Opening = Props<'acilis'>;
export interface Options extends Pick<Opening, 'mod' | 'dil' | 'kalite'> {
  screen(): Props<'nabiz'>['ekran'];
  mode?(): Opening['mod'];
  gl?: WebGLRenderingContext | WebGL2RenderingContext;
  enabled?: boolean;
  site?: boolean;
}
const ID = 'olcum.kim', OFF = 'olcum.kapali', BEAT = 30000, MINUTE = 60000;
/** Site tek kayıt yollar: çıkışı beklemez, sayfayı açıp hemen kaçan robotu da çoğunlukla saymaz. */
const ARRIVAL = 3000;
function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}
function privateMode(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  const yes = (v?: string | null) => v === '1' || v === 'yes';
  return !!nav.globalPrivacyControl || yes(nav.doNotTrack) || yes(nav.msDoNotTrack) || yes((window as Window & { doNotTrack?: string }).doNotTrack);
}
export function browser(): Opening['tarayici'] {
  const ua = navigator.userAgent;
  return /Edg/.test(ua) ? 'Edge' : /OPR/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'diger';
}
/** Engelliyse kart ailesi de bilinmez. Tam değer kapsam dışına çıkmaz. */
export function gpuFamily(gl: Options['gl']): Opening['kart'] {
  try {
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    if (gl && ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
      for (const family of ['NVIDIA','Intel','Apple','Mali','Adreno'] as const) if (renderer.includes(family)) return family;
      if (/AMD|Radeon/.test(renderer)) return 'AMD';
    }
  } catch { return 'diger'; }
  return 'diger';
}
function opening(o: Options): Opening {
  const short = Math.min(screen.width, screen.height);
  return { mod: o.mod, dil: o.dil, kalite: o.kalite, kart: gpuFamily(o.gl), tarayici: browser(),
    cihaz: matchMedia('(pointer: coarse)').matches ? short < 600 ? 'telefon' : 'tablet' : 'masaustu',
    ekran: short < 600 ? 'kucuk' : short < 1000 ? 'orta' : 'buyuk' };
}

// Kuyruk dolduğunda önce hata örneklerini ele. Nabız ve huni öncelikli.
const priority: Partial<Record<Name,number>> = {
  hata: 0, gorev: 1, ustalik: 1, acilis: 3, hamle: 3, hazir: 3, asama: 3, sayac: 3,
  nabiz: 4, ayrilis: 4, cikis: 4,
};
function rank(e: Sample) { return e.tur === 'hikaye' && e.adim === 'herbs.4' ? 3 : priority[e.tur] ?? 2; }
function lightest(queue: Sample[]): number {
  let light = queue.length-1;
  for (let i=light-1;i>=0;i--) if (rank(queue[i]) < rank(queue[light])) light = i;
  return light;
}

function origin(): string {
  const tag = new URLSearchParams(location.search).get('utm_source')?.toLowerCase();
  if (tag && campaign(tag)) return 'utm:' + tag;
  if (document.referrer) {
    try {
      const url = new URL(document.referrer);
      if (url.origin !== location.origin && source(url.hostname)) return url.hostname;
    } catch { return 'dogrudan'; }
  }
  return 'dogrudan';
}

/** Sitenin kendi sayfasından gelindi; geliş ilk sayfada sayıldı. */
function inside(): boolean {
  try { return !!document.referrer && new URL(document.referrer).origin === location.origin; } catch { return false; }
}

export function createMeter(o: Options) {
  const queue: Sample[] = [], frames = new Frames(), encoder = new TextEncoder();
  let counts: Record<string,number> = {}, kart: Opening['kart'] = 'diger', quality = isQuality(o.kalite) ? o.kalite : 'mid';
  let kim = '', oturum = '', last = 0, elapsed = 0, resumed = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopped = false, disabled = o.enabled === false, visible = false;
  let collect: ((reset: boolean) => void) | undefined;
  function reset(): void {
    clearInterval(timer); timer = undefined; queue.length = 0; kim = oturum = '';
    frames.drain(kart); frames.minute.clear(); elapsed = 0; counts = {}; collect?.(true);
  }
  function allowed(): boolean {
    try {
      if (!disabled && !privateMode() && !localStorage.getItem(OFF)) return true;
      localStorage.removeItem(ID);
    } catch { reset(); return false; }
    reset(); return false;
  }
  function flush(): void {
    try {
      if (!allowed() || !kim || !queue.length) return;
      if (localStorage.getItem(ID) !== kim) { reset(); return; }
      const now = performance.now(), ms = Math.max(0, Math.min(MAX_MS, Math.round(now - last))); last = now;
      const pack = () => JSON.stringify({ kim, oturum, ms, olaylar: queue });
      let body = pack();
      while (encoder.encode(body).length > MAX_BYTES) {
        if (queue.length <= 1) { queue.length = 0; return; }
        queue.splice(lightest(queue),1); body = pack();
      }
      queue.length = 0;
      // Beacon aynı kökene tam sayfa adresini (oda dâhil) ekleyebilir. `no-referrer` ise Firefox ve Safari'de Origin'i `null` yapar, sunucu geri çevirir.
      void fetch('/hat/olcum', { method: 'POST', body, keepalive: true, mode: 'same-origin', redirect: 'error',
        referrerPolicy: 'origin', credentials: 'omit' }).catch(() => false);
    } catch { queue.length = 0; }
  }
  function measure<K extends Name>(tur: K, props: Props<K>): void {
    if (!kim || !visible || (o.site && tur !== 'site')) return;
    const event: unknown = { ...props, tur };
    if (!valid(event)) return;
    if (event.tur === 'hikaye' && queue.some(e => e.tur === 'hikaye' && e.adim === event.adim)) return;
    queue.push(event);
    if (queue.length > MAX_EVENTS) queue.splice(lightest(queue),1);
  }
  function count(key: string): void {
    if (kim && visible && counter(key)) counts[key] = Math.min(1000000,(counts[key] ?? 0)+1);
  }
  /** Kırpılmamış saniye. Kare yolunda yalnız sayaç. */
  function frame(seconds: number, scale = 1): void {
    if (kim && visible && seconds > 0) frames.frame(seconds,scale,quality);
  }
  function sample(): void {
    const now = performance.now(), { minute } = frames;
    elapsed += now - resumed; resumed = now;
    collect?.(false);
    if (Object.keys(counts).length) { measure('sayac',{ deger: counts }); counts = {}; }
    frames.drain(kart,p => measure('performans',p),s => measure('takilma',s));
    if (elapsed < MINUTE) return;
    if (minute.n) measure('kare', { p50: minute.percentile(0.5), p5: minute.percentile(0.05) });
    minute.clear(); elapsed %= MINUTE;
  }
  function tick(): void {
    if (document.hidden || !allowed()) return;
    if (!o.site) {
      sample();
      measure('nabiz', { mod: o.mode?.() ?? o.mod, ekran: o.screen() });
    }
    flush();
  }
  function wake(): void {
    try {
      if (stopped || !allowed() || document.hidden || timer !== undefined) return;
      visible = true; last = resumed = performance.now();
      if (!kim) {
        const saved = localStorage.getItem(ID);
        kim = isId(saved) ? saved : randomId(); oturum = randomId();
        if (kim !== saved) localStorage.setItem(ID, kim);
        const kaynak = origin();
        if (o.site) { if (!inside()) measure('site',{ kaynak }); }
        else {
          const info = opening(o); kart = info.kart;
          measure('acilis',info);
          if (kaynak !== 'dogrudan') measure('kaynak',{ kaynak });
        }
      }
      timer = setInterval(tick, o.site ? ARRIVAL : BEAT);
    } catch { reset(); }
  }
  function hide(): void {
    if (!visible) return;
    if (kim && !o.site && allowed()) {
      sample(); measure('ayrilis',{ ekran: o.screen() }); measure('cikis', {});
    }
    flush(); visible = false; clearInterval(timer); timer = undefined;
  }
  function visibility(): void { if (document.hidden) hide(); else wake(); }
  function storage(e: StorageEvent): void {
    if (e.key === OFF || e.key === ID || e.key === null) {
      if (!allowed() || (e.key === ID && !e.newValue) || e.key === null) reset();
      else wake();
    }
  }
  type Values = Partial<Record<typeof settings[number],unknown>>;
  const previous: Values = {};
  function remember(values: Values, changes = false): void {
    for (const key of settings) {
      const v = key === 'keys' ? JSON.stringify(values.keys) : values[key];
      if (changes && previous[key] !== v) count('ayar.'+key);
      previous[key] = v;
    }
  }
  function setEnabled(on: boolean, values?: Values): void {
    if (values) remember(values,on && !!kim);
    disabled = !on;
    try {
      if (on) localStorage.removeItem(OFF); else localStorage.setItem(OFF, '1');
      disabled = false; // Tercih yazıldıysa bütün sekmeler aynı kaydı okur.
    } catch { if (!on) { reset(); return; } }
    wake();
  }
  function error(e: ErrorEvent): void {
    try {
      const url = new URL(e.filename);
      if (url.origin === location.origin && /\/(src|assets)\/.+\.[jt]s$/.test(url.pathname))
        measure('hata', { ad: e.error?.name ?? 'Error', satir: e.lineno });
    } catch { return; }
  }
  const lost = () => count('baglam');
  function dispose(): void {
    o.gl?.canvas?.removeEventListener('webglcontextlost',lost);
    stopped = true; hide(); reset();
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', hide); window.removeEventListener('pageshow', wake);
    window.removeEventListener('storage', storage); window.removeEventListener('error', error);
  }
  try {
    o.gl?.canvas?.addEventListener('webglcontextlost',lost);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', hide); window.addEventListener('pageshow', wake);
    window.addEventListener('storage', storage); window.addEventListener('error', error);
    if (disabled) setEnabled(false); else wake();
  } catch { reset(); }
  return { measure, frame, setEnabled, dispose, count,
    region: (name: typeof regions[number]) => frames.region(name),
    quality: (q: Opening['kalite']) => { if (isQuality(q)) quality = q; },
    active: () => !!kim && visible,
    settings: remember,
    onSample: (fn: typeof collect) => { collect = fn; },
  };
}
export type Meter = ReturnType<typeof createMeter>;
