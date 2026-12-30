# Paket

## Büyüklük (`public/`, milyon bayt)

| Klasör | Önce | Sonra |
|---|---|---|
| models | 54,65 | 42,34 |
| audio | 48,28 | 35,40 |
| film | 23,20 | 21,65 |
| world | 5,52 | 5,22 |
| img | 2,55 | 1,22 |
| ui | 0,38 | 0,38 |
| **Toplam** | **134,59 (`du` 130M)** | **106,22 (`du` 103M)** |

İlk yükleme (`vite preview`, `q=high`; ilk yaratık modeline kadar, aynı adres bir kez):

| | Önce | Sonra |
|---|---|---|
| Ağdan inen (JS sıkıştırılmış) | 15,29 MB | 14,29 MB |
| Açılmış boy | 16,80 MB | 15,80 MB |

15 MB sınırı ağdan inen boyda tutuyor; sunucu sıkıştırma yapmazsa tutmuyor.

## İstenme durumu

`public/` altında kalan her dosya istenir. Adı şablonla kurulanlar: `audio/konusma/*` (özet adı), `koy2/*-yakin.glb`, `koruyucu/*-n.webp`, `kahraman2/*-pay.webp`, `kahraman2/kin{2,3,4}.glb`. `ui/yazi/OFL.txt` yazı tipi lisansıdır.

Yerleşim planının hiç kullanmadığı ama kit dağarcığında tutulan parçalar: `koy/duvar-kapi`, `koy/duvar-kose`, `koy/merdiven-6`, `bolge/rootlibrary/kok-kopru`.

## Modeller

Yeni ya da yeniden üretilen bölge, köy ve halk GLB'leri `node assets-src/sikistir.mjs <dosyalar>` ile kayıpsız paketlenir. Yükleyicisinde meshopt çözücüsü olmayan modellere (koruyucu, nöbetçi, yaratık) uygulanmaz.
