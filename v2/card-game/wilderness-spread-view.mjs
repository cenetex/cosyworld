import { imageUrl } from "./images.mjs";
import { FARE, FAR_BANK, crossings, currentActor, nameOf, packMedia, wildernessSpread } from "./rules.mjs";

export function showWildernessSpread(deal, enter, enterLabel = "Enter wilderness") {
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
  return showSpread("Wilderness expedition", choices, message, enter, enterLabel);
}

function showFare(enter) {
  return showSpread("Underworld ferry", [
    ["Destination", nameOf(FAR_BANK), packMedia(FAR_BANK, "backdrop")],
    ["Fare", nameOf(FARE), packMedia(FARE)],
  ], "The Obols scatter as you cross. The return boat is free.", enter, "Pay and cross");
}

function showSpread(title, choices, message, enter, enterLabel) {
  const dialog = document.createElement("dialog");
  dialog.dataset.wildernessSpread = "";
  dialog.setAttribute("aria-label", title);

  if (choices.length === 2) dialog.dataset.ferry = "";
  const cards = document.createElement("div");
  for (const [role, title, art] of choices) {
    const card = document.createElement("figure");
    const img = document.createElement("img");
    img.alt = "";
    img.src = imageUrl(art, "card");
    const caption = document.createElement("figcaption");
    const kind = document.createElement("small");
    kind.textContent = role;
    const name = document.createElement("strong");
    name.textContent = title;
    caption.append(kind, name);
    card.append(img, caption);
    cards.append(card);
  }

  const clue = document.createElement("p");
  clue.textContent = message;
  const actions = document.createElement("form");
  actions.method = "dialog";
  for (const [value, label] of [["back", "Back"], ["enter", enterLabel]]) {
    const button = document.createElement("button");
    button.value = value;
    button.textContent = label;
    actions.append(button);
  }
  dialog.append(cards, clue, actions);
  dialog.addEventListener("close", () => {
    const confirmed = dialog.returnValue === "enter";
    dialog.remove();
    if (confirmed) enter();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  actions.lastElementChild.focus();
  return true;
}

export function previewWildernessEntry(getWorld, commit) {
  return (action, revision, renderedAt) => {
    const world = getWorld();
    const enter = () => {
      const latest = getWorld();
      if (currentActor(latest) === action.actor && latest.revision === revision) commit(action, revision, renderedAt);
    };
    if (action.phase === "pay-ferry") {
      if (world.revision === revision && currentActor(world) === action.actor) showFare(enter);
      return;
    }
    if (action.phase === "enter" && world.revision === revision) {
      const spread = wildernessSpread(world, currentActor(world));
      if (spread?.atDoor) {
        const label = action.kind === "accompany" ? `Enter with ${nameOf(action.target)}` : "Enter wilderness";
        if (showWildernessSpread(spread, enter, label)) return;
      }
    }
    commit(action, revision, renderedAt);
  };
}
