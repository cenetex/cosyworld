import { humanAvatarIds } from "./human-cast.mjs";

const root = "assets/shared/characters";
const shades = new Map(humanAvatarIds.map((id) => [id, `${root}/${id}-shade.webp`]));
const grave = `${root}/grave.webp`;

export const playerShadeAssets = [...shades.values()];
export const playerFateArtAssets = [...playerShadeAssets, grave];

export function playerShadeArt(world, id) {
  const file = shades.get(id);
  return file && world?.actors?.[id]?.fate?.state === "shade" ? `./${file}` : undefined;
}
export const playerGraveArt = (world, id) =>
  shades.has(id) && world?.actors?.[id]?.fate?.state === "grave" ? `./${grave}` : undefined;
