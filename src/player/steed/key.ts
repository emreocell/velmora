import { onCall } from '../../core/bindings';

/** Atı çağıran tuş. */
export const listenForCall = (press: () => void): (() => void) => onCall('steed', press);
