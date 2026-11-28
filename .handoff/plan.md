## Goal

Make Toneweft Emberfall's only music engine. Remove the `USE_TONEWEFT` flag (`?toneweft` /
`VITE_TONEWEFT`) and delete the old built-in music sequencer from `src/audio.ts`. Sound effects,
buses, reverb, volume/mute and the public `audio` API (`init`, `ready`, `setMusicLevel`,
`setSfxLevel`, `playMusic`, `stopMusic`, `sfx`, `ctx`) stay exactly as they are. Themes without a
written song keep playing `music/placeholder.song`. Rewrite `tools/music-check.mjs` for the
flag-free game and add a `menu` check.

## Files to touch

- `src/audio.ts`
- `src/music.ts`
- `tools/music-check.mjs`
- `README.md` — the Toneweft paragraph (line 24)
- `AGENTS.md` — the first paragraph under `## Music (Toneweft)`
- `music/CUES.md` — the `## Order` section only

## Steps

1. Run `npm ci`.
2. `src/music.ts`: delete `USE_TONEWEFT` and its doc comment. Keep `THEME_SONGS` and `THEME_LOOPS` unchanged.
3. `src/audio.ts`:
   - Import only `THEME_SONGS, THEME_LOOPS` from `./music`.
   - Delete the old sequencer: `interface Theme`, `const THEMES`, `midiToFreq`, the fields `step`,
     `nextTime`, `timer`, `musicVerb`, and the methods `startScheduler`, `schedule`, `playStep`,
     `env`, `pad`, `bass`, `pluck`, `lead`, `kick`, `noiseHit`, `snare`, `hat`, plus the
     `/* --- instruments --- */` comment if it no longer heads anything. Remove every line that
     uses a deleted name (including `musicVerb` in `init` and `setMusicLevel`, and
     `this.step = 0` in `playMusic`).
   - Keep everything the SFX use: `master`, compressor, `musicBus`, `sfxBus`, `reverb`,
     `reverbGain`, `sfxVerb`, `noiseBuf`, `makeImpulse`, `makeNoise`, `sfxTone`, `sfxNoise`, `sfx`.
   - `init`: always create `twTrim` and the Toneweft `Engine` (the code now inside
     `if (USE_TONEWEFT)`, unconditionally). After `this.started = true`, if `this.playing`, call
     `this.startToneweft(this.currentTheme, this.intensity)`.
   - `playMusic`: after the early-return and state assignments, `if (!this.ctx) return;` then
     `this.startToneweft(theme, intensity);`.
   - `stopMusic`: set `this.playing = false`, `this.tw?.pause()`, `this.twTheme = null`.
   - `startToneweft`: on a parse failure keep the `console.error(...)` and `return` (no fallback).
   - Keep `TONEWEFT_TRIM = 0.92` and its value; change its comment to
     `// Music bus trim, set to the old sequencer's loudness.`
   - Replace the file's header comment with:
     `/* Emberfall audio engine. Music is Toneweft songs from music/ (see src/music.ts); sound effects are synthesized live with Web Audio. */`
   - Keep `type ThemeId`, its export, the `audio` export and the `audiodebug` hook unchanged.
4. `tools/music-check.mjs`: open the page at `${base}?audiodebug` (no `toneweft` parameter) and
   keep the checks in this order: `engine` (assert `a.tw !== null`), `plays` (unchanged: ashen,
   loop present, RMS > 0.001; additionally assert `loop.fromBar === 1 && loop.toBar === 48`), a new
   `menu` check (`playMusic('menu')`, wait 1500 ms, assert `a.twTheme === 'menu'`,
   `a.tw.playing === true`, `a.tw.loop.fromBar === 5`, `a.tw.loop.toBar === 32`,
   `measureRms(1) > 0.001`), `boss`, `switch`, `mute`, `stop` (all unchanged), then a new
   `no-sequencer` check asserting `a.timer === undefined && a.step === undefined`. Delete the
   `level` and `flag-off` checks and the `oldPage` variable. Remove any assertion on `state.timer`
   in `plays`. Change nothing else.
5. `README.md` line 24: rewrite the paragraph so it says music comes from the
   [Toneweft](https://github.com/Old-GenS/toneweft) engine, songs live in `music/` as one looping
   `.song` per theme with boss parts on the `boss` layer, themes without a song yet play
   `music/placeholder.song`; keep the existing sentences about the check/balance/audition commands,
   `npm run check:music`, the pinned commit, the skill and `music/CUES.md`. No mention of a flag.
6. `AGENTS.md`: replace the first two sentences of the Music paragraph with
   "Music comes from `music/*.song` via the Toneweft engine; there is no other music path." Keep
   the rest of the section as is.
7. `music/CUES.md` `## Order`: item 1 becomes "`menu` and `ashen` first (first thing a player
   hears; first boss layer). Listen in game, write notes, revise." Item 4 becomes
   "Later: victory/defeat stingers." Nothing else in the file changes.
8. Run every Acceptance command.

## Acceptance

- `grep -rnE "USE_TONEWEFT|VITE_TONEWEFT|[?&]toneweft" src tools README.md AGENTS.md music` prints nothing (exit 1).
- `grep -nE "THEMES|interface Theme|playStep|startScheduler|midiToFreq|musicVerb|nextTime|private (pad|bass|pluck|lead|kick|snare|hat|noiseHit|env)\(" src/audio.ts` prints nothing (exit 1).
- `grep -c "TONEWEFT_TRIM = 0.92" src/audio.ts` prints `1`.
- `npx toneweft check music` exits 0 and prints `0 parse errors`.
- `npm run build` exits 0.
- `npm run check:music` exits 0; its output contains lines with `"check":"menu","ok":true` and `"check":"no-sequencer","ok":true`, ends with `{"ok":true}`, and contains no `"check":"level"` or `"check":"flag-off"` line.
- `npm test 2>&1 | grep -c "FAIL$"` prints `4` (the four gameplay-balance targets that already fail on main — boss-retry, attrition, pacing-normal, parity; this task must not change that).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to — the clone is in a throwaway VM — but list every such file in the report under "outside the plan", one line each saying why.
- The only checks to run are the Acceptance commands. Don't write or run extra end-to-end tests. If something outside Acceptance fails, note it in the report and finish.
- Do not change any SFX code, bus gain, reverb setting, `TONEWEFT_TRIM`, or the `sfx()` sound definitions.
- Do not edit `music/*.song`, `node_modules/toneweft`, `.claude/skills/`, `package.json`, `package-lock.json`, or anything under `tools/balance/` or `src/` other than `src/audio.ts` and `src/music.ts`.
- Do not tune or touch gameplay numbers to change the `npm test` result.

## Out of scope

- Writing the `map`, `whisper`, `frost`, `sanctum`, `throne` songs.
- Moving SFX to Toneweft.
- Fixing the four failing balance targets.

## If blocked

If removing the sequencer breaks a non-music feature (TypeScript error outside the deleted code, an SFX that used a deleted helper), stop, keep the helper that SFX needs, and report which one and why. If `npm run check:music` fails, report its full JSON output.
