import { imageUrl } from "./images.mjs";
import { FARE, FAR_BANK, crossings, currentActor, nameOf, packMedia, wildernessSpread } from "./rules.mjs";

function expedition(deal) {
  const crossing = crossings.find(({ id }) => id === deal.lock);
  const carving = crossing?.scenery?.carving;
  if (!carving) return false;
  const choices = [
    ["Opening room", nameOf(deal.room), packMedia(deal.room, "backdrop")],
    ["Lock", crossing.scenery.cardName, deal.unlocked ? carving.open : carving.shut],
    ["Prize", nameOf(deal.prize), packMedia(deal.prize)],
  ];
  const key = nameOf(deal.key);
  const message = deal.unlocked ? "The passage stands open." : deal.monster
    ? `The ${key} opens the door. ${nameOf(deal.monster)} carries it between the clearings.`
    : `The ${key} opens the door. Search ${nameOf(deal.otherRoom)}.`;
  return { title: "Wilderness expedition", choices, message };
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
  const preview = action.phase === "pay-ferry" ? fare() : deal?.atDoor && expedition(deal);
  if (!preview) return null;
  const cards = document.createElement("div");
  cards.dataset.wildernessSpread = "";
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
  return shownText(preview.message);
}
