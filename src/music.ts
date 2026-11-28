import type { ThemeId } from './audio';
import placeholder from '../music/placeholder.song?raw';
import menu from '../music/menu.song?raw';
import ashen from '../music/ashen.song?raw';

/** On with `?toneweft` in the URL or VITE_TONEWEFT=1 at build time. Off by default. */
export const USE_TONEWEFT: boolean =
  import.meta.env.VITE_TONEWEFT === '1' || new URLSearchParams(location.search).has('toneweft');

/** Song text for each theme. Replace a theme's entry when its real song lands. */
export const THEME_SONGS: Record<ThemeId, string> = {
  menu: menu,
  map: placeholder,
  ashen: ashen,
  whisper: placeholder,
  frost: placeholder,
  sanctum: placeholder,
  throne: placeholder,
};

/** Loop range per theme; themes not listed loop all numbered bars. */
export const THEME_LOOPS: Partial<Record<ThemeId, { fromBar: number; toBar: number }>> = {
  menu: { fromBar: 5, toBar: 32 },
  ashen: { fromBar: 1, toBar: 48 },
};
