import { POLYNICES_GRAVE, polynicesRitual } from "./world/polynices-ritual.mjs";
import { itemLevelOf, levelOf, things, levelTier, humanAvatarIds } from "./rules.mjs";

export const itemLevel = (id, world = null) =>
  world
    ? Math.max(itemLevelOf(world, id), world.items?.[id]?.level ?? 0)
    : things[id]?.startLevel || 1;
export const cardLevel = (world, id) => {
  if (id === POLYNICES_GRAVE && world.packs?.["greek-drama"]?.flags?.["greek-polynices-anointed"])
    return polynicesRitual(world).level;
  return Object.hasOwn(things, id) ? itemLevel(id, world) : levelOf(world, id);
};

export { levelTier };
export const rarityColor = (level) => levelTier(level).color;

const numerals = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];
export function romanLevel(level) {
  if (!Number.isSafeInteger(level) || level < 0) return "";
  if (level === 0) return "N";
  return numerals
    .map(([value, glyph]) => {
      const count = Math.floor(level / value);
      level %= value;
      return glyph.repeat(count);
    })
    .join("");
}
export const blankLevel = (id, level) =>
  level === 0 && humanAvatarIds.includes(id);
export const shownLevel = (id, level) =>
  blankLevel(id, level) ? "" : romanLevel(level);
