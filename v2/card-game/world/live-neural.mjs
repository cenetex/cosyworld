import { createHybridRankerHook } from "./ranker.mjs";
import { registerDefaultPlanRanker } from "./social-schema.mjs";
import "./social-prior.mjs";
import "./social-v7.mjs";
import { createGatedV8Hook } from "./social-v8.mjs";
import roomRankerWeights from "./ranker-weights.json" with { type: "json" };
import v5SocialWeights from "./social-prior-weights.json" with { type: "json" };
import v8SocialWeights from "./social-v8-weights.json" with { type: "json" };

let cached = null;

export function liveNeuralHook() {
  return (cached ??= createHybridRankerHook(
    roomRankerWeights,
    createGatedV8Hook(v8SocialWeights.neural, v5SocialWeights.neural),
  ));
}

registerDefaultPlanRanker(liveNeuralHook);
