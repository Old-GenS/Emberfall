## Goal

Compose Emberfall's remaining five Toneweft songs — `map`, `whisper`, `frost`, `sanctum`,
`throne` — as **dark gothic** music: brooding, slow-to-moderate, minor/modal, never upbeat or
hopeful. Wire each into `THEME_SONGS` in `src/music.ts` and update `music/CUES.md` so its rows
match the gothic briefs below. The approved voice is `music/menu.song` (sparse, mournful, room to
breathe) and `music/ashen.song` (boss layer that clearly lifts the energy); match that voice, only
darker.

Gothic palette, for every song: organ-like sustained chords, choir-like pads, tolling bell tones,
low bowed-string ostinatos, descending lines, the ♭6 and ♭2 as colour, chromatic lament basses
(e.g. a falling bass from the tonic by semitones), sparse percussion (low toms, timpani-like hits,
a single kick on beat 1 rather than a running beat). No bright major-key resolutions, no bouncy
dotted rhythms, no busy hi-hats in the base layer.

## Files to touch

- `music/map.song` — new
- `music/whisper.song` — new
- `music/frost.song` — new
- `music/sanctum.song` — new
- `music/throne.song` — new
- `src/music.ts` — import the five songs, use them in `THEME_SONGS`; drop the `placeholder` import
- `music/CUES.md` — the five rows for these cues, and the opening of `## Order` item 2
- `music/README.md` — the sentence about which themes are written

## Steps

1. Run `npm ci`.
2. Read, in full, before writing notes: `.claude/skills/toneweft/SKILL.md`,
   `.claude/skills/toneweft/references/composing.md`, `node_modules/toneweft/docs/song-format.md`,
   `node_modules/toneweft/docs/workflow.md`, `music/CUES.md`, `music/menu.song`, `music/ashen.song`.
3. Write the five songs. Every song: header fields `composer: Emberfall`, `year: 2026`,
   `source: original`, `category: originals`, `time: 4/4`, the `title`/`style`/`key`/`tempo` given
   here, a `# chords:` line, and a 2–4 line `#` comment describing the mood and sections (as in
   `menu.song`). Every track in a song has the same bar count. No intro: the loop is all bars, so the
   last bar must lead back into bar 1. Every lead varies velocity and rests in places. Songs with a
   boss layer have at least three `layer=boss` tracks that together clearly raise the energy (extra
   low drums/timpani hits, low brass or organ stabs, a louder line above the lead); in `balance` the
   boss tracks must be within 6 dB of the lead in every section.

   | File | title | style | key | tempo | bars | Base layer | Boss layer (`layer=boss`) |
   |---|---|---|---|---|---|---|---|
   | `map.song` | `Emberfall — The Road` | orchestral | `E minor` | 66 | 32 | A lonely road through ruins: low bowed-string ostinato, organ-like pad, a distant tolling bell lead (high, sparse), a muffled low tom on beat 1 every other bar. | none |
   | `whisper.song` | `The Whisperwood` | ambient | `A minor` | 72 | 48 | The forest is listening: slow plucked arpeggio in the low-mid register, breathy choir-like pad, a hesitant lead with long rests, a faint rim/low-tom heartbeat. | The Pale Stag: a heavier low-tom/kick pulse, a low drone/organ pedal, a darting counter-line above the lead. |
   | `frost.song` | `The Frostveil Peaks` | cinematic | `E minor` | 76 | 48 | Silence carved in ice: bell-like arpeggio, glassy pad, a motif descending from high E, timpani-like low tom on bar downbeats only. | The Winter's Herald: driving 8th-note low strings, timpani/tom rolls, a choir-like pad an octave up. |
   | `sanctum.song` | `The Sunken Sanctum` | orchestral | `C# harmonic minor` | 60 | 48 | What the tide kept: a slow drowned hymn in organ-like four-part chords, a deep slow bass on a chromatic lament line, a solemn lead. | The Leviathan Eye: low brass stabs in harmonic minor, an insistent low hand drum, a high wailing line. |
   | `throne.song` | `The Ember Throne` | cinematic | `C Phrygian` | 96 | 64 | The last light before the dark: a gothic organ ostinato, a tolling bell on each bar, a choir pad, a heavy half-time kick/tom pattern, a stern lead with the ♭2 (Db) everywhere. | The Ashen King: crash/timpani accents, a brass octave line, a double-time low-tom drive, the lead doubled an octave up. |

4. For each song run `npx toneweft check music/<file>.song`, `npx toneweft report music/<file>.song`,
   `npx toneweft balance music/<file>.song`, and revise until check shows 0 parse errors and
   0 clashes and balance prints `No flags.`. Fix `report` flags that contradict the brief (flat
   velocity, a lead that never rests, busy drums in a base layer); `pad: never rests` and
   boss drums that never rest are fine.
