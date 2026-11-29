## Goal

Level the music themes by **perceived** loudness instead of plain RMS. Replace the `levels`
check's measurement in `tools/music-check.mjs` with BS.1770-style **K-weighted, gated** loudness
(LUFS-style), the same method drumline-radio uses, then re-derive `THEME_GAIN_DB` in
`src/music.ts` so every theme's base layer sits at one LUFS target. Plain RMS counted the silence
between notes, so sparse songs (`map`, `menu`, the quiet realms) were over-boosted and bass-heavy
busy songs (`ashen`) were over-cut. Song files are not edited.

**Measurement (use exactly this everywhere):**
1. `audio.setMusicLevel(1)`, `audio.stopMusic()`, `audio.playMusic(theme, false)`, wait 2500 ms.
2. In the page, tap `a.musicBus` through two `BiquadFilterNode`s in series (K-weighting):
   `highshelf` with `frequency 1681.97`, `gain 4.0`; then `highpass` with `frequency 38.13`, `Q 0.5`.
3. Feed the highpass into a `ScriptProcessorNode` (buffer 4096, 2 input channels, 1 output
   channel) whose output goes to a `GainNode` with gain 0 connected to `ctx.destination` (so it
   runs silently). For 20 s, for every sample `i` store `Math.sqrt(L[i]*L[i] + R[i]*R[i])`
   (L/R = input channels 0/1; if the input has one channel, store `Math.abs(L[i])`) into one
   growing `Float32Array` (or an array of chunk copies concatenated at the end).
4. Disconnect every node added in 2–3, then return
   `gatedLoudness(data, 0, data.length, ctx.sampleRate)` — the function below, injected into the
   page by passing `gatedLoudness.toString()` as an argument and rebuilding it with
   `new Function('return ' + src)()`.

`gatedLoudness`, copied verbatim from drumline-radio `tools/browser/gated-loudness.mjs`; put it in
a new file `tools/gated-loudness.mjs` exactly as below (keep the header comment):

```js
// BS.1770-4 gated loudness (LUFS-style) over a K-weighted signal, copied from drumline-radio
// (tools/browser/gated-loudness.mjs). 400 ms blocks every 100 ms, a -70 LUFS absolute gate and a
// 10 LU relative gate, so the silence between notes cannot pull a sparse song down. It is injected
// into page code with its own toString(), so it must use only its arguments, Math and locals.
//   gatedLoudness(data, from, to, rate) -> LUFS over data[from..to) (`to` exclusive)
export function gatedLoudness(data, from, to, rate) {
  const block = Math.round(0.4 * rate); // 400 ms
  const step = Math.round(0.1 * rate); // 100 ms
  const n = Math.max(0, to - from);
  const zs = [];
  if (n < block) {
    // A range shorter than one block is measured as it is, as a single block.
    let sq = 0;
    for (let i = from; i < to; i += 1) sq += data[i] * data[i];
    zs.push(sq / Math.max(1, n));
  } else {
    for (let s = from; s + block <= to; s += step) {
      let sq = 0;
      for (let i = s; i < s + block; i += 1) sq += data[i] * data[i];
      zs.push(sq / block);
    }
  }
  const loud = (z) => (z > 0 ? -0.691 + 10 * Math.log10(z) : -Infinity);
  // Absolute gate: drop the blocks too quiet to hear at all (BS.1770's -70 LUFS gate).
  const abs = zs.filter((z) => loud(z) > -70);
  if (abs.length === 0) return -120;
  // Relative gate: drop the blocks more than 10 dB under the absolute-gated mean, so silence
  // between notes cannot pull the result down.
  const meanAbs = abs.reduce((a, b) => a + b, 0) / abs.length;
  const rel = -0.691 + 10 * Math.log10(meanAbs) - 10;
  const kept = abs.filter((z) => loud(z) > rel);
  if (kept.length === 0) return -120;
  const mean = kept.reduce((a, b) => a + b, 0) / kept.length;
  return -0.691 + 10 * Math.log10(mean);
}
```

## Files to touch

- `tools/gated-loudness.mjs` — new, content above
- `tools/music-check.mjs` — new measurement in the `levels` check; target constant
- `src/music.ts` — new `THEME_GAIN_DB` values and its doc comment

