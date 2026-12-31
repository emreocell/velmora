# Oyun ölçümü

Ölçüm aynı sitede çalışır. Ölçüm olaylarının sözleşmesi `src/olcum/schema.ts` içindedir. İstemciyi içe aktarmak tek başına ölçümü başlatmaz.

## Kurulum

Yerel denemede kurulu Wrangler ile depo kökünden çalıştırılır. `bulut/wrangler.jsonc` içindeki D1 kimliği yalnız yerel kullanım içindir.

```sh
cd bulut
wrangler d1 execute olcum-yerel --local --file=sema.sql
wrangler d1 execute olcum-yerel --local --file=hafta.sql
wrangler dev --local --test-scheduled --ip 127.0.0.1 --port 8787
```

Paneli yerelde açmak için Wrangler'ın yerel gizli değişken ayarından `PANEL_ANAHTARI` sağlanır. Deneme ve yayın değeri farklı olmalı. Değeri depoya, site derlemesine, komut satırına ya da URL'ye koyma. Panel adresi `http://127.0.0.1:8787/hat/panel`. Secure çerezi yerel HTTP'de reddeden tarayıcıda yerel HTTPS ve buna uygun `KOKLER` gerekir. Oyun ile Worker aynı kökende sunulmalı. Vite tek başına Worker çalıştırmaz.

Yerel kapı denemesi için ikinci terminalde depo kökünden çalıştır. Örnekteki sabit kimlikler yalnız yerel deneme verisidir.

```sh
curl -i http://127.0.0.1:8787/hat/olcum -H 'Origin: http://127.0.0.1:8787' \
  --data-binary '{"kim":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","oturum":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","ms":30000,"olaylar":[{"tur":"nabiz","mod":"hikaye","ekran":"play"}]}'
cd bulut
wrangler d1 execute olcum-yerel --local --command "SELECT gun,COUNT(*) AS oturum,SUM(ms) AS ms FROM oturum GROUP BY gun"
wrangler d1 execute olcum-yerel --local --command "SELECT COUNT(*) AS ham FROM olay"
```

İlk istek 204 verir. Tekrarda aynı oturumun süresi artar, ham olay sayısı sıfır kalır. Zamanlanmış işin yerel denemesinde Wrangler'ın gösterdiği scheduled yolunu çağır. `SELECT date(gun*86400,'unixepoch'),tekil,yeni FROM gunluk ORDER BY gun DESC LIMIT 7` son kapanmış günleri verir. Bugünün özeti ertesi gece oluşur.

### Yayın

1. Ayrı bir D1 veritabanı oluştur. Yayın yapılandırmasında Worker'a `OLCUM` adıyla bağla. `bulut/sema.sql` ve `bulut/hafta.sql` dosyalarını o veritabanında çalıştır; gece işi iki tabloyu da ister. Yerel Wrangler dosyasını yayına taşıma.
2. Mevcut `/hat/*` yolunu, Salon, Bulusma ve `SINIR` bağlarını koru. Tam site kökenlerini `KOKLER` içinde virgülle ayır. Ölçüm ve giriş POST'ları kendi kökeninden gelmeli. D1 yoksa ölçüm ve yetkili veri isteği 503 döner.
3. UTC cron ifadesi `0 21 * * *` İstanbul gece yarısıdır. Worker'ın `scheduled` işleyicisi dünün özetini aynı gün anahtarıyla yeniler. Özet hatasında da temizliği dener. Cron hatalarını ve D1 kotasını izle. Kesinti sonrasında eksik günler için aynı işleyiciyi ilgili gece yarısının `scheduledTime` değeriyle yeniden çalıştır.
4. Worker secret olarak yüksek entropili `PANEL_ANAHTARI` tanımla. Değer yoksa panel yolları 404 döner. HTTPS üzerinde `/hat/panel` açılır. Anahtar yalnız POST gövdesinde gider. Başarılı girişte 12 saatlik HMAC imzalı HttpOnly, Secure, SameSite=Strict çerezi verilir. Anahtar değişince eski imzalar geçersiz olur. Panel ve veri yolunu önbelleğe alma. İstek gövdelerini ve hassas başlıkları günlükleme. Haftanın koruyucusu için ayrı bir yüksek entropili `HAFTA_ANAHTARI` tanımla; yoksa liste okunur ama yeni süre yazılmaz (503).

