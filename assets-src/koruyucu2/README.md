# Uçurum Turnası

Depo kökünde çalıştırılır. Python için sistemdeki NumPy ve Pillow kullanılır.

```sh
python -B assets-src/koruyucu2/uret.py
node --experimental-transform-types assets-src/koruyucu2/dene.mjs
node node_modules/vitest/vitest.mjs run assets-src/koruyucu2/turna.test.ts
```

Ölçüler 1000 piksel genişliğe indirgenmiş ön ve yan çizimlerde işaretlendi. Açıklık, göz, bilek, ayak tabanı ve gaga ucu iskeletin metre ölçeğini belirler.

- `ag.py` ilk GLB'den kemikleri, yerel dönüşümleri ve ters bağ matrislerini kopyalar. Tek WebP atlas için iki RGBA kaynağını paketler. Mip seviyelerinde zeminin karışmaması için saydam kenarlara komşu rengi taşır.
- `tuy.py` ayrı UV adalarını, 8–16 üçgenlik oluklu kartları ve kanadı üretir. Her kanatta 25 uçuş, 28 ikinci sıra tüyü ve iki yüzde üçer kat örtü vardır. `uret.py` kuyruk, göğüs, boyun, sorguç, yüz ve ayakları işler. `ipek.py` şeritlerin iki kenarını kaynak alfadan bulur, kumaşı eski bağlantılar üstüne serer.
- `COLOR_0` doğrusal ton ve kapanma çarpanıdır. `TEXCOORD_0.y` sırasıyla 0 gövde, 1 rüzgâr, 2 altın, 3 hamle ışığıdır. `TEXCOORD_1` atlası örnekler. `_FOLD.xyz` gövde bağ uzayında kapalı konumdur (0–1 aralığından −16…16 metreye açılır). `w` katılma payıdır. Gövde ve gölge aynı dirsek ölçüsünü kullanır.
- `dene.mjs` kemik uyumunu, WebP başlığını ve 25 hedef pozda dış kanat köşelerini sınar. Kapalı pozlarda ikinci konumu okur. Ara karelerdeki tüy çiftlerini sınamaz. `turna.test.ts` WebP çözücüsünü taklit ederek yeni dosyayı gerçek yükleyici ve bütün hamlelerle çalıştırır. Gerçek doku çözümü tarayıcıda sınanır.

## Çekim

`lab.html?lab=turna3b&poz=fan&angle=30&pitch=8` ile hamle çalışır. Açılar derecedir. Hamle yoksa bağ pozu gösterilir. `eski=1` özgün modeli açar.

```sh
node tools/istek.mjs shot --lab turna3b --q high --size 1600x900 --query "seri=1" --t 0,1,2,3,4,5
node tools/istek.mjs shot --lab turna3b --q high --size 1600x900 --query "seri=1&eski=1" --t 0,1,2,3,4,5
node tools/istek.mjs shot --lab turna3b --q high --size 1600x900 --query "seri=hamle" --t 0.89,4.71,9.49,12.78,17.18,20.79,25.42,29.7,33.1 --bench
node tools/istek.mjs shot --lab oyun --q high --size 1600x900 --query "an=koruyucu-turna&hamle=fan&uzak=18&bak=0.56" --t 1.53
node tools/istek.mjs shot --lab oyun --q high --size 1600x900 --query "an=koruyucu-turna&hamle=dive&uzak=21&aci=0.88&bak=0.64" --t 1.47
python -B assets-src/koruyucu2/kanit.py
```

İlk iki çekimin her birinden hemen sonra `shots/turna3b-N.png` karelerini sırasıyla `shots/yeni-N.png` ve `shots/once-N.png` olarak kopyala. Omuz kamerası için `oyun-1.53.png` ve `oyun-1.47.png` karelerini kullan. Hamle serisinde dört saniyede bir oyun durumu sıfırlanır. Ölçüm son kareden sonraki 120 karede ışık ve son işlem dahil tüm labı kapsar.

## İkinci çalışmanın görüntü turları

`shots/ikinci-N.jpg` her turun hedef ve oyun malzemesini yan yana gösterir.

| Tur | Hedeften ayrılan üç nokta | Düzeltme |
|---|---|---|
| 1 | Çıplak üst kol, ani lacivert geçişi, kısa ve dikenli kuyruk | Kol daraltıldı, gri sıra ve ön-arka kuyruk örtüleri eklendi. |
| 2 | Kanat tepesi yüksek, orta griler kayıp, arkadan ayaklar kapalı | Yay alçaltıldı, gri sıra öne alındı, kuyruk kotu ve kamera uzaklığı düzeltildi. |
| 3 | Fiyonk altına karışan baş dokusu, göğüste çıplak şerit, katlanınca kaybolan mavi sıra | UV sınırı kısaltıldı, boğaz tüyleri öne taşındı, kanat kuyruğun dışına alındı. |
| 4 | Göğüs tüyleri kumaşı deliyor, kuyruk uçları düz, sırt düğümü okunmuyor | Ön tüylerin çıkıntısı sınırlandı, dış telekler S eğrisine yatırıldı, sırt düğümüne kumaş eklendi. |
| 5 | Kuyrukta dirsekler, önden çizgiye inen kenarlar, yan görünüşte kayıp lacivert | Dalga genliği azaltıldı, kart normalleri yelpazeye açıldı, katlı örtülere ayrı derinlik verildi. |
| 6 | İnce kuyruk uçları, eşit aralıklı katlı örtü, sırt işleme eksikliği | Uç kesitleri sıklaştırıldı, örtü bitişleri çeşitlendi, sırt şeridi eklendi. |
| 7 | Kanat ortasında kırmızı kesişme, örtü kenarlarında çakışma, yandan ince kuyruk | Sırt kurdelesi orta hatta alındı, kartlar derinlikte ayrıldı, uzun desenli dış tüyler açıldı. |
| 8 | Yağmurda kuyruk, uçuşta kurdele ve süpürmede sol uç kadraja fazla yakın | Hamlelerin merkez ve görüş yükseklikleri ayarlandı. |
