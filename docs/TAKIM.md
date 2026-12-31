# Takım oyunu: 2v2, 3v3 ve "Mührü tut"

1v1 düello eşten eşe kalır, bu belge ona dokunmaz. Takım oyunu ayrı bir kiptir (`/oyun?takim`), odası sunucudadır.
Kod `src/takim/` altında; ölçü ve sayıların tek yeri `src/takim/balance.ts`.

## Kim neyi bilir

| Parça | Dosya | Bilmediği |
|---|---|---|
| Kurallar: can, denge, düşme, dönüş, skor, mühür | `rules.ts` | ağ, ekran, yer |
| Hedef ve pay: kimin kovalandığı, ikinci kurbanın payı | `judge.ts` (`src/duel/judge.ts` üstünde) | oda |
| Oda: koltuk, hat, robot, vuruş kuyruğu, duyuru | `room.ts` | ekran, three |
| İletiler ve denetim | `protocol.ts` | |
| Sunucunun robotu | `bot.ts` | ağ; oyuncuyla aynı kapıdan konuşur |

Bunların hiçbiri three yüklemez, saat dışarıdan gelir. Aynı oda sınamada, lab'da ve ağsız denemede sekmenin içinde çalışır.

## Koltuk ve takım

- Oda 4 ya da 6 koltuktur. Takım koltuğun tekliğidir: `side = seat % 2`. Ayrı bir takım listesi yoktur, bozulamaz.
- Kişi ile koltuk ayrıdır. Kapı kişiyi değişmeyen bir biletle tanır; kişi hazırlıkta takım değiştirince yalnız koltuğu değişir.
- Odayı ilk açan kurar: kişi sayısı, tür, arena, boş koltuğa robot. O giderse sıradaki kişi kurar.
- Arenalar halka, avlu, ova. Yüzen adalar yok: ortada durulacak çember ve altı kişilik başlangıç yeri yoktur.
- Kurallar sabittir: üç silah, uçuş açık, can 100. Seçenek azaldıkça oda çabuk dolar.

## Akış

`lobby → count (3 sn) → fight → done → lobby`

- Odadaki herkes hazırsa ve boş koltuk kalmadıysa (ya da robot açıksa) sayım başlar.
- **Takım dövüşü:** rakibi düşüren takım bir puan alır. 2v2'de 8, 3v3'te 12 düşüş ya da 4 dakika.
- **Mührü tut:** ortada 5 m'lik çember. İçinde yalnız bir takım duruyorsa saniyede 2 puan alır; ikisi de içindeyse durur. 100 puan ya da 4 dakika. Uçarak ya da binekle tutulmaz.
- Süre dolunca puanı çok olan alır; eşitse berabere.
- **Düşenin dönüşü:** 5 sn (mühürde 6) sonra kendi yakasında, dolu can ve manayla. 1,5 sn vurulmaz; kendisi atarsa bu koruma biter. Büyük Mühür'ün 25 sn'lik beklemesi dönüşte yeniden başlar.

## Ayrılan ve geç gelen

- Dövüşte kopan ya da çıkan kişinin yerini hemen robot alır; takım eksik kalmaz, dövüş durmaz.
- Kopanın koltuğu 60 sn saklıdır. Aynı anahtarla dönen robotu kaldırır, 3 sn sonra kendi yakasında doğar.
- Geç gelen, saklı olmayan bir robotun yerini alır; insanı az olan takım önceliklidir. Yer yoksa oda doludur.
- İnsan kalmayan oda hesap yapmaz, kapı onu 40 sn sonra siler.

## Yetki

İstemci yalnız bildirir. Sunucu şunlara karar verir:

1. **Yer:** hız, ışınlanma payı, bağ; hepsi `duel/judge.ts`. Dönüşte ilk yer, söylenen doğuş yerinin yakını değilse kabul edilmez.
2. **Atış:** mana, bekleme, menzil, silah, mühür; aynı hakem.
3. **Hedef:** kovalayan asa çemberinin avını sunucu seçer: atış anında nişan noktasına en yakın, ayakta duran rakip. Atışla birlikte `to` olarak duyurulur, bütün ekranlar aynı avı kovalar.
4. **Vuruş:** istemci "`n` atışım `seat`e değdi" der. Sunucu o koltuğun rakip ve ayakta olduğuna, çemberin seçilen avı kovalarken ona gerçekten değdiğine bakar. Pay kurban başına sayılır.
5. **Kaçınma:** vurulanın ekranındaki an beklenir (en çok 0,6 sn), düellodaki gibi.