5. Şema yeniden uygulanabilir. Mevcut D1'e de `bildirim`, `bildirim_an` ve `form` eklenmeli. Aynı Worker'a **özel** bir R2 kovasını `RESIM` adıyla bağla. Herkese açık adres ve alan adı açma. Gece işi dışında, yarım kalan yüklemeler için kovaya 60 günlük yaşam döngüsü kuralı önerilir. Kova yalnız bu iş için kullanılmalı.
6. İsteğe bağlı `send_email` bağının adı `MAIL`. Alıcı ve gönderen `vars.HABER` içindeki adres, yanıt adresi oyuncunun bıraktığı e-posta. Gönderen alanının ve alıcının posta hizmetinde doğrulanmış olması gerekir. Bağ yoksa haber atlanır. Posta hatası kaydı geri almaz. Posta düz metindir: mesaj, varsa ad ve e-posta, oyundan geldiyse yer. Görüntü eklenmez, panelde durur. Yerel yapılandırmadaki adres JSON çözülünce okunur.
7. Oyun ve tanıtım sayfası yalnız üretim derlemesinde istatistik yollar. Ana sayfa, kaynaklar ve 404'te üstten ve alttan `/geri-bildirim` açılır. Vite normal ve Pages derlemeleri için giriş `geri-bildirim.html`. Form ve panel yolları `/hat/*` altında aynı kökende olmalı.

## Bildirim sözleşmesi

İlk odakta gövdesiz `POST /hat/bildirim/basla` sunucudan 200 ve tek kullanımlık bir değer alır.

```json
{"form":"aabbccddaabbccddaabbccddaabbccdd"}
```

`POST /hat/bildirim` gövdesi UTF-8 JSON. Üstbilgi `X-Form` bu değerdir. İki POST için aynı köken, izin listesi ve günlük ağ özetiyle ayrı bildirim hız sınırı geçerli. Süreyi D1'deki sunucu saati belirler. En az 1,5 saniye, en çok 24 saat. Anahtar kullanıldığında silinir, süresi dolanlar gece temizlenir. Tuzak `web` boş, metin 1–600 karakter. Site türleri `sikayet/oneri/hata/begendim`, oyun türleri `goruntu/takilma/ceviri/oneri/oteki`. Site adı en fazla 80, e-posta 254 karakter. Boş isteğe bağlı alanlar atlanır.

```json
{"kaynak":"site","tur":"oneri","metin":"Haritada son uğradığım yer işaretlensin.","ad":"Ada","eposta":"ada@example.org","web":""}
```

```json
{
  "kaynak":"oyun","tur":"goruntu","metin":"Köprüde ışık değişiyor.","web":"",
  "yer":{"bolge":"goldenfield","x":-12.4,"y":24,"z":641,"bakis":[0,0,-1],"adim":"herbs.0",
         "mod":"hikaye","kalite":"high","fps":55,"tarayici":"Chrome","kart":"AMD","surum":"0.1.0"}
}
```

Oyunda `resim` isteğe bağlı kök alanıdır. Değer öneksiz base64. Yük en fazla 208192 bayt. Çözülmüş WebP en çok 150000 bayt, genişlik 960, yükseklik en çok 4096. RIFF boyu, parça düzeni, VP8 ana kare imzası, bölüm ve piksel boyları denetlenir. Chromium'un VP8X renk profili çıkarılır. Hareketli veya ek parçalı dosyalar kabul edilmez. Tam piksel çözümü yapılmaz. R2 adı rastgele satır kimliği ve `.webp`. Çizici son işlem biter bitmez onaylı kareyi bir kere kopyalar, menü DOM'da kalır. Önizlemenin işareti kaldırılabilir. `bakis` kameranın dünya yönü, konum metre, `adim` izlenen adım veya null, `fps` son 180 çizimin ortancası, `surum` paket sürümü.

Başarı 204. Biçim, süre veya anahtar hatası 400, köken 403, yöntem 405, boy 413, hız 429, depo sorunu 503. İstemci başarısızlıkta metni açık formda tutar. Yeni deneme yeni anahtar alır. Gönderim isteğe bağlıdır, istatistik ayarından bağımsızdır. Oyun bildirimine ad, iletişim bilgisi, istatistik kimliği veya oda kodu eklenmez.

