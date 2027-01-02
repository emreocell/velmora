# Yayın rehberi

Siteyi ve medyayı iki ayrı HTTPS alt alanının kökünde sun. Adreslerde klasör, bağlantı noktası, sorgu ve parola kullanma. Siteyi Pages, filmleri ve akan müzikleri R2 sunar. Safari’nin istediği kısmi indirmeyi medya tarafında sınayacağız.

## 1. Adı ve adresleri seç

1. `game.config.json` içindeki `name` değerini değiştir. Kahraman için aynı dosyadaki `heroName` kullanılır. Adı başka dosyalara yazma.
2. Siteyle medyanın tam kök adreslerini seç. Aşağıdaki PowerShell komutunda ikisini birer kez gir. Adres değiştiğinde aynı komutu yeni değerlerle çalıştır.
3. Ayrı bir düello sunucusu varsa derlemeden önce `public/duello.json` içindeki `sunucu` değerine tam `wss://` adresini yaz. Boşsa eşler Trystero üzerinden buluşur. `birlikte` alanı koruyucu odalarının adresidir (`docs/BIRLIKTE.md`). Sunucuyla oyunun ileti sürümlerini birlikte güncelle.

```powershell
$site = (Read-Host "Site kökü (https://...)").TrimEnd('/')
$medya = (Read-Host "Medya kökü (https://...)").TrimEnd('/')
$onceki = Read-Host "Canlıdaki sürümün site klasörü"
npm ci
npm run typecheck
npm test -- --maxWorkers 2
npm run check:name
node tools/yayin-sina.mjs
node tools/yayin.mjs --adres $site --medya $medya --onceki $onceki
```

Her adım başarılıysa sonrakine geç. HTTP testi geçici bir kopyada sınama adı kullanır. İki yerel kapıda tek ve çift kökü dener, tarayıcı açmaz. Test kopyası işlem sonunda kaldırılır.

`--onceki` canlıdaki sürümün saklanan `site/` klasörüdür. Eski parçalar yeni pakete de konur; yayın anında açık olan sekmeler dosyasını bulmaya devam eder. İlk yayında seçeneği kaldır. Oyun dosyaları `/v/<özet>/…` altından bir yıl saklanır, içerik değişince adres de değişir; bu yüzden site tarafında önbellek temizliği gerekmez.

`--adres` derlemede `SITE_URL` olur. Paylaşım resmi, dil bağlantıları, asıl sayfa adresi, robots.txt, sitemap.xml ve llms.txt buradan çıkar. `--medya` yalnız `MEDYA_URL` değerini belirler. Boş bırakmak için seçeneği kaldır. Bu durumda bütün dosyalar sitede olur ve medya klasörü boş kalır. Yerel Vite sunucusunda da varsayılan budur. Tek kökü ancak Range destekleyen bir sunucuda kullan.

## 2. Paketi kontrol et

- Başarılı komut `yayin/site/` ve `yayin/medya/` üretir. Yalnız bu iki klasörün **içeriklerini** ilgili köklere yükle. İkisini de sürüm tarihiyle ayrı bir yerde sakla. Sonraki başarılı derleme önceki çıktıyı değiştirir.
- Hata halinde komut sıfırdan farklı kodla çıkar. Önceki başarılı çıktı durabilir. Hatalı çalışmadan sonra yükleme yapma. Raporda dosyayı ve eşleşmenin konumunu bul, kaynağı düzelt, tekrar derle. 20.000 site dosyası ve dosya başına 25.000.000 bayt sınırı uygulanır.
- İstenmeyenler listesinde kullanımını doğrulamadığın dosyayı incele. Yazı tipi lisanslarını sakla. Denetim sayfa, stil, JS, GLB ve ses dizinlerinden başlar. Kodla oluşturulan yeni bir dosya ailesi eklediğinde `tools/yayin-denetim.mjs` içindeki kataloğu da güncelle. Metin taraması ve ikili dosyalardaki yazı taraması her gizli bilgiyi tanıyamaz.

## 3. Önce medyayı yükle

