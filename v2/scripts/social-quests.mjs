import { createWorld, legalActions, play } from "../card-game/world.mjs";
import { newWant } from "../card-game/want.mjs";
import { withPlanRanker } from "../card-game/world/ranker.mjs";
import { actors, advance, scenario } from "./social-forks.mjs";

const splits = {
  train: { seed: 12000, count: 8, offset: 0, start: "greek-harbor" },
  selection: { seed: 13000, count: 3, offset: 8, start: "greek-gate" },
  holdout: { seed: 14007, count: 5, offset: 11, start: "greek-road-thebes" },
};

function delivery(seed, index, start) {
  const actor = actors[index % actors.length];
  const natural = actor === "moth";
  const remote = actor === "greek-elder" && index !== 2;
  const alternate = remote || (natural && index % 2 === 1);
  const payment = natural ? alternate || index === 6 : !remote && index % 2 === 0;
  const trust = natural ? 2 + index % 2 : remote ? 1 + index % 3 : index % 4;
  const { s, item, target } = scenario(seed, actor, trust, payment, alternate);
  const recipient = remote ? "greek-ismene" : "vale";
  if (remote) {
    s.actors[actor].place = s.actors[target].place = s.actors.vale.place = index === 14 ? "greek-courtyard" : start;
    s.packs["greek-drama"].met[recipient] = 0;
    s.actors[recipient].want = newWant("item", item, 0);
  }
  s.actors[actor].want.step = { verb: "give", to: recipient };
  return {
    id: "delivery-" + seed, family: "delivery", seed, s, actor, item, target,
    recipient, horizon: remote ? 12 : 6,
    progress(world) {
      const holder = world.items[item].holder;
      if (world.actors[actor].metTurn > s.turn && holder === recipient) return 1;
      return holder === actor ? 0.4 : 0;
    },
  };
}

function interruption(seed, index) {
  const actor = actors[index % actors.length], target = "keeper";
  const s = createWorld({ seed, packScopes: { "greek-drama": "full" } });
  const payment = ["cloth", "bell", "oil"][Math.floor(index / 3) % 3];
  const item = payment === "oil" ? "bell" : "oil";
  const exchange = "greek-grapes";
  s.actors[target].place = s.actors.vale.place = s.actors[actor].place;
  if (actor !== "moth") s.packs["greek-drama"].met[actor] = 0;
  s.actors[actor].want = newWant("item", item, 0);
  s.actors[target].want = null;
  s.actors[target].trust[actor] = payment === "bell" ? index % 2 : 2 + index % 2;
  s.actors[actor].trust.vale = 3;
  s.items[item].holder = target;
  s.items[exchange].holder = actor;
  s.items[payment].holder = "vale";

  let w = advance(s, null);
  const first = w.memories[actor].learning?.at(-1);
  if (first?.action.kind !== "ask" || first.after.met || first.goal.item !== item)
    throw Error("Missing failed negotiation " + seed);
  const pause = {
    filter: (_, id) => id === actor,
    socialPrior: () => 0,
    selectSocialAction: d => d.choices.find(c => c.action.kind === "wait")?.action.key,
  };
  function intervene(choose) {
    const action = legalActions(w).find(choose);
    if (!action) throw Error("Unavailable intervention " + seed);
    const result = withPlanRanker(pause, () => play(w, action));
    if (!result.ok) throw Error(result.error);
    w = result.state;
  }
  intervene(a => a.kind === "talk" && a.target === actor);
  for (let i = 0; i < 3 + index % 3; i++) w = advance(w, pause);
  intervene(a => a.kind === "trade" && a.target === actor && a.item === payment && a.receive === exchange);
  if (w.items[payment].holder !== actor || w.items[item].holder !== target)
    throw Error("Interrupted exchange did not resolve " + seed);
  return {
    id: "interruption-" + seed, family: "interruption", seed, s: w, actor, item, target,
    payment, horizon: 7,
    progress: world => Number(world.items[item].holder === actor),
  };
}

export function questCases(split) {
  if (!Object.hasOwn(splits, split)) throw Error("Unknown quest split " + split);
  const { seed, count, offset, start } = splits[split];
  return Array.from({ length: count }, (_, i) => [
    delivery(seed + i, offset + i, start),
    interruption(seed + 100 + i, offset + i),
  ]).flat();
}
