import { writeFileSync } from "node:fs";
import { buildRules, rulesVersion } from "./build-card-shared-engine.mjs";
import { fit, evaluate, seal } from "./fit-social-prior.mjs";
import { curriculum, curriculumFork } from "./social-curriculum.mjs";
import { CURRICULUM_FEATURES, CURRICULUM_FORMAT, makeSocialPrior } from "../card-game/world/social-prior.mjs";

const training = curriculum("train"), validation = curriculum("selection");
const train = training.map(curriculumFork), selection = validation.map(curriculumFork);
const models = ["linear","shared","separate"].map(v => fit(train,v,CURRICULUM_FEATURES,CURRICULUM_FORMAT));
const metrics = models.map(m => evaluate(m,selection));
const loss = r => r.regret + r.rmse / 24 + r.brier;
const best = loss(metrics[1]) <= loss(metrics[2]) ? 1 : 2;
const signature = r => r.role + ":" + r.x.join(",");
const known = new Set(train.flat().map(signature));
const meta = {
  train:training.map(c => c.seed), selection:validation.map(c => c.seed),
  forks:train.flat().length, uniqueInputs:known.size, selectionForks:selection.flat().length,
  novelSelection:selection.flat().filter(r => !known.has(signature(r))).length,
  reward:"progress-v1", metrics, linearWins:loss(metrics[0]) <= loss(metrics[best]),
  rules:rulesVersion(await buildRules()),
};
const neural = seal({...models[best],meta}), linear = seal(models[0]);
makeSocialPrior(neural);
makeSocialPrior(linear);
console.log(JSON.stringify({variant:neural.variant,checksum:neural.checksum,meta},null,2));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({neural,linear}) + "\n");
