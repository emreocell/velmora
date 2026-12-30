/** Görev ödülleri: hangi adım hangi silahı bir kademe yükseltir, hangisi yeni kıyafeti getirir. Hepsi zorunlu yoldadır. */
import type { Localized, Weapon } from '../contracts';
import { isPast } from './machine';
import { QUESTS } from './quests';
import { t, type QuestId, type StoryState } from './types';

export type GearTier = 1 | 2 | 3 | 4;
export const TOP_TIER = 4;
export type Gift = Weapon | 'cape';
export interface Reward {
  /** Ödülü getiren adım: sözü (`Step.say`), sözsüz varışta bölgesi. */ step: string;
  quest: QuestId; gift: Gift;
  /** Donanım sayfasında sıradaki ödülün geleceği yer. */ from: Localized;
}

/** Üç çizginin sırası oyuncunundur: kademe, o parçanın kazanılmış ödüllerinin sayısıdır. Kıyafetler hep aynı sırayla gelir. */
export const REWARDS: readonly Reward[] = [
  { step: 'goldenfield.sentinelCalm', quest: 'sentinel', gift: 'sword', from: t('Taş Nöbetçi yatışınca', 'When the Stone Sentinel is calm') },
  { step: 'observatory.meet', quest: 'drawing', gift: 'cape', from: t('Eski Gözlemevi\'nde, bekçi Emeris\'ten', 'At the Old Observatory, from Emeris the keeper') },
  { step: 'observatory.threeLines', quest: 'drawing', gift: 'staff', from: t('Yarım çizim gökle buluşunca', 'When the half sketch meets the sky') },
  { step: 'windteeth.bells', quest: 'wind', gift: 'bow', from: t('Rüzgâr Dişleri\'nde, Bodo Usta\'dan', 'In the Windteeth, from Bodo the bellwright') },
  { step: 'windteeth.crane', quest: 'wind', gift: 'cape', from: t('Uçurum Turnası yatışınca', 'When the Cliff Crane is calm') },
  { step: 'rootlibrary.map', quest: 'root', gift: 'bow', from: t('Kök Kütüphane\'de, ciltçi Orvan\'dan', 'In the Root Library, from Orvan the bookbinder') },
  { step: 'rootlibrary.mother', quest: 'root', gift: 'staff', from: t('Kök Ana yatışınca', 'When the Root Mother is calm') },
  { step: 'froststrait.diver', quest: 'frost', gift: 'bow', from: t('Ayaz Boğazı\'nda, dalgıç Lirre\'den', 'In the Frost Strait, from Lirre the diver') },
  { step: 'froststrait.stag', quest: 'frost', gift: 'sword', from: t('Ayaz Geyiği yatışınca', 'When the Frost Stag is calm') },
  { step: 'mirrorcove.chalk', quest: 'tide', gift: 'staff', from: t('Ayna Koyu\'nda, Camsırt\'ın gök tebeşiriyle', 'In Mirror Cove, with Glassback\'s sky chalk') },
  { step: 'ashcrown', quest: 'heart', gift: 'cape', from: t('Üç çizgi tamamken Kül Tacı\'na varınca', 'On reaching the Ash Crown with all three lines') },
  { step: 'ashcrown.smith', quest: 'heart', gift: 'sword', from: t('Kül Tacı\'nda, demirci Ateka\'nın ocağında', 'At the Ash Crown, in Ateka\'s forge') },
];

