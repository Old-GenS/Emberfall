## Goal

Compose the first two real Toneweft songs for Emberfall, `menu` and `ashen`, exactly as briefed in
`music/CUES.md`, and wire them into `THEME_SONGS` in `src/music.ts`. The other five themes stay on
`music/placeholder.song`. The game must honour the menu's 4-bar intro: the menu loop is bars 5–32,
the ashen loop is bars 1–48.

## Files to touch

- `music/menu.song` — new
- `music/ashen.song` — new
- `src/music.ts` — import the two songs, use them in `THEME_SONGS`, add `THEME_LOOPS`
- `src/audio.ts` — `startToneweft` uses `THEME_LOOPS[theme]` when set
- `music/README.md` — one line saying `menu` and `ashen` are written, the rest still use the placeholder

## Steps

1. Run `npm ci`.
2. Read, in full, before writing any notes: `.claude/skills/toneweft/SKILL.md`,
   `.claude/skills/toneweft/references/composing.md`, `node_modules/toneweft/docs/song-format.md`,
   `node_modules/toneweft/docs/workflow.md`, `music/CUES.md`, and `music/placeholder.song` (a
   working example of the header and track syntax).
3. Write `music/menu.song` from the `menu` row of `music/CUES.md`:
   - Header: `title: Emberfall — Title`, `composer: Emberfall`, `year: 2026`, `source: original`,
     `category: originals`, `style: ambient`, `key: D minor`, `tempo: 72`, `time: 4/4`, plus a
     `# chords:` line.
   - Exactly 32 bars on every track. Bars 1–4 are the intro (pad and a sparse lead fragment;
     the pad must sound from beat 1 of bar 1). Bars 5–32 state and develop the main motif.
   - Tracks: a sparse piano-like `lead` (it rests in places; varied velocity), a wide `pad`, a soft
     `bass`. No `drums` track. No `layer=boss` track.
   - Bar 32 must lead back into bar 5 (loop seam), e.g. ending on the dominant (A / A7) or a
     pickup figure into the motif.
4. Write `music/ashen.song` from the `ashen` row of `music/CUES.md`:
   - Header: `title: The Ashen Reach`, `composer: Emberfall`, `year: 2026`, `source: original`,
     `category: originals`, `style: cinematic`, `key: D minor`, `tempo: 96`, `time: 4/4`, plus a
     `# chords:` line.
   - Exactly 48 bars on every track, in at least three contrasting sections (e.g. A 1–16,
     B 17–32, A′ 33–48), so the loop does not feel like one 4-bar cell repeated.
   - Base layer (no `layer=` attribute): saw-like `pad`, pulsing 8th-note `bass`, steady-kick
     `drums`, and a `lead` carrying a falling ember motif (a descending figure, varied velocity,
     with rests).
   - Boss layer — at least three tracks with `layer=boss`: (a) a `drums` track with toms and hits
     on each beat (`tl`/`tm`/`cr`/`th`), (b) low brass stabs (role `counter` or `chords`, in the
     C2–C4 region, short/staccato hits), (c) the falling motif doubled an octave above the lead
     (role `lead2`). Together they must clearly raise the energy, not add one quiet voice: in the
     `balance` output the boss column must be within 6 dB of the lead in every section.
   - Bar 48 must lead back into bar 1 (loop seam).
5. Run `npx toneweft check music`, `npx toneweft report music/menu.song`,
   `npx toneweft report music/ashen.song`, `npx toneweft balance music/menu.song`,
   `npx toneweft balance music/ashen.song`. Revise the songs until check shows 0 parse errors and
   0 clashes for both songs and balance prints `No flags.` for both. Fix flags from `report` that
   apply to the brief (flat velocity, a lead that never rests); `drums: never rests` is fine.
