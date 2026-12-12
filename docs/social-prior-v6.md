# Social prior v6

This is an offline experiment. The ordinary game still calls the rule planner and updates each resident's own trial history. The older [v5 model](social-prior-v5.md) stays available as a control. To try v6 in a synchronous simulation, pass `{socialPrior:makeSocialPrior(models.neural),socialTravel:true}` to the existing ranker hook. Adding `shadow:true` records the proposed alternative while executing the ordinary plan. A saved attempt can be reconsidered by the online learner after switching policies. The movement checks also apply when resuming that invitation. No save schema changes are needed.

## Reproduce

From the repository root, use Node 24 or later with the project dependencies installed. The evaluator checks the current rules hash against the training snapshot. It reads the checked-in weights. For a new experiment, first compare the two training runs, then supply the resulting artifact at the checked-in location.

```sh
node v2/scripts/train-social-curriculum.mjs /tmp/social-a.json
node v2/scripts/train-social-curriculum.mjs /tmp/social-b.json
cmp /tmp/social-a.json /tmp/social-b.json
cmp /tmp/social-a.json v2/card-game/world/social-curriculum-weights.json
node v2/scripts/evaluate-social-curriculum.mjs > /tmp/social-results.json
npm test -- test/card-social-curriculum.test.mjs test/card-social-travel.test.mjs test/card-social-quests.test.mjs
```

For separate runs, pass one of `rules`, `v5`, `neutral`, `v5Travel`, `linear`, or `neural` to the evaluator. Pass `summary` followed by those six JSON paths to combine them. The fingerprint covers engine version, initial held-out saves, horizons and all three evaluated weight snapshots.

## What changed

- Requests vary trust in each direction, available trades, items and residents. Held-out requesters start with intermediate trust in the owner.
- Delivery rewards custody as partial progress. Completion requires the courier to have met a want and the recipient to hold the item. Some routes cross Thebes. The longest budget is twelve turns.
- Interruptions begin with a refused request. Vale talks, the requester pauses and Vale trades the requester a possible payment. The original request then resumes.
- Cooperative travel checks joint arrival after each turn. The extra invitation is available only for eligible residents with an explicit, adjacent destination. A mandatory escort takes precedence. Resident courtesy holds and forced returns home restrict who can initiate a trip.

The trainer scores each legal first choice by replaying the same world. Later turns use ordinary planning for items and the zero-prior travel hook for invitations. The offline return discounts changes in progress at 0.88 per turn. Each step costs one, full progress earns twenty, and custody alone counts as 40% of a delivery. The opening trial contributes two points per unit of trust gained or strain removed, and a four-point penalty per carried item lost. The existing online learner keeps its four-step, 0.7 discount.

The network has 35 inputs, up to 24 hidden units and separate return and acceptance outputs. New features describe delivery context, past attempts and contact. Only the resident's own trials are read. The return adjusts a candidate's score by at most four points before damping for local evidence. The fitter compares shared hidden units and separate networks by summing selection regret, return RMSE divided by 24 and acceptance Brier score. Regret uses the actual ranking formula including the local estimate and the damped prior. The linear control gets the same features and examples.

## Evaluation

Only the designated resident uses the policy in each prepared scenario. The `v5Travel` control adds the same invitations to v5, which assigns zero to travel actions. The neutral control gets the same action choices as v6 and a zero prediction. It measures what expanding the legal options and applying the planner guards accomplishes alone. A completion counts at the first successful turn. The evaluator also runs six full worlds with all residents eligible for 96 turns, seeds 19000–19005. Vale waits or attempts an unladen move every six turns on odd seeds. The interval uses all 46,656 ordered paired bootstrap samples of the six differences in NPC goal coverage against rules.

## Results

The 49 training decisions yielded 182 executed alternatives and 100 unique role and action input pairs. The 15 selection decisions yielded 56 alternatives, eight with unseen inputs. Mean regret was 3.27 for the linear control, 1.98 for shared hidden units and 1.78 for the selected separate networks. Two independent runs produced identical files. Neural checksum `71446231` corresponds to rules `full-card-world/93498995f3c5f7f5`.

| Policy | Requests /12 | Deliveries /5 | Resumed /5 | Travel /6 | Total /28 | First turn | Mean NPCs meeting wants |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules and learning | 7 | 5 | 4 | 2 | 18 | 7 | 26.50 |
| V5 | 10 | 5 | 5 | 2 | 22 | 15 | 26.50 |
| Neutral | 7 | 5 | 3 | 6 | 21 | 8 | 26.50 |
| V5 with travel | 10 | 5 | 5 | 6 | 26 | 15 | 26.50 |
| Linear | 8 | 5 | 5 | 6 | 24 | 13 | 24.17 |
| V6 | 8 | 5 | 5 | 6 | 24 | 15 | 26.50 |

V6 reached two destinations on the first turn. V5 with travel reached every destination later and completed two more item requests. The request losses on seeds 18202 and 18206 account for the difference. The neutral control reached all six destinations too. Adding the invitation option explains the improved travel completion in these cases.

All 28 held-out worlds have separate seeds. Only the twelve request cases have opening role and candidate feature sets absent from training and selection. The remaining cases test replay consistency across different setups. The interruptions include a supervised pause and a player trade. They measure recovery with assistance. These results give limited evidence about unfamiliar negotiations.

Keep the model offline. All six paired differences in NPC goal coverage were zero for v6 and for v5 with travel. The paired 95% interval was [0, 0] for both. Neither produced recurring Cloth passes. Next, test naturally arising resident decisions with new combinations of visible evidence. Use v5 with travel as a matched control for any proposed replacement.