5. `src/music.ts`: add `import <name> from '../music/<name>.song?raw';` for the five songs, set each
   `THEME_SONGS` entry to its own song (`map: map,` … `throne: throne,`), and remove the now-unused
   `placeholder` import. Leave `THEME_LOOPS` unchanged. Do not delete `music/placeholder.song`.
6. `music/CUES.md`: replace the `map`, `whisper`, `frost`, `sanctum`, `throne` table rows with the
   key, BPM, bars, style, mood and boss text from step 3 (keep the table's column layout). Under
   `## Order`, item 2 becomes: "Then `map`, `whisper`, `frost`, `sanctum`, `throne` in a darker,
   gothic version of the approved voice." Leave the `menu` and `ashen` rows and everything else
   unchanged.
7. `music/README.md`: change the sentence about written songs to say all seven themes have songs and
   `placeholder.song` is kept as a fallback example.
8. Run every Acceptance command.

## Acceptance

- `npx toneweft check music` exits 0, prints `0 parse errors`, and each of the seven song lines shows `0 clashes`.
- For each of `map whisper frost sanctum throne`: `npx toneweft balance music/<name>.song` exits 0 and prints `No flags.` — e.g. `for s in map whisper frost sanctum throne; do npx toneweft balance music/$s.song | grep -q "No flags." && echo "$s ok" || echo "$s FLAGS"; done` prints five `ok` lines.
- `grep -H -E "^(key|tempo):" music/map.song music/whisper.song music/frost.song music/sanctum.song music/throne.song` prints exactly: map `E minor`/`66`, whisper `A minor`/`72`, frost `E minor`/`76`, sanctum `C# harmonic minor`/`60`, throne `C Phrygian`/`96`.
- `grep -c 'layer=boss' music/map.song` prints `0`; for `whisper frost sanctum throne`, `grep -c 'layer=boss' music/<name>.song` prints 3 or more.
- `grep -c placeholder src/music.ts` prints `0`; `grep -cE "^\s+(menu|map|ashen|whisper|frost|sanctum|throne): (menu|map|ashen|whisper|frost|sanctum|throne),$" src/music.ts` prints `7`.
- `npm run build` exits 0.
- `npm run check:music` exits 0 and ends with `{"ok":true}`.
- `npm test 2>&1 | grep -c "FAIL$"` prints `4` (four gameplay-balance targets that already fail on main; unchanged by this task).

## Parallel work

Five independent workstreams, one per song. Each owns only its own file and must not edit any other file:

- **map** — owns `music/map.song`; step 3 row `map.song`, then step 4. Acceptance: `npx toneweft check music/map.song` (0 parse errors, 0 clashes) and `npx toneweft balance music/map.song` prints `No flags.`
- **whisper** — owns `music/whisper.song`; same pattern.
- **frost** — owns `music/frost.song`; same pattern.
- **sanctum** — owns `music/sanctum.song`; same pattern.
- **throne** — owns `music/throne.song`; same pattern.

Give each workstream the Goal section (including the gothic palette), step 2's reading list, step 3's shared rules and its own table row, and step 4. The lead does steps 1, 5, 6, 7 and then the integration step: run the full **Acceptance** after all five finish.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to — the clone is in a throwaway VM — but list every such file in the report under "outside the plan", one line each saying why.
- The only checks to run are the Acceptance commands plus the per-song `check`/`report`/`balance` commands. Don't write or run extra end-to-end tests; don't start `npx toneweft audition`. If something outside Acceptance fails, note it in the report and finish.
- Never silence a check to pass it. `# ok ...: <reason>` and `# balance-ok ...: <reason>` annotations only for a deliberate musical choice; at most 3 per song; list each one in the report with its reason.
- Keys, tempos, styles and bar counts are exactly those in step 3; do not change them to pass a check.
- Do not edit `music/menu.song`, `music/ashen.song`, `music/placeholder.song`, `sfx/`, `src/audio.ts`, `tools/`, `node_modules/toneweft`, `.claude/skills/`, `package.json`, `package-lock.json`, or any gameplay code or numbers.

## Out of scope

- Changes to `menu` or `ashen`.
- Victory/defeat stingers, SFX, intros or per-song loop ranges (`THEME_LOOPS`).
- Fixing the four failing balance targets.

## If blocked

If a song can't reach 0 clashes / `No flags.` without breaking its brief after a reasonable number of revisions, keep the closest version, wire it in anyway, and report the remaining check output verbatim for that song. If a workstream can't be delegated, do the songs sequentially yourself and say so in the report.
