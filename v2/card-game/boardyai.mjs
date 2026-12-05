import definition from "./boardyai.json" with { type: "json" };
import { humanAvatarIds, humanPresent, sharedEnabled } from "./human-cast.mjs";

const lastSeen = (world, id) => {
  let seen = null;
  for (const [place, records] of Object.entries(world.placeMemory || {}))
    for (const r of records)
      if (r.witnesses.includes(BOARDY) && r.witnesses.includes(id) && r.seq > (seen?.seq ?? 0))
        seen = { seq: r.seq, place };
  return seen?.place;
};

export const boardyPack = definition;
export const BOARDY = "boardyai";
export const connectedHumans = (world) =>
  sharedEnabled(world)
    ? humanAvatarIds.filter((id) => humanPresent(world, id))
    : [];
export const boardyActive = (world) => connectedHumans(world).length >= 2;

// Boardy reports his home and where he last saw each person.
export function boardyFacts(world, nameOf) {
  const here = world.actors[BOARDY].place;
  return [
    "My home is BoardyAI's Parlour. My calling card opens its door behind Empty station, held or left in the yard.",
    ...connectedHumans(world).map((id) =>
      world.actors[id].place === here
        ? `${nameOf(id)} is here with me.`
        : lastSeen(world, id)
          ? `I last saw ${nameOf(id)} at ${nameOf(lastSeen(world, id))}. They may have moved since then.`
          : `I have yet to find ${nameOf(id)}.`,
    ),
  ];
}
