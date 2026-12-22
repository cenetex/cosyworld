import { createWorld } from "../card-game/world.mjs";
import { newWant } from "../card-game/want.mjs";

const cases = {
  train: [
    ["shipmaster", "ismene", "road-thebes", "introduction"],
    ["shipmaster", "rhapsode", "road-thebes", "shared"],
    ["academy-plato", "academy-socrates", "academy-porch", "trusted"],
    ["elder", "ismene", "road-theban-stair", "introduction"],
    ["elder", "rhapsode", "courtyard", "shared"],
    ["elder", "market-neighbor", "road-theban-stair", "trusted"],
    ["baker", "ismene", "well", "introduction"],
    ["baker", "rhapsode", "gate", "shared"],
    ["antigone", "academy-socrates", "courtyard", "trusted"],
  ],
  selection: [
    ["academy-plato", "rhapsode", "academy-porch", "shared"],
    ["eteocles", "academy-socrates", "oedipus-court", "trusted"],
    ["antigone", "ismene", "courtyard", "introduction"],
  ],
  holdout: [
    ["market-neighbor", "ismene", "acropolis", "introduction"],
    ["market-neighbor", "academy-socrates", "road-potters-lane", "trusted"],
    ["eteocles", "ismene", "oedipus-court", "introduction"],
    ["elder", "temple-attendant", "courtyard", "shared"],
    ["antigone", "rhapsode", "courtyard", "shared"],
    ["baker", "market-neighbor", "gate", "trusted"],
  ],
};

export function travelCases(split) {
  if (!Object.hasOwn(cases, split)) throw Error("Unknown travel split " + split);
  const start = { train: 15000, selection: 16000, holdout: 17000 }[split];
  return cases[split].map(([leader, companion, place, condition], i) => {
    const seed = start + i;
    const actor = "greek-" + leader, target = "greek-" + companion;
    const destination = "greek-" + place;
    const s = createWorld({ seed, packScopes: { "greek-drama": "full" } });
    s.actors.vale.place = s.actors[target].place = s.actors[actor].place;
    Object.assign(s.packs["greek-drama"].met, { [actor]: 0, [target]: 0 });
    s.actors[actor].want = {
      ...newWant("person", target, 0),
      step: { verb: "bring", at: destination },
    };
    s.actors[target].want = condition === "shared" ? newWant("place", destination, 0) : null;
    s.actors[target].trust[actor] = condition === "trusted" ? 2 : 0;
    return {
      id: `travel-${seed}-${condition}`, family: "travel", seed,
      s, actor, target, destination, horizon: 6,
      progress: w => Number(w.actors[actor].place === destination && w.actors[target].place === destination),
    };
  });
}
