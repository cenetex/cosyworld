import { people } from "./rules.mjs";

export function harborOrder(cards, traveler) {
  const order = [traveler, "fate-death", "greek-shipmaster", "greek-rhapsode", "fate-blind"];
  const rank = id => !people[id] ? 20 : order.includes(id) ? order.indexOf(id) : 10;
  return cards.toSorted((a, b) => rank(a) - rank(b));
}

export function tableHover($) {
  let hoveredCard = null;
  const clearHover = () => { if (hoveredCard) { delete hoveredCard.dataset.hovered; hoveredCard = null; } };
  const hoverCard = (event) => {
    if (event.pointerType !== "mouse") return;
    const card = event.target.closest(".card");
    if (card === hoveredCard) return;
    clearHover();
    if (card) (hoveredCard = card).dataset.hovered = "true";
  };
  for (const id of ["hand", "settings-hand"]) {
    $(id)?.addEventListener("pointermove", hoverCard);
    $(id)?.addEventListener("pointerleave", clearHover);
  }
  return clearHover;
}
