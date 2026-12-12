import { createWorld, legalActions, play } from "../card-game/world.mjs";
import { socialFeatures } from "../card-game/world/social-prior.mjs";
import { withOutcomeTelemetry } from "../card-game/world/outcome-telemetry.mjs";
import { outcomeReward } from "../card-game/adaptive-learning.mjs";
import { grievanceActive } from "../card-game/knowledge.mjs";
import { newWant } from "../card-game/want.mjs";
import { actorBrainKey, withPlanRanker } from "../card-game/world/ranker.mjs";

export function scenario(seed, actor, trust, payment, alternate = false) {
  const s = createWorld({ seed, packScopes: { "greek-drama": "full" } });
  const greek = actor.startsWith("greek-");
  const target = greek ? "greek-baker" : "keeper";
  const item = greek ? (alternate ? "greek-household-token" : "greek-wheat") : (alternate ? "bell" : "oil");
  s.items[item].holder = target;
  const spare = greek ? "greek-grapes" : "cloth";
  const place = s.actors[actor].place;
  s.actors.vale.place = s.actors[target].place = place;
  if (greek) Object.assign(s.packs["greek-drama"].met, { [actor]: 0, [target]: 0 });
  s.actors[actor].want = newWant("item", item, 0);
  s.items[spare].holder = actor;
  s.actors[target].want = payment ? newWant("item", spare, 0) : null;
  s.actors[target].trust[actor] = trust;
  return { s, actor, target, item };
}
export const actors = ["moth", "greek-ismene", "greek-elder"];

export function advance(s, hook, move = false) {
  const actions = legalActions(s);
  const a = (move && actions.find(a => a.kind === "move" && !a.item)) ||
    actions.find(a => a.kind === "wait" && !a.sleep && !a.guards);
  const r = withPlanRanker(hook, () => play(s, a));
  if (!r.ok || r.state.turn !== s.turn + 1) throw Error(r.error || "Incomplete turn");
  return r.state;
}

export function fork({s, actor, target, item}) {
  let options;
  const inputs = new Map();
  const hook = {
    filter: (_, id) => id === actor,
    socialPrior(input) { inputs.set(input.action.key, socialFeatures(input)); return 0; },
    selectSocialAction(d) { options = d.choices.map(c => c.action); },
  };
  advance(s, hook);
  if (!options?.length) throw Error("No choices for " + actor);
  const trust = w => w.actors[target].trust[actor] || 0;
  const observation = w => ({
    met: w.items[item].holder === actor, trust: trust(w),
    held: Object.values(w.items).filter(i => i.holder === actor).length,
    strain: Math.min(3, (w.motives.grievances[target] || [])
      .filter(g => g.other === actor && grievanceActive(w,g)).reduce((n,g) => n + g.weight, 0)),
  });
  return options.map(a => {
    let event;
    let w = withOutcomeTelemetry(e => { if (e.actor === actor) event = e; },
      () => advance(s, {...hook, selectSocialAction: () => a.key}));
    if (event?.kind !== a.kind || event.item !== a.item || event.target !== a.target ||
        event.receive !== a.receive) throw Error("Unexecuted fork " + a.key);
    let reward = 0, before = observation(s);
    for (let t = 0; t < 4; t++) {
      if (t) w = advance(w, null);
      const after = observation(w);
      reward += outcomeReward(before, after) * 0.7 ** t;
      if (after.met || w.actors[actor].want?.target !== item) break;
      before = after;
    }
    return {role: actorBrainKey(s, actor), x: inputs.get(a.key), reward, accepted: event.accepted};
  });
}
