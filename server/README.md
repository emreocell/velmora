# Oyun sunucusu

Tek süreç, veritabanı yok. Odalar bellekte durur; ad dışında kişisel bilgi ve günlük tutulmaz, IP hiçbir yere yazılmaz. Odadaki sohbet yalnız iletilir; mesajlar ne saklanır ne yazılır.
Kurallar ve denetim `../src/duel`, `../src/takim` ve `../src/birlikte` içindedir, burası yalnız WebSocket kabuğudur. Derleme yok: Node 24 ya da 25 (`kanca.mjs`, Node'un deneysel `stripTypeScriptTypes` işlevini kullanır; 26'da denenmedi).

```
cd server
npm install
npm run dene                                   # dinlemeden yükleme denetimi
DUELLO_PORT=<port> npm start                   # yalnız bu makineden erişilir
npm run yuk                                    # 20 oda × 6 robot, 60 sn; kendi sunucusunu açar
npm run yuk -- --birlikte                      # 10 koruyucu odası × 4 hat, 60 sn
```

| Yol | |
|---|---|
| `/` | düello odaları |
| `/takim` | takım odaları (2v2, 3v3) |
| `/birlikte` | koruyucu odaları (2–4 kişi). Koruyucuların dünyası açılışta yaklaşık 2 sn'de yüklenir, yol ondan sonra açılır; yüklenemezse öteki yollar çalışmayı sürdürür |
| `GET /saglik` | JSON: açık süre, oda ve hat sayısı, tik gecikmesi ve süresi (p95, ms), işlemci payı, bellek. Tikler 40 ms'den çok gecikiyorsa 503 |

| Ayar | Anlamı |
|---|---|
| `DUELLO_PORT` | zorunlu |
| `DUELLO_HOST` | boşsa `127.0.0.1`; önünde ters vekil (wss) varsa öyle kalsın |
| `DUELLO_ORIGINS` | virgülle ayrılmış izinli sayfa kökleri; boşsa hepsi. Yayında boş bırakma |
| `DUELLO_BAGLANTI` | bütün oyunların toplam bağlantı sınırı, varsayılan 300 |
| `DUELLO_ADRES` | aynı ağdan (IPv6'da /64) gelen bağlantı sınırı, varsayılan 24. Adresi Cloudflare tünelinin `CF-Connecting-IP` başlığından okur, başlık yoksa uygulanmaz. Adres yalnız hat açıkken bellekte durur |
| `TAKIM_ODA` | takım odası sınırı, varsayılan 40 |
| `BIRLIKTE_ODA` | koruyucu odası sınırı, varsayılan 10; `0` yolu kapatır |

`CF-Connecting-IP` ancak sunucu yalnız `127.0.0.1` dinlerken güvenilirdir; önünde başka bir vekil varsa adres başına sınırı o koymalıdır.
`/saglik` dışarıya açılmak zorunda değildir.

1v1 istemcisi adresi `public/duello.json` içindeki `sunucu` alanından okur (`wss://…`). Boşsa arkadaşlar doğrudan bağlanır.
Takım oyunu aynı dosyanın `takim` alanını okur (`wss://…/takim`); boşsa yalnız robotlarla, sekmenin içinde oynanır. Koruyucu odaları `birlikte` alanını okur (`wss://…/birlikte`); boşsa ya da sunucuya ulaşılamazsa oda, açanın sekmesinde kurulur (`docs/BIRLIKTE.md`). Üçü birbirine bağlı değildir.

Sunucunun çalışması için gereken dosyalar: `server`, `src`, `game.config.json`, `package.json`, `public/world/yukseklik.bin`, `public/models/koruyucu`. Paketler yalnız `server/node_modules` içindedir.

Yayına alma (alan adı, port, servis dosyası) kullanıcı onayı ister. Makinedeki başka servislere dokunma.
