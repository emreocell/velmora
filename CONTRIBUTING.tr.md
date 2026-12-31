# Katkı vermek

[English](CONTRIBUTING.md) · **Türkçe**

Uğradığın için teşekkürler. Hata bildirimi, küçük düzeltme, çeviri ya da yeni fikir, hepsi olur. Daha önce oyun yapmış olman gerekmez.

## Başlamadan

- Küçük bir düzeltmeyi doğrudan pull request olarak gönderebilirsin.
- Daha büyük bir iş için (yeni büyü, yeni koruyucu, dünyanın görünüşü) önce bir issue aç. Kimse uymayacak bir işe hafta sonunu vermesin.
- Güvenlik açığını issue olarak yazma. [SECURITY.md](SECURITY.md) dosyasına bak.
- Nazik ol. [Davranış kuralları](CODE_OF_CONDUCT.md) burada her yerde geçerli.

## Çalıştır

[Node.js](https://nodejs.org) 24 gerekir. Depoyu fork'la, kendi kopyanı indir, sonra:

```sh
npm ci
npm run dev
```

Oyun `/oyun` adresinde. `/lab.html?lab=at` tek bir parçayı, burada atı, kendi başına açar. Öteki küçük sahneler `src/labs` içinde.

Parçaların nasıl birleştiğini [docs/MIMARI.md](docs/MIMARI.md) anlatır. Yorumlarını, issue'larını ve pull request'lerini Türkçe ya da İngilizce yazabilirsin.

## Kodun uyduğu kurallar

- **Görüntüye bak.** Değişikliğin görünüyorsa oyunu aç ve bak. Pull request'e önceki ve sonraki hâlinin resmini koy.
- **İki dil.** Oyuncunun gördüğü her yazı Türkçe ve İngilizce yazılır: `t('Türkçe', 'English')`.
- **Tek ad.** Oyunun ve kahramanın adı yalnız `game.config.json` içinde durur. README'ler, `NOTICE` ve issue ayarları üretilir: `assets-src/readme/sablon` içindeki şablonu değiştir, sonra `node assets-src/readme/uret.mjs --metin` çalıştır.
- **`Math.random` yok.** `src/core/rng.ts` içindeki tohumlu üreteci kullan; aynı tohum hep aynı dünyayı verir.
- **Tuşlar bağlamalardan gelir.** Koda ya da yazıya tuş yazma, oyuncu değiştirebiliyor.
- **Çok oyunculu iletiler.** Birini değiştirirsen o oyunun `protocol.ts` dosyasındaki `VERSION` sayısını artır.
- **Hafif kalsın.** Birkaç satırla olacak iş için yeni paket ekleme.

## Göndermeden önce

```sh
npm run typecheck
npm test
npm run check:name
```

Değiştirdiğin davranış sınanabiliyorsa sınamasını da ekle. Bir pull request tek konu taşısın. Denemediğin bir şey varsa yaz.

## Çizim, ses ve başkasının emeği

Yalnız kendi yaptığını ya da lisansı izin vereni ekle. Kaynağını ve lisansını [docs/KAYNAKLAR.md](docs/KAYNAKLAR.md) dosyasına yaz. Yapay zekâ aracı kullandıysan belirt.

## Lisans

Gönderdiğin iş projeyle aynı lisansla, [Apache License 2.0](LICENSE) ile paylaşılır. Kendi emeğinin telif hakkı sende kalır.
