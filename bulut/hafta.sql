-- İmzalı başlangıcın kimliği tek kullanımlık. Yalnız tamamlanan denemeler yazılır.
CREATE TABLE IF NOT EXISTS hafta (
  id TEXT PRIMARY KEY NOT NULL,
  hafta INTEGER NOT NULL,
  oyuncu TEXT NOT NULL,
  ad TEXT NOT NULL,
  ms INTEGER NOT NULL CHECK (ms > 0),
  vurus INTEGER NOT NULL CHECK (vurus > 0),
  gizli INTEGER NOT NULL DEFAULT 0 CHECK (gizli IN (0,1))
);
CREATE INDEX IF NOT EXISTS hafta_sira ON hafta (hafta, gizli, ms, id);
CREATE INDEX IF NOT EXISTS hafta_kisi ON hafta (hafta, oyuncu, gizli, ms, id);
