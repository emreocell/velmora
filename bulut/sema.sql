-- gun = İstanbul'da 1970-01-01'den beri gün sayısı. Zamanlar sunucu milisaniyesi.
CREATE TABLE IF NOT EXISTS oyuncu (
  kim TEXT PRIMARY KEY, ilk INTEGER NOT NULL, son INTEGER NOT NULL
) WITHOUT ROWID;

-- Nabızda değişen alanlar hiçbir indekste yok. Gece yarısında yeni günlük parça.
CREATE TABLE IF NOT EXISTS oturum (
  gun INTEGER NOT NULL, kim TEXT NOT NULL, id TEXT NOT NULL,
  son INTEGER NOT NULL, ms INTEGER NOT NULL, mod TEXT, ekran TEXT,
  ulke TEXT NOT NULL, cihaz TEXT, tarayici TEXT, kalite TEXT,
  PRIMARY KEY (gun, kim, id)
) WITHOUT ROWID;

-- Nabız dışındaki olaylar paket başına tek satır.
CREATE TABLE IF NOT EXISTS olay (
  gun INTEGER NOT NULL, an INTEGER NOT NULL, id BLOB NOT NULL,
  kim TEXT NOT NULL, oturum TEXT NOT NULL, veri TEXT NOT NULL,
  PRIMARY KEY (gun, an, id)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS gunluk (
  gun INTEGER PRIMARY KEY, tekil INTEGER NOT NULL, yeni INTEGER NOT NULL, ozet TEXT NOT NULL
);

-- Oyun bağlamı JSON, site mesajında NULL. Görsel kimliği satırla aynı.
CREATE TABLE IF NOT EXISTS bildirim (
  id TEXT PRIMARY KEY, an INTEGER NOT NULL, kaynak TEXT NOT NULL, tur TEXT NOT NULL,
  metin TEXT NOT NULL, ad TEXT, eposta TEXT, yer TEXT,
  durum TEXT NOT NULL DEFAULT 'yeni' CHECK (durum IN ('yeni','bakılıyor','bitti'))
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS bildirim_an ON bildirim(an,id);

-- İletişim bilgisi içermez. Gönderim tek kullanımlık süre anahtarını tüketir.
CREATE TABLE IF NOT EXISTS form (id TEXT PRIMARY KEY, an INTEGER NOT NULL) WITHOUT ROWID;
