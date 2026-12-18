// Cosmetic portraits use the traveler's upgrades; local worlds retain that set.
// Revealed tarot belongs to the same set, shared across local travelers.
import { humanAvatar } from "./rules.mjs";

export const scarfItemId = (actor) => `forest-scarf-${actor}`;

// A world from before upgrades shows the scarf only while its traveler holds
// their own scarf: each scarf portrait paints that traveler's colour.
export const holdsScarf = (world, actor) =>
  Boolean(actor) && world?.items?.[scarfItemId(actor)]?.holder === actor;

export const scarfPortrait = (actor) =>
  `assets/shared/characters/${actor}-scarf.png`;

// The portrait each cosmetic upgrade paints, in order of preference.
const PORTRAITS = { scarf: scarfPortrait };

export const upgradesOf = (world, actor) =>
  world?.actors?.[actor]?.upgrades || [];

// The relative image path for a shared traveler, or null for anyone else.
export function avatarImage(world, actor) {
  const avatar = humanAvatar(actor);
  if (!avatar) return null;
  const has = upgradesOf(world, actor);
  const upgrade = Object.keys(PORTRAITS).find((id) => has.includes(id));
  if (upgrade) return PORTRAITS[upgrade](actor);
  return holdsScarf(world, actor) ? scarfPortrait(actor) : avatar.image;
}
