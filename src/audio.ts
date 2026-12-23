/* Emberfall audio: Toneweft's game mixer with this game's songs (music/) and sounds
   (sfx/emberfall.sfx). */
import { GameAudio } from 'toneweft';
import { THEMES } from './music';
import sfxText from '../sfx/emberfall.sfx?raw';

export type ThemeId = keyof typeof THEMES;

export const audio = new GameAudio<ThemeId>({ themes: THEMES, sfx: sfxText });

if (new URLSearchParams(location.search).has('audiodebug')) {
  (window as any).__emberfallAudio = audio;
}
