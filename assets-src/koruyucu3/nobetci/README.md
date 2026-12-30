# Taş Nöbetçi

Depo kökünde `python -B assets-src/koruyucu3/nobetci/uret.py` üretir. NumPy, Pillow ve koruyucu2 içindeki atlas, kenar dolgusu ve vektör yardımcılarını kullanır. İskelet kaynağı `public/models/koruyucu/stone-sentinel.glb`. Çıktı `public/models/koruyucu2/stone-sentinel.glb`. Kaynak GLB değiştirilmez.

- `atlas.py` parça levhasından taş, bronz, demir, mil, bilezik ve alfa kesimli tutamları örnekler. Ön görünüş tuğla, örgü ve aşınmış taş örneklerini verir. Renk ve kapanma COLOR_0 içinde, ışık ile ot uçlarının rüzgâr payı ayrı _AUX kanallarında.
- `yontu.py` ağırlıklı normalli pahlar, dönel kesitler ve bitki kartlarını kurar. `kale.py` kulenin, kapının ve çanın ölçülerini içerir. `uret.py` uzuvları ve dört efekt parçasını kurar.
- `glb.py` ilk 20 kemiği ve ters bağları taşır. Her üçgenin tek kemiği vardır. 65 m sonrasında gövdenin ikinci indeks dizisi kullanılır. Dönel yüzlerde dönüş örneği seyrelir, kesme taşta pahlar kapanır. Kartlar iki uzaklıkta da görünür.
- `node --experimental-transform-types assets-src/koruyucu3/nobetci/dene.mjs` bağ matrislerini, 38 pozu, yüz başına tek kemiği ve atlası sınar. `model.test.ts` de GLTFLoader ile iki sürümü çalıştırır. 14 hamlenin her karesinde üç zayıf noktayı karşılaştırır. Node'da resimleri testkit çıkarır, WebP tarayıcıda açılır.

## Hedefle karşılaştırma

Ön ve yan hedefler m-nobetci-on ve m-nobetci-yan. Arka görünüş için kaynak çizimdeki yan payanda ve kırık basamakların devamı modellendi. Tur levhaları `shots/nobetci3b-tur-N.jpg` içinde.

| Tur | Görülen üç fark | Düzeltme |
|---|---|---|
| 1 | Düz kırmızı çan arkası, sıraya dizili tuğlalar, düz omuz | Işığı tabandan sönen taş sıraları, şaşırtmalı örgü, eğimli kırık omuz duvarı |
| 2 | Turuncu bilek, uzun yüzlerde gerilen taş, topak ot | Kabartmayı bilezik eğrisinden açma, yüze göre UV, kenardan sarkan yosun |
| 3 | Kapalı uyluk, düz ayak, önden kayıp başparmak | İki yüzü açık kemer, basamaklı ayak sırtı, avuç ve başparmak dönüşü |
| 4 | Silik çan çatlağı, az mazgal, otla örtülen yan gözler | Bronz üzerinde ışık yarığı, alçak mazgallar, saçak otları iki yana |
| 5 | Sırta gömülen merdiven, düz dirsek mili, simetrik omuz | İki derinlikte kırık basamak, mil bilezikleri ve uzayan kola iç bağlantı, farklı omuz kotları |
| 6 | Uçta desteksiz sahanlık, yinelenen taşlar, açık kalan derzler | Alt konsollar, değişen UV kesitleri, üretimde 9 cm ızgarada 26 yönden hesaplanan temas gölgeleri |
| 7 | Düz önkol, gölgede kapanan taşlar, uzakta taş üstüne denk gelen yarık | Bileğe doğru incelen bombeli kesit, daha açık taş çarpanı, temiz doku kesiti |
| 8 | Omuz kamerasında üstten kesilen yumruk, kuleyle örtüşen can çubuğu, sol eli kapatan duvar | Vuruş anı, çan için daha geniş mesafe, yıkık kemerlerin arasından görüş |

Sekizinci turda ön, yan, arka ve yakın planlar yeniden kontrol edildi. Hedefteki daha sivri göğüs kemeri ve kapı önünde sarkan çan burada daha yuvarlak bir açıklıkla parmaklık arkasında duruyor. İki kapı kanadı oyun tarafından açılır. Kapı açıkken çan kendi kemiğinde sallanır.

## Çekim ve aktarım

`src/labs/index.ts` dosyaları kendiliğinden kaydeder. `lab=nobetci3b` içindeki URL yönlendirmesi yalnız labda çalışır. Asıl oyundaki eski model yerinde kalır. Ortak görünüm yükleyicisi atlası bulursa gömülü dokuyu, bulamazsa eski taş malzemesini kullanır. `uzak` düğümünün `distance` alanı varsa yakın ve uzak gövdeyi aynı malzemeyle THREE.LOD altında toplar. Kamera yaklaşırken eşik %10 daha kısadır.

Aşağıdaki çekimlerde `node tools/istek.mjs shot --lab nobetci3b --q high` sonuna tablodaki boyut, sorgu ve zamanlar eklenir. Eski çekimi önce yapıp dosyaları `shots/once-N.png` adlarıyla koru. Yeni çekimler bitince `python -B assets-src/koruyucu3/nobetci/kanitlar.py` üç levha çıkarır. Tur numarası eklenirse yalnız o turun levhasını yazar.

| --size | --query | --t |
|---|---|---|
| 1200x1100 | eski=1 | 0,1,2,3,4,5 |
| 1200x1100 | seri=1 | 0,1,2,3,4,5,6 |
| 1500x1000 | seri=hamle | 1.04,5.33,9.68,13.58,16.92,21.55,25.65,30.18,33.66 |
| 1600x900 | seri=oyun&hamle=fist&uzak=15&bak=0.37 | 1.49 |
| 1600x900 | seri=oyun&hamle=toll&uzak=21&aci=-0.84&bak=0.36 | 1.65,2.14 |

`bag=1` ile kolları dinlenme durumunda gör. 6. saniye 80 m uzaktan çekilir. Ölçüm için `--size 1600x900 --t 2.99 --bench` ile eski ve yeni sorgularını kullan. Işık ve son işlem dahil 120 karede sırasıyla 7,52 ve 6,45 ms/kare ölçüldü.
