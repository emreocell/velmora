# Büyülerin kare süresi · 29 Aralık 2026

RTX 3060, Chrome D3D11, 1920×1080, high, lab `oyun`. Her çiftte önce `8830028`, hemen ardından `e4add73` çalıştı. Her `--bench` seçilen andan sonraki 120 kareyi ve eşzamanlı piksel okumasını içeriyor. Çağrı ve üçgen sayıları `renderer.info` üzerinden çekim anının ortancası.

| Sahne · t (sn) | Önce (ms) | Sonra (ms) | Ortanca (ms) | Çağrı | Bin üçgen |
|---|---|---|---|---|---|
| Taç · 8 | 26,56 / 19,99 / 24,08 / 21,60 / 25,52 | 21,10 / 23,08 / 24,85 / 17,00 / 29,11 | **24,08 → 23,08** | 278 → 266 | 2757 → 2709 |
| Kırık Gök · 1,75 | 22,75 / 15,55 / 22,79 | 16,85 / 15,80 / 25,50 | **22,75 → 16,85** | 467 → 455 | 3059 → 3028 |
| Ufuk Yaran · 2,03 | 15,79 / 13,80 / 22,85 | 16,03 / 18,08 / 16,35 | **15,79 → 16,35** | 459 → 452 | 3050 → 3038 |
| Son Söz · 4,98 | 16,20 / 13,90 / 21,73 | 13,64 / 14,35 / 23,64 | **16,20 → 14,35** | 475 → 472 | 3317 → 3305 |
| Asa yıldırım 1 · 4,38 | 24,46 / 16,43 / 18,88 | 17,04 / 25,12 / 18,59 | **18,88 → 18,59** | 492 → 490 | 3533 → 3516 |
| Taç sus · 8 | 18,40 / 21,50 / 21,39 / 21,71 / 17,06 | 25,56 / 23,10 / 18,11 / 19,87 / 15,28 | **21,39 → 19,87** | 272 → 227 | 2531 → 2465 |
| Nöbetçi · 8 | 16,10 / 17,52 / 18,46 / 14,59 / 18,40 | 26,48 / 19,42 / 25,36 / 14,81 / 20,85 | **17,52 → 20,85** | 420 → 409 | 3011 → 2975 |

**Ufuk Yaran ve Son Söz 16,7 ms altında**. Kırık Gök 0,15 ms, Taç 6,38 ms aşıyor. Taç’ta tüm büyü ağlarının GPU maliyeti son profilde yalnız 1,84 ms. Büyüsüz kontrol de bütçeyi aşıyor. Sıradaki inceleme alanları oyuncu, arayüz, dünya çizimleri ve gölge listeleri.

Makine yükü ve ilk otomatik adım değişken. Büyüsüz Taç aynı sürümde bile 228 veya 272 çağrıyla başladı. Ufuk Yaran’ın hızlandığı doğrulanmadı. Nöbetçi beş çiftte de geriledi. Ayrı bir sabit başlangıçlı tanı çiftinde ise güncelleme 3,69 → 3,09 ms, büyü GPU süresi 0,81 → 0,77 ms çıktı. Gerilemenin nedeni kesinleşmedi.

Koruyucular `an=koruyucu-tac`, `&sus=1` ve `an=koruyucu-nobetci`. Yetenekler için orijinal çekim sorgusu verilmedi. `an=serbest&yer=-12,640,0&adim=heart.3&bas=0.1&birak=1.6&bak=-0.07` kullandım. `silah/tus` sırasıyla sword/storm, bow/wind ve staff/storm. Kukla `-12,616,0`, kılıçta `-12,630,0`. Alt kademede `birak=1`. Geçici ölçüm kodu ilk girdiden önce `window.__oyun.flow.craft.mastery.points` üzerinde wind ve storm değerlerini 64 yaptı. `spell:cast` kimlikleri kademeleri doğruladı.

## Kalan yük (ms)

Ayrı tanı koşularında ilk otomatik kareden önce `seek(0)` ile saati sabitledim. Yeni sürümde 120 kare ortalaması. CPU oyuncu ve arayüz süreleri güncellemeye dahil. Çizim gönderimi ile GPU örtüşür. GPU zaman sorguları ek yük bindirir, satırlar üstteki ortancalarla toplanamaz.

