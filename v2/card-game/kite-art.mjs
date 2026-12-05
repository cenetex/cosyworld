import { factions, factionStanding } from "./faction.mjs";
import { rootHolder } from "./world/items.mjs";

export const kitePalette = {
  "greek-thebans": "theban",
  "greek-athenians": "attic",
  "greek-argives": "argive",
  "greek-spartans": "spartan",
  "greek-creons-thebes": "royal",
  "greek-house-of-oedipus": "oedipus",
};
export const kiteAssets = Object.values(kitePalette).map(
  (color) => `assets/shared/items/kite-${color}.webp`,
);

export function kiteFaction(world) {
  if (!world?.items?.kite) return null;
  const holder = rootHolder(world, "kite");
  if (!world.actors?.[holder]) return null;
  return factions()
    .filter((faction) => kitePalette[faction.id])
    .map((faction) => ({ faction, trust: factionStanding(world, faction, holder) }))
    .filter(({ trust }) => trust > 0)
    .sort((a, b) => b.trust - a.trust || a.faction.id.localeCompare(b.faction.id))[0]?.faction ?? null;
}

export function kiteArt(world, id) {
  if (id !== "kite") return null;
  const faction = kiteFaction(world);
  return faction ? `./assets/shared/items/kite-${kitePalette[faction.id]}.webp` : null;
}
