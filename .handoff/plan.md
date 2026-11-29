## Goal

Every music theme plays at the same base loudness in game. Today the songs range from −51 dB
(`map`) to −37 dB (`ashen`) on the music bus because each song's level is whatever its tracks
add up to. Add a per-theme gain in dB, applied on the Toneweft trim node when a theme starts, and
set the gains so every theme's base layer measures **−41.0 dB ± 1** with the measurement below.
Add a `levels` check to `tools/music-check.mjs` that fails if any theme is more than 2 dB from
−41. Song files are not edited; boss layers keep their current lift relative to their own song.

**Measurement (use exactly this everywhere):** call `audio.stopMusic()` then
`audio.playMusic(theme, false)` with the music level at 1, wait 2500 ms, then for 20 s read the
music bus (`a.musicBus`) through an `AnalyserNode` (`fftSize` 2048) every 40 ms, accumulate the
mean of squared samples of each read, and report `10 * log10(mean of those means)` in dB.

## Files to touch

- `src/music.ts` — add `THEME_GAIN_DB`
- `src/audio.ts` — apply the gain in `startToneweft`
- `tools/music-check.mjs` — add the `measureAvgDb` helper and the `levels` check

## Steps

1. Run `npm ci`.
2. `src/music.ts`: add, after `THEME_LOOPS`,
   `/** Gain in dB per theme so every song's base layer sits at the same loudness (target −41 dB, see tools/music-check.mjs). */`
   `export const THEME_GAIN_DB: Record<ThemeId, number> = { menu: 0, map: 0, ashen: 0, whisper: 0, frost: 0, sanctum: 0, throne: 0 };`
   (one key per line, in that order).
3. `src/audio.ts`: import `THEME_GAIN_DB` with the other `./music` imports. In `startToneweft`,
   in the branch that loads a new theme, just before `tw.play()`, set
   `this.twTrim.gain.setValueAtTime(TONEWEFT_TRIM * Math.pow(10, THEME_GAIN_DB[theme] / 20), this.ctx!.currentTime);`
   Leave `TONEWEFT_TRIM = 0.92`, the bus gains, SFX and everything else unchanged.
4. `tools/music-check.mjs`:
   - Add a page-side helper `measureAvgDb(seconds)` next to `measureRms` that implements the
     Measurement in the Goal (analyser on `a.musicBus`, read every 40 ms, mean-of-means, dB).
   - Add a `levels` check immediately before the `no-sequencer` check. For each theme in
     `['menu', 'map', 'ashen', 'whisper', 'frost', 'sanctum', 'throne']`: ensure
     `setMusicLevel(1)`, `stopMusic()`, `playMusic(theme, false)`, wait 2500 ms, `measureAvgDb(20)`.
     Assert every value is within 2 dB of −41 (message names the theme and value). Return
     `{ target: -41, levels: { <theme>: <dB rounded to 0.1>, ... } }` so the values are printed.
   - Change nothing else in the file.
5. Run `npm run check:music` once with all gains at 0. Read the measured `levels` from the
   `levels` line (it will fail; that is expected). For each theme set
   `THEME_GAIN_DB[theme] = Math.round((-41 - measured) * 2) / 2` (nearest 0.5 dB).
6. Run `npm run check:music` again. If any theme is outside −41 ± 1, adjust only that theme's gain
   by `(-41 - measured)` rounded to 0.5 and rerun, at most 3 more times.
7. Run every Acceptance command.

## Acceptance

- `npm run build` exits 0.
- `npm run check:music` exits 0, ends with `{"ok":true}`, and has a line containing `"check":"levels","ok":true` whose `levels` object has all seven themes, each between −42.0 and −40.0.
- `grep -cE "^\s+(menu|map|ashen|whisper|frost|sanctum|throne): -?[0-9]+(\.5)?,?$" src/music.ts` prints `7` (the gain entries; the `THEME_LOOPS` lines are objects and do not match).
- `grep -c "THEME_GAIN_DB" src/audio.ts` prints `2` (import and use).
- `grep -c "TONEWEFT_TRIM = 0.92" src/audio.ts` prints `1`.
- `git diff --stat -- music sfx` prints nothing (no song or sfx file changed).
- `npm test 2>&1 | grep -c "FAIL$"` prints `4` (four gameplay-balance targets that already fail on main; unchanged by this task).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to — the clone is in a throwaway VM — but list every such file in the report under "outside the plan", one line each saying why.
- The only checks to run are the Acceptance commands and the `check:music` runs in steps 5–6. Don't write or run extra end-to-end tests. If something outside Acceptance fails, note it in the report and finish.
- Do not edit any `music/*.song` or `sfx/*` file, `TONEWEFT_TRIM`, bus gains, SFX code, `node_modules/toneweft`, `package.json`, `package-lock.json`, or gameplay code.
- Do not loosen the `levels` tolerance (2 dB) or change the −41 target or the Measurement to make the check pass.
- In the report, give a table of each theme's measured level with gains at 0 (step 5), its final gain, and its final measured level.

## Out of scope

- Changing the songs' mixes or boss layers.
- SFX loudness.
- The four failing balance targets.

## If blocked

If a theme cannot be brought within −41 ± 2 after the step 6 retries (e.g. the measurement swings by more than 2 dB between identical runs), keep the best gains, report every run's `levels` output verbatim, and finish.
