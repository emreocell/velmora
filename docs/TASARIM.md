# Tasarım belgesi

Oyunun adı ve kahramanın adı **yalnız** `game.config.json` içindedir. Belgede "oyun" ve "kahraman" diye geçer.
Kodda, metinde, dosya adında, modelde ya da görselde adı elle yazma; `npm run check:name` bunu yakalar.

## 1. Tek cümle
Bir çırak, göğü onarmak için asasıyla yola çıkar ve göğü on iki yıldır tek başına tutanın, kendisini terk ettiğini sandığı
annesi olduğunu öğrenir. Elle boyanmış gibi duran geniş bir dünyada, orta çağ isekai havasında geçer; tarayıcıda açılır, ana
hikâye 35-45 dakika sürer. Tema: *yanlışını silme, yanına doğrusunu çiz.*

Asıl amacı tasarım kalitesini göstermek: her kare duvara asılacak kadar güzel, her hareket elde iyi hissettirecek.

## 2. His ve görsel dil
- **Boyanmış dünya.** Fırça izi görünen yüzeyler, sıcak ışık, soğuk gölge, uzakta mavileşen dağlar. Plastik parlaklık,
  gri gölge, düz tek renk yüzey yok.
- **Işık başroldür.** Altın saat varsayılandır. Gölgeler lacivert-mor, asla siyah değil.
- **Üç katmanlı kare:** önde hareketli bir şey (başak, çiçek, bayrak), ortada konu, arkada okunur bir siluet.
- **Sessizlik ve patlama.** Yerleşimler sakin, ayrıntılı ve yaşayan yerlerdir. Büyük büyüler dünyayı bir an susturur.
- **Özgünlük şartı.** Var olan hiçbir anime, oyun ya da kitaptan karakter, isim, sembol, kıyafet, büyü adı ya da mekân
  alınmaz. İstemlere ve kod yorumlarına başka eser ya da sanatçı adı yazılmaz.

Palet: başak `#E3B34A`, gün ışığı `#FFE2A3`, gölge `#2B3158`, çayır `#6F8F3C`, servi `#22402F`, taş `#A79F8F`,
sıcak çatı `#A5532E`, koy turkuazı `#2FA7A0`, fırtına `#3A2F63`, mühür ışığı `#FFF3C9`.

## 3. Dünya ve halklar
Gökyüzü dört mühürle yerinde durur. Bir gece göğün mührü yarıda kesilir: ufukta büyük, bitmemiş bir çember asılı kalır.
Bu **yarım mühür** haritanın her yerinden görünür ve hikâye ilerledikçe çizgi çizgi tamamlanır.

| Halk | Görünüş | Yerleşim |
|---|---|---|
| **İnsanlar** | çiftçi, değirmenci, taş ustası; keten, deri, işlemeli önlük | Altınova |
| **Dalgakulaklar** (yarı insan) | kedi, tilki, su samuru kulak ve kuyrukları; denizci, tüccar | Ayna Koyu |
| **Uzun Ömürlüler** (elf) | uzun kulak, ince, yaprak dokulu katmanlı giysi; arşivci | Kök Kütüphane |
| **Taşboynuzlar** (yarı insan) | keçi ve koç boynuzu, iri yapılı, yün pelerin; rehber, çan ustası | Rüzgâr Dişleri |
| **Közgözler** | koyu ten, gözlerde ve ellerde kor ışığı; demirci, göçebe | Kül Tacı eteği |

Halklar karışık yaşar: her yerleşimde başka halklardan da birkaç kişi vardır. Kahraman yarı elf, 16-17 yaşlarında, kısa
pelerinli, tamamen giyinik, sade ve sevimli bir çıraktır. Hiçbir karakter cinsel öğe taşımaz.

## 4. Harita (1920 × 1920 m, x doğu, z güney, merkez 0,0)
| Bölge | Merkez x,z | Yükseklik | Karakter |
|---|---|---|---|
| **Eski Gözlemevi** | 0, 0 | 90 | haritanın ortasında yıkık kubbe; ışınlanma ve özet noktası |
| **Altınova** (cennet, başlangıç) | 0, 546 | 18-40 | buğday denizi, köy, yel değirmeni, taş duvar, dere, arı kovanları |
| **Ayna Koyu** (cennet) | 632, 302 | 0-60 | beyaz teras evler, turkuaz su, tekneler, sarkan çiçekler, şelale, fener |
| **Rüzgâr Dişleri** | -564, 204 | 120-280 | kemerli kayalıklar, çan köprüleri, uçuş için hava akımları |
| **Kök Kütüphane** | -504, -356 | 40-110 | dev bir ağacın sardığı kütüphane, ışıyan sporlar, sessizlik |
| **Ayaz Boğazı** | 588, -172 | 0-90 | donmuş boğaz, buza saplı gemiler, kuzey ışıkları |
| **Kül Tacı** | 72, -648 | 200-340 | sönmüş krater, fırtınanın kalbi, final |

