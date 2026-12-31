import { spells, steps, type Batch } from '../src/olcum/schema';

/** D1'in kullandığımız yüzü. Okuma ve yazma grupları kendi içinde atomik. */
interface Statement { bind(...args: (string | number | null)[]): Statement }
export interface Database {
  prepare(sql: string): Statement;
  batch(queries: Statement[]): Promise<{ results: Record<string, string | number | null>[] }[]>;
}

const DAY = 86400000, KEEP = 90, LIVE = 65000;
// Europe/Istanbul 2016'dan beri yıl boyu UTC+3.
const dayOf = (ms: number) => Math.floor((ms + 3 * 3600000) / DAY);
const dateOf = (day: number) => new Date(day * DAY).toISOString().slice(0,10);

export async function save(db: Database, batch: Batch, country: string, now: number): Promise<void> {
  const { kim, oturum, ms, olaylar } = batch, day = dayOf(now);
  // Tanıtım ziyareti, oyuncu ve oyun süresi sayılarını değiştirmez.
  const raw = olaylar.filter(e => e.tur !== 'nabiz');
  const packet = () => db.prepare('INSERT INTO olay(gun,an,id,kim,oturum,veri) VALUES (?,?,randomblob(16),?,?,?)')
    .bind(day,now,kim,oturum,JSON.stringify(raw));
  if (olaylar[0].tur === 'site') { await db.batch([packet()]); return; }
  const open = olaylar.find(e => e.tur === 'acilis');
  let mode = open?.mod, screen: string | null = null;
  for (const e of olaylar) {
    if (e.tur === 'nabiz') { mode = e.mod; screen = e.ekran; }
    if (e.tur === 'cikis') screen = 'kapali';
  }
  const queries = [
    db.prepare(`INSERT INTO oyuncu(kim,ilk,son) VALUES (?,?,?)
      ON CONFLICT(kim) DO UPDATE SET son=excluded.son WHERE son<excluded.son`).bind(kim,day,day),
    db.prepare(`INSERT INTO oturum(gun,kim,id,son,ms,mod,ekran,ulke,cihaz,tarayici,kalite)
      VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(gun,kim,id) DO UPDATE SET
      ms=ms+excluded.ms, son=max(son,excluded.son),
      mod=coalesce(excluded.mod,mod), ekran=coalesce(excluded.ekran,ekran),
      cihaz=coalesce(excluded.cihaz,cihaz), tarayici=coalesce(excluded.tarayici,tarayici),
      kalite=coalesce(excluded.kalite,kalite)`).bind(day,kim,oturum,now,ms,mode ?? null,screen,country,
      open?.cihaz ?? null,open?.tarayici ?? null,open?.kalite ?? null),
  ];
  if (raw.length) queries.push(packet());
  await db.batch(queries);
}

// Birden çok sekme ve farklı günler aynı kişiyi iki kez saymasın.
const PEOPLE = `WITH kisi AS (
  SELECT kim,max(gun) son,max(son>=?4 AND ekran='play') oynuyor,
    max(gun BETWEEN ?1-?3 AND ?1-1) onceki
  FROM oturum WHERE gun BETWEEN min(?1-?3,?2-29) AND ?2 GROUP BY kim
) SELECT count(*) FILTER(WHERE oynuyor) canli, count(*) FILTER(WHERE kisi.son=?2) bugun,
  count(*) FILTER(WHERE kisi.son>=?2-6) hafta, count(*) FILTER(WHERE kisi.son>=?2-29) ay,
  count(*) FILTER(WHERE kisi.son>=?1) tekil, count(*) FILTER(WHERE ilk>=?1) yeni,
  count(*) FILTER(WHERE onceki) onceki FROM kisi JOIN oyuncu USING(kim)`;

