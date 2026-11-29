## Goal

Make battles smooth by baking each painted unit's lighting **once per pose** instead of once per
frame. Measured with `npm run check:perf` on the current code, units are the whole remaining
cost: the realm-1 boss runs at ~17 fps with units and ~55 fps with units hidden. Today
`drawFinishedUnit` (`src/sprites/finish.ts`) repaints the raw sprite plus the full `paintFinish`
lighting pass whenever its 30 Hz key changes — every frame once the game is below 30 fps.

All 25 battle unit types have painted art (`public/assets/units/manifest.json`). For painted art,
`drawPainted` (`src/sprites/painted.ts`) animates only by transform (float, attack/cast
translate, sway/attack rotation, breathing/attack/cast scale), an idle↔attack frame crossfade,
and a cast glow. So: bake the finished (lit) idle frame and attack frame once per unit, then at
draw time apply the same motion transform to the baked canvases. Non-painted units keep today's
path unchanged.

Also make `npm run check:fx` deterministic (it is flaky on `main`: the stage-0 battle can be won
during the speed checks, which advances the save so the "Speed persists" reload opens the path
screen instead of a battle).

## Files to touch

- `src/sprites/painted.ts`
- `src/sprites/finish.ts`
- `tools/battle-fx-check.mjs` — only the minimal change to keep the test battle from ending early

## Steps

1. Run `npm ci`, then `npm run check:perf -- before` and keep its output.
2. `src/sprites/painted.ts`:
   - Add and export `paintedMotion(u: Unit, time: number): PaintedMotion | null` returning, with
     exactly the math `drawPainted` uses today: `tx`, `ty` (float offset + `12*attack`,
     `-8*cast`), `rot`, `sx`, `sy`, `mix` (the attack crossfade weight `f` from `drawFrame`, `0`
     when there is no attack art), `cast`, `height`, and `glow` (`u.colors.glow`). Return `null`
     when `drawPainted` would return `false`.
   - Add and export `drawPaintedPose(ctx, u, pose: 'idle' | 'attack'): boolean` that draws one
     frame (`drawOne`) at alpha 1 with no motion transform; `'attack'` falls back to idle when there
     is no attack art. Also export `hasAttackArt(u): boolean`.
   - Refactor `drawPainted` to use `paintedMotion` so its output is unchanged.
3. `src/sprites/finish.ts`:
   - Give `paintRaw`/`paintFinish` an optional `pose?: 'idle' | 'attack'`. When set, `paintRaw`
     calls `drawPaintedPose(off, u, pose)` instead of `renderRaw`, and `paintFinish` skips step
     (e) (the hit flash). Without `pose` both behave exactly as now.
   - Add a pose cache per `u.uid`: for `idle` and (when `hasAttackArt(u)`) `attack`, a finished
     canvas, a quarter-size shadow canvas (built as the current shadow is), and a flash silhouette
     canvas (the pose's mask filled `source-in` with `#fff6ec`). Key:
     `uid | k | alive | light.accent | light.ground | u.colors.glow`. Rebuild only when the key
     changes. Keep `k = Math.min(2, Math.hypot(m.a, m.b)) || 1`.
   - In `drawFinishedUnit`, when `hasPaintedArt(u)` and `paintedMotion(u, time)` is not null, use
     the pose path and return; otherwise run today's code unchanged. Pose path, inside one
     `ctx.save()`/`ctx.restore()`, never setting `ctx.filter` and multiplying (not replacing) the
     caller's `globalAlpha` (read it once as `base`):
     1. `ctx.translate(tx, ty); ctx.rotate(rot); ctx.scale(sx, sy);`
     2. draw the idle shadow at `(-183, -343, 366, 386)` with alpha `base`;
     3. draw idle at `(-180, -340, 360, 380)` with alpha `base * (1 - mix)` when `mix < 1`, and
        attack the same way with `base * mix` when `mix > 0`;
     4. hit flash `flash = u.alive ? max(0, (u.anim.hit - 0.55) / 0.45) : 0`: when `> 0`, draw the
        matching flash silhouettes with alpha `base * 0.75 * flash` times the same idle/attack weights;
     5. when `cast > 0`: with `globalCompositeOperation = 'lighter'`, draw the cast glow exactly as
        `drawPainted` does (radial gradient at `0.15*height, -0.62*height`, radius `0.45*height`,
        `0.55*cast` → 0 alpha of `glow`, alpha `base`), then the finished pose canvases again with
        alpha `base * 0.22 * cast` times their weights; restore `source-over`.
4. `tools/battle-fx-check.mjs`: right after the first battle starts, keep it alive (e.g. set `hp`
   and `stats.maxHp` to `1e9` on the hero, allies and enemies through `window.__emberfall.battle`)
   so the stage cannot be won before the "Speed persists" reload, and do the same after that
   reload. Change nothing else; do not weaken any assertion. If a later check needs a unit to die,
   restore only what that check needs and say so in the report.
5. Run `npm run check:perf -- after` and keep its output.
6. Run every Acceptance command.

## Acceptance

- `npm run build` exits 0.
- `npm run check:perf -- after` exits 0, prints four scenario lines and `{"ok":true}`, and `.handoff/shots/before-*.png` and `.handoff/shots/after-*.png` exist for all four scenarios.
- Performance (from the two `check:perf` runs, given in the report): `boss4` and `boss24` `fps_after ≥ 1.8 × fps_before` **or** `p95_after ≤ 25` ms; no scenario slower after than before.
- `npm run check:fx` exits 0 three times in a row (`for i in 1 2 3; do npm run check:fx >/dev/null 2>&1 && echo pass || echo FAIL; done` prints three `pass`).
- `npm run check:music` exits 0 and ends with `{"ok":true}`.
- `npm test 2>&1 | grep -c "FAIL$"` prints `4` (four gameplay-balance targets that already fail on main; unchanged by this task).
- `git diff --stat -- src | grep -vE "src/sprites/(painted|finish)\.ts|files? changed"` prints nothing.

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to — the clone is in a throwaway VM — but list every such file in the report under "outside the plan", one line each saying why. The `.handoff/shots/` PNGs are expected.
- The only checks to run are the Acceptance commands and the two `check:perf` runs. Don't write or run extra end-to-end tests. If something outside Acceptance fails, note it in the report and finish.
- Do not change the lighting look: `paintFinish` steps (a)–(d), their colours and alphas stay as they are. Do not change gameplay code, balance numbers, `src/art.ts`, hero/creature vector drawing, audio, music, sfx, or `tools/battle-perf.mjs`.
- In the report, give a before/after table per scenario (fps, p50, p95, max, over50ms).

## Out of scope

- Non-painted (vector) unit rendering, backdrop, lighting/vignette gradients, realm events.
- The four failing balance targets.

## If blocked

If the speed target is not reached, keep the changes, report both runs verbatim and which part of the frame still dominates if you can tell from the code. If the pose path visibly breaks a unit (missing, mispositioned), fall back to today's path for that case and report it.
