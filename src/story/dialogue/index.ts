import type { Dialogue } from '../types';
import ashcrown from './ashcrown';
import froststrait from './froststrait';
import goldenfield from './goldenfield';
import mirrorcove from './mirrorcove';
import observatory from './observatory';
import rootlibrary from './rootlibrary';
import windteeth from './windteeth';

export const DIALOGUE: Record<string, Dialogue> = {
  ...observatory, ...goldenfield, ...mirrorcove, ...windteeth, ...rootlibrary, ...froststrait, ...ashcrown,
};