Bölgeler arası boş geçiş değildir: her 120-150 metrede bir ilgi noktası vardır (yıkık kemer, göl, kamp, dev iskelet,
yalnız ağaç, sunak). Haritada 24 küçük keşif: 12 çizgi taşı, 6 manzara noktası, 6 minik hikâye.

**Cennet yerleşim kuralı:** en az 12 farklı canlı hareket (duman, çamaşır, değirmen, çocuk, kedi, kuş, kelebek, su
değirmeni, balıkçı, demirci...), en az 3 gezilebilir yükseklik, içi görünen pencereler, akşam yanan fenerler, savaş yok.

## 5. Hikâye
Bütün metin, film planı ve gerekçesi `docs/HIKAYE.md` içindedir; burada yalnız omurgası durur.

Göğü tutan çemberi iki kişi çizer: **biri tutar, biri çizer.** On iki yıl önce Sehra tuttu, Oda Brann çizdi. Oda bir an durdu,
çizgi koptu; Sehra göğü bırakmadı ve taş ejderhaya döndü. Oda boşluğu yarısı kireç bir tebeşirle yamadı ve çocuğa "annen gitti" dedi.

1. **Yarım çember.** Kahraman Altınova'da ot toplarken yama düşer, gök yırtılır, usta kratere koşar. Geriye asası ve yarım bir
   çizim kalır. Kahraman ilk büyüsünü, sonra ilk gerçek yıldırımını burada öğrenir.
2. **Üç çizgi.** Çizgiler o gecenin üç tanığına sığınmıştır; sıra serbesttir. Turna "iki kişi gitti, biri döndü" der ve pelerini,
   Kök Ana yırtık sayfadaki adı ve yüzü, Ayaz Geyiği bir sesi verir. Her biri tek başına anlamlıdır, üçü birleşince yalan ortaya
   çıkar. Hiçbir replik henüz öğrenilmemiş bir bilgiyi bilmez (`bilgi.test.ts`).
3. **Çekilen deniz.** Ayna Koyu'nda deniz çekilmiş, tebeşir balinası Camsırt kuma oturmuştur. Kırılan şişelerden çıkan Suskunlar
   vurulduğu elementi öğrenir, iki elementin tepkimesi dağıtır. Camsırt'ın sırtında Oda'nın on iki yıl yazıp gönderemediği
   mektuplar durur: oyuncu **okur ya da açmaz.** Fenerin ışığı denizi geri çağırır. Oyunun tek kurtarma görevidir.
4. **Fırtınanın kalbi.** Kül Tacı'ndaki ejderha düşman değildir. Oda gerçeği söyler, oyuncu **kızgın, kırgın ya da bağışlayan**
   bir cevap verir. Bu sefer Oda tutar, eksik çizgiyi oyuncu **kendi eliyle çizer** ve gök tamamlanır.
5. **Kapanış.** Oyuncunun çizdiği çizgi, seçtiği büyüler ve dünyada bıraktığı izlerle **kişisel bir mühür afişi** oluşur;
   indirilebilir. Dünya serbest gezintiye açık kalır; ejderhanın yattığı yerde çiçekler vardır.

Seçimler sonu değiştirmez, sözleri değiştirir; süre sınırı yoktur ve hiçbir seçenek öne çıkarılmaz. Koruyucuların hiçbiri kötü
değildir: her dövüş, iyi niyetli birinin yolunu açmaktır; yenilen ölmez, yatışır.

Söylenmeyen ipuçları: asanın ısındığı beş yerde üç saniyelik altın siluet, Oda'nın masasındaki bardaklar, yırtılmadan önce
çemberin mat duran yaması.

Anlatım: kısa konuşmalar (en çok 3 satır, satır en çok 90 karakter), hiç duraklatmayan mırıldanmalar, bölge girişlerinde tek
cümle, dövüşün önünde ve ardında kısa filmler. Film atlansa da gelmese de akış aynıdır, hikâye konuşmalardan anlaşılır. Türkçe ve
İngilizce.

