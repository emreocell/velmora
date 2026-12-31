import { MAX_HEIGHT, MAX_IMAGE, MIN_TIME, WIDTH, parseNote } from '../src/bildir/schema';
import type { Database } from './depo';

export interface FeedbackEnv {
  RESIM?: {
    put(key: string, data: Uint8Array): Promise<unknown>;
    get(key: string): Promise<{ body: BodyInit } | null>;
    delete(key: string): Promise<void>;
  };
  MAIL?: { send(message: unknown): Promise<void> };
  HABER?: string;
}

export const FORM = '/hat/bildirim', LIST = '/hat/panel/bildirimler';
export const BEGIN = FORM + '/basla';
export const MAX_BODY = MAX_IMAGE * 4 / 3 + 8192;
const DAY = 86400000, IMAGE_AGE = 60 * DAY, AGE = 180 * DAY, PAGE = 50;
const states = ['yeni','bakılıyor','bitti'];
const keyOf = (id: string) => id + '.webp';
const json = (raw: string) => { try { return JSON.parse(raw) as unknown; } catch { return null; } };

// Chromium opak tuvale renk profili ekleyebilir. Yalnız VP8 ana karesini tut.
function webp(raw: string): Uint8Array | null {
  if (!raw || raw.length > MAX_IMAGE * 4 / 3 || raw.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return null;
  const data = atob(raw), n = data.length;
  if (n < 32 || data.slice(0,4) !== 'RIFF' || data.slice(8,12) !== 'WEBP') return null;
  const bytes = Uint8Array.from(data, c => c.charCodeAt(0)), view = new DataView(bytes.buffer);
  if (view.getUint32(4,true) !== n-8) return null;
  let at = 12, declared = 0;
  if (data.slice(12,16) === 'VP8X') {
    if (n < 186 || view.getUint32(16,true) !== 10 || view.getUint32(20,true) !== 32
      || (view.getUint32(24,true) & 0xffffff) !== WIDTH-1 || data.slice(30,34) !== 'ICCP') return null;
    const profile = view.getUint32(34,true);
    if (profile < 128 || data.slice(74,78) !== 'acsp') return null;
    declared = (view.getUint32(27,true) & 0xffffff)+1;
    at = 38 + profile + (profile & 1);
  }
  if (at+20 > n || data.slice(at,at+4) !== 'VP8 ' || data.slice(at+11,at+14) !== '\x9d\x01\x2a') return null;
  const size = view.getUint32(at+4,true), height = view.getUint16(at+16,true), tag = view.getUint32(at+8,true) & 0xffffff;
  if (size + (size & 1) !== n-at-8 || view.getUint16(at+14,true) !== WIDTH || (declared && declared !== height)
    || !height || height > MAX_HEIGHT || (tag & 17) !== 16 || !(tag >> 5) || (tag >> 5) + 10 >= size) return null;
  if (at !== 12) {
    bytes.copyWithin(12,at);
    view.setUint32(4,n-at+4,true);
    return bytes.slice(0,n-at+12);
  }
  return bytes;
}

const KINDS: Record<string, string> = { goruntu: 'Görüntü sorunu', takilma: 'Takılma', ceviri: 'Çeviri', oneri: 'Öneri', oteki: 'Başka bir şey',
  sikayet: 'Şikâyet', hata: 'Hata', begendim: 'Beğeni' };
/** Mesaj düz metin gider. Yanıtla düğmesi, bıraktıysa oyuncunun adresine açılır. */
async function notify({ MAIL, HABER }: FeedbackEnv, { kaynak, tur, metin, ad, eposta, yer }: NonNullable<ReturnType<typeof parseNote>>, picture: boolean): Promise<void> {
  if (!MAIL || !HABER) return;
  const where = yer && `Yer: ${yer.bolge} · x ${yer.x}, y ${yer.y}, z ${yer.z} · ${yer.mod}`;
  const who = kaynak === 'site' && `Gönderen: ${ad ?? 'ad yok'}${eposta ? `, ${eposta}` : ', e-posta yok'}`;
  try {
    await MAIL.send({ from: HABER, to: HABER, ...(eposta && { replyTo: eposta }),
      subject: `${KINDS[tur] ?? tur} (${kaynak === 'oyun' ? 'oyundan' : 'siteden'})`,
      text: [metin, '', who, where, picture && 'Ekran görüntüsü yönetim panelinde.'].filter((x) => typeof x === 'string').join('\n') });
  } catch { console.warn('Bildirim kaydedildi, posta gönderilemedi.'); }
}

const randomId = () => crypto.randomUUID().replaceAll('-','');
export async function begin(db: Database) {
  const form = randomId();
  await db.batch([db.prepare('INSERT INTO form(id,an) VALUES(?,?)').bind(form,Date.now())]);
  return { form };
}

export async function submit(db: Database, env: FeedbackEnv, raw: string, form: string): Promise<number> {
  const note = parseNote(json(raw));
  if (!note) return 400;
  const { kaynak,tur,metin,ad,eposta,yer,resim } = note;
  const id = randomId();
  const bytes = resim === undefined ? null : webp(resim);
  if (resim !== undefined && !bytes) return 400;
  if (bytes && !env.RESIM) return 503;
  const now = Date.now();
  const [used] = await db.batch([db.prepare('DELETE FROM form WHERE id=? AND an BETWEEN ? AND ? RETURNING id')
    .bind(form,now-DAY,now-MIN_TIME)]);
  if (!used.results.length) return 400;
  if (bytes) await env.RESIM!.put(keyOf(id),bytes);
  try {
    await db.batch([db.prepare('INSERT INTO bildirim(id,an,kaynak,tur,metin,ad,eposta,yer) VALUES(?,?,?,?,?,?,?,?)')
      .bind(id,Date.now(),kaynak,tur,metin,ad,eposta,yer ? JSON.stringify({ ...yer, resim: !!resim }) : null)]);
  } catch (error) {
    if (resim) await env.RESIM!.delete(keyOf(id));
    throw error;
  }
  await notify(env,note,!!bytes);
  return 204;
}

export async function change(db: Database, id: string, raw: string): Promise<number> {
  const data = json(raw);
  if (!data || typeof data !== 'object' || Object.keys(data).length !== 1 || !('durum' in data)
    || typeof data.durum !== 'string' || !states.includes(data.durum)) return 400;
  const [updated] = await db.batch([db.prepare('UPDATE bildirim SET durum=? WHERE id=? AND an>? RETURNING id')
    .bind(data.durum,id,Date.now()-AGE)]);
  return updated.results.length ? 204 : 404;
}

export async function list(db: Database, params: URLSearchParams) {
  const state = params.get('durum'), cursor = params.get('once');
  if ([...params.keys()].some(k => !['durum','once'].includes(k) || params.getAll(k).length > 1)
    || (state && !states.includes(state)) || (cursor && !/^\d{13}-[a-f0-9]{32}$/.test(cursor))) return null;
  const now = Date.now(), [time,id] = cursor?.split('-') ?? [];
  const [{ results }] = await db.batch([db.prepare(`SELECT * FROM bildirim WHERE an>? AND (? IS NULL OR durum=?)
    AND (an,id)<(?,?) ORDER BY an DESC,id DESC LIMIT ?`).bind(now-AGE,state || null,state || null,cursor ? Number(time) : now+1,id ?? '',PAGE+1)]);
  const last = results[PAGE-1];
  return { once: results.length > PAGE ? last.an + '-' + last.id : null,
    satirlar: results.slice(0,PAGE).map(({ yer,...row }) => {
      const context = yer ? JSON.parse(String(yer)) : null;
      const resim = context?.resim && Number(row.an) > now-IMAGE_AGE ? row.id : null;
      if (context) delete context.resim;
      return { ...row, yer: context, resim };
    }) };
}

export async function image(db: Database, env: FeedbackEnv, id: string) {
  const [found] = await db.batch([db.prepare("SELECT id FROM bildirim WHERE id=? AND an>? AND json_extract(yer,'$.resim')=1")
    .bind(id,Date.now()-IMAGE_AGE)]);
  return found.results.length ? env.RESIM?.get(keyOf(id)) : null;
}

export async function clean(db: Database, env: FeedbackEnv, now: number): Promise<void> {
  // Silinemeyen nesnenin anahtarını bir sonraki gece için tut.
  const stale = "json_extract(yer,'$.resim')=1";
  try {
    for (;;) {
      const [{ results }] = await db.batch([db.prepare(`SELECT id FROM bildirim WHERE an<=? AND ${stale} LIMIT 50`).bind(now-IMAGE_AGE)]);
      if (!results.length) break;
      if (!env.RESIM) throw Error('Resim deposu bağlı değil');
      await Promise.all(results.map(row => env.RESIM!.delete(keyOf(String(row.id)))));
      await db.batch(results.map(row => db.prepare("UPDATE bildirim SET yer=json_remove(yer,'$.resim') WHERE id=?").bind(row.id)));
    }
  } finally {
    await db.batch([
      db.prepare('DELETE FROM form WHERE an<=?').bind(now-DAY),
      db.prepare(`DELETE FROM bildirim WHERE an<=? AND (${stale}) IS NOT TRUE`).bind(now-AGE),
      db.prepare(`UPDATE bildirim SET metin='',ad=NULL,eposta=NULL,yer='{"resim":true}'
        WHERE an<=? AND ${stale} AND metin<>''`).bind(now-AGE),
    ]);
  }
}
