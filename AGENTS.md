# Emberfall: notes for coding agents

## Music and sound effects (Toneweft)

Music comes from `music/*.song` via the Toneweft engine; there is no other music path. Check new songs with
`npx toneweft check music` and `npx toneweft balance music/<file>`, and run
`npm run check:music` after audio changes. Do not edit `node_modules/toneweft`; it comes from npm at an exact
version in `package.json`; upgrade with `npm install --save-exact toneweft@<version>`.

The mixer (buses, themes, boss layer, reverb, volumes) is Toneweft's `GameAudio`, shared with EmberSwarm;
this repo only holds its songs, sounds and levels. Never copy audio code between the games or from
Toneweft: if the mixer lacks something, add it there. `npm test` runs `toneweft copies`, which fails
on pasted code.

Sound effects are the named sounds in `sfx/emberfall.sfx`, played by Toneweft's `Sfx` on
`sfxBus` with a send to the game reverb; `audio.sfx(name)` ignores unknown names, so add a sound
there before calling it. Check with `npx toneweft check sfx` and
`npx toneweft sfx sfx/emberfall.sfx` (no `clip`/`spam-clip` flags).

The `toneweft` skill in `.claude/skills/toneweft/` is copied from `node_modules/toneweft/skills/`;
re-copy it after moving to a new version. Composing plan: `music/CUES.md`; sound-effect guide: `.claude/skills/toneweft/references/sfx.md`.

## Balance tuning handoffs (dsh)

Automated tuning passes on this repo have repeatedly met the balance targets by bending the game:
- normal waves out-hit their bosses;
- a 60× ATK guard burn;
- elite heavies at 11× ATK;
- elites offered 4% of the time, so the elite target passed on "too few" fights.

Any spec that asks dsh (or any agent) to tune numbers here must:

- list the exact knobs it may change, **each with an allowed range** inside `tools/balance/rails.ts`, and freeze every other number;
- pin the designed values of the feature being tuned (how often it appears, how strong it is) as non-tunable;
- put `npm test` in Acceptance. It includes the **design-rails** and **features-present** targets, so a bent game fails by name;
- say in Constraints: "Never meet a target by removing, hiding, shrinking or making rare the feature it measures. If a target can't be met inside the allowed ranges, stop tuning and report the closest result; a failing target is an acceptable outcome, a bent game is not."

When reviewing the result, diff every tuned number against the spec before trusting the report. Widening a rail is the owner's decision; record it in `docs/balance.md` under *Design rails*.
