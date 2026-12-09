import { conditionMet } from "../pack-rules.mjs";
import { itemPlace } from "./items.mjs";
import { nameOf } from "./catalog.mjs";
import { currentActor } from "../human-cast.mjs";
import forest from "../forest.json" with { type: "json" };

export const reflectionsFrom = (s, from) =>
  (forest.reflectionRoutes || [])
    .filter(
      (r) =>
        r.from === from && r.requires.every((c) => conditionMet(s, c, null)),
    )
    .map((r) => r.to);
export const reflectionOpen = (s, from = itemPlace(s, "lamp")) =>
  reflectionsFrom(s, from).length > 0;
export const senses = { player: "vale", nameOf };
export const sensesFor = (s) => ({
  ...senses,
  player: currentActor(s),
  ...(s.controlledActors ? { humanActors: s.controlledActors } : {}),
});
