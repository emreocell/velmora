import type { RegionId } from '../contracts';
import { t, type Lore } from './types';

type Pair = [tr: string, en: string];
const entry = (kind: Lore['kind'], id: string, region: RegionId, title: Pair, place: Pair, ...lines: Pair[]): Lore =>
  ({ id, kind, region, title: t(...title), place: t(...place), lines: lines.map((l) => t(...l)) });

/** Çizgi taşları eski ustaların birbirine bıraktığı notlardır; mini hikâyeler yol üstünde bulunur. */
export const LORE: Lore[] = [
  entry('stone', 'stone.begin', 'goldenfield', ['İlk Ders', 'First Lesson'], ['dere kenarı', 'by the stream'],
    ['"Çizgiye başlamadan önce nereye varacağına bak." S.', '"Before you start a line, look at where it ends." S.'],
    ['"Sen bak, ben çizerim." O.', '"You look. I will draw." O.']),
  entry('stone', 'stone.breath', 'goldenfield', ['Nefes', 'Breath'], ['tepedeki harabe', 'the hill ruin'],
    ['"Elin titrerse nefesini ver. Yine titrerse bir şey ye." S.', '"If your hand shakes, breathe out. Still shaking? Eat something." S.']),
  entry('stone', 'stone.centre', 'observatory', ['Dört Mühür', 'Four Seals'], ['kubbenin eşiği', 'the dome doorstep'],
    ['"Gök dört mühürle durur. Biri gevşerse üçü homurdanır."', '"Four seals hold the sky. Loosen one and three will grumble."']),
  entry('stone', 'stone.salt', 'mirrorcove', ['Islak Mürekkep', 'Wet Ink'], ['fenerin dibi', 'foot of the lighthouse'],
    ['"Deniz kenarında mühür çizme. Çizdiysen acele et."', '"Never draw a seal by the sea. If you must, draw fast."']),
  entry('stone', 'stone.price', 'mirrorcove', ['Hesap', 'The Bill'], ['şelalenin ardı', 'behind the waterfall'],
    ['"Koydan alınan tebeşirin yarısı kireçtir. Say da al."', '"Half the chalk sold in this cove is lime. Check your change."']),
  entry('stone', 'stone.gust', 'windteeth', ['Yan Rüzgâr', 'Crosswind'], ['en yüksek kemer', 'the highest arch'],
    ['"Rüzgârla inatlaşma. Çizgini ona göre eğ."', '"Do not argue with the wind. Bend your line with it."']),
  entry('stone', 'stone.echo', 'windteeth', ['Yankı', 'Echo'], ['eski çan kulesi', 'the old bell tower'],
    ['"Çan sustuysa bekle. Dağ cevabını geç verir." S.', '"If the bell goes quiet, wait. Mountains answer late." S.'],
    ['Altında, daha yeni: "Bekliyorum." O.', 'Below, more recent: "I am waiting." O.']),
  entry('stone', 'stone.patience', 'rootlibrary', ['Sabır', 'Patience'], ['kök merdiveni', 'the root stair'],
    ['"Bu çizgiyi kırk yılda çektim. Arada çay içtim."', '"This line took me forty years. There were tea breaks."']),
  entry('stone', 'stone.margin', 'rootlibrary', ['Kenar Notu', 'Margin Note'], ['okuma kuyusu', 'the reading well'],
    ['"Yanlışını silme, yanına doğrusunu çiz. Sonraki de öğrensin."', '"Do not erase a mistake. Draw the fix beside it for the next one."']),
  entry('stone', 'stone.cold', 'froststrait', ['Donuk Parmak', 'Cold Fingers'], ['boğazın ağzı', 'mouth of the strait'],
    ['"Eldiven giy. Kahramanlık parmakla yapılmaz sanma."', '"Wear gloves. Heroics need all ten fingers."']),
  entry('stone', 'stone.light', 'froststrait', ['Kuzey Işığı', 'Northern Light'], ['buzdaki direk', 'a mast in the ice'],
    ['"Işıklar dans ediyorsa mühür iyidir. Duruyorsa koş."', '"If the lights dance, the seal is well. If they stop, run."']),
  entry('stone', 'stone.together', 'ashcrown', ['Son Not', 'Last Note'], ['krater dudağı', 'the crater rim'],
    ['"Göğü tek başına tutma. Biri tutar, biri çizer." S.', '"Do not hold the sky alone. One holds, one draws." S.'],
    ['Altındaki yazı kazınıp silinmiş. Yalnız O harfi kalmış.', 'The line below was scraped away. Only the letter O is left.']),

  entry('tale', 'tale.scarecrow', 'goldenfield', ['Terfi Eden Korkuluk', 'The Promoted Scarecrow'], ['kuzey tarlası', 'the north field'],
    ['Korkulukta üç kuş yuvası, bir de tabela var:', 'Three birds nest in the scarecrow. It wears a sign:'],
    ['"Korkutamadı. Ev sahipliğine geçti."', '"Failed at scaring. Now works as a landlord."']),
  entry('tale', 'tale.bottle', 'mirrorcove', ['Şişedeki Mektup', 'Letter in a Bottle'], ['gizli kumsal', 'a hidden beach'],
    ['"Seni çok özledim. Ayrıca tencerem sende kalmış."', '"I miss you terribly. Also, you still have my pot."'],
    ['Altında başka bir el yazısı: "Gel al."', 'Below, in another hand: "Come and get it."']),
  entry('tale', 'tale.boots', 'windteeth', ['İki Çift Ayak İzi', 'Two Sets of Prints'], ['yalnız kamp', 'a lonely camp'],
    ['Sönmüş ateşin başında iki kütük, iki tas.', 'Two logs and two bowls beside a cold fire.'],
    ['Taşa kazınmış: "Yine konuşmadık. Çok güzeldi."', 'Scratched in stone: "Said nothing again. It was lovely."']),
  entry('tale', 'tale.overdue', 'rootlibrary', ['Geciken Kitap', 'Overdue'], ['dev iskeletin dibi', 'under the giant bones'],
    ['Yosunlu bir kitap: "Devlerle İyi Geçinmek."', 'A mossy book: "Getting Along With Giants."'],
    ['Ayraç ikinci sayfada kalmış.', 'The bookmark never made it past page two.']),
  entry('tale', 'tale.mittens', 'froststrait', ['Tek Eldiven', 'One Mitten'], ['buz kemeri', 'the ice arch'],
    ['Direğe bağlı küçük bir eldiven ve not:', 'A small mitten tied to a post, with a note:'],
    ['"Eşi bende. Bulan gemiye gelsin, çorba var."', '"I have the other one. Come to the ship. There is soup."']),
  entry('tale', 'tale.kettle', 'ashcrown', ['Sıcak Taş', 'The Warm Stone'], ['yol üstü sunağı', 'a roadside shrine'],
    ['Sunakta bir demlik, altında hâlâ ılık bir taş.', 'A kettle on a shrine, over a stone that is still warm.'],
    ['"Geçen yolcu içsin, doldurup gitsin."', '"Drink, traveller, and fill it for the next."']),
];
