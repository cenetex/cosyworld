import { imageUrl } from "./images.mjs";
import { crossings, currentActor, nameOf, packMedia, wildernessSpread } from "./rules.mjs";

export function showWildernessSpread(deal, enter, enterLabel = "Enter wilderness") {
  const crossing = crossings.find(({ id }) => id === deal.lock);
  const carving = crossing?.scenery?.carving;
  if (!carving) return false;
  const dialog = document.createElement("dialog");
  dialog.dataset.wildernessSpread = "";
  dialog.setAttribute("aria-label", "Wilderness expedition");

  const cards = document.createElement("div");
  const choices = [
    ["Opening room", nameOf(deal.room), packMedia(deal.room, "backdrop")],
    ["Lock", crossing.scenery.cardName, deal.unlocked ? carving.open : carving.shut],
    ["Prize", nameOf(deal.prize), packMedia(deal.prize)],
  ];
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
  const key = nameOf(deal.key);
  clue.textContent = deal.unlocked ? "The passage stands open." : deal.monster
    ? `The ${key} opens the door. ${nameOf(deal.monster)} carries it between the clearings.`
    : `The ${key} opens the door. Search ${nameOf(deal.otherRoom)}.`;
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
    if (action.phase === "enter" && world.revision === revision) {
      const spread = wildernessSpread(world, currentActor(world));
      if (spread?.atDoor) {
        const label = action.kind === "accompany" ? `Enter with ${nameOf(action.target)}` : "Enter wilderness";
        const enter = () => {
          if (currentActor(getWorld()) === action.actor && getWorld().revision === revision) commit(action, revision, renderedAt);
        };
        if (showWildernessSpread(spread, enter, label)) return;
      }
    }
    commit(action, revision, renderedAt);
  };
}