export interface GiftText { name: Localized; line: Localized }
/** Kademe sırasıyla; ilki başlangıç silahıdır. */
export const GEAR: Record<Weapon, readonly [GiftText, GiftText, GiftText, GiftText]> = {
  sword: [
    { name: t('Çırak Kılıcı', 'Apprentice Sword'), line: t('Ustanın duvarından inen sade çelik.', 'Plain steel from the master\'s wall.') },
    { name: t('Bulut Kabza', 'Cloudhilt'), line: t('Nöbetçinin altını kabzaya bulut olup sarıldı; kesikleri daha derin.', 'The sentinel\'s gold wound round the hilt like cloud. Its cuts run deeper.') },
    { name: t('Yaprak Kanat', 'Leafwing'), line: t('Siperi kanat açtı; her savuruş ardında altın yapraklar bırakır.', 'Its guard opened into wings. Every swing leaves gold leaves behind.') },
    { name: t('Gece Yaran', 'Nightcleaver'), line: t('Sırtında takımyıldızlar akar; kesiği gökyüzünden bir parça açar.', 'Constellations run along its spine. Its cut opens a piece of sky.') },
  ],
  staff: [
    { name: t('Eski Asa', 'The Old Staff'), line: t('Ustan ona kimseyi dokundurmazdı. Sana dokununca ısındı.', 'Your master let no one touch it. In your hand it grew warm.') },
    { name: t('Hilal Asa', 'Crescent Staff'), line: t('Çizimin ışığı hilalin içine oturdu; mermisi iki şeritle döner.', 'The sketch\'s light settled in its crescent. Its bolt spins on two ribbons.') },
    { name: t('Çiçek Boynuz', 'Bloomhorn'), line: t('Kök Ana\'nın armağanı: kristal boynuzlar, küçük çanlar, diri dal.', 'A gift of the Root Mother: crystal horns, small bells, living wood.') },
    { name: t('Yıldız Haritası', 'The Star Chart'), line: t('Kürenin içindeki gök canlıdır; mermisi yıldız döker.', 'The sky inside its orb is alive. Its bolt sheds stars.') },
  ],
  bow: [
    { name: t('Çırak Yayı', 'Apprentice Bow'), line: t('Dişbudaktan, sessiz ve doğru.', 'Ash wood, quiet and true.') },
    { name: t('Hilal Yay', 'Crescent Bow'), line: t('Uçları aya döndü; okun ardında altın bir iplik kalır.', 'Its tips turned to moons. A gold thread follows the arrow.') },
    { name: t('Kanat Yay', 'Wing Bow'), line: t('Kolları tüylendi; ok bir kuş gibi yol açar.', 'Its limbs grew feathers. The arrow clears its path like a bird.') },
    { name: t('Işık Kiriş', 'Lightstring'), line: t('Kirişi ışıktandır; oku gökte ince bir takımyıldız çizer.', 'Its string is light. Its arrow draws a thin constellation.') },
  ],
};
/** Kıyafetler, `OUTFITS` sırasıyla. */
export const ROBES: readonly [GiftText, GiftText, GiftText, GiftText] = [
  { name: t('Çırak Giysisi', 'Apprentice Clothes'), line: t('Toz, rüzgâr ve uzun yol için.', 'For dust, wind and long roads.') },
  { name: t('Gezgin Ceketi', 'Wayfarer\'s Coat'), line: t('Emeris\'in gençlik ceketi; cepleri hâlâ yarım haritalarla dolu.', 'Emeris\'s coat from younger days. Its pockets are still full of half maps.') },
  { name: t('Gökçizer Takımı', 'Skydrawer\'s Garb'), line: t('Turna on iki yıl sakladı. İçinde sahibinin baktığı gece var.', 'The crane kept it for twelve years. It holds the night its owner saw.') },
  { name: t('Yıldız Pelerini', 'The Star Mantle'), line: t('Üç çizginin ışığı kumaşa indi; içinde bütün gece göğünü taşır.', 'The light of three lines settled in its cloth. It carries the whole night sky inside.') },
];
export const textOf = (gift: Gift, tier: GearTier): GiftText => (gift === 'cape' ? ROBES : GEAR[gift])[tier - 1]!;

/** Ödülü getiren adımın görevdeki sırası. */
export const stepAt = ({ quest, step }: Reward): number => QUESTS.find((q) => q.id === quest)!.steps.findIndex(({ say, when }) => say === step || (when.on === 'region' && when.region === step));
export const isEarned = (s: StoryState, r: Reward): boolean => isPast(s, r.quest, stepAt(r));
export const earned = (s: StoryState): Reward[] => REWARDS.filter((r) => isEarned(s, r));
export const tierOf = (s: StoryState, gift: Gift): GearTier => (1 + REWARDS.filter((r) => r.gift === gift && isEarned(s, r)).length) as GearTier;
/** Bu parçanın daha gelmemiş ödülleri, kazanılacakları sırayla: önce açık görevdekiler. */
export const comingOf = (s: StoryState, gift: Gift, open: readonly QuestId[]): Reward[] => {
  const left = REWARDS.filter((r) => r.gift === gift && !isEarned(s, r)), near = (r: Reward): number => Number(!open.includes(r.quest));
  return left.sort((a, b) => near(a) - near(b));
};
/** Bu parçanın sıradaki ödülü. */
export const nextOf = (s: StoryState, gift: Gift, open: readonly QuestId[]): Reward | null => comingOf(s, gift, open)[0] ?? null;