### Panel bildirimleri

Aşağıdaki üç yol da mevcut panel çerezini ister. Anahtar tanımsızsa 404, oturum yoksa 401. Tüm yanıtlar özel ve önbelleksiz.

- `GET /hat/panel/bildirimler?durum=&once=` en yeniden eskiye 50 kayıt verir. Durum boş, `yeni`, `bakılıyor` veya `bitti`. Sonraki sayfa için aynı filtre ile dönen `once` değerini aynen kullan. Null ise son sayfa. Zaman Unix milisaniyesi. Aynı milisaniyede kimlik sıralamayı sabitler.
- `POST /hat/panel/bildirim/<id>` aynı kökenden `{"durum":"bakılıyor"}` alır, başarıda 204, bulunamazsa 404.
- `GET /hat/panel/resim/<kimlik>` yalnız satırdaki `resim` doluysa çağrılır. Yanıt `image/webp` veya 404. Süresi geçmiş görüntü için bağlantı üretme. Oyuncu yazısını, adı ve e-postayı yalnız `textContent` ile göster. HTML olarak yorumlama.

```json
{
  "satirlar":[
    {"id":"03bc03bc03bc03bc03bc03bc03bc03bc","an":1798689600000,"kaynak":"oyun","tur":"goruntu",
     "metin":"Köprüde ışık değişiyor.","ad":null,"eposta":null,"durum":"yeni",
     "yer":{"bolge":"goldenfield","x":-12.4,"y":24,"z":641,"bakis":[0,0,-1],"adim":"herbs.0",
            "mod":"hikaye","kalite":"high","fps":55,"tarayici":"Chrome","kart":"AMD","surum":"0.1.0"},
     "resim":"03bc03bc03bc03bc03bc03bc03bc03bc"},
    {"id":"087a087a087a087a087a087a087a087a","an":1798689500000,"kaynak":"site","tur":"oneri",
     "metin":"Haritada son uğradığım yer işaretlensin.","ad":"Ada","eposta":"ada@example.org",
     "yer":null,"resim":null,"durum":"bakılıyor"}
  ],
  "once":null
}
```

60 gün sonra resim, 180 gün sonra kayıt panelden düşer. Gece görevi özet başarısız olsa da silmeyi dener. R2 silinemezse yeniden deneme için kimlik korunur. Süresi dolan satırın metni, iletişim bilgileri ve konumu yine temizlenir.

## Ölçüm sözleşmesi

`src/main.ts` oyun sayacını, ana sayfa, kaynaklar, haftanın koruyucusu ve geri bildirim sayfaları yalnız ziyareti başlatır. Ziyaret sayfa açıldıktan üç saniye sonra ya da çıkarken bir kez gider; site içinde sayfa değiştirmek yeni geliş sayılmaz. `src/olcum/schema.ts` iki tarafta aynı alanları ve sınırları doğrular. Kimlik ve oturum 128 bit rastgele değerlerdir. Tarayıcı kimliği `olcum.kim` anahtarında, kapatma tercihi `olcum.kapali` içinde saklanır. Depoya erişim yoksa ölçüm kapalıdır. GPC, DNT veya kapatma kimliği ve kuyruğu siler. Worker da DNT veya Sec-GPC değeri 1 olan ölçümleri saklamaz. Ölçüm çerez, Referer, serbest mesaj, tam kart adı, oda kodu, IP veya tam URL içermez. Ülke sunucudan gelir.

`POST /hat/olcum` 30 görünür saniyede bir ve gizlenirken gönderilir. Bir pakette 1–20 olay, en çok 4095 UTF-8 baytı ve en çok 60000 ms görünür süre. Site yalnız ilk pakette tek ziyaret yollar. Yük altında tekrarlanan görev adımları birleşir, düşük öncelikli olaylar düşebilir. Ağ hatasında disk kuyruğu veya tekrar yoktur. Gönderim örneği kurulum bölümünde.

### Panel verisi

`GET /hat/panel/veri?gun=7` bugünü içeren 1, 7 veya 30 İstanbul günü döndürür. Aşağıda örnek tek gün için bütün alanlar görülüyor.

