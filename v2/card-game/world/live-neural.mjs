import { createDesireRankerHook, deserializeDesireWeights } from "./desire-ranker.mjs";
import { createHybridRankerHook } from "./ranker.mjs";
import { registerDefaultDesireRanker, registerDefaultPlanRanker } from "./social-schema.mjs";
import "./social-prior.mjs";
import "./social-v7.mjs";
import { createGatedV8Hook } from "./social-v8.mjs";
import desireRankerWeights from "./desire-ranker-weights.json" with { type: "json" };
import roomRankerWeights from "./ranker-weights.json" with { type: "json" };
import v5SocialWeights from "./social-prior-weights.json" with { type: "json" };
import v8SocialWeights from "./social-v8-weights.json" with { type: "json" };

let cached = null;
let cachedDesire = null;

export function liveNeuralHook() {
  return (cached ??= createHybridRankerHook(
    roomRankerWeights,
    createGatedV8Hook(v8SocialWeights.neural, v5SocialWeights.neural),
  ));
}

export function liveDesireHook() {
  return (cachedDesire ??= createDesireRankerHook(
    deserializeDesireWeights(desireRankerWeights),
  ));
}

registerDefaultPlanRanker(liveNeuralHook);
registerDefaultDesireRanker(liveDesireHook);
