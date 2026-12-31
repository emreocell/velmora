import type { Device } from '../core/actions';

/** Yapay girdiyi ve kolun durağan örneklerini sayma. */
const listeners = new WeakMap<object,(device: Device) => void>();
export function listen(input: object, action: (device: Device) => void): void { listeners.set(input,action); }
export function acted(input: object, device: Device): void { if (device !== 'script') listeners.get(input)?.(device); }