```json
{
  "canli":1,"bugun":2,"hafta":6,"ay":9,"tekil":2,"yeni":1,"geri":1,"onceki":3,
  "d1":[1,4],"d7":[0,2],"ortalama":318.5,"gunler":[["2026-12-31",2]],
  "mod":[["hikaye",1],["duello",1]],"ulke":[["TR",2]],"cihaz":[["masaustu",2]],
  "tarayici":[["Chrome",2]],"kalite":[["high",2]],
  "hikaye":[["herbs.0",1],["herbs.4",1]],"sonAdim":[["herbs.0",0],["herbs.4",1]],
  "hata":[["TypeError · 45",1]],"mac":[["duello · canlı · başladı",1],["duello · canlı · bitti",1]],
  "menu":[300,450],"sahne":[3100,4100],"fps":[58,33],
  "akis":[3,2,2,1],"kaynak":[["utm:bulten",2],["news.example.org",1]],
  "asama":[{"kod":180,"menu":195,"sahne":3225,"n":2}],
  "kart":[{"kart":"AMD","kalite":"high","p50":58,"p5":33,"kare":1800,"uyarlanan":180}],
  "takilma":[{"bolge":"goldenfield","yuz":4,"uzun":1}],
  "baglam":1,"girdi":[["keys",5],["pad",2]],"ayar":[["quality",1],["music",2]],
  "gorev":[{"adim":"herbs.0","ms":32000,"n":1}],
  "olum":[{"bolge":"ashcrown","x":-1,"z":-20,"neden":"fire","n":1}],
  "boss":[{"kim":"stone-sentinel","sonuc":"oldu","sure":65,"can":30,"n":1}],
  "silah":[["staff",7]],"buyu":[["staff-storm-1",3],["staff-fire",2]],
  "ustalik":[{"element":"fire","basamak":3,"n":1}],
  "film":[{"film":"acilis","sonuc":"atladi","n":1}],
  "karsilasma":[{"mod":"duello","sonuc":"kazandi","silah":"bow","gecikme":"50-99","yol":"p2p","sure":98,"bekleme":9,"n":1}],
  "ayrilis":[["pause",1],["duel-end",1]]
}
```

- `tekil` farklı oyun tarayıcıları, `yeni` ilk günü dönem içinde olanlar, `geri` fark, `onceki` hemen önceki eş uzunlukta dönemin tekili. `canli` son 65 saniyede play ekranında görülenler. Gün, hafta ve ay son 1, 7 ve 30 günün tekili. `gunler` tarih ve tekil sayısı. `d1/d7` son tamamlanmış dönüş günlerinde [dönen, fırsatı olan]. Payda sıfırsa çizgi göster.
- `ortalama` oyun oturumu başına görünür saniye veya null. Mod, ülke, cihaz, tarayıcı ve kalite çiftleri [değer, günlük oturum parçası]. Site ziyaretleri bu sayılara girmez. `hikaye` adımı tamamlayan tekil, `sonAdim` dönemin son tamamlaması bu adım olan tekil. `hata` en sık 20 tür ve satır, `mac` mod, robot/canlı ve evre başına katılımcı sayısı.
- `menu/sahne` gezinme başlangıcından itibaren [p50,p95] ms, `fps` görünür dakika p50 ve p5 değerlerinin ayrı ortancaları. Örnek yoksa null. Diğer listeler boş döner. `asama` ortalama ms olarak gezinmeden kod ve kalite hazır olana, oradan menüye ve menüden sahneye kadar geçen ayrı süreler. `n` örnek sayısı.
- `akis` sırayla siteye gelen, ardından oyunu açan, oynarken ilk girdiyi veren ve ilk görevi bitiren (herbs.4) tekiller. Bütün aşamalar dönem içinde olmalı. Paket varış zamanı kullanılır. `kaynak` ilk 50 alan adı, `utm:` önekli kısa kampanya kodu veya doğrudan ziyaret için `dogrudan` başına tekil. Aynı kişi birden fazla kaynağa girebilir.
- `kart` aile ve kalite için paket p50 ve p5 değerlerinin ayrı ortancaları. Uyarlanan çözünürlük payı `uyarlanan/kare`. İç ölçeği 1'in altındaki çizimler sayılır. `takilma` bölgeye göre 100 ve 250 ms'yi aşan aralıklar. Uzunlar ilk sayıya da dahildir. `baglam` WebGL bağlam kaybı sayısı.
- `girdi` keys (klavye/fare), touch veya pad kullanılan paket sayısı. `ayar` değerleri taşımadan değişen ayarın adı ve değişim sayısı. `gorev` izlenen adımda play ekranında geçen oturum başına ortalama ms. Tamamlanmamış süre de dahildir. `n` oturum sayısı.
- `olum` için x ve z metre konumunun 32'ye bölümünün aşağı yuvarlanmış hücre numarasıdır. Neden son hasarın elementi veya kaynağı. `boss` koruyucu, sonuç (kazandi, oldu, birakti), ortalama saniye, koruyucunun ortalama kalan can yüzdesi ve deneme sayısı. `silah` temel vuruş dahil tüm kullanımlar, `buyu` büyü ve mühür kimliklerine göre kullanım. `ustalik` oturumda ilk görülen ve sonra değişen element basamağı. `film` izledi veya atladi. Oynatma hatası atlama sayılmaz.
- `karsilasma` mod (duello, turnuva, birlikte), sonuç (kazandi, kaybetti, berabere, birakti), son silah, gidiş dönüş ms dilimi (yok, 0-49, 50-99, 100-199, 200+) ve yol (robot, sunucu, p2p). P2P, WebRTC üzerinden oynandığını belirtir, TURN kullanımını ayırt etmez. Süre ve ilk lobi ya da geri sayımdan ilk dövüşe bekleme ortalama saniyedir. Oda eşleştirmesi yapılmaz. `ayrilis` sekme gizlenirken son ekran ve sayı. Kesin terk değildir. Ayrıntılı gruplar en sık 500 satırla sınırlıdır.

