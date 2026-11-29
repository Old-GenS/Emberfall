## Goal

Redesign Emberfall's sound effects in `sfx/emberfall.sfx` so they fit the game's dark gothic music
(D minor, organ, choir, tolling bells, low strings). Bright major-key arpeggios and chirpy rising
sweeps become solemn, low, minor-key or bell-like sounds. Every sound keeps its name, its job and
roughly its loudness, so the game's mix and code stay unchanged.

Gothic SFX palette: tolling bells (a sine at the note plus quieter inharmonic sine partials at
×2.76 and ×5.4 with long `dur` and short attack), D-minor pitches (D, F, A, Bb, C, E; no F# except
the final Picardy-third chord of `victory`), low registers, breathy/whispered noise (highpass noise
with a slow `attack`), stone/metal impacts (bandpass noise with high `q`), more cathedral reverb on
magic and stingers (`verb` 0.4–0.6), combat hits mostly dry (`verb` ≤ 0.25).

## Files to touch

- `sfx/emberfall.sfx`

## Steps

1. Run `npm ci`.
2. Read in full: `node_modules/toneweft/docs/sfx-format.md`,
   `.claude/skills/toneweft/references/sfx.md`, and the current `sfx/emberfall.sfx`. Run
   `npx toneweft sfx sfx/emberfall.sfx` once and save its table (the "before" loudness).
3. Keep these sounds byte-for-byte unchanged: `hit`, `crit`, `slash`, `dodge`, `death`, `boss`,
   `fire`, `ice`.
4. Rewrite these sounds as specified (exact layer values are yours; the description, pitches and
   length limits are not):
   - `victory` — solemn triumph: a low bell toll on D3 (sine + ×2.76, ×5.4 partials), then
     `notes triangle D4 F4 A4` rising (step about 0.14), resolving to a sustained D major chord
     (D4 F#4 A4 D5) from about 0.5 s, `verb` ≈ 0.5. Length ≤ 1.6 s. `limit voices=1`.
   - `defeat` — a falling minor line A3 F3 D3 (sine or triangle, slight downward `glide` ≈ 0.97),
     under it a low D2 toll and a lowpass noise rumble, `verb` ≈ 0.5. Length ≤ 1.6 s. `limit voices=1`.
   - `levelup` — a rising D-minor arpeggio D4 F4 A4 D5 (triangle, step about 0.08) with a bell
     partial on the top note, top pitch ≤ 1200 Hz (except bell partials), `verb` ≈ 0.4.
     Length ≤ 1.0 s. `limit voices=1`.
   - `heal` — a soft choir-like open fifth D4 + A4 (sines, `attack` ≈ 0.08, slight upward glide
     ≤ ×1.03) with a faint breathy highpass noise, `verb` ≈ 0.5. Length ≤ 0.6 s.
   - `shield` — a low metallic ward: triangle around 180→220 Hz plus a short bandpass noise ring
     (≈ 1800 Hz, `q` ≥ 6), `verb` ≈ 0.3. Length ≤ 0.4 s.
   - `cast` — a dark whoosh: bandpass noise sweeping up (≈ 400→1200 Hz) plus a low triangle
     A3→D4. Length ≤ 0.3 s.
   - `summon` — a low rising drone (sawtooth D2→A2, ≈ 73→110 Hz) with a whispered highpass noise
     (≈ 3000 Hz, slow `attack`), `verb` ≈ 0.5. Length ≤ 0.6 s.
   - `ult` — keep the existing three layers and add a low bell toll on D2 at `at=0` (sine + ×2.76
     partial). Length ≤ 1.0 s. `limit voices=1`.
   - `select` — a low rising fourth D4→A4 (`notes triangle D4 A4`, short step). Length ≤ 0.25 s.
   - `click` — a lower, woodier tick (triangle around 420→380 Hz). Length ≤ 0.06 s.
   - `back` — a lower falling tick (triangle around 300→210 Hz). Length ≤ 0.08 s.
   Keep each rewritten sound's `vary` and `limit` lines unless the spec above says otherwise.
5. Update the file's header comment: replace "Ported one-for-one from the old sfxTone/sfxNoise
   code: tones send 0.25 to the game reverb, noise stays dry." with a line saying the sounds are
   voiced for the dark gothic score (D minor, bells, low registers, cathedral reverb on magic and
   stingers). Keep the `# Combat`, `# Stingers`, `# Interface` section comments.
6. Run `npx toneweft check sfx` and `npx toneweft sfx sfx/emberfall.sfx`. Adjust `vol` values
   until every rewritten sound's `loudness` is within ±3 dB of its "before" value, `click`,
   `back` and `select` are still the three quietest sounds, and no sound has a flag.
7. Run every Acceptance command.

## Acceptance

- `npx toneweft check sfx` exits 0 and prints `1 sfx files, 0 parse errors`.
- `npx toneweft sfx sfx/emberfall.sfx | awk 'NF>6 && $1!="name" && $1!="loudest:" && $1!="quietest:" && $1!="spread:"' | wc -l` prints `0` (no flags).
- `grep -oE "^sfx [a-z]+" sfx/emberfall.sfx | cut -d' ' -f2 | sort | tr '\n' ' '` prints exactly `back boss cast click crit death defeat dodge fire heal hit ice levelup select shield slash summon ult victory ` (same 19 names).
- `git diff -U0 sfx/emberfall.sfx | grep -E "^@@" ` shows no hunk inside the `hit`, `crit`, `slash`, `dodge`, `death`, `boss`, `fire` or `ice` blocks (check by reading the diff; those blocks must be unchanged).
- `npm run check:music` exits 0, ends with `{"ok":true}`, and its `"check":"sfx"` line reports `"sounds":19`.
- `npm run build` exits 0.
- `git diff --stat -- src music tools` prints nothing.
- `npm test 2>&1 | grep -c "FAIL$"` prints `4` (four gameplay-balance targets that already fail on main; unchanged by this task).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to — the clone is in a throwaway VM — but list every such file in the report under "outside the plan", one line each saying why.
- The only checks to run are the Acceptance commands and the `toneweft check`/`toneweft sfx` runs in step 6. Don't write or run extra end-to-end tests; don't start `npx toneweft audition`. If something outside Acceptance fails, note it in the report and finish.
- Do not edit `src/`, `music/`, `tools/`, `node_modules/toneweft`, `package.json`, `package-lock.json`, or gameplay code. Do not rename, add or remove sounds.
- In the report, give a table for all 19 sounds: changed or unchanged, before loudness, after loudness, after length.

## Out of scope

- New sounds, music changes, SFX bus level, code changes.
- The four failing balance targets.

## If blocked

If a rewritten sound cannot get within ±3 dB of its before loudness or clear a flag while keeping its spec, keep the closest version and report its `toneweft sfx` line verbatim.
