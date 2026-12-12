// Offline only. A disabled v7 correction still leaves v5 active unless we
// return the full adaptive plan before scoring any candidate.
import { heldByHuman } from "../card-game/human-cast.mjs";
import { v7Context } from "../card-game/world/social-v7.mjs";
import models from "../card-game/world/social-v7-weights.json" with {type:"json"};
import { policies } from "./v7-policies.mjs";

export function gatedPolicy(observe) {
  return {
    ...policies.neural,
    allowSocialGoal(world, actor, goal) {
      const {task} = v7Context(world, actor, goal);
      const reason = heldByHuman(world, goal.target) ? "player" :
        models.neural.thresholds[task] < 24 ? "supported" : "disabled";
      observe?.({actor, task, reason});
      return reason === "supported";
    },
  };
}
