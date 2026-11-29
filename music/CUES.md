# Emberfall cue sheet

The plan for the Toneweft songs in this folder. One looping `.song` per theme; the game plays it
with `audio.playMusic(theme, intensity)`, and `intensity` (boss stages) fades the song's
`layer=boss` tracks in over 1.5 s. Keys, modes and tempos come from the old sequencer's themes in
`src/audio.ts`, so each realm stays recognisable.

| Cue | Plays on | Key / mode | BPM | Bars (loop) | Style | Mood and base layer | Boss layer adds |
|---|---|---|---|---|---|---|---|
| `menu` | title, class select, victory | D minor | 72 | 32 (5–32) | ambient | Embers of a dead kingdom: sparse piano-like lead, wide pad, no drums. A 4-bar intro, then the main motif. | — (no boss) |
| `map` | map between battles, rewards | E minor | 66 | 32 (1–32) | orchestral | A lonely road through ruins: low bowed-string ostinato, organ-like pad, a distant tolling bell lead (high, sparse), a muffled low tom on beat 1 every other bar. | — (no boss) |
| `ashen` — The Ashen Reach | realm 1 | D minor | 84 | 48 (1–48) | cinematic | Smouldering ruin: the falling ember motif on cello over organ and choir, a low-strings ostinato, a tolling bell, half-time toms and timpani | Driving low toms and crash accents on each beat, low brass stabs, the motif doubled an octave up — The Molten Warden |
| `whisper` — The Whisperwood | realm 2 | A minor | 72 | 48 (1–48) | ambient | The forest is listening: slow plucked arpeggio in the low-mid register, breathy choir-like pad, a hesitant lead with long rests, a faint rim/low-tom heartbeat. | The Pale Stag: a heavier low-tom/kick pulse, a low drone/organ pedal, a darting counter-line above the lead. |
| `frost` — The Frostveil Peaks | realm 3 | E minor | 76 | 48 (1–48) | cinematic | Silence carved in ice: bell-like arpeggio, glassy pad, a motif descending from high E, timpani-like low tom on bar downbeats only. | The Winter's Herald: driving 8th-note low strings, timpani/tom rolls, a choir-like pad an octave up. |
| `sanctum` — The Sunken Sanctum | realm 4 | C# harmonic minor | 60 | 48 (1–48) | orchestral | What the tide kept: a slow drowned hymn in organ-like four-part chords, a deep slow bass on a chromatic lament line, a solemn lead. | The Leviathan Eye: low brass stabs in harmonic minor, an insistent low hand drum, a high wailing line. |
| `throne` — The Ember Throne | realm 5, final boss | C Phrygian | 96 | 64 (1–64) | cinematic | The last light before the dark: a gothic organ ostinato, a tolling bell on each bar, a choir pad, a heavy half-time kick/tom pattern, a stern lead with the ♭2 (Db) everywhere. | The Ashen King: crash/timpani accents, a brass octave line, a double-time low-tom drive, the lead doubled an octave up. |

## Rules for every song

- The loop wraps cleanly to its first loop bar (listen with the audition page's **Seam** button).
- A boss layer must change the energy, not add one quiet voice: extra drums, low brass or stabs, a
  louder line above the lead. The demo's single quiet boss line was too subtle.
- Leave headroom for SFX; the music bus trim (`TONEWEFT_TRIM` in `src/audio.ts`) is set to the old
  sequencer's loudness.
- Each song passes `npx toneweft check music` and `npx toneweft balance music/<file>` with the boss
  layer on (the balance render plays every layer).

## Order

1. `menu` and `ashen` first (first thing a player hears; first boss layer). Listen in game, write notes, revise.
2. Then `map`, `whisper`, `frost`, `sanctum`, `throne` in a darker, gothic version of the approved voice.
3. Wire each into `THEME_SONGS` in `src/music.ts` as it lands.
4. Later: victory/defeat stingers.

## Tools

```bash
npx toneweft check music
npx toneweft report music/<file>.song
npx toneweft balance music/<file>.song
npx toneweft audition music --host
npm run check:music
```

Song format: `node_modules/toneweft/docs/song-format.md`. Workflow:
`node_modules/toneweft/docs/workflow.md`.
