# Mimari

TypeScript, three.js 0.188 (`WebGLRenderer`, WebGL2, GLSL), Vite. Oyun motoru, React ve fizik motoru yok. Yeni çalışma zamanı
bağımlılığı eklemek yasak; gerekiyorsa raporda iste.

## Katmanlar
`src/contracts.ts` bütün modüllerin tek ortak dilidir. Modüller birbirinin dosyasını import etmez; `GameContext` ve olaylarla konuşur.
Sözleşmeyi yalnız orkestratör değiştirir. Eksik görürsen kendi modülünde çöz, raporda öner.

| Klasör | İş |
|---|---|
| `core/` | döngü, girdi, kalite, varlık yükleme, kayıt, olaylar |
| `render/` | gökyüzü, ışık, boyalı malzemeler, son işleme |
| `world/` | arazi, su, bitki, hava, bölgeler (`world/regions/<bölge>/`) |
| `player/` | kahraman, kamera, uçuş |
| `combat/` | silah, büyü, tepkime, iz |
| `fx/` | parçacık, şimşek, bulut, iz çizimi |
| `creatures/` | yaratık ve koruyucular |
| `story/` | görev, konuşma, halk |
| `ui/`, `audio/` | arayüz, ses |
| `labs/<ad>.ts` | tek parçayı oyunsuz açan deney sahnesi: `lab.html?lab=<ad>` |

## Kurallar
- Birim metre, y yukarı, ileri -z. Süre saniye. Her `update(dt)` kare hızından bağımsızdır; `dt` en çok 0,05.
- Rastgelelik yalnız `ctx.rng` ya da tohumlu üreteçle. `Math.random` yasak; aynı tohum aynı kareyi verir.
- Kare başına yeni nesne yaratma (Vector3 vb. modül düzeyinde tutulur). Tekrarlanan her şey `InstancedMesh`.
- Bütçe (yüksek kalite, 1080p): 16 ms, en çok 350 çizim çağrısı, 2,5 milyon üçgen, 600 MB ekran kartı belleği.
- Her sistem üç kaliteye uyar: `low` telefon, `mid`, `high`.
- `dispose()` ürettiği geometri, malzeme ve dokuyu bırakır.
- Renk: doku ve renk sRGB, hesap doğrusal, çıkışta tek ton eşleme (`render/` yapar). Malzemede ton eşleme yapma.
- Modeller `public/models/*.glb`, en çok 1 MB, tek malzeme atlası tercih. Kaynak betikleri `assets-src/`.
- Metin Türkçe ve İngilizce, `story/` ve `ui/` sözlüklerinde. Ad için `game.config.json`.

## Doğrulama
`npm run typecheck`, `npm test`, `npm run check:name`.
Görüntü: `npm run shot -- --lab <ad> --t 0,1.5,3.4 [--q high] [--size 1600x900] [--query "a=1"]` → `shots/<ad>-<t>.png`.
Lab `window.__lab = { ready, seek(t), stats() }` verir; `seek` aynı `t` için aynı kareyi çizer.
**Görüntüye bakmadan iş bitmiş sayılmaz.**
