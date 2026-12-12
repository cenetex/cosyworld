# NPC social prior v5

The game uses ordinary planning and private trial histories by default. The v5 candidate runs only when a synchronous simulation passes a social prior. The checked-in artifact covers item negotiations. Required escort steps stay with the rules. The model returns zero for escort goals.

## Reproduce the experiment

For byte-identical reproduction, use commit `bcaa31e77` with the original rules. Later changes to the rules hash also change the artifact checksum. Run from the repository root with Node 24 or later. The trainer prints its metrics and writes an artifact only when given a destination. Use a scratch path to avoid replacing the committed candidate.

```sh
node v2/scripts/train-social-prior.mjs /tmp/social-candidate.json
cmp /tmp/social-candidate.json v2/card-game/world/social-prior-weights.json
node v2/scripts/evaluate-social-prior.mjs > /tmp/social-evaluation.jsonl
node v2/scripts/summarize-social-prior.mjs /tmp/social-evaluation.jsonl
npm test -- test/card-trained-social.test.mjs test/card-social-prior.test.mjs test/card-ranker-outcomes.test.mjs
```

The evaluator reads the committed artifact. Each line is one run. Pass policy names to select a subset. The six options are `rules`, `v4`, `linear`, `noTrials`, `firstExact` and `hybrid`. The last three compare ignoring adaptive trial estimates, removing the prediction after an exact match, and damping the prediction as observations accumulate. All can see recent public actions involving the actor.

## Model and evidence

Each prepared state is replayed once per eligible alternative. Only the first decision is forced. Follow-up turns run the ordinary planner. The trainer measures discounted changes in goal completion, trust, strain and inventory at turn boundaries. Credit ends when the actor gets the item, switches wants or reaches four turns. A second output learns acceptance from resolved offers. Only the value output affects ranking. Its maximum contribution is four reward units before the local-evidence adjustment.

Training used 108 alternative paths from 30 prepared decisions, including actual refusal histories. They yielded 39 unique role and feature combinations. The selection set used three different residents. Eighteen selection choices had unseen inputs. The trainer compares a linear control, shared hidden units with role heads, and separate 24-unit networks for natural, crowned and uncrowned residents. Selection loss sums mean regret, return RMSE divided by 24 and acceptance Brier score. Three rounds of simulated role mutations produced no selection improvement. The artifact keeps the original separate networks and the linear control. The network checksum is `53f0152e`.

## Holdout results and rollout

Seeds 7400–7415 test prepared item negotiations. The `reached` field records the first turn of possession or zero if still unresolved after four turns. Seeds 7500–7505 run full Greek worlds for 96 turns. Vale waits on even seeds and attempts the first unladen move every sixth turn on odd seeds. `goals` counts distinct NPCs whose final metTurn is positive. `cloth` counts accepted Cloth gifts between Pip and the Keeper. Turn timing depends on local load. The summary checks for missing or duplicate seeds and calculates a paired percentile interval by enumerating all 46,656 ordered bootstrap samples of six world pairs. Its two checks cover goal gains and repeated Cloth exchanges. Review other metrics separately.

| Policy | First turn out of 16 | By turn four | Mean NPCs meeting wants | Mean Cloth passes |
| --- | ---: | ---: | ---: | ---: |
| Rules and learning | 11 | 13 | 26.33 | 0 |
| v4 | 8 | 10 | 26.17 | 188 |
| Linear | 13 | 13 | 26.33 | 0 |
| No trials | 13 | 13 | 26.33 | 0 |
| First exact | 13 | 13 | 26.33 | 0 |
| Hybrid | 13 | 13 | 26.33 | 0 |

Keep this candidate offline. All six paired differences in NPC goal coverage against rules were zero. The linear control tied the neural model on these outcomes. Use new seeds and more varied negotiation histories for subsequent decisions. Require a paired 95% interval above zero for goal coverage, deterministic replay, private trials, delivery protection, no recurring exchange loops, and a review of conflict and turn time before a development trial.
