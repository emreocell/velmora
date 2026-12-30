import { Vector3 } from 'three';

/** Gökteki mührün yeri: gök, hikâye akışı ve son çizgi aynı sabitleri okur. */
export const SEAL_DIRECTION = new Vector3(0.12, 0.31, -1).normalize();
/** Yarıçap, yön birimken merkezdeki düzlemde (tanjant). */
export const SEAL_RADIUS = 0.2;
/** Çemberde başlangıç noktasının tepeye göre kayması, tur. */
export const SEAL_TURN_SHIFT = 0.07;
