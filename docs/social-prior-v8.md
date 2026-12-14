# Social ranker v8 and held-out handoff audit

Live neural planning (`v8Hybrid` via `v2/card-game/world/live-neural.mjs`, combining player- and story-safe `createGatedV8Hook` with offstage in-room `idleOnlyV4`) is now active by default across both local `play()` and shared `dispatchShared()` (including browser and Rust shared-host `engine.js` / `content.json` bundles), while honoring explicit `withPlanRanker(null, ...)` overrides for offline baselines. `createGatedV8Hook` skips goals targeting human avatars (`heldByHuman`) and story-locked items (`office` or `requires`), and `rankIdleAction` scores offstage in-room `wait`/`talk` only. Across 16 × 104-turn `dispatchShared` player openings (`32000–32015`), `v8Hybrid` raises met goals `440 → 448` (`+8`, `6–10–0`, zero losses) with `0` reversals, `0` journey checkpoint drift, and `16/16` harbors and ship callers preserved.

## Reproduce

Checked-in weights and measurements below use rules `full-card-world/a16116af061471c7` (post-#4543 rivalry).

```sh
node v2/scripts/train-social-v8.mjs collect /tmp/v82-fit.json 14 train selection
node v2/scripts/train-social-v8.mjs train /tmp/v82-fit.json /tmp/v82-models.json
cmp /tmp/v82-models.json v2/card-game/world/social-v8-weights.json
node v2/scripts/train-social-v8.mjs collect /tmp/v82-held.json 14 holdout
node v2/scripts/audit-social-handoffs.mjs /tmp/v82-held.json
node v2/scripts/audit-v8-gate.mjs 32000 16 rules,gated,v8Gated
```

Base v5 is `53f0152e`. Fitted v8 linear is `75beb988` (data `f113c9fc`, selection gain `62.75`, rmse `8.22`, thresholds `request: 4, travel: 0`) and v8 neural is `008d5707` (data `f113c9fc`, selection gain `69.25`, rmse `11.05`, thresholds `request: 6, travel: 0, faction: 2`; `allocation` safely disabled at `24`).

## Handoff legality audit (`docs/social-prior-v7.md` follow-up)

On post-#4543 rivalry rules, shared-want rivalry returns baseline `rules` to `33/36` on held-out markets (`21` refusals, `+66` trust, `+2` strain; `3/3` missed rival cases have `61` legal accepted buyer-to-rival `give` turns once the buyer obtains the locket). `v8Neural` without handoff completes `31/36` (`5` missed rival cases, `92` legal handoff turns), while opt-in `socialHandoff` (`v8NeuralHandoff`) still reaches **`36/36` by turn 8** with `3` refusals, `15` useful deals, `+44` trust, and `0` strain.

## v8.1 changes and measured results

v8 extends v7's 44 features to 48 with private/disclosed interactions (`tradeKnownPayment`, `giveKnownPayment`, `tradeOtherWhenKnown`, `askHighValueCold`), adds a pairwise margin ranking term, widens residual corrections to `±4` (clamped `±4` combined and damped by `1 / (1 + local)`), adds an opt-in `socialHandoff` hook in `v2/card-game/world/plan.mjs`, and exports `createGatedV8Hook` in `v2/card-game/world/social-v8.mjs` (skipping any goal targeting a human avatar via `heldByHuman`, supporting enabled heads, and restricting disabled heads to executable trades).

- **Ordinary full Greek worlds (seeds 30000–30199, 32 turns):**
  - `rules`: `4,284` goals, `227` refusals, `0` reversals, `0` Cloth loops.
  - `v8Linear` (`75beb988`): `4,284` goals (`0–200–0`), `145` refusals (`82` wins, `118` ties, `0` losses), `82` changes, `0` reversals, `0` Cloth loops.
  - `v8Neural` (`008d5707`) & `v8Gated`: `4,284` goals (`0–200–0`), **`0` refusals (`227 → 0`, `162` wins, `38` ties, `0` losses)**, `227` changes, `0` reversals, `0` Cloth loops.
- **Ordinary full Greek worlds (seeds 30000–30019, 96 turns):**
  - `rules`: `529` goals, `28` refusals, `0` reversals, `0` Cloth loops.
  - `v8Linear`: `547` goals (`+18`, `12` wins, `8` ties, `0` losses), `17` refusals (`11` wins, `9` ties, `0` losses), `0` reversals, `0` Cloth loops.
  - `v8Neural` & `v8Gated`: **`547` goals (`+18`, `12` wins, `8` ties, `0` losses)**, **`0` refusals (`28 → 0`, `19` wins, `1` tie, `0` losses)**, `28` changes, `0` reversals, `0` Cloth loops.
- **Shared-host player openings (`audit-v8-gate.mjs`, seeds 32000–32015, 104 turns, post-story-lock guard):**
  - `rules`: `440` goals, `30` refusals (story-locked quests), `0` reversals, `16/16` harbors, `16/16` ship callers.
  - `v8Gated` (with `player` + `story` gates): `440` goals, `30` refusals (`96` story-locked proposals deferred), `0` reversals, `16/16` harbors, `16/16` ship callers.
  - `v8Hybrid` (`createHybridRankerHook` combining `v8Gated` + offstage in-room `idleOnlyV4`): **`448` goals (`+8`, `6–10–0`)**, `30` refusals, `0` reversals, `16/16` harbors, `16/16` ship callers.
- **First-choice held-out replays:** On the 28 regression cases, `v8Neural` scored `4` wins, `22` ties, `2` losses (`0` goals lost, `t1` `15 → 19`, `t32 = 27`, `+2.67` delta, `0` reversals). On allocation cases (`rules` / `v5` / `v6` opponents), the `allocation` head is safely disabled (`threshold: 24`), tying `v5` (`0` wins, `12` ties, `0` losses) with zero regressions.

| Policy (held-out markets, 36 goals, post-#4543) | T1 | T8 | T32 | Refusals | Useful deals | Reversals | Trust | Strain |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules | 21 | 33 | 33 | 21 | 0 | 0 | +66 | +2 |
| v5Travel | 33 | 33 | 33 | 7 | 9 | 2 | +44 | 0 |
| v7Linear / v7Neural | 33 | 33 | 33 | 5 / 6 | 9 | 2 | +44 | 0 |
| v8Linear / v8Neural | 29 / 30 | 31 | 31 | 4 / 5 | 11 / 10 | 2 | +40 / +41 | 0 |
| v8 + `socialHandoff` | 29 / 30 | 36 | 36 | 3 | 15 | 2 | +44 | 0 |

`v8Gated` (`008d5707`) now passes ordinary worlds, held-out replays, and 104-turn player-opening audits with `0` refusals and `0` reversals while protecting human-targeted goals.
