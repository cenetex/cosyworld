import { usedUp } from "../item-use.mjs";
import { entityActive, packPeople } from "../pack-registry.mjs";
import { scatterOffering } from "./wilderness.mjs";

const dead = (a) => a?.fate?.state === "shade" || a?.fate?.state === "grave";

export function scatterTheDead(s, before) {
  if (!before) return;
  for (const [id, a] of Object.entries(s.actors)) {
    if (!dead(a) || dead(before.actors?.[id]) || !before.actors?.[id]) continue;
    for (const [item, thing] of Object.entries(s.items))
      if (thing.holder === id && packPeople[id]?.doomCard !== item && entityActive(s, item) && !usedUp(s, item))
        scatterOffering(s, item, id);
    if (a.heldItem && s.items[a.heldItem]?.holder !== id) a.heldItem = null;
  }
}