// Son tamamlanmış N dönüş günü. Henüz fırsatı olmayan kohort paydaya girmez.
const RETENTION = `WITH ziyaret AS (
  SELECT DISTINCT gun,kim FROM oturum WHERE gun BETWEEN ?1-7 AND ?2
) SELECT count(*) FILTER(WHERE ilk+1 BETWEEN ?1 AND ?2 AND gun=ilk+1) d1,
  count(*) FILTER(WHERE ilk+1 BETWEEN ?1 AND ?2 AND gun=ilk) n1,
  count(*) FILTER(WHERE ilk+7 BETWEEN ?1 AND ?2 AND gun=ilk+7) d7,
  count(*) FILTER(WHERE ilk+7 BETWEEN ?1 AND ?2 AND gun=ilk) n7
  FROM ziyaret JOIN oyuncu USING(kim)`;

const EVENTS = `WITH ham AS (
  SELECT kim,oturum,an,j.key sira,j.value veri,j.value->>'tur' tur
  FROM olay,json_each(olay.veri) j WHERE gun BETWEEN ?1 AND ?2
)`;
const FUNNEL = EVENTS + `, adim AS (
  SELECT kim,veri->>'adim' ad,row_number() OVER (PARTITION BY kim ORDER BY an DESC,sira DESC) s
  FROM ham WHERE tur='hikaye'
) SELECT ad,count(DISTINCT kim) sayi,count(*) FILTER(WHERE s=1) son FROM adim GROUP BY ad`;

// En yakın üst sıra. Ham örnekleri Worker belleğine taşımadan dağılımı çıkar.
const SPEED = EVENTS + `, olcu AS (
  SELECT tur,CASE tur WHEN 'hazir' THEN veri->>'menu' ELSE veri->>'p50' END a,
    CASE tur WHEN 'hazir' THEN veri->>'sahne' ELSE veri->>'p5' END b FROM ham WHERE tur IN ('hazir','kare')
), sira AS (
  SELECT *,cume_dist() OVER(PARTITION BY tur ORDER BY a) pa,cume_dist() OVER(PARTITION BY tur ORDER BY b) pb FROM olcu
) SELECT tur,min(a) FILTER(WHERE pa>=0.5) a50,min(a) FILTER(WHERE pa>=0.95) a95,
  min(b) FILTER(WHERE pb>=0.5) b50,min(b) FILTER(WHERE pb>=0.95) b95 FROM sira GROUP BY tur`;

// Yalnız dönem içindeki site ziyaretçilerinin izleyen aşamaları.
const FLOW = EVENTS + `, ziyaret AS (
  SELECT kim,min(an) bas FROM ham WHERE tur='site' GROUP BY kim
), oyun AS (
  SELECT kim,bas,min(an) giris FROM ziyaret LEFT JOIN ham USING(kim) WHERE tur='acilis' AND an>=bas GROUP BY kim
), hamle AS (
  SELECT kim,min(an) ilk FROM oyun JOIN ham USING(kim) WHERE tur='hamle' AND an>=giris GROUP BY kim
) SELECT (SELECT count(*) FROM ziyaret) site,(SELECT count(*) FROM oyun) oyun,(SELECT count(*) FROM hamle) hamle,
  count(DISTINCT kim) gorev FROM hamle JOIN ham USING(kim) WHERE tur='hikaye' AND veri->>'adim'='herbs.4' AND an>=ilk`;

const GPU = EVENTS + `, hiz AS (
  SELECT veri->>'kart' kart,veri->>'kalite' kalite,veri->>'p50' orta,veri->>'p5' dusuk,
    veri->>'kare' kare,veri->>'uyarlanan' uyarlanan FROM ham WHERE tur='performans'
), sira AS (
  SELECT *,cume_dist() OVER(PARTITION BY kart,kalite ORDER BY orta) a,
    cume_dist() OVER(PARTITION BY kart,kalite ORDER BY dusuk) b FROM hiz
) SELECT kart,kalite,min(orta) FILTER(WHERE a>=0.5) p50,min(dusuk) FILTER(WHERE b>=0.5) p5,
  sum(kare) kare,sum(uyarlanan) uyarlanan FROM sira GROUP BY kart,kalite`;

