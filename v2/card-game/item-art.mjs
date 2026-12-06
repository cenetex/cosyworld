import { kiteArt, kiteAssets } from "./kite-art.mjs";

export const itemStateAssets = ["assets/lamp-card-doused.webp", ...kiteAssets];

export function itemStateArt(world, id) {
  return kiteArt(world, id) || (id === "lamp" && world?.items?.lamp?.lit === false
    ? `./${itemStateAssets[0]}`
    : null);
}
