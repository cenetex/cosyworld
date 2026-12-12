// Offline only. Disabled v7 corrections still leave v5 active. In those
// cases keep only a winning, executable trade from the v5 policy.
import { heldByHuman } from "../card-game/human-cast.mjs";
import { v7Context } from "../card-game/world/social-v7.mjs";
import models from "../card-game/world/social-v7-weights.json" with {type:"json"};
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