// Boyutlar yalnız kapalı şemadan. Kimlik ve ham satır Worker'a çıkmaz.
const GROUPS = {
  asama: [[],['kod','menu','sahne']],

  olum: [['bolge','x','z','neden'],[]],
  boss: [['kim','sonuc'],['sure','can']],
  ustalik: [['element','basamak'],[]],
  film: [['film','sonuc'],[]],
  karsilasma: [['mod','sonuc','silah','gecikme','yol'],['sure','bekleme']],
} as const;
const grouped = Object.entries(GROUPS).map(([kind,[keys,means]]) => {
  const columns = [...keys.map(k => "veri->>'"+k+"' AS "+k),
    ...means.map(k => "round(avg(veri->>'"+k+"'),1) AS "+k),'count(*) n'];
  const group = keys.length ? ' GROUP BY '+keys.map((_,i) => i+1).join(',') : '';
  return EVENTS + ' SELECT '+columns.join(',')+" FROM ham WHERE tur='"+kind+"'"+group+' HAVING count(*)>0 ORDER BY n DESC LIMIT 500';
});

type Pair = [string, number];
const dimensions = ['mod','ulke','cihaz','tarayici','kalite'] as const;
export async function report(db: Database, now: number, days: number, closed = false) {
  const end = dayOf(now) - Number(closed), start = end - days + 1, last = dayOf(now) - 1;
  const period = (sql: string) => db.prepare(sql).bind(start,end);
  const [people, retention, daily, duration, groups, funnel, speed, errors, matches, flow, sources, gpu, slow, totals, exits, durations, ...details] = (await db.batch([
    db.prepare(PEOPLE).bind(start,end,days,now-LIVE),
    db.prepare(RETENTION).bind(last-days+1,last),
    period('SELECT gun,count(DISTINCT kim) n FROM oturum WHERE gun BETWEEN ?1 AND ?2 GROUP BY gun'),
    period('SELECT sum(ms)/1000.0/count(DISTINCT id) sure FROM oturum WHERE gun BETWEEN ?1 AND ?2'),
    period(`SELECT mod,ulke,cihaz,tarayici,kalite,count(*) n FROM oturum WHERE gun BETWEEN ?1 AND ?2
      GROUP BY mod,ulke,cihaz,tarayici,kalite`),
    period(FUNNEL), period(SPEED),
    period(EVENTS + ` SELECT (veri->>'ad') || ' · ' || (veri->>'satir') ad,count(*) n FROM ham
      WHERE tur='hata' GROUP BY ad ORDER BY n DESC,ad LIMIT 20`),
    period(EVENTS + ` SELECT (veri->>'mod') || CASE WHEN veri->>'robot' THEN ' · robot' ELSE ' · canlı' END ||
      CASE WHEN veri->>'durum'='basladi' THEN ' · başladı' ELSE ' · bitti' END ad,count(*) n
      FROM ham WHERE tur='mac' GROUP BY ad ORDER BY n DESC,ad`),
    period(FLOW),
    period(EVENTS + ` SELECT veri->>'kaynak' ad,count(DISTINCT kim) n FROM ham WHERE tur IN ('site','kaynak') GROUP BY ad ORDER BY n DESC,ad LIMIT 50`),
    period(GPU),
    period(EVENTS + ` SELECT veri->>'bolge' bolge,sum(veri->>'yuz') yuz,sum(veri->>'uzun') uzun FROM ham WHERE tur='takilma' GROUP BY bolge`),
    period(EVENTS + ` SELECT c.key ad,sum(c.value) n FROM ham,json_each(ham.veri,'$.deger') c WHERE tur='sayac' GROUP BY ad ORDER BY n DESC,ad`),
    period(EVENTS + ` SELECT veri->>'ekran' ad,count(*) n FROM ham WHERE tur='ayrilis' GROUP BY ad ORDER BY n DESC,ad`),
    period(EVENTS + `, adim AS (
      SELECT veri->>'adim' adim,sum(veri->>'ms') ms FROM ham WHERE tur='gorev' GROUP BY kim,oturum,adim
    ) SELECT adim,round(avg(ms)) ms,count(*) n FROM adim GROUP BY adim`),
    ...grouped.map(period),
  ])).map(r => r.results);
  const counts = people[0] as Record<'canli' | 'bugun' | 'hafta' | 'ay' | 'tekil' | 'yeni' | 'onceki', number>;
  const ret = retention[0], ready = speed.find(s => s.tur === 'hazir'), fps = speed.find(s => s.tur === 'kare');
  const byDay = new Map(daily.map(row => [row.gun,row.n]));
  const split = {} as Record<typeof dimensions[number], Pair[]>;
  for (const key of dimensions) {
    const totals = new Map<string, number>();
    for (const row of groups) {
      const name = String(row[key] ?? 'diger');
      totals.set(name, (totals.get(name) ?? 0) + Number(row.n));
    }
    split[key] = [...totals].sort((a,b) => b[1]-a[1]);
  }
  funnel.sort((a,b) => steps.indexOf(String(a.ad))-steps.indexOf(String(b.ad)));
  const pairs = (rows: typeof errors, field = 'n'): Pair[] => rows.map(row => [String(row.ad), Number(row[field])]);
  const keys = pairs(totals), by = (prefix: string): Pair[] => keys.filter(([k]) => k.startsWith(prefix)).map(([k,n]) => [k.slice(prefix.length),n]);
  const silah: Pair[] = [];
  for (const w of ['sword','staff','bow']) {
    const n = by(w+'-').reduce((sum,[,value]) => sum+value,0);
    if (n) silah.push([w,n]);
  }
  const { site,oyun,hamle,gorev } = flow[0];
  const extra = Object.fromEntries(Object.keys(GROUPS).map((k,i) => [k,details[i]])) as Record<keyof typeof GROUPS,typeof errors>;
  return {
    ...extra, gorev: durations, akis: [site,oyun,hamle,gorev], kaynak: pairs(sources), kart: gpu, takilma: slow,
    baglam: keys.find(([k]) => k==='baglam')?.[1] ?? 0, girdi: by('girdi.'), ayar: by('ayar.'),
    silah, buyu: keys.filter(([k]) => spells.test(k)), ayrilis: pairs(exits),
    ...counts, geri: counts.tekil-counts.yeni, d1: [ret.d1,ret.n1], d7: [ret.d7,ret.n7],
    ortalama: duration[0].sure, ...split, hikaye: pairs(funnel,'sayi'), sonAdim: pairs(funnel,'son'),
    hata: pairs(errors), mac: pairs(matches), menu: ready ? [ready.a50,ready.a95] : null,
    sahne: ready ? [ready.b50,ready.b95] : null, fps: fps ? [fps.a50,fps.b50] : null,
    gunler: Array.from({ length: days }, (_,i) => [dateOf(start+i),byDay.get(start+i) ?? 0]),
  };
}

export async function summarize(db: Database, now: number): Promise<void> {
  const day = dayOf(now), cutoff = day - KEEP + 1;
  try {
    const { canli: _live, ...summary } = await report(db,now,1,true);
    await db.batch([db.prepare('INSERT OR REPLACE INTO gunluk(gun,tekil,yeni,ozet) VALUES (?,?,?,?)')
      .bind(day-1,summary.tekil,summary.yeni,JSON.stringify(summary))]);
  } finally {
    // Özet hatası eskimiş veriyi tutmasın.
    await db.batch([
      db.prepare('DELETE FROM olay WHERE gun<?').bind(cutoff),
      db.prepare('DELETE FROM oturum WHERE gun<?').bind(cutoff),
      db.prepare('DELETE FROM oyuncu WHERE son<?').bind(cutoff),
    ]);
  }
}
