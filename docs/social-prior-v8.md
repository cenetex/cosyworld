# Offline social ranker v8 and held-out handoff audit

Leave the ordinary planner and per-resident adaptive learning in place for live play. On held-out markets, v8 eliminated all first-choice losses against v5 across every opponent pool (3 wins, 9 ties, 0 losses), and opt-in `socialHandoff` raised repeated-policy completion from 33/36 to 36/36 by turn 8. On 200 ordinary full Greek worlds, all policies still tied rules 0–200–0 because 100% of proposals are cold-start `[ask, talk]` pairs with empty seeker inventories where `talk` cannot raise trust.

## Reproduce

```sh
node v2/scripts/train-social-v8.mjs collect /tmp/v8-fit.json 10 train selection
node v2/scripts/train-social-v8.mjs train /tmp/v8-fit.json /tmp/v8-models.json
cmp /tmp/v8-models.json v2/card-game/world/social-v8-weights.json
node v2/scripts/train-social-v8.mjs collect /tmp/v8-held.json 10 holdout
node v2/scripts/audit-social-handoffs.mjs /tmp/v8-held.json
```

Base v5 is `53f0152e`. Fitted v8 linear is `aa1b3cf0` and v8 neural is `3a513b2d` (selection gain `76.47`, up from v7's `70.47`).

## Handoff legality audit (`docs/social-prior-v7.md` follow-up)

All four v7 policies missed only `greek-quay-host` on held-out market seeds 24003–24005 (`33/36`). On 3/3 missed cases, once the buyer obtains `wilderness-moss-locket`, a buyer-to-rival `give` is legal and accepted under the ordinary schedule: 61 turns under `rules` (29 onstage on 24003; 1 onstage + 1 offstage on 24004; 1 onstage + 29 offstage on 24005) and 66 turns under `v5Travel`/`v7Neural`/`v8Neural` (32, 2, 32). It never fires under default rules because the rival carries no item to trade, `giftDecision` declines value-4 gifts at `trust = 0`, `talk` does not raise trust, and an idle or departing buyer never offers a spare item disclosed via `toldWant`.

## v8 changes and measured results

v8 extends v7's 44 features to 48 with private/disclosed interactions (`tradeKnownPayment`, `giveKnownPayment`, `tradeOtherWhenKnown`, `askHighValueCold`), adds a pairwise margin ranking term, widens residual corrections to `±4` (clamped `±4` combined and damped by `1 / (1 + local)`), and adds an opt-in `socialHandoff` hook in `v2/card-game/world/plan.mjs` (inactive in default rules, v5, v6, and v7).

- **First-choice held-out replays:** Against `rules`, `v5`, and `v6` opponents, both `v8Linear` and `v8Neural` scored **3 wins, 9 ties, 0 losses** (vs v7's 1–2 losses), `t1 = 32`, `usefulDeals = 11`, `reversals = 0`, `+18.17` utility delta vs v5 (`+26.14` vs `v6`; hindsight `+23.67` / `+31.64`). On the 28 regression cases: `t1` rose 15→19, `t32 = 27`, `+10.67` delta, 0 reversals.
- **Ordinary full Greek worlds (seeds 30000–30199, 32 turns):** `rules`, `v8Linear`, `v8Neural`, and `v8NeuralHandoff` tied 0–200–0 (`4,284` goals, `8,706` moves, `227` refusals, `0` reversals, `0` Cloth loops, `385/385` executed `ask` proposals). Seeds 30000–30039 (83/83) and 96-turn seeds 30000–30009 (62/64) confirm ordinary proposals are `[ask, talk]` with empty seeker inventories and `worth >= 4` at `trust = 0`.

| Policy (held-out markets, 36 goals) | T1 | T8 | T32 | Refusals | Useful deals | Reversals | Trust | Strain |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules | 21 | 33 | 33 | 18 | 0 | 0 | +66 | +2 |
| v5Travel | 33 | 33 | 33 | 7 | 9 | 2 | +44 | 0 |
| v7Linear / v7Neural | 33 | 33 | 33 | 5 / 6 | 9 | 2 | +44 | 0 |
| v8Linear / v8Neural | 33 | 33 | 33 | 5 | 9 | 3 | +42 | 0 |
| v8 + `socialHandoff` | 33 | 36 | 36 | 4 | 12 | 3 | +45 | 0 |
