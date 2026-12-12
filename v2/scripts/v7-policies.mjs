import models from "../card-game/world/social-v7-weights.json" with {type:"json"};
import { makeV7 } from "../card-game/world/social-v7.mjs";
import { archives, eligible, versions } from "./v7-archive.mjs";

const policy = model => ({...eligible, socialPrior:makeV7(model,archives.v5,versions.v5)});
export const policies = {
  rules:null, v5Travel:{...eligible,socialPrior:archives.v5},
  linear:policy(models.linear), neural:policy(models.neural),
};
