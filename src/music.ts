import type { GameTheme } from 'toneweft';
import menu from '../music/menu.song?raw';
import map from '../music/map.song?raw';
import ashen from '../music/ashen.song?raw';
import whisper from '../music/whisper.song?raw';
import frost from '../music/frost.song?raw';
import sanctum from '../music/sanctum.song?raw';
import throne from '../music/throne.song?raw';

type ThemeName = 'menu' | 'map' | 'ashen' | 'whisper' | 'frost' | 'sanctum' | 'throne';

/**
 * Each theme's song and the gain that makes all their base layers equally loud (LEVEL_TARGET_LUFS in
 * tools/music-check.mjs). A theme without `loop` loops all its numbered bars.
 */
export const THEMES: Record<ThemeName, GameTheme> = {
  menu: { song: menu, loop: { fromBar: 5, toBar: 32 }, gainDb: -2.5 },
  map: { song: map, gainDb: 4 },
  ashen: { song: ashen, loop: { fromBar: 1, toBar: 48 }, gainDb: -5 },
  whisper: { song: whisper, gainDb: 1.5 },
  frost: { song: frost, gainDb: 1 },
  sanctum: { song: sanctum, gainDb: 0.5 },
  throne: { song: throne, gainDb: -6 },
};
