# Düello sunucusu

Tek süreç, veritabanı yok. Odalar bellekte durur; ad dışında kişisel bilgi, IP ve günlük tutulmaz.
Kurallar ve denetim `../src/duel` içindedir, burası yalnız WebSocket kabuğudur. Derleme yok (Node 24+).

```
cd server
npm install
npm run dene                                   # dinlemeden yükleme denetimi
DUELLO_PORT=<port> npm start                   # yalnız bu makineden erişilir
```

| Ayar | Anlamı |
|---|---|
| `DUELLO_PORT` | zorunlu |
| `DUELLO_HOST` | boşsa `127.0.0.1`; önünde ters vekil (wss) varsa öyle kalsın |
| `DUELLO_ORIGINS` | virgülle ayrılmış izinli sayfa kökleri; boşsa hepsi |

İstemci adresi `public/duello.json` içindeki `sunucu` alanından okur (`wss://…`). Boşsa oyun yalnız robotla yerel düello sunar.

Yayına alma (alan adı, port, servis dosyası) kullanıcı onayı ister. Makinedeki başka servislere dokunma.
