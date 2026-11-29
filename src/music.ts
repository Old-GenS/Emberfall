import type { ThemeId } from './audio';
import menu from '../music/menu.song?raw';
import map from '../music/map.song?raw';
import ashen from '../music/ashen.song?raw';
import whisper from '../music/whisper.song?raw';
import frost from '../music/frost.song?raw';
import sanctum from '../music/sanctum.song?raw';
import throne from '../music/throne.song?raw';

/** Song text for each theme. Replace a theme's entry when its real song lands. */
export const THEME_SONGS: Record<ThemeId, string> = {
  menu: menu,
  map: map,
  ashen: ashen,
  whisper: whisper,
  frost: frost,
  sanctum: sanctum,
  throne: throne,
};

/** Loop range per theme; themes not listed loop all numbered bars. */
export const THEME_LOOPS: Partial<Record<ThemeId, { fromBar: number; toBar: number }>> = {
  menu: { fromBar: 5, toBar: 32 },
  ashen: { fromBar: 1, toBar: 48 },
};

/** Gain in dB per theme so every song's base layer sits at the same loudness (target −41 dB, see tools/music-check.mjs). */
export const THEME_GAIN_DB: Record<ThemeId, number> = {
  menu: 3,
  map: 10,
  ashen: -4,
  whisper: 6,
  frost: 7.5,
  sanctum: 6,
  throne: -0.5,
};
