import { levelTier, tiers } from "./level-tiers.mjs";
import { homeOf } from "./world/home.mjs";

const actor = "greek-tiresias";
const roles = ["neutral", "happy", "sad", "strike", "brace", "hit", "sleep"];
const fight = { attack: "strike", guard: "brace", hit: "hit" };
const root = "assets/greek-drama/tiresias-";
const art = Object.fromEntries(
  tiers.map(({ id }) => [
    id,
    Object.fromEntries(roles.map((role) => [role, `${root}${id}-${role}.png`])),
  ]),
);
const sources = new Map(
  Object.entries(art).flatMap(([tier, poses]) =>
    Object.values(poses).map((file) => [file, tier]),
  ),
);

export const tiresiasPortraitAssets = Object.values(art).flatMap(Object.values);
export const tiresiasSleepAssets = Object.values(art).map(
  (poses) => poses.sleep,
);
export const tiresiasCombatAssets = Object.values(art).flatMap((poses) =>
  Object.values(fight).map((role) => poses[role]),
);

export const tiresiasRoadPortrait = `${root}exile.webp`;
export const hasTierArt = (id) => id === actor;
export function tiresiasTravels(world, id) {
  const place = world?.actors?.[id]?.place;
  return id === actor && Boolean(place) && place !== homeOf(id, world);
}
export const tiresiasArt = (id, level = 0, role = "neutral") =>
  id === actor ? (art[levelTier(level).id]?.[role] ?? null) : null;

export function tiresiasCombatArt(id, pose, source) {
  const tier = sources.get(source?.replace(/^\.\//u, ""));
  return id === actor && tier && fight[pose] ? art[tier][fight[pose]] : null;
}
