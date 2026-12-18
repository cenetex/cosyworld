import { LANDING, POLYNICES, aetherShade, burialPlace, corpseAt, currentActor, humanAvatarIds } from "./rules.mjs";

const root = "assets/shared/characters";
const shades = new Map(humanAvatarIds.map((id) => [id, `${root}/${id}-shade.webp`]));
const grave = `${root}/grave.webp`;

const AJAX = "greek-ajax";
const frogs = "greek-story-aristophanes-frogs";
const underworldArt = new Map([
  [AJAX, "assets/greek-drama/ajax-shade.webp"],
  [`${frogs}-first`, "assets/greek-drama/aeschylus-shade.webp"],
  [`${frogs}-second`, "assets/greek-drama/euripides-shade.webp"],
]);
export const underworldShadeAssets = [...underworldArt.values()];

export function shadeAppearance(world, id) {
  const actor = world?.actors?.[id];
  if (!actor) return null;
  const viewer = currentActor(world), here = world.actors[viewer]?.place;
  if (corpseAt(world, id, here)) return null;
  const encountered = aetherShade(world, viewer) === id;
  if (actor.fate?.state === "grave" && !encountered) return null;
  if (here === LANDING && actor.place === LANDING && id !== AJAX && underworldArt.has(id)) {
    const returned = world.packs?.["greek-drama"]?.choices?.[`${frogs}-outcome`];
    if (id !== `${frogs}-${returned}`) return "painted";
  }
  if (!encountered && actor.fate?.state !== "shade" && id !== POLYNICES) return null;
  return shades.has(id) || id === AJAX || id === POLYNICES ? "painted" : "spectral";
}

export function underworldShadeArt(world, id) {
  const file = underworldArt.get(id);
  return file && shadeAppearance(world, id) === "painted" ? `./${file}` : undefined;
}

// Death inverts the world: to a fresh shade, the dead stand solid and the
// living, with the body they left, have become fog.
export const viewerIsShade = (world) =>
  world?.actors?.[currentActor(world)]?.fate?.state === "shade";

export function seenAs(world, id) {
  if (!viewerIsShade(world)) return shadeAppearance(world, id);
  const state = world.actors?.[id]?.fate?.state;
  if (corpseAt(world, id, world.actors[currentActor(world)]?.place)) return "spectral";
  return state === "shade" || state === "grave" ? null : "spectral";
}

// A fresh shade standing where their body lies sees that body too, prone in the fog.
export function ownBodyHere(world, place) {
  const id = currentActor(world);
  return viewerIsShade(world) && world.actors[id].place === place && burialPlace(world, id) === place ? id : null;
}

export function showShade(image, world, id) {
  const appearance = seenAs(world, id);
  if (appearance) image.dataset.shade = appearance;
  else delete image.dataset.shade;
}

export const playerShadeAssets = [...shades.values()];
export const playerFateArtAssets = [...playerShadeAssets, ...underworldShadeAssets, grave];

export function playerShadeArt(world, id) {
  const file = shades.get(id);
  return file && (world?.actors?.[id]?.fate?.state === "shade" || aetherShade(world, currentActor(world ?? {})) === id) ? `./${file}` : undefined;
}
export const playerGraveArt = (world, id) =>
  shades.has(id) && world?.actors?.[id]?.fate?.state === "grave" && aetherShade(world, currentActor(world)) !== id ? `./${grave}` : undefined;
