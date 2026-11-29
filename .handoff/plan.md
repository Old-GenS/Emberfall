## Goal

Fix battle animation lag. Profiling shows the cost is in `src/sprites/finish.ts`:
`drawFinishedUnit` re-runs the full `paintFinish` pass (≈8 full-canvas composite passes on a
360k×380k offscreen) for every unit on **every** frame, because its cache key contains `time`, and
then draws the result with `shadowBlur = 5*k`, which blurs the whole sprite image every frame.
Boss fights (bigger units, more units) drop to ~13 fps in headless Chromium.

Make three changes, keeping the units' look the same:
1. Repaint each unit's finished sprite at most 30 times per second instead of every frame.
2. Replace the per-frame `shadowBlur` with a cheap soft shadow built once per repaint.
3. Cap the offscreen resolution factor `k` at 2 (was 2.5).

Add a repeatable battle performance tool and prove the gain with before/after numbers.

## Files to touch

- `tools/battle-perf.mjs` — new
- `package.json` — one script, `check:perf`
- `src/sprites/finish.ts`

## Steps

1. Run `npm ci`.
2. Write `tools/battle-perf.mjs` (ES module, no new dependencies). Reuse the static server,
   `findChromium` and `CHROMIUM_CANDIDATES` approach from `tools/music-check.mjs` (copy the
   helpers; serve `dist/`). Use `playwright-core`'s `chromium.launch({ executablePath })`. For each
   scenario below, in a fresh browser context with the given viewport/`deviceScaleFactor`:
   - `page.goto(base + '?debug=1')`, click `[data-nav="classes"]`, click `[data-choose="warden"]`, wait 1000 ms.
   - Edit the save in `localStorage['emberfall-save-v1']`: set `stage` to the scenario's stage,
     `path` to `Array.from({length: stage}, (_, i) => i % 5 === 4 ? 'boss' : 'fight')`,
     `node` to `'boss'` if `stage % 5 === 4` else `'fight'`, `hpPct` to 1. Reload, click `body`,
     click `[data-nav="map"]` (ignore failure), wait 500 ms, click `.btn[data-battle]` (first), wait 1500 ms.
   - Keep the battle running for the whole window: through `window.__emberfall.battle`, set `hp`
     and `stats.maxHp` to `1e9` on the hero and on every ally and enemy (read `src/combat.ts` /
     `src/main.ts` for the exact unit list field names).
   - Measure 10 s of `requestAnimationFrame` intervals in the page and report
     `{ scenario, fps, p50, p95, max, over50ms }` (ms, one decimal) as one JSON line.
   - At 3 s into the window, save a PNG of `#battle-canvas` to
     `.handoff/shots/<prefix>-<scenario>.png`, where `<prefix>` is the first CLI argument (default `run`).
   Scenarios: `fight0` (stage 0, 1280×800, dsf 1), `boss4` (stage 4, 1280×800, dsf 1),
   `boss24` (stage 24, 1280×800, dsf 1), `boss4-dsf2` (stage 4, 1280×800, `deviceScaleFactor: 2`).
   End with `{"ok":true}` (it is a measuring tool; it fails only on a setup error).
3. Add `"check:perf": "npm run build && node tools/battle-perf.mjs"` to `package.json` scripts.
4. **Before any change to `src/`**, run `npm run check:perf -- before` and keep its output.
5. `src/sprites/finish.ts`, `drawFinishedUnit`:
   - `k`: `Math.min(2, Math.hypot(m.a, m.b)) || 1`.
   - Repaint gate: compute `const frame = Math.floor(time * 30);` and build the cache key from
     `u.uid`, `frame`, `u.alive ? 1 : 0`, `painted ? 1 : 0` (drop `time` and the `a.*` anim values
     from the key). Call `paintFinish(..., time, ...)` with the real `time` when the key or `k`
     changed, exactly as now. (Anim values are sampled at each repaint; staleness is ≤ 1/30 s.)
   - Shadow: add a `shadow: HTMLCanvasElement` to `UidCache`, sized
     `Math.max(1, Math.ceil(w / 4))` × `Math.max(1, Math.ceil(h / 4))`, recreated with the others.
     After each `paintFinish`, rebuild it: clear it, `drawImage(entry.mask, 0, 0, sw, sh)` (the
     sprite's alpha, downscaled — the bilinear downscale/upscale gives the soft edge), then
     `globalCompositeOperation = 'source-in'`, `fillStyle = 'rgba(4,2,8,0.6)'`, fill, reset to
     `source-over`.
   - Drawing: remove `shadowColor`/`shadowBlur`/`shadowOffset*`. Inside the existing
     `ctx.save()`/`ctx.restore()`, draw `entry.shadow` at `(-183, -343, 366, 386)` first, then
     `entry.canvas` at `(-180, -340, 360, 380)` as now. Keep the caller's `filter` and
     `globalAlpha` intact (do not set them).
   - Change nothing in `paintFinish`, `paintRaw`, `renderRaw`, the grain, or any other file under `src/`.
6. Run `npm run check:perf -- after` and keep its output.
7. Run every Acceptance command.

## Acceptance

- `npm run build` exits 0.
- `npm run check:perf -- after` exits 0 and prints four scenario lines and `{"ok":true}`; files `.handoff/shots/before-*.png` and `.handoff/shots/after-*.png` exist for all four scenarios (8 files).
- Performance, comparing the `before` and `after` runs in the report: for `boss4` and `boss4-dsf2`, `fps_after ≥ 1.5 × fps_before` **or** `p95_after ≤ 20` ms; and no scenario's `after` fps is lower than its `before` fps by more than 10%.
- `grep -c "shadowBlur" src/sprites/finish.ts` prints `0`; `grep -c "Math.min(2," src/sprites/finish.ts` prints `1`; `grep -c "time \* 30" src/sprites/finish.ts` prints `1`.
- `npm run check:fx` exits 0.
- `npm run check:music` exits 0 and ends with `{"ok":true}`.
- `npm test 2>&1 | grep -c "FAIL$"` prints `4` (four gameplay-balance targets that already fail on main; unchanged by this task).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to — the clone is in a throwaway VM — but list every such file in the report under "outside the plan", one line each saying why. The `.handoff/shots/` PNGs are expected and need no listing.
- The only checks to run are the Acceptance commands and the two `check:perf` runs. Don't write or run extra end-to-end tests. If something outside Acceptance fails, note it in the report and finish.
- Do not change gameplay code, balance numbers, `src/art.ts`, `src/sprites/painted.ts`, the hero/creature drawing code, audio, music or sfx files.
- In the report, give a before/after table per scenario (fps, p50, p95, max, over50ms).

## Out of scope

- Other render optimisations (realm-event `shadowBlur`, background drawing, caching idle poses).
- The four failing balance targets.

## If blocked

If the acceptance speed-up is not reached, keep the changes, report both runs verbatim, and add (as a report note, not code) which other `drawImage`/composite calls dominate the `after` frame time if you can tell.
