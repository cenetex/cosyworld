import { corpseAt, currentActor } from "./rules.mjs";
import { shadeAppearance } from "./player-fate-art.mjs";

export function harborTable($, { getWorld, known, canPlay, syncLayering, reveal }) {
  const stage = $("stage"), hand = $("hand"), figures = $("cast");
  const dialogue = document.querySelector(".dialogue");
  const panel = dialogue.querySelector("[data-harbor-story]");
  const line = panel.firstElementChild, action = panel.lastElementChild;
  let links;
  let pairs = new Map(), picked, current, expanded, reading, hoveredCard;
  const focus = (id = picked) => {
    const pair = pairs.get(id);
    if (current === pair) return;
    for (const node of current ?? []) node.removeAttribute("data-harbor-focus");
    for (const node of pair ?? []) node.setAttribute("data-harbor-focus", "");
    current = pair;
  };
  function clearHover() {
    if (hoveredCard) delete hoveredCard.dataset.hovered;
    hoveredCard = null;
    focus();
  }
  for (const el of [hand, $("settings-hand")]) {
    el.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse") return;
      const card = event.target.closest(".card");
      if (card === hoveredCard) return;
      clearHover();
      if (card) (hoveredCard = card).dataset.hovered = "true";
      if (el === hand && card) focus(card.dataset.card);
    });
    el.addEventListener("pointerleave", clearHover);
  }
  hand.addEventListener("focusin", e => focus(e.target.dataset.card));
  hand.addEventListener("focusout", () => focus());
  figures.addEventListener("pointerover", e => {
    const id = e.target.closest("[data-harbor-person]")?.dataset.avatar;
    if (id && pairs.has(id)) {
      focus(id);
      if (e.pointerType === "mouse") reveal(id);
    }
  });
  figures.addEventListener("pointerleave", () => focus());
  figures.addEventListener("click", e => {
    const pair = pairs.get(e.target.closest("[data-harbor-person]")?.dataset.avatar);
    if (!pair || !canPlay()) return;
    e.stopPropagation();
    pair[0].click();
  });
  line.onclick = () => {
    reading = getWorld().revision;
    panel.hidden = true;
    $("dialogue-advance").focus();
  };
  action.onclick = () => {
    if (!canPlay() || stage.matches("[data-shore-meeting], [data-shore-walking], [data-combat]")) return;
    hand.querySelector('[data-card="greek-harbor"]')?.click();
  };

  function render(selected, reviewing) {
    const harbor = document.body.hasAttribute("data-harbor");
    if (harbor !== expanded) {
      if (harbor) {
        links = [...document.querySelectorAll(".top-actions a")];
        $("world-menu").append(...links);
      }
      else if (expanded) $("toolbar-menu-button").before(...links);
      expanded = harbor;
    }
    if (!harbor && !pairs.size && panel.hidden) return;
    for (const [, figure] of pairs.values()) {
      figure.removeAttribute("data-harbor-person");
    }
    pairs = new Map();
    panel.hidden = true;
    picked = null;
    const world = getWorld(), actor = currentActor(world);
    if (!harbor || reviewing || stage.matches("[data-combat], [data-blind], [data-sleep]")) return focus();
    for (const figure of figures.querySelectorAll('.portrait[aria-hidden="false"]:not([data-removing], .departed)')) {
      const id = figure.dataset.avatar;
      const card = hand.querySelector(`.card.avatar[data-card="${id}"][data-unrevealed="false"]`);
      if (!card || card.closest("[hidden]") || !known(id) || world.actors[id]?.place !== "greek-harbor" ||
          corpseAt(world, id, "greek-harbor") || shadeAppearance(world, id)) continue;
      pairs.set(id, [card, figure]);
      figure.setAttribute("data-harbor-person", "");
    }
    const resting = document.body.hasAttribute("data-harbor-rest");
    picked = resting ? null : selected.at(-1);
    focus();
    if (!resting || !pairs.has(actor) || world.actors[actor].sleeping || $("settings-screen").open) return;
    const arrival = $("speech-row").hasAttribute("data-harbor-arrival");
    const empty = $("speech-row").hidden;
    if ((!arrival && !empty) || !$("action-beat").hidden || !$("reply-status").hidden || reading === world.revision) return;
    const name = pairs.get(actor)[1].ariaLabel;
    line.textContent = arrival || !world.turn ? name + " steps ashore." : "Wine-Dark Harbor";
    line.disabled = empty;
    line.title = empty ? "" : "Read the full arrival";
    panel.hidden = dialogue.hidden = false;
    syncLayering();
  }
  return { render, clearHover };
}