6. In `src/music.ts`:
   - `import menu from '../music/menu.song?raw';` and `import ashen from '../music/ashen.song?raw';`
   - set `menu: menu` and `ashen: ashen` in `THEME_SONGS`; the other five stay `placeholder`.
   - add and export
     `export const THEME_LOOPS: Partial<Record<ThemeId, { fromBar: number; toBar: number }>> = { menu: { fromBar: 5, toBar: 32 }, ashen: { fromBar: 1, toBar: 48 } };`
     with a one-line doc comment ("Loop range per theme; themes not listed loop all numbered bars.").
7. In `src/audio.ts` `startToneweft`: import `THEME_LOOPS` alongside `THEME_SONGS`, and replace the
   `tw.setLoop(...)` argument so it uses `THEME_LOOPS[theme]` when present, else the existing
   first-to-last numbered bar range. Change nothing else in `src/audio.ts`.
8. Update `music/README.md` as described in Files to touch.
9. Run every Acceptance command.

## Acceptance

- `npx toneweft check music` exits 0 and prints `0 parse errors`; the `menu.song` and `ashen.song` lines each show `0 clashes`.
- `npx toneweft balance music/menu.song` exits 0 and prints `No flags.`
- `npx toneweft balance music/ashen.song` exits 0, prints `No flags.`, and its header row has a `boss` column.
- `grep -c 'layer=boss' music/ashen.song` prints 3 or more; `grep -c 'layer=boss' music/menu.song` prints 0; `grep -c 'role=drums' music/menu.song` prints 0.
- `grep -E "^(menu|ashen): " -n src/music.ts` finds nothing, and `grep -nE "^\s+(menu|ashen): (menu|ashen),?$" src/music.ts` prints 2 lines; `grep -c "placeholder,$" src/music.ts` prints 5.
- `grep -n THEME_LOOPS src/audio.ts` prints at least 2 lines (import and use).
- `npm run build` exits 0.
- `npm run check:music` exits 0 (it builds, then drives the game in headless Chromium at `/usr/lib64/chromium-browser/chromium-browser`).
- `npm test` exits 0.

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to — the clone is in a throwaway VM — but list every such file in the report under "outside the plan", one line each saying why.
- The only checks to run are the Acceptance commands (plus the toneweft `check`/`report`/`balance` commands in step 5). Don't write or run extra end-to-end tests. Don't start `npx toneweft audition`. If something outside Acceptance fails, note it in the report and finish.
- Never silence a check to pass it. `# ok @<bar> <track> <note>: <reason>` and `# balance-ok ...: <reason>` annotations are allowed only for a deliberate musical choice; list every one you add in the report with its reason. At most 3 per song.
- Do not edit `node_modules/toneweft`, `tools/music-check.mjs`, `music/CUES.md`, `music/placeholder.song`, `package.json`, or `package-lock.json`.
- Do not change `TONEWEFT_TRIM` or any other audio levels in `src/audio.ts`.
- Keys, tempos, styles and bar counts are exactly those in step 3/4; do not change them to make a check pass.

## Out of scope

- The `map`, `whisper`, `frost`, `sanctum`, `throne` songs.
- Stingers, turning `USE_TONEWEFT` on by default, removing the old sequencer.
- `music/notes.md`, the audition page, any change to the Toneweft engine.

## If blocked

If a song cannot reach 0 clashes / `No flags.` without breaking the brief after a reasonable number of revisions, stop revising, keep the closest version, and report the remaining check output verbatim. If `npm run check:music` fails for a reason unrelated to the songs (e.g. Chromium missing), report the exact error and finish the rest.

## Amendments

1. Overrides **Constraints** ("Do not edit ... `tools/music-check.mjs`") and **Files to touch**: you may edit `tools/music-check.mjs` to add one new check named `menu`, placed after the existing `plays` check and following its pattern: call `window.__emberfallAudio.playMusic('menu')`, wait 1500 ms, then assert `a.twTheme === 'menu'`, `a.tw.playing === true`, `a.tw.loop.fromBar === 5`, `a.tw.loop.toBar === 32`, and `measureRms(1) > 0.001`. If the engine exposes the loop under different property names, read them from `node_modules/toneweft` and use those. Change nothing else in that file. `npm run check:music` must still exit 0 and its output must now include the `menu` check.