1. Cloudflare R2’de bir kova oluştur. Ayarlardan [özel alan adını bağla](https://developers.cloudflare.com/r2/buckets/public-buckets/). Medya kökünü kullan.
2. Aşağıdaki komutun çıktısını kovanın [CORS ayarına](https://developers.cloudflare.com/r2/buckets/cors/) yapıştır. Site adresi değişirse izin listesini de güncelle. Geçişte eski ve yeni adresleri birlikte tut.

```powershell
ConvertTo-Json -InputObject @(@{
  AllowedOrigins = @($site)
  AllowedMethods = @("GET", "HEAD")
  AllowedHeaders = @("Range")
  ExposeHeaders = @("Accept-Ranges", "Content-Range", "ETag")
}) -Depth 4
```

3. R2 paneli veya S3 uyumlu bir araçla `yayin/medya/` içeriğini dizinleri koruyarak yükle. Örneğin önceden yapılandırılmış AWS CLI profiliyle aşağıdaki komutu çalıştırabilirsin. Uç nokta ve kova adını panelden al. Anahtarları depoya koyma.

```powershell
$uc = Read-Host "R2 S3 uç noktası"
$kova = Read-Host "Kova adı"
aws s3 cp yayin/medya/ "s3://$kova/" --recursive --endpoint-url $uc --cache-control "no-cache, must-revalidate"
```

4. MP4 için `video/mp4`, MP3 için `audio/mpeg` geldiğini doğrula. Aynı isimli dosyalar veya CORS değiştiyse medya alanının önbelleğini temizle. Eski sürümün kullandığı dosyaları geri dönüş süresince koru.

```powershell
curl.exe -sS -D - -o NUL -H "Origin: $site" -H "Range: bytes=0-1" "$medya/film/acilis.mp4"
curl.exe -sS -D - -o NUL -H "Origin: $site" -H "Range: bytes=0-1" "$medya/audio/muzik/title.mp3"
```

Her ikisinde de 206, iki bayt, `Content-Range: bytes 0-1/…` ve site köküne izin veren `Access-Control-Allow-Origin` bekle.

## 4. Siteyi yükle

1. Pages projesinde [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) kullan. İlk seferde projeyi oluştur, sitenin alanını bağla. Panelden `yayin/site/` klasörünü yükle veya kurulu Wrangler ile `wrangler pages deploy yayin/site --project-name <proje>` çalıştır.
2. `_headers` ve `404.html` kökte olmalı. [Pages yönlendirmesi](https://developers.cloudflare.com/pages/configuration/serving-pages/) sayesinde `/oyun` ve `/kaynaklar` açılır. Bilinmeyen bir adres gerçek 404 vermeli. Her yolu ana sayfaya gönderen bir kural ekleme.
3. [Başlık kuralları](https://developers.cloudflare.com/pages/configuration/headers/) özetli dosyaları bir yıl saklar. HTML ile sabit adlı dosyalar her kullanımda ETag ile doğrulanır. İçerik aynıysa 304 yeterlidir. Böylece model ve ses adlarını değiştirmeden güncelleyebilirsin. R2’de aynı ayarı nesne yüklerken ver. Bu ayarları geçersiz kılan uzun süreli bir CDN kuralı kullanma.
4. CSP derlemedeki satır içi betiklerin özetlerini, medya kökünü ve düello bağlantılarını kullanır. HTML’yi dağıtım sonrasında değiştiren otomatik betik ekleme ve küçültme özelliklerini kapalı tut. Wasm için [wasm-unsafe-eval](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src) kullanılır.
5. Gerçek site adresinde paylaşım görselini, Safari’de ileri sarmayı, açılış filmini, müziği ve iki cihazla düelloyu dene. Medya alanını engellediğinde afişler kalmalı ve oyun devam etmeli.

## 5. Geri dön

1. Eski paketin medya içeriğini aynı yollarla geri yükle. Değişen dosyaların önbelleğini temizle ve 206 sınamasını tekrarla.
2. Pages projesinde Deployments listesinden [önceki başarılı sürüme dön](https://developers.cloudflare.com/pages/configuration/rollbacks/) veya sakladığın site klasörünü yeniden yükle.
3. Adresler de değiştiyse eski alanları, CORS iznini ve varsa eski düello sunucusunu geri getir. Site ile medyayı tekrar dene. Alan değişince tarayıcıdaki yerel kayıtlar yeni adrese kendiliğinden taşınmaz.