**Dost ateşi yoktur**: aynı takımın koltuğuna yazılan vuruş daha hakeme gitmeden düşer. Dostun yerdeki elementi ise tepkime için sayılır; takım oyununun kazancı budur.

## Denge

- Hasar, denge ve donma tabloları düellonunkidir (`src/duel/balance.ts`).
- Bir atış ilk değdiğine tam, sonrakilere 0,6 pay vurur: geniş alanlı asa üç kişiye üç kat olmaz.
- Sersemleme ve donmadan sonraki korunma (3 sn) kişiye aittir, vurana değil: üç kişi sırayla kilitleyemez.

## İletiler

İstemciden: `join gear side plan pose cast claim seen dodge drop swap again ping bye`.
Sunucudan: `room crew match bodies cast struck dodged drop deny swap down rise tally pong no`.

Damga (hat, sıra, evre) ve saat eşleme `src/net` içindekidir. Biçimi tutmayan ileti işlenmez; dördüncüsünde hat kapanır.

## Bant (6 kişi)

- Duruşlar tek tek değil, 20 Hz'de tek `bodies` paketinde gider. Yer santimetreye, hız cm/sn'ye, açı binde bir radyana yuvarlanır. Kendi duruşu kimseye geri yollanmaz.
- 30 m'den uzak beden 10 Hz, 50 m'den uzak olan 5 Hz gider. Yeni duruşu olmayan beden pakete girmez.
- Ölçülen (WebSocket ve TLS başlıkları hariç): aşağı kişi başına 7–9 KB/sn, yukarı 5,4 KB/sn. Yukarıda 30 Hz duruş ve olaylar var, düellodakiyle aynı.

## Yük

`node server/yuk.mjs --oda 20 --insan 1 --saniye 60` ayrı süreçte gerçek sunucuyu açar, gerçek hatlarla bağlanır. `--insan 6` robotların hepsini hattın öteki ucuna koyar.

Ortak geliştirme makinesinde 60 sn, 20 oda × 6 robot (sunucunun ARM çekirdeği daha yavaştır, orada yeniden ölçülmeli):

| | 1 hat + 5 sunucu robotu | 6 hat |
|---|---|---|
| Çekirdek payı, ortalama / en çok | %10 / %16 | %25 / %30 |
| Bellek | 228 MB | 251 MB |
| Tik gecikmesi p95 | 2,8 ms | 3,2 ms |
| Tik süresi p95 / en uzun | 3,2 / 14,5 ms | 9,3 / 38,8 ms |

## Ekranlar ve sahne

`/oyun?takim` kapıyı, `/oyun?takim=KOD` o odayı açar. Sunucunun adresi `public/duello.json` içindeki `takim` alanıdır (`wss://…/takim`). Alan yoksa yalnız robotlarla oynanır; oda o zaman bu sekmede, aynı hakemle döner.

- Giriş (dört oyun) → hazırlık (iki takım, "Bu takıma geç", oyun seçimi, donanım, hazır) → dövüş → sonuç → hazırlık.
- Takım rengi her ekranda aynıdır: 0 mor, 1 sarı. Kıyafet, ad, skor ve mühür çemberi bu rengi taşır.
- Rakibin adı yalnız görünürken yazılır; duvarın ardındaki rakibi ele vermez. Dostunki hep yazılır.
- Dost büyüsü sade, rakibinki tam çizilir (`bodies.ts`). Uzak gövde `birlikte/mates.ts` ölçüsüyle hafifler.

## Lab

`lab=takim&kisi=4|6&tur=dovus|muhur`, ağsız, robotlu, sabit tohumlu. `ekran=giris|oda|sayim|dovus|menu|sonuc`, `bas`, `tohum`, `arena`, `dil=en`, `dokun=1`, `duzen=1`, `dur=1`. `olc=1` karenin işlemci süresini başlığa ve konsola yazar.

## Sınırlar

Sunucuda en çok 300 bağlantı, 40 takım odası (`DUELLO_BAGLANTI`, `TAKIM_ODA`). Ötesi `busy` ya da 503 alır. Odaya girmeyen hat 10, susan hat 12 sn'de kapanır; bozuk biçim, aşırı hız ve birikmiş 256 KB da hattı kapatır. `/saglik` yalnız sayı söyler.
