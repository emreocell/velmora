# Son Koruyucu

Depo kökünde önce modeli üret, sonra bağları ve pozları denetle.

```sh
python -B assets-src/koruyucu3/ejder/uret.py
node --experimental-transform-types assets-src/koruyucu3/ejder/dene.mjs
```

`paket.py` ilk GLB'deki kemik sırasını, yerel dönüşümleri ve ters bağ matrislerini korur. Kaynak için eski GLB gerekli. Gövde ile zar aynı 2048² WebP atlası kullanır. Taş, göğüs ve zar örnekleri parça çiziminden gelir. Ağ üretimi Turna'nın `ag.py` araçlarını ve Geyik'in paketleme düzenini kullanır. `_AUX.x` kor gücü, `_AUX.y` zardaki rüzgâr payıdır. Her taş tek kemiğe bağlıdır. Eski dosyanın üç gevşek mühür ağını Regalia kullanmıyor.

Her iki ağın ilk `userData.lodCount` indeksi uzak çizim içindir. Labda `uzakAg=1` bunu `geometry.setDrawRange(0, count)` ile gösterir. Ana oyunda dosya değişiminde `LOOKS['last-guardian']` için `inside: true` ve uzaklık seçimi gerekir. Geometri oyun önbelleğinde ortak olduğundan aynı anda birden fazla örnek varsa çizim aralığını ortak geometride değiştirme.

## Görüntü turları

| Tur | Hedefle karşılaştırmada üç fark | Sonraki değişiklik |
|---|---|---|
| 1 | Göz kapalı, dudak kırmızı, zar eteğinde gri lekeler | Gözü öne taşıdım, ağız içini daraltıp koyulttum, zarda fon piksellerini ayırdım. |
| 2 | Kaşın altında küçük kalan göz, yuvarlak omuzlar, kısa iç parmaklar | Göz çukurunu incelttim, omuz ve enseye uzun plakalar koydum, parmak uçlarını uzattım. |
| 3 | Gözde düz ışık, zarda kopuk benekler, arkada yağmur altında kaybolan ayrıntı | Dikey göz bebeğini ekledim, zarda bağlantı süzgecini denedim, seri çekimde hava ve pozu aynı anda sabitledim. |
| 4 | Süzgeç bütün zarı sildi, boynuz sırtında gri fon, dişler çeneden çıkıyordu | Alfa kopyasını yazılabilir yaptım ve kaplama oranını sınadım. Boynuz UV alanını daralttım, diş sırasını içeri aldım. |
| 5 | Dişlerin çok açık rengi, iki kanatta aynı delikler, tek çizgili sıcak plakalar | Dişleri damağa aldım, kanatlar için sekiz ayrı UV adası açtım, sıcak derzleri dallandırdım. |
| 6 | Zar adası alt pulların UV alanına taşıyor, ense tepesinde açıklık, bilek altı zemine giriyor | Zarları sağ sütuna aldım. İlk ense taşını yatırdım ve bilek plakasının altını kısalttım. |
| 7 | Pençede kanat ucu, dalışta ateş ve halka hamlesinde kanat sırtı kadrajdan taşıyor | Her hamleye kendi göz yüksekliğini, merkezini ve açısını verdim. |

## İkinci çalışma

