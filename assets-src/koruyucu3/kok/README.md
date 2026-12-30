# Kök Ana

Depo kökünde çalıştırılır. NumPy ve Pillow yeterli.

```sh
python -B assets-src/koruyucu3/kok/uret.py
node --experimental-transform-types assets-src/koruyucu3/kok/dene.mjs
node node_modules/vitest/vitest.mjs run assets-src/koruyucu3/kok/model.test.ts
```

Kaynak iskelet ve yedi efekt ağı `public/models/koruyucu/root-mother.glb` içinden gelir. Eski renk atlasının efektler için ayrılmış bölümleri korunur. Çıktı `public/models/koruyucu/root-mother.glb`. Labın adres yönlendirmesi yalnız bu dosyayı değiştirir. Oyun eski dosyayı kullanmaya devam eder.

- `atlas.py` ön ve parça levhalarından yüzü, kök damarlarını, sayfaları, ciltleri ve saydam bitkileri örnekler. 2048² WebP atlası Turna'nın kenar dolgusu ile paketlenir. Işık maskesi ayrı köşe kanalı `_AUX.x` içinde. Yel payı y, yanan ciltlerin işareti z kanalında.
- `bas.py` kaş, göz kapağı, burun ve dudağı aynı yüzeyde kabartır. Oyun göz ve ağız ışıklarını ekler. `dal.py` bükülen köklerin kesitini taşır. İki komşu kemiğin ağırlığı kol ve gövde boyunca yumuşak geçer. Her rafın kemeri ve ciltleri tek kemiğe bağlıdır.
- `yaz.py` Nöbetçi'nin temas gölgesini hesaplar. 65 m'de ikinci indeks dizisine geçilir. Yaprak ve sarmaşık kartları iki uzaklıkta da çizilir. Üretim sınırı her iki uzaklığı ve yedi efekt ağını toplar.
- `dene.mjs` düğümleri ve ters bağ matrislerini asıl modelle karşılaştırır. Ağırlıkları ve pozlardaki köşe konumlarını denetler. `model.test.ts` iki dosyayı oyun yükleyicisinde oynatır ve her adımda iki bilek ile kalbin dünya konumunu karşılaştırır. Node testinde doku çözümünü testkit üstlenir. Gerçek WebP tarayıcıda açılır.

## Hedefle karşılaştırma

Tur levhaları `shots/kok3b-tur-N.jpg` içinde. Her satır o turun ardından yapılan değişikliği gösterir.

| Tur | Görülen üç fark | Düzeltme |
|---|---|---|
| 1 | Çıplak taç, kızıl kabuk, kalın göğüs ışığı | Yaprak kümeleri, daha soğuk gölge, incelen yarık |
| 2 | Ense boşluğu, yandan az raf, omuzda tek kat | Sırta ve yanlara kemer, enseden omuza inen dal örtüsü |
| 3 | Kulağa giren dal, kabukta yatay ekler, desteksiz ve boş sayfalar | Şakak açıklığı, doku geçişleri, payandalı ve mürekkepli kitap |
| 4 | Dar etek, paralel ön kökler, örtülü sarmaşıklar | Yana açılan taban, çapraz kökler, dışa taşınan sarmaşıklar |
| 5 | Geniş kulak, merkezde kesişme, kitap altında boşluk | Şakağa yakın uç, farklı derinlikte örgü, alt destek ve yatık ciltler |
| 6 | Sarmaşık çevresinde kırıntılar, kabukta enine bantlar, X biçimli örgü | Alfa sınırları, boyuna damar, ön kökten aşağı ayrılan parmaklar |
| 7 | Öne taşan omuz rafı, sert bilek geçişi, ön köklerde kesişme | Geri alınan niş, yumuşayan avuç tabanı, derinliği değişen çapraz örgü |
| 8 | Ciltlerde bozulan yüzler, uzakta düz kol ve kayıp yarık dalları | Doku koordinatları ile kesit eksenleri ayrıldı, LOD kol örgüsü ve yarığın bütün kırılma noktaları korundu |
| 9 | Çöküşte açığa çıkan küt uçlar, süpürmede kesilen taç, omuzdan bakınca yüzü örten gösterge | Ön kökler gövde içine uzatıldı, hamle açıları genişledi, omuz kamerası geriye alındı |
| 10 | Çöküşte kalbin altını örten orta kök, yanlarda dar boşluk, yarığın ucunda kalabalık | Orta kökler daha aşağı ve geriden başlatıldı, iki yandaki örgü dışa alındı |

11. turda kalp açıklığı, rafların düzlüğü ve üç çeyrekten kök bağlantıları yeniden denetlendi. Bağ pozunda kollar hedeftekinden daha yana açılıyor. Taç arkaya doğru daha toplu. Çöküş sırasında göğsün iki yanında kaburga uçları görülebiliyor. Denetim her ara karede bütün yüz çiftlerini kesişim için taramıyor.

## Çekim

`node tools/istek.mjs shot --lab kok3b --q high` komutuna aşağıdaki seçenekleri ekle. Eski çekimi `shots/once-0.png` ile `shots/once-5.png` adlarıyla sakla. Ardından yeni çekimleri al ve `python -B assets-src/koruyucu3/kok/kanitlar.py` çalıştır. Tur numarası eklenirse yalnız o turun levhasını yazar.

| --size | --query | --t |
|---|---|---|
| 1200x1000 | eski=1 | 0.01,1.01,2.01,3.01,4.01,5.01 |
| 1200x1000 | seri=1 | 0,1,2,3,4,5,6 |
| 1500x1000 | seri=hamle | 0.91,5.28,9.55,13.62,17.43,21.27,25.17,29.93,33.21 |
| 1600x900 | seri=oyun&hamle=sweep&uzak=19&bak=0.45 | 1.32 |
| 1600x900 | seri=oyun&hamle=stagger&uzak=16&bak=0.41&aci=0.51 | 1.22 |

Hamleler dört saniye arayla başlar. İlk sekiz kare saldırı, dokuzuncu kare kalbin açıldığı düşüş. Altıncı saniyedeki sabit kamera 80 m uzakta. Karşılaştırma için aynı labda `--size 1600x900 --t 2.99 --bench` ve sırasıyla `--query eski=1`, `--query seri=1` kullanılır. 120 kareye lab ışığı ve son işlem dahildir.

## Son ölçüm

Yüksek kalitede beş çift ölçüm alındı. Her çiftte ilk çalıştırılan model değişti. Değerler ms/kare cinsindendir.

| Model | 1 | 2 | 3 | 4 | 5 | Ortanca |
|---|---|---|---|---|---|---|
| Eski | 5,45 | 6,91 | 6,97 | 5,29 | 7,62 | 6,91 |
| Yeni | 5,58 | 8,03 | 5,93 | 4,83 | 5,01 | 5,58 |

Dosya 2.420.476 bayt, eski GLB ile iki atlası birlikte 2.441.524 bayt. Yakın gövde 60.246, uzak gövde 11.180, iki uzaklıkta da görünen kartlar 2.796 üçgen. Yedi efekt ağıyla dosyada toplam 77.994 üçgen var.

Ortak yükleyicideki `651078f` değişikliği gömülü atlası okur. Eski GLB için iki harici dokuya geri döner. Adı gövde kemiğiyle çakışan yakın ağı türünden bulur. Oyun sözleşmesi ve dövüş kodu değişmedi.
