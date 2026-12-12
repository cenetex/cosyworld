import { entryDelays, riseIn } from "./card-entry.mjs";
import { cuePackOpening, finishCardReveal } from "./card-reveal.mjs";
import { cardPlay } from "./cards.mjs";
import { transitionOpenPack } from "./hand-state.mjs";
import { isLockedBox } from "./locked-box.mjs";
import { tableHolder } from "./mystery-view.mjs";
import { createPackOpening, packOrder, revealAnnouncement, tierRank } from "./pack-opening.mjs";
import { isTarotKey, questTier } from "./quest-card.mjs";
import { tableOwner } from "./quest-hand.mjs";
import { cardLevel, levelTier } from "./rarity.mjs";
import { currentActor, people, things } from "./rules.mjs";

export function createPackTable({
  hand, announcement, reducedMotion, sfx,
  getWorld, getSelected, isQuestOpen, isSaveBlocked, isPipPrelude, isTitleShowing,
  placeHere, questEntry, isResidentOffer, cardIsCovered,
  shownHeld, stackEdges, handCard, rememberCards, render, uncover,
  revealHandCard, onOpenPack,
}) {
  // Locks share the pile and fan, but never enter the queue of cards to turn.
  let locks = [];
  const row = () => [...pack.ids, ...locks];
  const pack = createPackOpening({ reduced: () => reducedMotion.matches });
  const packTucked = (id) => pack.state === "closed" && pack.has(id);
  const packKind = (id) => {
    if (isTarotKey(id)) return "tarot";
    if (id === placeHere()) return "place";
    if (people[id]) return "avatar";
    return things[id] ? "item" : "way";
  };
  // A card's real tier, for the order of a Reveal all and the rim of a card
  // face down in an open pack (the one place a covered card's tier shows).
  const packTier = (id) =>
    isTarotKey(id)
      ? questTier(questEntry(id)?.quest ?? { kind: "arcanum", level: 0 }).id
      : levelTier(cardLevel(getWorld(), id)).id;
  const packHolder = (id) => {
    const world = getWorld();
    return isResidentOffer(id) ? tableOwner(id, world, currentActor(world)) : isTarotKey(id) ? null : tableHolder(world, id);
  };
  // The pack, in three moves: tap the stack (open), turn cards (a tap, or
  // Reveal all), Done (settle back). The page only wires them to the card
  // table; pack-opening.mjs decides everything else.
  function packSync(cards, shut, roomLocks = []) {
    const changed = pack.sync(cards.filter((id) => !shut.has(id)), {
      unturned: cardIsCovered,
      kindOf: packKind,
      holderOf: packHolder,
      allowed: !isSaveBlocked() && !isPipPrelude() && !isTitleShowing(),
    });
    locks = pack.state === "none" ? [] : roomLocks;
    hand?.classList.toggle("showing-pack", ["open", "running", "turned"].includes(pack.state));
    return changed;
  }
  const packHand = (cards) =>
    packOrder(cards, row(), packHolder);
  // A pack card's frame: the stack's top shows over its folded edges, the rest
  // are tucked; an open pack shows them all in the row.
  function applyPackFrame(frame, id) {
    const part = pack.frameFor(id),
      button = frame.querySelector(".card");
    if (!part) {
      delete frame.dataset.pack;
      if (locks.includes(id)) frame.hidden = pack.state === "closed";
      return;
    }
    frame.dataset.pack = pack.state === "closed" ? "closed" : "open";
    frame.hidden = !part.shown;
    frame
      .querySelectorAll(":scope > .place-edge")
      .forEach((edge) => edge.remove());
    if (part.top) {
      stackEdges(frame, part.under + locks.length);
      if (locks.length) {
        frame.querySelector(":scope > .place-edge").classList.add("locked-edge");
        const count = part.under + 1;
        button.setAttribute("aria-label",
          `${count} new ${count === 1 ? "card" : "cards"}, ${locks.length} locked. Select to fan out.`);
      }
      button.setAttribute("aria-expanded", "false");
      if (!locks.length && part.under) button.setAttribute("aria-label", `${part.under + 1} closed boxes. Select to open.`);
    } else if (pack.state === "closed") button.removeAttribute("aria-expanded");
  }
  // What the one button asks while the pack owns it: nothing is chosen, or
  // only a held item with no play of its own beside a closed pack.
  const packPrompt = () => {
    const selected = getSelected();
    return !isQuestOpen() &&
      (!selected.length ||
        (pack.state === "closed" &&
          selected.join() === shownHeld().join() &&
          !cardPlay(getWorld(), selected).action))
      ? pack.prompt(cardIsCovered)
      : null;
  };
  // A face-down card in an open pack shows its tier only as a rim glow, from
  // Rare up: no number, name or art, and no `data-level` (a covered card still
  // reads level 1 everywhere else).
  const packTell = (id) =>
    pack.has(id) && (pack.state === "open" || pack.running)
      ? pack.tellFor(id, packTier(id), cardIsCovered(id))
      : null;
  const packTopTier = () =>
    pack.ids
      .map(packTier)
      .reduce((top, tier) => (tierRank(tier) > tierRank(top) ? tier : top), "common");
  function packAnnounce() {
    announcement.textContent = revealAnnouncement(
      pack.ids.length,
      packTopTier(),
      (id) => id.charAt(0).toUpperCase() + id.slice(1),
    );
  }
  // The run's end, whether it played out or was skipped: every turn in flight
  // is finished, the redraw is one, and the button becomes Done.
  function packTurned() {
    packStepAt = performance.now();
    for (const id of pack.ids) finishCardReveal(id);
    rememberCards();
    packAnnounce();
    render();
  }
  const packTurnNow = (id) => uncover(id, { flip: false, batch: true });
  // When the pack last changed what its one button does.
  let packStepAt = -Infinity;
  function openPack() {
    if (!pack.open()) return;
    onOpenPack(transitionOpenPack());
    const frames = row()
      .map((id) => handCard(id)?.closest(".card-frame"))
      .filter((frame) => frame && !frame.hidden);
    entryDelays(frames.length).forEach((delay, i) => {
      if (i) riseIn(frames[i], { delay, reduced: reducedMotion.matches });
    });
    if (!reducedMotion.matches) sfx.card("slide", pack.ids.length);
    revealHandCard(cuePackOpening(hand, reducedMotion.matches) ?? pack.ids[0]);
  }
  function revealAllPack() {
    packStepAt = performance.now();
    pack.revealAll({
      unturned: cardIsCovered,
      tierOf: packTier,
      turn: (id) => {
        uncover(id, { announce: false });
        revealHandCard(id);
      },
      done: packTurned,
    });
    render();
  }
  const skipPack = () => pack.skip({ unturned: cardIsCovered, turnNow: packTurnNow });
  const meetingCard = (id) => {
    const world = getWorld();
    return people[id] && id !== currentActor(world) && cardIsCovered(id) &&
      !isLockedBox(world, id) && !locks.length && pack.ids.every((other) => other === id);
  };
  // A tap on a pack's card: the stack opens; during the run a tap finishes it.
  // An open pack's card is chosen as any card is.
  function packDismiss() {
    if (!["open", "running", "turned"].includes(pack.state)) return;
    if (pack.dismiss({ unturned: cardIsCovered, turnNow: packTurnNow, tierOf: packTier }))
      sfx.card("settle", 3);
  }
  return {
    pack, packTucked, packSync, packHand, applyPackFrame, packPrompt, packTell,
    packSteppedAt: () => packStepAt, openPack, revealAllPack,
    skipPack, meetingCard, packDismiss,
  };
}
