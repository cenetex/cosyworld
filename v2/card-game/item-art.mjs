export const itemStateAssets = ["assets/lamp-card-doused.webp"];

export function itemStateArt(world, id) {
  return id === "lamp" && world?.items?.lamp?.lit === false
    ? `./${itemStateAssets[0]}`
    : null;
}