## Bütçe ve yerel sınama

Olaylar ve oturumlar bugün dahil 90 İstanbul günü saklanır. 90 gündür görülmeyen tarayıcı satırı silinir. Kimliksiz günlük özet kalır. Her dolu oyun paketi bir oturum ve nabız dışında olay varsa bir ham satır yazar. Tarayıcı satırı günde bir kez değişir. 10 dakikada 20 performans paketi ve bir çıkış yaklaşık 43 yazımdır. Site, form, temizlik, indeks ve gece özeti ayrıca sayılır. Özellikle 30 günlük raporun D1 satır okuma maliyetini izle.

```sh
npm run typecheck
npm run check:name
npx vitest run src/bildir src/olcum bulut/olcum.test.ts src/net/gate.test.ts --maxWorkers=2
npx vitest run src/olcum/index.test.ts -t 'gerçek saatle' --reporter=verbose --maxWorkers=1
```

Son test gerçek işlemci saatiyle 180000 çizim kancası, oyun sayaçları ve 100 paket hazırlığının ortalama ms/kare maliyetini sınar. Ağ taklittir. Gerçek kartta aynı makinede taban ve değişik sürümü sırayla beş kez çalıştır.

```sh
CHROME=/yol/chrome node tools/shot.mjs --lab oyun --query 'an=koruyucu-tac&seed=1' --t 8 --q high --size 1920x1080 --bench --out shots
CHROME=/yol/chrome node tools/shot.mjs --lab oyun --query 'an=duraklat&seed=1' --t 1 --q high --size 960x540 --out shots
```

İlk komutta 120 kare süresinin ortancasını, çağrı ve üçgen sayılarını, ikincide menü yerleşimini karşılaştır. Lab sayaç başlatmaz. Açık/kapalı karşılaştırmasını yerel üretim derlemesinde `/oyun?q=high` üzerinde aynı kayıt ve bakışla 65 saniye yap. Performans kaydında işlemci zamanı ve 100/250 ms üstü kareleri karşılaştır. Ağda 30 ve 60. saniyede birer paket, gizlemede çıkış, paket başına en çok 4095 bayt beklenir. Ayar kapalıyken, DNT ve GPC ile ayrı koşularda ölçüm isteği çıkmamalı. Duraklatmada resim ekle, önizlemede menü olmadığını, kaldırınca istekte resim bulunmadığını ve ağ geri gelince aynı yazının gönderilebildiğini denetle.
