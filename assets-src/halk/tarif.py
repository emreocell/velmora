"""Her satır bir oyuncu dışı kişinin kalıbı. Ölçüler metre."""
from collections import namedtuple
from pathlib import Path

OUT = Path(__file__).resolve().parents[2]/'public/models/halk'
OUT.mkdir(exist_ok=True, parents=True)
Person = namedtuple('Person', 'id folk build height style beard hat ears mantle hem apron tool hair coat cloth accent skin')
# Saç boyu ve biçimi, sakal boyu, başlık, kulak/boynuz, omuz, etek altı, önlük ve araç.
patterns = """
oda human thin 1.74 curls 0 - - shawl .32 split quill 49333b b38144 f5dfc4 883036 dfaa8a
dorun human elder 1.62 bald 3 - - vest .52 - book e0cdb3 983834 f5ddaf 603935 df9974
tibb human mid 1.80 crop 0 wrap - vest .70 linen pipe be7937 795545 f4dcb3 a14b37 e4aa7e
pelda human elder 1.45 bun 0 straw - shawl .19 honey jar e1cebb b25a3a f8dfae d39732 f2bb91
rukka human big 1.92 mane 1 - - vest .63 hide hammer 402d29 654135 edc88f 933f28 b67451
minna human child 1.13 twins 0 - - hood .38 - reed a74628 c15739 f4d79d 50716a f4be90
ferro human elder 1.66 crop 2 watch - cape .44 - lamp a2907b 33515b d4a962 b34f2e d2926f
darro human mid 1.64 sweep 0 cook - vest .61 linen spoon 783920 824338 f5dfbd 48635e e1a078
fenn human thin 1.69 high 0 band - scarf .68 split kite 472f36 446070 f6d9af de7139 eeb085
sanna human mid 1.83 braid 0 captain - fur .36 split scope d6c0a9 333b50 8b4942 ca8c37 d69a71
maro human thin 1.78 bun 1 sun - scarf .50 - scroll 392731 a75838 f3d18f 475969 bf7854
nilo wavear thin 1.69 sweep 1 - fox scarf .66 split jar ad4c28 376e78 ecd6ae a03b28 e3a37b
tirel wavear big 1.82 crop 2 - otter lapel .35 split book 423034 33344b 70403a a4502d c68b68
lumo wavear big 1.87 mane 1 band fox vest .68 - rope 813a28 384562 f6d9ac 486398 d59165
vessa wavear elder 1.49 bun 0 wrap cat shawl .21 linen basket cac2bb 535874 edcea6 963737 f1ba8e
bako wavear child 1.22 crop 0 band otter hood .55 - shell 452f38 337381 f2cb89 cb6438 c58965
pim wavear thin 1.58 twins 0 - cat shawl .58 - book 382837 8e4831 eed6a9 567364 e6a37b
lirre wavear mid 1.72 braid 0 - fox fur .47 split lamp c45a2a 344c5d d0d9ce 8f3626 eab084
ilun longlived thin 1.77 bun 0 pin leaf scarf .23 linen brush 302536 59603d f1d4a4 a38033 eab591
seyrel longlived thin 1.88 braid 0 - leaf leaves .08 stole staff e5dcca 555531 e6c989 817830 eeb995
orvan longlived mid 1.81 sweep 0 - leaf hood .49 split book 483138 634537 cba26d 6e762f d0946e
neme longlived thin 1.66 high 0 - leaf leaves .62 - jar 9b4e2b 597042 e9c897 a87a39 e4a37d
emeris longlived thin 1.86 mane 3 - leaf cape .15 stole scope d5c7b5 34374b c8a66c 8b733c c48b65
hesk stonehorn big 1.89 crop 2 - goat fur .52 - crook 544045 475975 dfc397 984732 b07559
kurra stonehorn mid 1.80 braid 0 - ram shawl .34 split crook b6a598 5a7182 e4c796 af462c ca8b69
bodo stonehorn big 2.02 mane 3 - ram shawl .39 hide hammer 392832 36445a ab7950 b8492c b57451
yssa stonehorn thin 1.68 twins 0 - goat fur .20 stole yarn dbad78 698498 e7d7b6 98492f edb48c
bruk stonehorn elder 1.76 bun 2 cook ram fur .57 linen spoon 382b32 3e4859 ecc496 637d8f c88867
ateka embereye big 1.90 high 0 - ember shawl .36 hide hammer 524153 402f3e 8d4630 ae3423 90472e
ruhan embereye elder 1.64 bun 3 - ember cape .38 hide pipe cbc0ac 66383a b0805d 973427 85432c
cira embereye child 1.20 curls 0 goggles ember scarf .52 - lantern 372534 863729 dfad80 492533 a25736
vey embereye thin 1.84 mane 1 band ember cape .25 split beacon 2b1f2d 393343 83312b aa4227 743d2d
"""
PEOPLE = [Person(*row.split()) for row in patterns.strip().splitlines()]

WOMEN = set('oda pelda minna fenn sanna vessa pim lirre ilun seyrel neme kurra yssa ateka cira'.split())
