# Offline social ranker v8 and held-out handoff audit

Leave the ordinary planner and per-resident adaptive learning in place for live play in this PR. With bounded resident acquaintance trust (`0 → 1` on friendly unpressured talk) and willing idle handoff now live in rules, v8.1 (`660af22e`) achieves the first statistically significant ordinary-world wins over rules: on 200 × 32-turn full Greek worlds it matches all `4,284` goals (`0–200–0`) while cutting refusals from `227` to `0` (`162` wins, `38` ties, `0` losses), and on 20 × 96-turn full Greek worlds it raises goals from `529` to `547` (`+18`, `12` wins, `8` ties, `0` losses) while cutting refusals from `28` to `0` (`19` wins, `1` tie, `0` losses) with `0` reversals and `0` Cloth loops.

## Reproduce

The results below and the checked-in weights use rules `full-card-world/25a2be077528f3ea`, before the rivalry change in #4543. For the byte comparison, use the trainer and models from `d412b1cd4` with `v2/card-game/motives.mjs` from `89eeca812` in an isolated checkout. On newer rules, collect fresh replays and evaluate the new run separately.

```sh
node v2/scripts/train-social-v8.mjs collect /tmp/v81-fit.json 14 train selection
node v2/scripts/train-social-v8.mjs train /tmp/v81-fit.json /tmp/v81-models.json
cmp /tmp/v81-models.json v2/card-game/world/social-v8-weights.json
node v2/scripts/train-social-v8.mjs collect /tmp/v81-held.json 14 holdout
node v2/scripts/audit-social-handoffs.mjs /tmp/v81-held.json
```

Base v5 is `53f0152e`. Fitted v8.1 linear is `6ad26bae` (selection gain `62.75`, thresholds `request: 4, travel: 0`) and v8.1 neural is `660af22e` (selection gain `69.25`, thresholds `request: 6, travel: 0, faction: 6`; `allocation` safely disabled at `24`).

## Handoff legality audit (`docs/social-prior-v7.md` follow-up)

All four v7 policies missed only `greek-quay-host` on held-out market seeds 24003–24005 (`33/36`). On 3/3 missed cases, once the buyer obtains `wilderness-moss-locket`, a buyer-to-rival `give` is legal and accepted under the ordinary schedule: 61 turns under `rules` (29 onstage on 24003; 1 onstage + 1 offstage on 24004; 1 onstage + 29 offstage on 24005) and 66 turns under `v5Travel`/`v7Neural`/`v8Neural` (32, 2, 32). With acquaintance trust + willing idle handoff live, even baseline `rules` improved on held-out markets (`33/36 → 34/36`, refusals `18 → 15`, trust `+66 → +71`, strain `+2 → 0`), and opt-in `socialHandoff` reaches `36/36` by turn 8 with `3` refusals and `15` useful deals.

## v8.1 changes and measured results

v8 extends v7's 44 features to 48 with private/disclosed interactions (`tradeKnownPayment`, `giveKnownPayment`, `tradeOtherWhenKnown`, `askHighValueCold`), adds a pairwise margin ranking term, widens residual corrections to `±4` (clamped `±4` combined and damped by `1 / (1 + local)`), and adds an opt-in `socialHandoff` hook in `v2/card-game/world/plan.mjs`. v8.1 fixes `askHighValueCold` to subtract the seeker's `+6` want bonus (`baseVal >= 4`, untalked, `trust <= 0`, using strictly private actor knowledge), adds disjoint cold-start `[ask, talk]` train/selection cases, unmasks turn-1 post-choice opponent policies in training rollouts, adds turn-1 goal non-regression safety in threshold calibration, and parallelizes collection and `audit-social-handoffs.mjs` across worker threads.

- **Ordinary full Greek worlds (seeds 30000–30199, 32 turns):**
  - `rules`: `4,284` goals, `8,706` moves, `227` refusals, `0` reversals, `0` Cloth loops.
  - `v8Linear` (`6ad26bae`): `4,284` goals (`0–200–0`), `145` refusals (`82` wins, `118` ties, `0` losses; mean `-0.41`, 95% CI `[0.34, 0.48]`), `proposed: { ask: 303, talk: 82 }`, `0` reversals, `0` Cloth loops.
  - `v8Neural` (`660af22e`) & `v8NeuralHandoff`: `4,284` goals (`0–200–0`), **`0` refusals (`227 → 0`, `162` wins, `38` ties, `0` losses; mean `-1.135`, 95% CI `[1.035, 1.23]`)**, `proposed: { ask: 158, talk: 227 }` (exact separation of cheap `ask` vs expensive cold `talk`), `0` reversals, `0` Cloth loops.
- **Ordinary full Greek worlds (seeds 30000–30019, 96 turns):**
  - `rules`: `529` goals, `1,455` moves, `28` refusals, `0` reversals, `0` Cloth loops.
  - `v8Linear`: `547` goals (`+18`, `12` wins, `8` ties, `0` losses; 95% CI `[0.50, 1.30]`), `17` refusals (`11` wins, `9` ties, `0` losses; 95% CI `[0.35, 0.75]`), `0` reversals, `0` Cloth loops.
  - `v8Neural`: **`547` goals (`+18`, `12` wins, `8` ties, `0` losses; 95% CI `[0.50, 1.30]`)**, **`0` refusals (`28 → 0`, `19` wins, `1` tie, `0` losses; 95% CI `[1.15, 1.65]`)**, `proposed: { ask: 63, talk: 58 }`, `0` reversals, `0` Cloth loops.
- **First-choice held-out replays:** On the 28 regression cases, `v8Neural` scored `4` wins, `22` ties, `2` losses (`0` goals lost, `t1` `15 → 19`, `t32 = 27`, `+2.67` delta, `0` reversals). On allocation cases (`rules` / `v5` / `v6` opponents), the `allocation` head is safely disabled (`threshold: 24`), tying `v5` (`0` wins, `12` ties, `0` losses) with zero regressions.

| Policy (held-out markets, 36 goals) | T1 | T8 | T32 | Refusals | Useful deals | Reversals | Trust | Strain |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules | 21 | 34 | 34 | 15 | 2 | 0 | +71 | 0 |
| v5Travel | 33 | 33 | 33 | 7 | 9 | 2 | +44 | 0 |
| v7Linear / v7Neural | 33 | 33 | 33 | 5 / 6 | 9 | 2 | +44 | 0 |
| v8Linear / v8Neural | 29 / 30 | 32 | 32 | 3 | 13 | 2 | +45 | 0 |
| v8 + `socialHandoff` | 29 / 30 | 36 | 36 | 3 | 15 | 2 | +47 | 0 |

Because `v8Neural` (`660af22e`) strictly dominates `rules` on both 32-turn and 96-turn ordinary full worlds with `0` losses, `0` reversals, and `0` Cloth loops, it is the first candidate ready for a follow-up shadow or opt-in live rollout evaluation.