## 6. Kontrol (ilk iki dakikada öğrenilir)
| Tuş | İş |
|---|---|
| WASD, Boşluk, Shift | koş, zıpla, atıl |
| Boşluk × 2 | asaya bin, uç; Shift hızlan, C alçal |
| Sol tık | silahın temel saldırısı (3'lü zincir) |
| Sağ tık basılı | nişan |
| **1 2 3 4** | Ateş, Ayaz, Rüzgâr, Yıldırım: **eldeki silaha göre değişen** büyü |
| Q | silah değiştir: kılıç → asa → yay |
| R basılı | silahın Büyük Mührü |
| E | konuş, incele |
| F | fotoğraf modu |

Dokunmatik ve oyun kolu desteklenir. Ekranda yalnız can, büyü gücü, dört büyü ve hedef görünür.

## 7. Savaş
Silah **nasıl**, element **ne** sorusunu cevaplar: 3 × 4 = 12 büyü.

| | Kılıç (yakın) | Asa (uzak, geniş alan) | Yay (tek hedef, yüksek hasar) |
|---|---|---|---|
| **Ateş** | Kor Yayı: önünde alevli yarım ay | Güneş Tohumu: küçük küre iner, geniş patlar | Kızıl İğne: saplanır, 1 sn sonra içten patlar |
| **Ayaz** | Kırağı Adımı: atılır, geçtiği yer buz diken | Kış Bahçesi: alanda buz çiçekleri açar | Sessiz Buz: hedefi olduğu yerde dondurur |
| **Rüzgâr** | Yaprak Dönüşü: çevrende dönen kesikler | Gök Kuyusu: düşmanı havaya çeken hortum | Uzun Nefes: her şeyi delip geçen ok |
| **Yıldırım** | Çakım: hedefe ışınlanıp keser | **Göğün Hükmü** (aşağıda) | Tek Çizgi: ufka uzanan ince, anlık şimşek |

**Büyük Mühürler (R):** Kılıç *Yedi Çizgi*: zaman yavaşlar, yedi kesik havada asılı kalır, hepsi birden iner. Asa *Gök Düşer*:
mühür göğe çizilir, parçaları iner. Yay *Yıldız Delen*: bulutlar halka halka açılır, tek ok gökten geri döner.

**Tepkimeler** (iki element 4 sn içinde buluşursa, dünyadaki izler dahil): Ateş+Rüzgâr alev hortumu, Ayaz+Yıldırım cam şimşek
(düşmandan düşmana seker), Ateş+Ayaz buhar patlaması ve sis, Rüzgâr+Yıldırım fırtına gözü, Ayaz+Rüzgâr tipi,
Ateş+Yıldırım eriyik cam.

### Göğün Hükmü (kalite ölçüsü: bütün büyüler bunun yanında durabilmeli)
Toplam 4,2 sn. Oyuncu bu sırada yavaşça yürüyebilir, hasar alırsa büyü bozulmaz, yalnız gecikir.
- **0,0-0,8** Asa yere vurur, ayak altında ince ışıklı mühür çizilir. Rüzgâr tersine döner, otlar merkeze yatar, kuşlar kaçar.
- **0,8-2,2** Ufuktan koyu bulutlar gelir, hedefin üstünde **dönerek birleşir**. Güneş ışığı soluk mora iner, içlerinde sessiz çakmalar.
- **2,2-3,2** Bulutun ortası açılır, göz oluşur. Yerden göğe ince öncü kıvılcımlar tırmanır. Ses kısılır.
- **3,2-3,35** Tam sessizlik. Tek kare neredeyse siyah beyaz.
- **3,35** Dallanan devasa şimşek iner; 3 kez çakar, her çakışta dalları değişir. Kamera sarsılır, şok dalgası otları yatırır,
  taş ve toprak kalkar, yakın su sıçrar.
- **3,4-4,2** Gök gürültüsü mesafeye göre gecikir. Yerde dallı yanık izi, ortasında kor gibi soğuyan cam krater. Yağmur çiseler, bulut
  yarığından güneş huzmesi iner.
- **Kalıcı iz:** yanık ve cam krater kayıtta saklanır; sonra yağmurda su birikintisi, günler sonra kenarında çiçek olur.

### İzler
Yanık, buz, kesik, ıslaklık ve krater dünyada kalır. Ot yanar ve kesilir, su donar ve üstünde yürünür, ağaç devrilir. Kayıtla geri gelir.

## 8. Yaratıklar ve koruyucular
Küçükler: **Mürekkep İti** (sürü, gölgeden damlar), **Kabuk Sırt** (zırhlı, ayaza zayıf), **Fısıltı** (uçan ışık kabuğu),
**Çan Bekçisi** (taş, ağır vuruş), **Buz Balığı** (buzun altından), **Kor Kargası** (havada).
Her birinin okunur bir hazırlık hareketi, bir zayıf anı ve bir zayıf elementi vardır.

| Koruyucu | Yer | Fikir |
|---|---|---|
| **Taş Nöbetçi** (öğretici) | Altınova tepesindeki harabe | duvar sanılan kalıntı ayağa kalkar; bilekleri kırılır, sırtına çıkılır |
| **Uçurum Turnası** | Rüzgâr Dişleri | uçarak savaş; kanadı hava akımlarını değiştirir |
| **Kök Ana** | Kök Kütüphane | oda oda savaş; kökler yer değiştirir, ateş kitapları yakar |
| **Ayaz Geyiği** | Ayaz Boğazı | boynuzları kuzey ışığı; buzu kırarak savaş alanını değiştirir |
| **Son Koruyucu** (ejderha) | Kül Tacı | üç aşama; sonuncusu dövüş değil, çizim |

## 9. Başarı ölçüsü
- İlk 10 saniyede ekran görüntüsü alma isteği uyanır. Rastgele alınan 20 kareden en az 18'i güzeldir.
- 60 fps RTX 3060 1080p, 30 fps orta sınıf telefon. İlk yükleme en çok 15 MB, toplam en çok 120 MB.
- Yeni oyuncu yardım almadan 2 dakikada uçar ve büyü yapar.
