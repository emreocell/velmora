import { say, type Dialogue } from '../types';

const dialogue: Record<string, Dialogue> = {
  'enter.windteeth': [say('hero', 'Rüzgâr Dişleri. Şapkan varsa tut.', 'The Windteeth. Hold on to your hat.')],
  'windteeth.guide': [
    say('kurra', 'Turna delirdi. Çanlar sustu.', 'Crane is wild. Bells are silent.'),
    say('kurra', 'On iki yıldır birini arıyor. Artık herkesi o sanıyor.', 'Twelve years it has looked for someone. Now it sees them in everyone.'),
    say('kurra', 'Üç dil düştü, üç tepeye. Akımlar çıkarır. Aşağı bakma.', 'Three clappers fell on three peaks. Currents lift you. Do not look down.'),
  ],
  'windteeth.clappers': [say('hero', 'Üç çan dili. Birine küçük bir S kazınmış. Bunlar Bodo\'nun.', 'Three clappers. One has a small S scratched into it. These go to Bodo.')],
  'windteeth.bells': [
    say('bodo', 'Bu harfi ben kazıdım. Bir yolcu istedi.', 'I scratched that letter. A traveller asked me to.'),
    say('bodo', '"Çan çalarsa dönüyorum demektir" dedi. Hiç çalmadı.', 'She said, "If it rings, I am coming back." It never rang.'),
    say('bodo', 'Çanı çal, turna yavaşlar. O zaman vur. Yumuşak vur.', 'Ring a bell and the crane slows. Strike then. Gently.'),
  ],
  'windteeth.crane': [
    say('crane', 'İki kişi götürdüm. Bir kişi getirdim.', 'I carried two. I brought back one.'),
    say('crane', 'Çan çaldı. O geldi sandım.', 'The bell rang. I thought it was her.'),
    say('crane', 'Pelerinini sakladım. Kokusu gitti. Sende dursun.', 'I kept her cloak. Her scent is gone. You should have it.'),
  ],
};
export default dialogue;
