# Bir karenin çizim maliyeti

`index.ts` içindeki `Painter.update` bulut ışığını ve ot alanını hazırlar. `Painter.render` kare tavanını sınar, gölgeleri işaretler ve `Post` zincirini çağırır. Tavan nedeniyle atlanan karede de güncelleme işi vardır. `FrameTimer` yalnız `Post.draw` süresini görür.

Aşağıda boylar iki eksen içindir. Tam boy çizim tamponudur. İç boy, tam boyun `pace.scale` ile çarpılıp yuvarlanmış hâlidir. Dokular tam boya göre ayrılır, alt seviyelerin etkin boyları yukarı yuvarlanır. Örneğin 1917×875 ve ölçek 1 için yarım boy 959×438, çeyrek boy 480×219 olur.

| Geçiş ve kaynak | Hedef ve sıklık | Tekrar, birleştirme ve erken eleme |
|---|---|---|
| Bulut gövdesi ve pürüz, `cloudVolume.ts` | Açılışta RG8 128×80×512 ve R8 32³ | Dilimler birer kez yazılır. Yalnız okunan kanallar ayrılır. Pürüz ayrı ölçekte döşenir. |
| Bulut ışığı | RG8 64×40×256 | Güneşin birim yön farkı 0,012'ye varınca karede 32 dilim, 0,12'yi aşınca hepsi. Gövdeyi okuduğu için ondan ayrı. |
| Ot yatışı, `bendField.ts` | İki RGBA16F, 384², ultra 1024² | Önceki yatış ve hız okunur, diğeri yazılır. İtme yokken de yay geri döner. Döngü yalnız dolu girdileri gezer. |
| Üç güneş gölgesi, `sunShadows.ts` | Kademe başına D24 ve R8 | Işık kameraları farklı. Sadece derinlik örneklenir. Uzak ağaçların sabit hücre kutuları ışığın görüş hacmiyle kesişince listeye girer. Kamera arkasındaki gölge atanlar korunur. |
| Katılar, arazi ve gök | İç boy RGBA16F ve D24. MSAA low kapalı, mid 2, high/ultra 4 örnek | Three grup ve çizim sırası içinde önce malzemeyi, sonra derinliği sıralar. Bitki ve kaya önce, arazi 800, gök 900. Derinlik testi örtülü göğü eler. Genel sıralamayı değiştirmek eş derinlikte sonucu değiştirebilir. Ön geçiş hareketli ve alfa sınayan geometriyi tekrar işler. |
| Su, uzak bulut kartları, hacim, huzmeler, tanecikler ve büyü | Aynı sahne hedefi | Saydam katların karışım sırası korunur. Örtmesi kesin sıfır olan kart ve tanecikler köşede elenir. Hacim 18/28/42/84 adımla sınırlı, kalan geçirgenlik 0,05 altına inince durur. Derinliği kendisi hesaplar, kutunun arka yüzündeki derinlikle elemek hatalı olur. |
| MSAA çözme | İç boy tek örnekli renk ve derinlik | Huzme ve fotoğraf derinliği okur. Çözme yalnız etkin pencerede yapılır. |
| Açık gök ve huzme, `post.ts` | İki çeyrek boy RGBA16F, low hariç | İlk geçiş gök maskesini renkle birleştirir. İkinci geçiş bunu 12 kez okur. Güneş katkısı sıfırsa ikisi ve tondaki okuma atlanır. Kadrajın dışındaki güneş katkı verebilir. |
| Parıltı iniş ve çıkış | RGBA16F, ¼, ⅛, ¹⁄₁₆, ¹⁄₃₂. Low ilk iki, mid ilk üç, diğerleri dört seviye | Her iniş bir öncekini süzer. Çıkışta daha küçük seviye ile o boydaki taban karışır. Koyu piksele komşusundan parıltı gelebilir. Son çıkışı tona taşımak çeyrek boydaki süzgeci iç boyda tekrarlar. |
| Ton, renk ve parlaklık | İç boy RGBA8 | Tek yazımda RGB ve alfada parlaklık. Sonraki geçişler komşu pikselleri okur. |
| Sobel, yatay ve dikey yumuşatma | Yarım boy iki RGBA16F arasında üç yazım, low hariç | Yön tensörü için 8, ardından eksen başına 5 okuma. Çapraz bileşen negatif olabilir. İki ekseni tek geçişe toplamak örnek sayısını artırır. |
| Yönlü büyütme, `upscale.ts` | Tam boy RGBA8 | Yalnız iç boy küçükse ve fırça açıksa. 12 komşunun sonucu fırçada tekrar kullanılır. |
| Fırça veya low kenar süzgeci | Tam boy tuval | Fırça sekiz dilimin varyansını karşılaştırır. Yassı bölgede tensör ve renk birlikte sınanır. Karşıt örnekler ağırlıkları paylaşır. Kenar süzgeci yalnız kontrast 0,06'yı aşınca ek örnek alır. |

Son işlem üçgenleri pencereyi karıştırmadan tamamen doldurur. Bu yüzden her yazımdan önceki otomatik silme kaldırıldı. Sahne temizliği ve hedeflerin pencere sınırları korunur.

## Gölge kademeleri

| Kalite | Bitişler (m) | Kare haritaların kenarı (piksel) |
|---|---|---|
| low | 16 / 50 / 130 | 1024 / 512 / 512 |
| mid | 18 / 60 / 180 | 1536 / 1024 / 1024 |
| high | 20 / 70 / 240 | 2048 / 2048 / 1024 |
| ultra | 24 / 95 / 460 | 4096 / 4096 / 4096 |

Yakın her çizimde, orta çift karelerde, uzak dört karede bir üçüncü fazda yenilenir. İlk çizimde, kalite değişince ve 0,2 saniyeyi aşan zaman sıçramasında üçü de yenilenir. `shadowCards.ts` statik `aRoot` ve `aCard` düzenine ve `trees.ts` içindeki 1,7 katlık sınıra bağlıdır. Aynı hücreler görünüyorsa kart tamponları yeniden yüklenmez.

## Duyarlılık

Hedefte kullanılmayan renk kanallarını kaldırmak saklanan değerleri değiştirmez. High kademelerinde 9.437.184 gölge pikselinden üçer bayt, bulut hacimlerinden toplam 11.894.784 bayt kazanılır. 25.664 ağaç için üç ayrı listenin ek köşe öznitelikleri yaklaşık 2,16 MB tutar. Bunlar biçim ve eleman sayısından hesaplanan ham boylardır.

R11F_G11F_B10F işaretsizdir, tensör ve ot hızına uymaz. HDR renk ve huzmede mavi kanalda 1 civarında adım 1/32'dir. Ton eşlemesi ve fırçadan sonra 1/255 sınırı garanti edilemez. Koordinatlar, derinlik, gürültü ve birbirine yakın iki toplamın farkına dayanan varyans için de `mediump` güvenli bir eşdeğerlik sağlamaz. Hesap duyarlılığı korunur.
