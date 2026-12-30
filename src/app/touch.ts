/** Dokunmatik ekranın oyuna verdiği: çubuk, bakış ve düğmeler. */
import type { Action } from '../core/actions';
import { TOUCH_RADIANS } from '../core/devices';
import type { Game } from '../core/game';
import type { TouchButton, UiActions } from '../ui';

const BUTTON: Record<Exclude<TouchButton, 'ride'>, Action> = {
  spell0: 'fire', spell1: 'frost', spell2: 'wind', spell3: 'storm', grand: 'seal', attack: 'attack', jump: 'jump', dash: 'dash', swap: 'swap', interact: 'interact', descend: 'descend',
};
export const touchActs = (input: () => Game['input'], ride: () => void = () => {}): Pick<UiActions, 'move' | 'look' | 'press'> => ({
  move: (x, y) => input().stick('touch', x, -y),
  look: (dx, dy) => input().turn(dx * TOUCH_RADIANS, dy * TOUCH_RADIANS),
  press: (b, down) => { if (b !== 'ride') input().set('touch', BUTTON[b], down); else if (down) ride(); },
});
