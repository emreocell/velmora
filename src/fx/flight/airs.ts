/** Uçuşun o anki hâli. Hareket her sabit adımda yazar; iz, fırça ve kamera okur. Oyunda tek kahraman uçar. */
export const airs = {
  flying: false,
  /** Hız patlamasının kalan payı 0..1. */ burst: 0,
  /** Fıçı dönüşünün ilerlemesi 0..1 ve yönü. */ spin: 0, spinSide: 1,
  /** Sola yatış, radyan. */ roll: 0,
  /** Altındaki yüzeye uzaklık ve o yüzeyin yüksekliği, m. */ clearance: Infinity, level: 0,
  /** Alttaki yüzey bulut denizi. */ cloud: false,
  /** Dalış saldırısı: gerilme ya da düşüş. */ plunge: null as 'rise' | 'fall' | null,
};

export const groundAirs = (): void => { airs.flying = false; airs.burst = airs.spin = airs.roll = 0; airs.clearance = Infinity; airs.cloud = false; };
