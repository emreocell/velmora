# Ayaz Geyiği

Depo kökünde `python -B assets-src/koruyucu2/geyik.py` modeli üretir. `geyik_ag.py` ilk GLB'den iskeleti, bağ matrislerini, aurorayı ve efekt ağlarını taşır. Toynak adasındaki saydam pikselleri aynı adanın ortanca rengiyle doldurur. Kürk adalarında komşu tutamların kopuk uçlarını ayıklar.

`node --experimental-transform-types assets-src/koruyucu2/geyik_dene.mjs` 22 kemiği, 24 pozu, plaka bağlarını ve aurora düğümlerini denetler. `geyik.test.ts` hamleleri gerçek yükleyiciyle oynatır. Node ortamında WebP çözümü taklit edilir. Lab gömülü atlası tarayıcıda açar.

## Görüntü turları

| Tur | Hedefle karşılaştırmada görülenler | Yapılan değişiklik |
|---|---|---|
| 8 | Karışık akış, karın altında sivri çıkıntı, kuyrukta kopuk çizgiler | Gövde ve bacaklarda uzun tutamlar, göğüste üç kat, atlas adalarında bağlı alan seçimi |
| 9 | Dar alın, çıplak çene, boynuzda halkalar | Genişleyen kesitler, göz ve yanak çevresine kısa kürk, dal boyunca dönen yassı buz kesiti |
| 10 | Göze giren tutam, kısa ağız çizgisi, önden dar zırh | Yanak kökleri alçaltıldı, dudak yayı uzatıldı, her omza on plaka ve inciklere üç sıra eklendi. |
| 11 | Kuyrukta bantlar, silik V, uylukta aynı hizada biten uçlar | Kuyrukta kademeli yay, yele için ayrı tutam seçimi, uylukta dize inen örtü |
| 12 | Ense kökü açık, çapraz bakışta göğüs aralıklı, kuyruk ucu toplu | Ense ve göğse ara kat, kuyruk ucuna ayrı yelpaze, boynuzlara kısa çatallar |

## Kanıt

`lab.html?lab=geyik3b&seri=1` için 0–5 saniyeleri yan, ön, arka, çapraz, baş ve üst görünüştür. İlk çekimde `&eski=1` ekle ve kareleri `shots/once-N.png` olarak sakla. Yeni modelde aynı açıları çek. `seri=hamle` için saniyeler `0.8,5.42,9.82,13.17,17.48,21.92,25.36,28.84,33.21`. `python -B assets-src/koruyucu2/geyik_kanit.py` üç karşılaştırmayı üretir.

Omuz kamerası için `lab=oyun&an=koruyucu-geyik&geyik3b=1` kullanılır. Yeni modelin gömülü atlasını yalnız lab yönlendirir. Ana oyunun model yolu aynıdır.
