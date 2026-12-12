import { actors, scenario } from "./social-forks.mjs";

const splits = {
  train: { seed: 12000, count: 8 },
  selection: { seed: 13000, count: 3 },
  holdout: { seed: 14000, count: 5 },
};

function delivery(seed, index) {
  const actor = actors[index % actors.length];
  const natural = actor === "moth";
  const alternate = actor !== "greek-ismene" && Math.floor(index / 3) % 2 === 1;
  const payment = natural ? alternate || index === 6 : index % 2 === 0;
  const trust = natural ? 2 + index % 2 : alternate ? 1 + index % 3 : index % 4;
  const { s, item, target } = scenario(seed, actor, trust, payment, alternate);
  s.actors[actor].want.step = { verb: "give", to: "vale" };
  return {
    id: "delivery-" + seed, family: "delivery", seed, s, actor, item, target, horizon: 8,
    progress(world) {
      if (world.log.some(e => e.verb === "give" && e.actorId === actor &&
          e.itemId === item && e.targetId === "vale" && e.accepted)) return 1;
      return world.items[item].holder === actor ? 0.4 : 0;
    },
  };
}

export function questCases(split) {
  if (!Object.hasOwn(splits, split)) throw Error("Unknown quest split " + split);
  const { seed, count } = splits[split];
  return Array.from({ length: count }, (_, i) => delivery(seed + i, (seed - 12000) / 100 + i));
}