| Çekim | Hedefe göre üç fark | Değişiklik |
|---|---|---|
| Başlangıç | Pembe taş, açık dipler, birbirine karışan omuzlar | Yakın taşların örttüğü ışığı 40 yönde örnekledim. Pah, sırt ve dip tonlarını ayırdım. |
| 1 | Zeytin rengine kayan ışık, halkada kaybolan boynuz, boş ense | Yeşili kıstım, boynuz yayını genişlettim ve dört çift diken ekledim. |
| 2 | Yandan bileğe değen yay, önden kapanan boşluk, baş karesinde kesilen uçlar | Yayı öne ve içe çektim, dikenleri geriye yatırdım ve baş kadrajını yükselttim. |
| 2b | Daire biçimli delikler, kısa iç parmaklar, boru gibi kanat kolu | Sekiz zar adasına ayrı yırtıklar çizdim. Parmakları uzattım ve eklemlere mahmuz ekledim. |
| 3 | Testere dişi gibi yırtıklar, küt bilek, göğüste üçgen boşluklar | Yırtık eğrilerini değiştirdim, bileği dışa yatırdım ve göğüsteki iki yarıyı ok ucunda birleştirdim. |
| 4 | Paralel omuzlar, aşağı taşan son göğüs plakası, ortada kesilen çatlak | Omuz açılarını ayırdım, alt okları kısalttım ve kırıkları taşlara izdüşürdüm. |
| 5 | Önden simetrik ön kol çatlakları, aynı kalınlıkta biten kollar, yanda açılan omuz katları | İki kola ayrı kırık yolları verdim, uçları incelttim ve alt plakaları öne çektim. |
| 6 | Uzakta tek kat omuz, kesilen göğüs ışığı, birbirinden kopuk kuyruk sırtları | Okların görünmeyen iç yüzlerini ve küçük ağız ayrıntılarını yakın ağa ayırdım. Açılan bütçeye ana korları, iki omuz katını ve daha sık kuyruk sırtlarını aldım. |
| 7 | Pençede üstten kesilen kanat, iki kat mesafede zemini örten sergi fonu, taçta can çubuğunun altında kalan boynuz | Pençe kadrajını yükselttim, uzak çekimi 1,6 kat mesafede tekrarladım ve taçta 39 metreden baktım. |

Çatlakların merkezi ve kenarı farklı `_AUX.x` değerleri taşır. Oyun her aşamada mevcut `energy` değerini 0,2 artırır. İnce kollar da bu değerle aydınlanır. `kor.py` çizgileri üçgenlere böler ve parçaları ait oldukları taşa bağlar.

## Tekrar çekim

```powershell
node tools/istek.mjs shot --lab ejder3b --q high --size 1600x900 --query "eski=1" --t 0,1,2,3,4,5 --bench
0..5 | ForEach-Object { Copy-Item "shots/ejder3b-$_.png" "shots/once-$_.png" }
node tools/istek.mjs shot --lab ejder3b --q high --size 1600x900 --t 0,1,2,3,4,5 --bench
$anlar = '1.1,5.15,9.31,13.92,18.17,21.34,25.06,25.58,29.59,33.44'
node tools/istek.mjs shot --lab ejder3b --q high --size 1600x900 --query "seri=hamle&uzakAg=1&mesafe=1.6" --t $anlar --bench
$anlar.Split(',') | ForEach-Object { Copy-Item "shots/ejder3b-$_.png" "shots/uzak-$_.png" }
node tools/istek.mjs shot --lab ejder3b --q high --size 1600x900 --query "seri=hamle&eski=1" --t $anlar --bench
node tools/istek.mjs shot --lab ejder3b --q high --size 1600x900 --query "seri=hamle" --t $anlar --bench
$tac = 'an=koruyucu-tac&hamle=nova&uzak=39&aci=0.69&bak=0.44'
node tools/istek.mjs shot --lab ejder3b --q high --size 1600x900 --query "$tac&eski=1" --t 2.27 --bench
Copy-Item shots/ejder3b-2.27.png shots/once-2.27.png
node tools/istek.mjs shot --lab ejder3b --q high --size 1600x900 --query $tac --t 0.38,0.79,1.24,1.51,1.91,2.27
node tools/istek.mjs shot --lab ejder3b --q high --size 1600x900 --query $tac --t 2.27 --bench
node tools/istek.mjs shot --lab ejder3b --q high --size 1600x900 --query "an=koruyucu-firtina&hamle=breath&uzak=39&aci=0.31&bak=0.46" --t 0.44,0.98,1.63,2.19,2.54
python -B assets-src/koruyucu3/ejder/kanit.py
```

