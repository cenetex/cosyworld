import { aetherShade } from "./world/aether.mjs";
import { currentActor, humanAvatarIds } from "./rules.mjs";

const root = "assets/shared/characters";
const shades = new Map(humanAvatarIds.map((id) => [id, `${root}/${id}-shade.webp`]));
const grave = `${root}/grave.webp`;

export const playerShadeAssets = [...shades.values()];
export const playerFateArtAssets = [...playerShadeAssets, grave];

export function playerShadeArt(world, id) {
  const file = shades.get(id);
  return file && (world?.actors?.[id]?.fate?.state === "shade" || aetherShade(world, currentActor(world ?? {})) === id) ? `./${file}` : undefined;
}
export const playerGraveArt = (world, id) =>
  shades.has(id) && world?.actors?.[id]?.fate?.state === "grave" && aetherShade(world, currentActor(world)) !== id ? `./${grave}` : undefined;
