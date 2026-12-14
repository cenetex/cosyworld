import solar from "./assets/solar-stage/cast.json" with { type: "json" };
import visitors from "./assets/visitors-stage/cast.json" with { type: "json" };
import fate from "./assets/fate-stage/cast.json" with { type: "json" };
import ruby from "./assets/ruby-stage/cast.json" with { type: "json" };
import { packedModels } from "./greek-models.mjs";

const casts = { Fate: fate, Ruby: ruby, Solar: solar, Visitors: visitors };
const loaders = new Map();

export const stageFiles = Object.entries(casts).flatMap(([name, cast]) => {
  const root = "assets/" + name.toLowerCase() + "-stage/";
  return [root + "cast.json", ...Object.keys(cast.sizes).map((id) => root + id + ".bin")];
});

export function modelFamily(id) {
  return Object.keys(casts).find((key) => Object.hasOwn(casts[key].actors, id));
}

export function loadCast(id, signal) {
  const family = modelFamily(id);
  if (!family) throw Error("Unknown stage actor " + id);
  if (!loaders.has(family)) loaders.set(family, packedModels(casts[family], family));
  return loaders.get(family)(id, signal);
}

export function stageRecipe(id) {
  const actor = casts[modelFamily(id)]?.actors[id];
  return actor && { details: [], ...actor.appearance, id };
}