`lab=ejder3b` dosya adıyla otomatik kaydolur. Lab ilk yüklemede modelin kendi haritasını verir. Dış normal dokusu çağrısı uyarıyla boş döner. Oyun kodundaki `inside` seçeneği bu çağrıyı tamamen atlar. Sergi modu açıyı her saniye değiştirir. Aynı ışıkta kıyas için animasyon durur. `canli=1` veya hamle serisinde animasyon çalışır. Uzak ağda `uzakAg=1` kullanılır.

Arka çizim verilmediği için arka görünüm yanında parça çizimi var. Poz denetimi ters bağları ve dikişleri kapsar. Ara karelerdeki bütün üçgen çiftlerinin çakışmasını sınamaz.

## Oyuna bağlama

`src/creatures/koruyucu/view.ts` içinde `LOOKS` satırını değiştir.

```ts
  'last-guardian': { inside: true, sunlit: new T.Vector3(0.9, 0.96, 1.06), fill: new T.Vector3(0.02, 0.02, 0.03), ember: [new T.Vector3(1.5, 0.42, 0.07), new T.Vector3(3.2, 1.55, 0.42)], thin: {} },
```

`loadSkinned` içindeki `Promise.all` satırının yerine şu iki satırı koy. Eski GLB üretim betiğinin kaynağı olarak kalır.

```ts
  const dir = name === 'last-guardian' ? 'models/koruyucu2/' : BASE;
  const [asset, outer, normalMap] = await Promise.all([ctx.loadModel(`${import.meta.env.BASE_URL}${dir}${name}.glb`), bare ? none : atlas(ctx, name, true), bare ? none : atlas(ctx, `${name}-n`, false)]);
```

Tek etkin ejderha için `src/creatures/last-guardian/index.ts` içinde aşağıdaki satırları belirtilen yerlere ekle. Doksan metre, iki deneme uzaklığının arasından seçilmiş bir geçiş önerisi.

```ts
// LastGuardian sınıf alanları
private readonly lod: T.SkinnedMesh[] = [];
private readonly farMeters = 90;
// setup() içinde, view alındıktan sonra
view.root.traverse(o => { if (o.userData.lodCount) this.lod.push(o as T.SkinnedMesh); });
// pose() başında
const far = this.ctx.camera.position.distanceToSquared(this.position) > this.farMeters ** 2;
for (let i = 0; i < this.lod.length; i++) {
  const m = this.lod[i];
  m.geometry.setDrawRange(0, far ? m.userData.lodCount : Infinity);
}
```

## Son ölçüm

43 kemik, 23 poz, 75.120 üçgen, uzakta 14.888, tek 2048² WebP atlas, toplam 2.594.588 bayt. Süreler 1600×900 yüksek kalitede tüm sahnenin GPU okuması dahil 120 kare ortalamasıdır.

| Başlangıç | Eski (ms) | Yeni (ms) | Uzak ağ, 1,6 kat mesafe (ms) |
|---|---:|---:|---:|
| Sergi, 5 sn | 5,61 | 5,46 | — |
| Hamle, 33,44 sn | 5,56 | 4,57 | 4,95 |
| Kül Tacı, 2,27 sn, önce eski | 16,44 | 18,94 | — |
| Kül Tacı, 2,27 sn, önce yeni | 21,59 | 16,93 | — |

Kül Tacı’nda ilk çiftte 229, ikinci çiftte 273 çizim çağrısı vardı. Her iki çiftte yeni sahne 59.408 üçgen daha az çizdi. Süre sıralaması değişti. İki koşuda da 16 ms hedefi aşıldı.

Yıldırımın inişinde kanat uçları, hazırlığında kuyruk zeminin altına inebiliyor. Mevcut alçak pozların açılarını korudum. Uzak çizim omuz ve kuyruk örtüsünü seyreltiyor.
