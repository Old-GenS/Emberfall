## Goal

Rewrite `music/ashen.song` (realm 1, The Ashen Reach) in the same **dark gothic** voice as the
other realm songs (`music/whisper.song`, `music/frost.song`, `music/sanctum.song`,
`music/throne.song`). Today ashen is the odd one out: default synth timbres (no `inst=`), a
running eighth-note bass, a kick on every beat, 96 BPM — action music. Keep its identity (D minor,
the falling ember motif, A/B/A′ form, the three-part Molten Warden boss layer), change its sound.
Then re-level it so it still matches the other themes' loudness.

## Files to touch

- `music/ashen.song` — rewritten
- `src/music.ts` — only the `ashen` value in `THEME_GAIN_DB`
- `music/CUES.md` — only the `ashen` table row

## Steps

1. Run `npm ci`.
2. Read in full: `.claude/skills/toneweft/SKILL.md`, `.claude/skills/toneweft/references/composing.md`,
   `node_modules/toneweft/docs/song-format.md`, the current `music/ashen.song` (keep its falling
   ember motif — the descending D5 C5 A4 F4 figure — and its A 1–16 / B 17–32 / A′ 33–48 form),
   and `music/throne.song` and `music/frost.song` as the reference for the gothic voice and the
   `inst=` instrument names to use.
3. Rewrite `music/ashen.song`. Header: `title: The Ashen Reach`, `composer: Emberfall`,
   `year: 2026`, `source: original`, `category: originals`, `style: cinematic`, `key: D minor`,
   `tempo: 84`, `time: 4/4`, a `# chords:` line, and a 2–4 line `#` mood/sections comment.
   Exactly 48 bars on every track; bar 48 leads back into bar 1.
   - Base layer (no `layer=`): the falling ember motif on a dark lead instrument (e.g.
     `inst=bank:cello` or a string section), varied velocity with rests; an organ-like sustained
     chord track (e.g. `inst=bank:dark-pad` or organ-like pad); a choir pad (`inst=bank:choir-ooh`);
     a low-strings bass (`inst=bank:low-strings`) on a slow ostinato or lament line — **no running
     eighth notes**; a tolling bell (`inst=bank:fm-bells`) sparse, at most one note per bar;
     drums with `inst=orchestra-kit` in **half time** — low tom / timpani-like hits on beat 1 and a
     softer hit on beat 3, no hi-hats, no kick on every beat.
   - Boss layer (`layer=boss`, at least three tracks) — The Molten Warden: (a) a drums track of
     driving low toms and crash/timpani accents on each beat; (b) low brass stabs
     (`inst=bank:fm-brass`, C2–C4 region, short hits); (c) the ember motif doubled an octave above
     the lead (role `lead2`). Together they must clearly lift the energy; in `balance` every boss
     track is within 6 dB of the lead in every section.
4. Run `npx toneweft check music/ashen.song`, `npx toneweft report music/ashen.song`,
   `npx toneweft balance music/ashen.song`; revise until 0 parse errors, 0 clashes and
   `No flags.`. Fix `report` flags that contradict the brief (flat velocity, a lead that never
   rests, busy base-layer drums or bass); sustained pad/organ and boss drums that never rest are fine.
5. Run `npm run check:music`. Read ashen's value from the `levels` line (it may fail on ashen;
   expected). Set `THEME_GAIN_DB.ashen` in `src/music.ts` to
   `current + Math.round((-38.5 - measured) * 2) / 2`, then rerun; repeat at most 3 times until
   ashen is within −38.5 ± 1. Do not change any other theme's gain.
6. `music/CUES.md`: replace the `ashen` row with: key `D minor`, BPM `84`, bars `48 (1–48)`, style
   `cinematic`, mood "Smouldering ruin: the falling ember motif on cello over organ and choir, a
   low-strings ostinato, a tolling bell, half-time toms and timpani", boss "Driving low toms and
   crash accents on each beat, low brass stabs, the motif doubled an octave up — The Molten Warden".
7. Run every Acceptance command.

## Acceptance

- `npx toneweft check music` exits 0, prints `0 parse errors`, and every song line shows `0 clashes`.
- `npx toneweft balance music/ashen.song` exits 0, prints `No flags.`, and has a `boss` column.
- `grep -E "^(tempo|key):" music/ashen.song` prints `key: D minor` and `tempo: 84`.
- `grep -c 'layer=boss' music/ashen.song` prints 3 or more; `grep -c 'inst=' music/ashen.song` prints 6 or more.
- `npm run check:music` exits 0, ends with `{"ok":true}`, and its `levels` line shows `ashen` between −39.5 and −37.5.
- `git diff --stat -- src | grep -vE "src/music\.ts|files? changed"` prints nothing, and `git diff src/music.ts | grep -E "^[+-] " ` shows only the `ashen:` gain line changed.
- `git diff --stat -- music | grep -vE "music/(ashen\.song|CUES\.md)|files? changed"` prints nothing.
- `npm run build` exits 0.
- `npm test 2>&1 | grep -c "FAIL$"` prints `4` (four gameplay-balance targets that already fail on main; unchanged by this task).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to — the clone is in a throwaway VM — but list every such file in the report under "outside the plan", one line each saying why.
- The only checks to run are the Acceptance commands and the `toneweft check`/`report`/`balance` and `check:music` runs in steps 4–5. Don't write or run extra end-to-end tests; don't start `npx toneweft audition`. If something outside Acceptance fails, note it in the report and finish.
- Never silence a check to pass it. `# ok`/`# balance-ok` annotations only for a deliberate musical choice, at most 3, each listed in the report with its reason.
- Key, tempo, style and bar count are exactly as in step 3. Do not edit other songs, `sfx/`, `src/audio.ts`, `tools/`, `TONEWEFT_TRIM`, `LEVEL_TARGET_LUFS`, `THEME_LOOPS`, `node_modules/toneweft`, `package.json`, or gameplay code.
- In the report, list the tracks (name, role, inst, layer) and the final `THEME_GAIN_DB.ashen` with ashen's measured level.

## Out of scope

- The other six songs, SFX, mix target.
- The four failing balance targets.

## If blocked

If the song can't reach 0 clashes / `No flags.` without breaking the brief after a reasonable number of revisions, keep the closest version, still re-level it, and report the remaining check output verbatim.
