# Birlikte: koruyucu odaları

İki ila dört kişi tek koruyucuya karşı (`/oyun?birlikte`). Kod `src/birlikte/` altında, sayılar `balance.ts` içinde.

## Oda nerede yaşar

| | Sunucuda | Sekmede (eskisi gibi) |
|---|---|---|
| Ne zaman | `public/duello.json` içinde `birlikte` adresi varsa | Alan yoksa, sunucu oda açamazsa ya da robotla denemede |
| Koruyucuyu yürüten | `den.ts`: çizmeyen bir oyun | Odayı kuranın kendi oyunu |
| Odayı kuran giderse | Dövüş sürer, koruyucuyu sıradaki oyuncu seçer | Dövüş biter |
| Kodun ilk harfi | `Z` değil | Sunucu ayarlıysa `Z`; giren doğrudan o sekmeye bağlanır |

İki yolda da koruyucu aynı koddur: `creatures/koruyucu`, `game/guardian.ts` ve `keeper.ts`. İkinci bir akıl yoktur. Oda da aynıdır (`room.ts`); yalnız bekçisi değişir.

## Sunucudaki in

- `server/dunya.ts` açılışta araziyi, inlerin yerini ve beş koruyucunun modelini bir kez okur; odalar paylaşır. Modellerin resmi çözülmez.
- `Den` 1/60 sn'lik adımlarla odanın saatine yetişir. Sunucu takılırsa en çok 0,25 sn'yi yakalar.
- Kahramanlar gelen duruşlardan yürür. Susan ya da kopan oyuncu ötekileri bekletmez.
- Koruyucu sayım başlarken kurulur, dövüş bitince 6 sn sonra durur. Hata verirse yalnız o oda kapanır.

## Kim neye karar verir

- Sunucu: koruyucunun yeri, hamlesi, hedefi, canı, sersemlemesi; düşme, kaldırma, sonuç.
- Sekme: kendi kahramanının yeri ve canı. Koruyucunun hamlesi kahramana kendi ekranında değer, kaçınmak gecikmeye takılmaz.
- Sınırlar: vuruşlar keseyle (`PURSE`), atışlar kendi sınırıyla kısılır. Alanın dışını ya da ileri bir saati söyleyen duruş işlenmez. Hiç duruş yollamamış oyuncunun vuruşu sayılmaz.

## Yük

`node server/yuk.mjs --birlikte --oda 10 --insan 4 --saniye 60`: ayrı süreçte gerçek sunucu, gerçek hatlar, beş koruyucu sırayla.
Ortak geliştirme makinesinde (Windows, Node 25), başka işler de sürerken:

| 10 oda × 4 hat, üç koşunun aralığı | |
|---|---|
| Çekirdek payı, ortalama | %20–24 (5 sn'lik en yüksek dilim %38) |
| Bellek | 270 MB |
| Tik süresi p95 / en uzun | 7–9 / 18–50 ms |
| Kişi başına aşağı / yukarı | 15–16 / 3,5–4 KB/sn (WebSocket ve TLS başlıkları hariç) |

Aynı makinede 20 takım odası (1 hat + 5 robot) %12 tutuyor. Sunucunun kendisinde yeniden ölçülmeli.
