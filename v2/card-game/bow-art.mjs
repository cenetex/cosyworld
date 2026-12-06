import { heldItem } from "./rules.mjs";

export const heroBowItem = "greek-story-sophocles-philoctetes-object";
const poses = ["attack", "guard", "hit"];
export const bowIdentities = [
  ["heracles", ["greek-story-euripides-alcestis-second"], "repertoire-greek-story-euripides-alcestis-second.png"],
  ["odysseus", ["greek-ajax-odysseus", "greek-odysseus"], "ajax-odysseus.png"],
].map(([id, actorIds, identity]) => ({
  id, actorIds, identityReference: `assets/greek-drama/${identity}`,
  reference: `assets/greek-drama/${id}-bow.webp`,
  stem: `greek-${id}-bow`, nativeFacing: "left", poses,
  files: Object.fromEntries(poses.map((pose) =>
    [pose, `assets/combat/greek-${id}-bow-${pose}.webp`],
  )),
}));
const identityOf = (id) => bowIdentities.find((row) => row.actorIds.includes(id));
const clean = (source) => source?.replace(/^\.\//u, "");
export const bowPortraitAssets = bowIdentities.flatMap((row) => [row.reference, ...Object.values(row.files)]);
export const bowCombatIdentities = bowIdentities;

export function bowPortrait(world, id) {
  const identity = identityOf(id);
  return identity && !world?.actors?.[id]?.sleeping &&
    world?.items?.[heroBowItem]?.holder === id && heldItem(world, id) === heroBowItem
    ? identity.reference : null;
}

export function bowCombatArt(id, pose, source) {
  const identity = identityOf(id), file = clean(source);
  return identity && [identity.reference, ...Object.values(identity.files)].includes(file)
    ? identity.files[pose] ?? null : null;
}

export const bowEmbeddedProp = (world, actorId, itemId) =>
  itemId === heroBowItem && Boolean(bowPortrait(world, actorId));
