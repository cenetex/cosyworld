import { createWorld, legalActions, play } from "../../v2/card-game/world.mjs";
import { settleHeldItems } from "../../v2/card-game/held-item.mjs";

function perform(s, pick) {
  const action = legalActions(s).find(typeof pick === "function" ? pick :
    a => Object.entries(pick).every(([key, value]) => a[key] === value));
  if (!action) throw new Error("Missing farmhouse play " + JSON.stringify(pick));
  const result = play(s, action, s.revision);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

export const electra = "greek-electra-aeschylus", orestes = "greek-orestes-aeschylus";
export const farm = "greek-argive-farm", yard = "greek-argive-jury";
const cheese = "greek-agora-cheese", seal = "greek-muster-seal";
export const ask = { kind: "ask", target: electra, item: seal };
export const wait = a => a.kind === "wait" && !a.sleep && !a.guards;
// Stage custody, relationships and presence. Every refusal, change of
// mind, remark, gift and reaction from this point comes from real play.
export function farmhouse(support = 3, repeat = true, loyalty = 2, late = false) {
  let s = createWorld({ seed: 7 });
  s.crossings["pond-greek-harbor"].discovered = true;
  s.actors.vale.place = farm;
  s.actors.vale.visited.push("pond", "greek-harbor", yard, farm);
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  s.actors[electra].trust.vale = 0;
  s.actors[orestes].trust.vale = loyalty;
  s.actors[orestes].trust[electra] = support;
  s.items[cheese].holder = s.items["wilderness-moss-locket"].holder = "vale";
  s.items[seal].holder = electra;
  settleHeldItems(s);
  for (const pick of [
    { kind: "talk", target: electra }, { kind: "talk", target: orestes }, ask,
    { kind: "give", target: electra, item: "wilderness-moss-locket" }, repeat ? ask : wait,
    { kind: "give", target: electra, item: cheese },
  ]) {
    // In the late-arrival setup the third party misses the first two
    // refusals. The remaining cast, custody and all eight plays stay fixed.
    if (late) s.actors[orestes].place = pick === ask ? yard : farm;
    s = perform(s, pick);
  }
  return s;
}

export const appeal = (...args) => perform(perform(farmhouse(...args), ask), wait);
