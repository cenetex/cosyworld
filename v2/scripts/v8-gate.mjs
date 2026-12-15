// Offline only. When v7 abstains, retain only a winning executable v5 trade.
import { heldByHuman } from "../card-game/human-cast.mjs";
import { createHybridRankerHook } from "../card-game/world/ranker.mjs";
import roomWeights from "../card-game/world/ranker-weights.json" with {type:"json"};
import { v7Context } from "../card-game/world/social-v8.mjs";
import { createGatedV8Hook } from "../card-game/world/social-v8.mjs";
import v5Models from "../card-game/world/social-prior-weights.json" with {type:"json"};
import models from "../card-game/world/social-v7-weights.json" with {type:"json"};
import v8Models from "../card-game/world/social-v8-weights.json" with {type:"json"};
import { policies } from "./v7-policies.mjs";

const supported = () => true;
const trade = action => action.kind === "trade";

export function gatedPolicy(observe) {
  return {
    ...policies.neural,
    socialGate(world, actor, goal, candidates) {
      const {task} = v7Context(world, actor, goal);
      const reason = heldByHuman(world, goal.target) ? "player" :
        models.neural.thresholds[task] < 24 ? "supported" :
          candidates.some(trade) ? "tradeOnly" : "disabled";
      observe?.({actor, task, reason});
      if (reason === "supported") return supported;
      return reason === "tradeOnly" ? trade : null;
    },
  };
}

export function gatedV8Policy(observe, overrides = {}) {
  return createGatedV8Hook(v8Models.neural, v5Models.neural, { observe, ...overrides });
}

export function hybridV8Policy(observe, overrides = {}) {
  return createHybridRankerHook(roomWeights, gatedV8Policy(observe), overrides);
}