| Sahne | CPU güncelleme (oyuncu + UI) | CPU çizim gönderimi | GPU dünya / diğer saydam | Gölge | Son işlem | Büyü | Öne çıkan ağlar (GPU ms) |
|---|---|---|---|---|---|---|---|
| Taç | 7,66 (2,78 + 2,78) | 6,77 | 4,76 / 1,37 | 2,25 | 1,90 | 1,84 | petals-ice 1,12 · sails 0,21 · motes 0,09 |
| Kırık Gök | 7,33 (3,20 + 2,60) | 10,90 | 7,63 / 1,31 | 2,99 | 2,31 | 1,28 | glints 0,34 · sky-brooding 0,28 · shatter-2 0,16 |
| Ufuk Yaran | 4,06 (1,96 + 1,37) | 4,03 | 6,08 / 1,08 | 1,56 | 1,80 | 0,21 | sky-tear 0,07 · iki crest-grain 0,05 |
| Son Söz | 4,16 (1,91 + 1,44) | 4,41 | 5,81 / 1,03 | 1,79 | 1,83 | 0,65 | sky-brooding 0,40 · glyph 0,12 |
| Asa yıldırım 1 | 3,66 (1,69 + 1,26) | 3,24 | 5,28 / 1,07 | 1,43 | 1,86 | 1,71 | maelstrom 0,84 · sky-brooding 0,45 |
| Nöbetçi | 3,09 (0,43 + 1,70) | 3,38 | 3,91 / 1,27 | 1,67 | 1,84 | 0,77 | ground-lake-12 0,22 · wyrm 0,09 |

İlk incelemede Taç’ta her altıncı kareyi katmanları tek tek kapatarak yeniden çizdim. Büyü ağları kapalıyken ortanca fark 2,4 ms, yalnız saydam büyüler kapalıyken 2,8 ms, bunların yerine basit malzemeyle 2,8 ms çıktı. Dört nokta ışığını kapatmak tutarlı kazanç vermedi. Büyü havuzunda zaten iki ışık var. Üç gölge kademesini birlikte yenilemek yaklaşık 1,7 ms tuttu. Bu farklar ortak makinede gürültülü ve birbirine eklenemez. Kırık Gök’te tek bir 40 ms sıçrama glints ortalamasını yükseltti.

## Dört görsel kontrol

1. Taç’ta ejderha başı, şeritler ve zemin ışığı referanstan daha sıkışık. Kalıp sıfırlamada yalnız değişen nesneleri yeniden yazdım. Paylaşılan renk ve vektörler korunuyor.
2. Yakın buzda çatlak, kenar ve saydamlık kaybını kontrol ettim. Hücre merkezlerini ortak 192² dokuda sakladım. Buz yaprakları ilk GPU ölçümünde 1,32 ms, sonraki ölçümde 1,12 ms.
3. Şeritlerin arka katını, gecikmeli doğumu ve havuzdan tekrar çıkışı denetledim. Yalnız boş geçişler ve ömrü dışındaki gruplar atlanıyor.
4. Kamera, yıldırım dalları ve kıvılcım konumları otomatik ilk adımla kayıyordu. Sabit başlangıçla yedi PNG çiftinde görünür fark yok. En yüksek ortalama mutlak RGB kanal farkı 9,3 sn buz karesinde 0,0113 / 255. Karşılaştırma `shots/hiz-once-sonra.jpg` ve `shots/nobetci.jpg` içinde.

Lab sözleşmesinde başlangıcı dondurma ve ustalık basamağı seçimi eksik. Geçici ölçüm kodu kaldırıldı.

## İşlemci yükü ve arkada yükleme · 30 Aralık 2026

Makine ortaktı; önce/sonra sırayla aynı koşuda ölçüldü. "Önce" `469b1af`.

