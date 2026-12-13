import cast from "./assets/void-stage/cast.json" with { type: "json" };
import { packedModels } from "./greek-models.mjs";

export function voidSeed(id) {
  if (typeof id === "string" && Object.hasOwn(cast.actors, id))
    return cast.actors[id].seed;
}

export function voidModels(load) {
  return packedModels(cast, "Void", load);
}
