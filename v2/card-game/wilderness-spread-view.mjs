import { woodlandClue } from "./world/wilderness-spread.mjs";
import { imageUrl } from "./images.mjs";
import { FARE, FAR_BANK, currentActor, nameOf, packMedia, theName, wildernessSpread } from "./rules.mjs";

export function wildernessNote(world, actor, card) {
  const spread = world.wilderness?.active?.[actor]?.spread;
  if (!spread || !card || ![world.actors[actor].place, spread.key, spread.monster].includes(card)) return "";
  return woodlandClue(world, actor);
}

function expedition(deal) {
  return {
    title: "Wilderness expedition",
    choices: [["Level 1", `Find ${theName(deal.prize)}`, packMedia(deal.prize)]],
  };
}

function fare() {
  return {
    title: "Underworld ferry",
    choices: [
      ["Destination", nameOf(FAR_BANK), packMedia(FAR_BANK, "backdrop")],
      ["Fare", nameOf(FARE), packMedia(FARE)],
    ],
    message: "Crossing spends the Obols. The return boat is free.",
  };
}

export function travelPreview(world, action, heading, shownText) {
  if (!action || action.actor !== currentActor(world)) return null;
  const deal = action.phase === "enter" && wildernessSpread(world, action.actor);
  const preview = action.phase === "pay-ferry" ? fare() : deal?.atDoor && !deal.claimed && expedition(deal);
  if (!preview) return null;
  const cards = document.createElement("div");
  cards.dataset.wildernessSpread = action.phase;
  cards.setAttribute("role", "group");
  cards.setAttribute("aria-label", preview.title);
  for (const [role, title, art] of preview.choices) {
    const card = document.createElement("figure");
    const img = document.createElement("img");
    img.alt = "";
    img.src = imageUrl(art, "card");
    const caption = document.createElement("figcaption");
    const kind = document.createElement("small");
    kind.textContent = role;
    const name = document.createElement("strong");
    name.textContent = shownText(title);
    caption.append(kind, name);
    card.append(img, caption);
    cards.append(card);
  }
  heading.before(cards);
  return preview.message
    ? { note: shownText(preview.message) }
    : { objective: shownText(preview.choices[0].slice(0, 2).join(": ")) };
}