| Ölçüm | Önce | Sonra |
|---|---|---|
| Arayüz, kare başına ms (Taç / Kırık Gök / savaş, beşer koşunun ortancası) | 1,91 / 1,17 / 1,69 | 0,60 / 0,15 / 0,41 |
| Kayıtla girişten sonra 32 sn içinde 60 ms üstü kare (sakin makine, 5 koşu; "sonra" yerleşim ısıtmasından önceki sürüm) | 4–19, en uzun 163–685 | 2–13, en uzun 98–229 |
| Aynı ölçüm, yüklü makine (işlemci %50–75, 5 koşu) | 5–17, en uzun 147–418 | 11–16, en uzun 201–478: fark ayırt edilemiyor |
| Lab'da 38 m/sn uçuşta en uzun kare | 373–677 ms (4 koşu) | 60–118 ms (5 koşu) |
| `renderer.render` işlemci süresi (köy / Taç / Kırık Gök / savaş) | 2,26 / 2,24 / 2,58 / 2,28 | 2,09 / 2,22 / 2,45 / 2,18 |
| Kare başına program araması (köy / Taç / Kırık Gök) | 14,5 / 36 / 30 | 7,5 / 20 / 15 |

Toplam çizim çağrısı (gölge dâhil): köy 305, savaş 284, Taç 238, Nöbetçi 288, Kırık Gök 375, uçuş 249. Çizim gönderimi 2–3 ms; çağrıların çoğu zaten örnekli bitki karoları ve gölge kademeleri.

Kalan yük: kahraman kumaşı (`against`, `relax`, dövüşte kare başına yaklaşık 1,5 ms); göz ve ağız malzemesi çift yüzlü saydam olduğundan her karede program aratır; "Devam" tıklamasındaki ilk kare yaklaşık 160 ms. Ağır makinede uzun kareler iki sürümde de artıyor. Arkada yükleme her yeni programa bir kare verdiği için lab açılışı yaklaşık 3 sn uzadı.

## Açılış ve akıcılık · hiz3 · 30 Aralık 2026

RTX 3060, Chrome, high, 1920×1080. Aracın her çağrısında ilk sayfanın sürücü önbelleği soğuk. Beşli serileri sırayla çalıştırdım. Ortanca beş sayfanın ortancasıdır. Ortak makinede bunlar beş ayrı soğuk başlangıç sayılmaz.

| Başlığa kadar (sn) | İlk | Sonraki dört | Ortanca |
|---|---:|---|---:|
| Taban c0b08a7 | 11,04 | 4,92 / 4,84 / 4,83 / 4,89 | 4,89 |
| Paralel kurulum, büyü ve çanta arkada | 8,70 | 4,61 / 4,19 / 4,38 / 4,32 | 4,38 |
| Ek olarak erken kahraman derlemesi, tek atlas zinciri | 8,77 | 4,64 / 4,63 / 4,46 / 4,52 | 4,63 |

Ayrı taban CPU profili (12,00 sn) beklemede 3078 ms, ilk program kullanımında 1427, doku aktarımında 713, program hazır mı sorgusunda 678, tuval boyutunda 378 ms gösterdi. Lab içindeki aşama sayaçları aşağıda. Derleme ve aktarım süreleri son satıra dahil.

| Aşama (ms, tanı çekimi) | Taban | İlk değişiklik |
|---|---:|---:|
| Dünya verisi ve atlas | 955 | 892 |
| Akış | 166 | 57 |
| Sahne, kahraman ve birleştirme | 4027 | 2443 |
| Bunun içinde bitki ve taş | 2885 | 1428 |
| Son hazırlık ve çizim | 4632 | 3158 |

Başlık 20,4 MB. Önce ve sonra `shots/hiz3/{ilk,baslik1}-1.5.png`. Referansa göre gökyüzü daha düz, buğday daha seyrek, taş yol daha baskın. Görsel değişiklik yapmadan uzak ağaç kartlarını, köy gölgelerini ve kahramanın siluetini kontrol ettim. İlk değişiklik oyuna geçerken derleme yükünü artırdı. İkinci serinin ilk başlık takılması 771 ms, girişte 262 ms oldu.

### İlk kareler

Büyü havuzunu yeniden erken kurdum. Gizli parçaların ilk çizimi 8×8 doğrusal hedefte, başlık gerçek boyutta. Arkadaki doku ve çizim adımlarının arasına birer kare giriyor. İlk girdiden önce sessiz bağlamda 48 kHz ses tamponları hazırlanıyor. Canlı çıkış hızı farklıysa kendi tamponlarını kurar.

