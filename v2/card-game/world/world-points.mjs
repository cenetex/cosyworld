import { humanAvatarIds } from "../human-cast.mjs";
import { levelTier, trackLevel } from "../level-tiers.mjs";
import { conditionsMet, packDefinitions } from "../pack-registry.mjs";
import { levelFor, levelOf, startXp } from "../want.mjs";

// The server and browser score the same residents, open sections and
// discovered crossings. A player's level belongs to their own record.
export function worldPoints(world) {
  let points = 0;
  for (const id of Object.keys(world?.actors || {}))
    if (!humanAvatarIds.includes(id))
      points += Math.max(
        0,
        levelOf(world, id) - trackLevel(levelFor(startXp(id))),
      );
  for (const pack of packDefinitions)
    for (const section of pack.sections || [])
      if (
        section.requires?.length &&
        conditionsMet(world, pack.id, section.requires)
      )
        points++;
  for (const crossing of Object.values(world?.crossings || {}))
    if (crossing?.discovered) points++;
  return points;
}

// Level 1 plus its points, coloured by the game's level tiers.
export function worldLevel(world) {
  const level = 1 + worldPoints(world);
  return { level, tier: levelTier(level) };
}