## Steps

1. Run `npm ci`.
2. Create `tools/gated-loudness.mjs` with exactly the content above.
3. `tools/music-check.mjs`:
   - `import { gatedLoudness } from './gated-loudness.mjs';`
   - Replace `measureAvgDb` with a page-side `measureLufs(seconds, src)` implementing steps 2–4 of
     the Measurement. Delete `measureAvgDb` (nothing else may use it).
   - Add `const LEVEL_TARGET_LUFS = <T>;` near the top (T from step 5; use `0` as a placeholder until then).
   - In the `levels` check, measure each theme with
     `toneweftPage.evaluate(measureLufs, ...)` passing `20` and `gatedLoudness.toString()` (one
     argument object is fine, e.g. `{ seconds: 20, src }`), keep collecting every theme before
     failing, fail any theme more than 2 LU from `LEVEL_TARGET_LUFS`, and return
     `{ target: LEVEL_TARGET_LUFS, unit: 'LUFS', levels: { <theme>: <value rounded to 0.1> } }`.
   - Change nothing else in the file.
4. Set every `THEME_GAIN_DB` value in `src/music.ts` to `0` and run `npm run check:music` once
   (the `levels` check fails; that is expected). Record each theme's LUFS from the error/levels output.
5. Set `T = Math.round(median of the seven values * 2) / 2` (median of the seven, nearest 0.5) and
   write it into `LEVEL_TARGET_LUFS`. For each theme set
   `THEME_GAIN_DB[theme] = Math.round((T - measured) * 2) / 2`.
6. Update the `THEME_GAIN_DB` doc comment to:
   `/** Gain in dB per theme so every song's base layer has the same perceived loudness (K-weighted, gated; target LEVEL_TARGET_LUFS in tools/music-check.mjs). */`
7. Run `npm run check:music`. If any theme is outside T ± 1, adjust only that theme's gain by
   `(T - measured)` rounded to 0.5 and rerun, at most 3 more times.
8. Run every Acceptance command.

## Acceptance

- `npm run build` exits 0.
- `npm run check:music` exits 0, ends with `{"ok":true}`, and has a line containing `"check":"levels","ok":true` and `"unit":"LUFS"` whose `levels` object has all seven themes, each within ±1.0 of its `target`.
- `grep -c "measureAvgDb" tools/music-check.mjs` prints `0`; `grep -c "gatedLoudness" tools/music-check.mjs` prints 2 or more; `grep -c "highshelf" tools/music-check.mjs` prints `1`.
- `grep -cE "^\s+(menu|map|ashen|whisper|frost|sanctum|throne): -?[0-9]+(\.5)?,?$" src/music.ts` prints `7`.
- `git diff --stat -- music sfx src/audio.ts` prints nothing.
- `npm test 2>&1 | grep -c "FAIL$"` prints `4` (four gameplay-balance targets that already fail on main; unchanged by this task).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to — the clone is in a throwaway VM — but list every such file in the report under "outside the plan", one line each saying why.
- The only checks to run are the Acceptance commands and the `check:music` runs in steps 4–7. Don't write or run extra end-to-end tests. If something outside Acceptance fails, note it in the report and finish.
- Do not edit `music/*.song`, `sfx/*`, `src/audio.ts`, `TONEWEFT_TRIM`, bus gains, SFX code, `node_modules/toneweft`, `package.json`, `package-lock.json`, or gameplay code.
- Do not change the Measurement, the 2 LU tolerance, or the way T is chosen to make the check pass.
- In the report, give a table per theme: previous gain (current `THEME_GAIN_DB` before step 4), LUFS at gain 0, new gain, final LUFS; and state T.

## Out of scope

- Song mixes, boss layers, SFX loudness, a runtime compressor/limiter.
- The four failing balance targets.

## If blocked

If `ScriptProcessorNode` is unavailable or produces no samples in headless Chromium, stop and report the exact error (do not switch to another capture method). If a theme cannot be brought within T ± 2 after the step 7 retries, keep the best gains, report every run's `levels` output verbatim, and finish.