| 5 sayfa, high | Taban | Küçük hedef ve dilimleme |
|---|---|---|
| Başlığa sn | 11,04 / 4,92 / 4,84 / 4,83 / 4,89 | 10,98 / 4,60 / 4,44 / 4,53 / 4,48 |
| Başlık en uzun ms | 232 / 94 / 67 / 54 / 60 | 201 / 54 / 48 / 54 / 54 |
| Giriş en uzun ms | 329 / 72 / 76 / 66 / 64 | 208 / 66 / 66 / 84 / 66 |
| 50 ms üstü toplam (başlık / giriş) | 21 / 13 | 13 / 11 |

İlk koşu dahil. Soğuk sürücüde derleme, ilk girişte yaklaşık 0,1 sn civarında bir sıçrama sürüyor. İki kat hız ve 50 ms hedefine ulaşılamadı.

### Büyük harita

64² keşif maskesi normal doğrusal süzgeçle bir kere büyütülüyor. Boya, çizgi ve isimler aynı piksel ızgarasında saklanıyor. Yeniden açma ve boy değişimi önbelleği yeniliyor. Daire ile hareketli işaretler ayrı.

Aynı açılışta beş `reveal` ve eşzamanlı bir piksel okuma (ms) önce 179,9 / 25,3 / 34,1 / 21,4 / 21,3, sonra 113,5 / 13,3 / 27,1 / 12,5 / 11,8. İlk bekleyişe haritanın taranması da dahil. Sonraki örnekler sıcak. Tanı kodu ilk daireyi yeniden başlattığı için tamamlanmış 1,5 sn karesini karşılaştırdım. Kıyı çizgileri, soluk alanlar ve yazı kenarlarında görünür kayıp yok. `shots/hiz3/harita-{once,sonra}-1.5.png`.

### Ağır sahneler · 1920×1080 high

Aynı başlangıç ve sabit adımla önce beş sahne, sonra aynı sırada tekrar. Her hücre bir koşudaki beş ardışık 24 karelik dilimin ortancası. Beş bağımsız yükleme değil. Toplamda GPU'yu bekleyen piksel okuması var. Çağrılar gölgeler dahil kare başına.

| Sahne | Toplam ms | Güncelleme ms | Çizim gönderimi ms | Çağrı |
|---|---|---|---|---|
| Kök Ana | 17,00 → 25,05 | 3,73 → 3,40 | 3,53 → 3,70 | 365 → 363 |
| Kırık Gök | 13,08 → 12,49 | 2,28 → 2,04 | 3,01 → 2,71 | 374 → 364 |
| Ayna Koyu | 10,59 → 10,54 | 1,93 → 1,82 | 2,46 → 2,61 | 336 → 333 |
| Köy | 10,62 → 9,65 | 2,08 → 1,59 | 2,32 → 2,06 | 282 → 274 |
| Dörtnala (17 m/sn) | 20,87 → 12,34 | 3,13 → 2,46 | 3,16 → 2,52 | 325 → 324 |

Kök Ana tekrarında 14,55 ms. Aynı sekmede saati durdurup kesit, gölge sırası ve taş elemeyi eski/yeni sırayla beş çift 16 kare denedim. Kök Ana 11,01 → 10,94 ms, at 11,79 → 14,12 ms (ilk çift 10,66 → 10,46, son çift 17,11 → 14,56). Bu karşılaştırma kumaşı ve ağaçları kapsamıyor. Toplam süre değişken, 60 fps garantisi yok.

GPU sayacında Kök Ana'da birleşik yapılar 2,41 ms, fırça 1,58 ms, bulut 0,49 ms. At üstünde fırça 3,62 ms, yakın ot 1,68 + 1,35 ms. Görünür örnekleri azaltmadım. Kesit dışını erken eliyorum, orta ve uzak gölge çizimlerini ayrı karelere dağıttım. Taş kümeleri her kamera için sınanıyor. Uzak kartlarda kadraj dışı rüzgâr hesabı, giyside sabit bağ ve uzak çarpışma hesabı kalktı.

Görsel kontroller (`shots/hiz3/tur1.jpg` … `tur4.jpg`, referanslar `refs.jpg`)

