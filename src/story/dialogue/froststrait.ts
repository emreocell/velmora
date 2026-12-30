import { say, type Dialogue } from '../types';

const dialogue: Record<string, Dialogue> = {
  'enter.froststrait': [say('hero', 'Ayaz Boğazı. Nefesim bile donup yere düşecek.', 'The Frost Strait. Even my breath might freeze and drop.')],
  'froststrait.captain': [
    say('sanna', 'Kırk üç gündür buzdayız. Gökte ilk çatlağı gördüğümüz gün saplandık.', 'Forty-three days in the ice. We stuck the day we saw the first crack in the sky.'),
    say('sanna', 'On iki yıl önce babamı da bu buz tuttu. Batmaktan o kurtardı.', 'Twelve years ago this ice held my father too. It kept him from sinking.'),
    say('sanna', 'Önce şu Buz Balıklarını kov. Halatlarımı kemiriyorlar.', 'First get rid of those Ice Fish. They are chewing my ropes.'),
  ],
  'froststrait.fish': [
    say('sanna', 'Eline sağlık. Buzun altını da üstünü de Lirre bilir.', 'Nicely done. Lirre knows the ice from above and below.'),
    say('sanna', 'Geyiği ona sor. Ya buz deliğindedir ya kamarada.', 'Ask there about the stag. Try the ice hole, or the cabin.'),
  ],
  'froststrait.diver': [
    say('lirre', 'Geyik kötü değil, başı ağrıyor. Boynuzunda on iki yıllık ışık var.', 'The stag is not mean, just hurting. Twelve years of light in its antlers.'),
    say('lirre', 'Suyun altından dinledim. Işığın içinde biri hep aynı şeyi söylüyor.', 'I listened from underwater. Someone in the light keeps saying the same thing.'),
    say('lirre', 'Işıkları tek tek sök. Buzu kırınca geri çekil.', 'Knock the lights loose, one by one. When the ice breaks, back off.'),
  ],
  'froststrait.stag': [
    say('stag', 'Gök kırılınca bir ses düştü. Yere değmesin istedim.', 'When the sky broke, a voice fell. I did not want it to touch the ground.'),
    say('voice', 'Ona söyle: gitmedim. Tutuyorum.', 'Tell him: I did not leave. I am holding on.'),
    say('stag', 'On iki yıldır taşıyorum. Sanırım senin.', 'I have carried it twelve years. I think it is yours.'),
  ],
};
export default dialogue;
