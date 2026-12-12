# Offline social ranker v7

Leave the ordinary planner and per-resident learning in place. The linear adjustment won the prepared market comparison by one refusal. Neither adjustment changed an ordinary-world save. This experiment gives no reason to activate a new policy.

## Reproduce

Use the repository's Node version and installed dependencies. From the root, run the following commands. Lower the worker counts on small machines. Keep the evaluation data separate until the weights and thresholds are frozen.

```sh
node v2/scripts/v7-replays.mjs /tmp/fit.json 8 train selection
node v2/scripts/train-social-v7.mjs /tmp/fit.json /tmp/models.json
cmp /tmp/models.json v2/card-game/world/social-v7-weights.json
node v2/scripts/v7-replays.mjs /tmp/held.json 8 holdout
node v2/scripts/evaluate-social-v7.mjs /tmp/held.json
node v2/scripts/audit-social-markets.mjs
node v2/scripts/audit-social-worlds.mjs --start 30000 --count 200 --turns 32 --workers 8
```

The audit scripts load the checked-in models. The v5 baseline is `53f0152e`. Regenerating v6 for rules `full-card-world/93498995f3c5f7f5` changed only its rules metadata and checksum to `71446231`. The fitted neural model is `f071e547` and the linear control is `8c733e72`.

## Decisions and training

The scheduler passes its eligibility test to the planner. The optional `executableOnly` flag removes actions such as an offstage Wait. The simulation records excluded candidates, proposals, executions and skipped proposals separately. A missing execution earns no training label. With filtering off, the seed 21000 v6 replay retained its original save. With filtering on, nine of nine proposals executed, up from six.

Each example starts with a real planner choice. We hold other residents to rules during the opening so an opponent cannot preempt that choice. We replay every eligible alternative, verify the execution and follow the same focal v5 policy with optional travel for another 31 turns. From turn two, the other residents use rules, v5 or v6. Markets run under all three continuations. Older training cases rotate opponents. Older selection and regression cases use rules for the others.

| Split | Distinct worlds | Decisions including opponents | Executed branches |
| --- | ---: | ---: | ---: |
| Fit | 67 | 103 | 497 |
| Select | 21 | 33 | 164 |
| Earlier regression cases | 28 | 28 | 104 |
| New market evaluation | 12 | 36 | 189 |

Each market has two seekers and a holder. They compete for an item or its price. Three focal roles face the same four held-out market arrangements. Outcomes credit each participant's original goal once, even if the item changes hands later. These repeated arrangements and opponent runs are correlated. Treat them as small diagnostic samples.

The network shares 24 clipped hidden units across four sets of outputs. Features include the actor's own recent trials, role, interactions, disclosed competing claims and known payment. They exclude scenario IDs, private partner histories and future outcomes. Inference uses signed integer weights, integer dot products and scale 64. A separate linear model uses the same 44 inputs and no hidden layer.

At turns 1, 8 and 32 each head estimates the advantage of an action over the v5 opening. The target is capped at ±24. Utility awards 24 times the mean best progress so far, two points per useful non-reversed deal, minus two per refusal, three per reversal and half a point per turn of remaining fractional progress. It also measures opening trust and strain changes at two points per unit and subtracts four per lost carried item. Only the full-market audit measures trust and active strain across all participants through turn 32.

Three fixed training seeds compete on selection utility with horizon weights 1, 2 and 3. Ties favor smaller prediction error. Per-task cutoffs keep v5 unless the correction improves selection utility without losing any participant's completed goal. Both selected models enabled travel and allocation only. The correction is bounded to ±2, the combined prior to ±4. Local experience attenuates that prior. The game still owns legal moves, mandatory deliveries and known successful trades.

## Measured results

**Ordinary worlds.** On 200 paired full Greek worlds, seeds 30000–30199, Vale waited on even seeds and attempted to move every sixth turn on odd seeds starting at the first turn. Across 32 turns all four policies produced matching save hashes for every seed. Each recorded 4,284 resident first goals, 8,706 moves and 227 refusals. Each ranked policy executed 385 of 385 proposals, all Ask. Each excluded 385 Wait candidates. Neural versus rules yielded zero wins, 200 ties, zero losses and zero turns saved. This run provides no evidence of general improvement.

**Repeated policy in held-out markets.** Each policy controls every eligible resident from turn one. Counts cover the 36 original goals. Refusals and exchanges count the three participants per case. Trust and strain are summed changes within each group.

| Policy | Turn 1 | Turn 8 | Turn 32 | Refusals | Useful deals | Reversals | Trust | Strain |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules | 21 | 33 | 33 | 21 | 0 | 0 | +66 | +2 |
| v5 with travel | 33 | 33 | 33 | 7 | 9 | 2 | +44 | 0 |
| Linear | 33 | 33 | 33 | 5 | 9 | 2 | +44 | 0 |
| Neural | 33 | 33 | 33 | 6 | 9 | 2 | +44 | 0 |

All four missed the rival's goal on seeds 24003–24005. The learned policies finished more goals early but gained less trust and reversed two exchanges. The next useful test is whether the successful buyer can later share with the remaining seeker. Measure how often such a handoff is legal under the ordinary schedule before adding another model.

**First choice only.** With rules for other residents, turn-one completions were 21 for the rule opening, 29 for v5, 32 for linear and 31 for neural. All ended at 33. Neural beat v5 on weighted utility in three cases, tied seven and lost two. Linear won three, tied eight and lost one. With v5 opponents the final count remained 33. With v6 opponents v5 reached 32 and both corrections reached 33. On the 28 older regression cases both adjustments raised first-turn completions from 15 to 19. All three reached 27 by turn 32. Refusals increased from four to six. The rule opening was eligible in only 23 of those cases, so its partial total is not directly comparable.