1. Başlıkta açık ufuk, seyrek tarla, belirgin yol. Ağaç atlasının uzak örneklerini ve ilk boyutlandırmayı kontrol ettim.
2. İlk oyunda büyü, köy gölgesi ve kahraman silueti. Eksik ısınmayı geri alıp gizli hedefi küçülttüm.
3. Koyda kıyı, tarlada uzak ağaç ve atın örtüsü. Sınır hesabında eğik taşlara pay bıraktım.
4. Sütun kesiti, yıldırımda ışık katmanları ve çatı kenarı. Aynı kadrajda belirgin bir kayıp görmedim. Referanslara göre daha doygun arayüz ve daha yoğun ayrıntı korunuyor.

### Low ve telefon boyu

390×844 CSS piksel, DPR 3. Low için oran en fazla 1,25. Çizim tamponu 487×1055, uyarlanan sahne 317×686 ile 487×1055 arasında. Fiziksel dokunmatik işaretçide 30 fps sınırı var. WebGL2 çağrılarında doku boyu, biçim, alt seviyeler ve canlı bufferData boyutlarını topladım (ondalık MB, sürücü ek yükü hariç). Aynı yürüyüşü iki kez, değişiklikten önce ve sonra ölçtüm.

| Lab anı | Doku MB | Geometri MB | Toplam MB |
|---|---:|---:|---:|
| Başlık | 401,4 | 54,5 | 455,9 |
| Eski arka yüklemeler tamamlanınca, 2 sn | 771,6 | 72,3 | 843,9 |
| Yeni arka yüklemeler tamamlanınca, 2 sn | 408,7 | 63,6 | 472,3 |

Çizim hedeflerinin dokuları dahil. Ayrı renderbuffer 37,7 MB daha. Bu değer yolculuk boyunca üst sınır değil. Atın ve uzak yerleşimlerin kullanılmayan dokularını baştan karta göndermiyorum. Yedek kıyafetler ve karşılaşmalar gerektiğinde geliyor. İlk kullanımda gecikme riski var. `shots/hiz3/tel-{once,sonra}-2.png` aynı kadrajda 128 çağrı ve 1.215.502 üçgen. Denetim sayacı açıkken 7,78 → 8,74 ms. Tümleşik GPU ve gerçek telefon denenmedi.

İniş için üst üste iki ağır 600 ms pencere gerekiyor. Uyku pencereyi sıfırlıyor. Yükselişin en az beş saniye beklemesi ve başarısız denemede süreyi ikiye katlaması korundu.

| Gerçek oyun, 5 yükleme | Taban | Son |
|---|---|---|
| Başlığa sn | 9,88 / 4,42 / 4,26 / 4,31 / 4,34 | 7,95 / 3,74 / 3,73 / 3,75 / 3,77 |
| Başlık en uzun ms | 299 / 47 / 59 / 48 / 100 | 272 / 40 / 42 / 37 / 41 |
| Giriş en uzun ms | 491 / 59 / 60 / 54 / 54 | 72 / 49 / 42 / 48 / 53 |
| Girişte inen MB | 64,9 | 60,1 |
| JS belleği ortanca MB | 80 | 67 |

Tam testle çakışan ara seride açılış ortancası 6,53 sn. Tabloda testler bittikten sonraki tekrar var.

### Son ölçüm · 1280×720 high, taban ile sırayla, ikişer soğuk ve sıcak yükleme

Soğuk: gölgelendirici önbelleği boş tarayıcı, yani ilk kez gelen oyuncu.

| | Taban | Son |
|---|---|---|
| Başlığa, soğuk sn | 10,15 / 10,13 | 5,61 / 5,54 |
| Başlığa, sıcak sn | 4,50 / 4,52 | 3,42 / 3,41 |
| Başlıkta en uzun ms, soğuk | 223 / 225 | 185 / 339 |
| Girişte en uzun ms, soğuk | 89 / 108 | 142 / 132 |
| Tanıtım sitesi kaydırma, en uzun ms | 401 | 100 |
| 390×844 DPR 3 low: başlığa soğuk / sıcak sn | – | 5,32 / 3,29 |

Kalan yük: başlıktan sonraya bırakılan hazırlık, soğuk tarayıcıda ilk üç saniyede 100-340 ms'lik birkaç kare (telefon boyunda 760 ms) çıkarıyor. Gerçek telefon ve tümleşik kart denenmedi.

Hazırlığa sahnedeki ağın kendisi verilirse sahne gezisi onu iki kez görür; gizleme listesi sondan geri açılmalı (`only`, `warmup.test.ts`).
