// The character sheet keeps distant memories. Only local requests and calls appear in hand.
import { questEntryKey } from "./card-entry.mjs";
import { imageUrl } from "./images.mjs";
import { LOCKED_BACK } from "./locked-box.mjs";
import { tableHolder } from "./mystery-view.mjs";
import { assistCard, ownerCard, offerWords, questTier } from "./quest-card.mjs";
import { assistOffer, assistOffers, questFor, toldWant, revealed, entityActive, people, places, knowsFact, placeFactId, questFactId, callTeller, ownerWant, recalled } from "./rules.mjs";

export function tableQuest(world, viewer, owner, offer = assistOffer(world, viewer, owner)) {
  if (offer && !people[owner] && offer.want.step?.verb !== "lay")
    return { id: `offer:${owner}`, owner, quest: assistCard(world, viewer, offer) };
  const want = ownerWant(world, owner),
    item = places[owner] && world.actors[viewer]?.place === owner && world.placeCard?.[owner];
  if (item)
    return { id: `offer:${owner}`, owner, quest: knowsFact(world, viewer, placeFactId(owner, item)) ? ownerCard(world, viewer, owner) : null };
  if (offer)
    return { id: `offer:${owner}`, owner, quest: ownerCard(world, viewer, owner) || assistCard(world, viewer, offer) };
  if (
    !people[owner] ||
    owner === viewer ||
    !entityActive(world, owner) ||
    !revealed(world, owner, want) ||
    !questFor(world, owner, want)
  )
    return null;
  const quest = toldWant(world, viewer, owner) ? ownerCard(world, viewer, owner) : null;
  return { id: `offer:${owner}`, owner, quest };
}

function callSource(world, viewer, owner) {
  const teller = callTeller(world, viewer, owner);
  if (teller) return { beside: teller, heardFrom: teller };

  const want = ownerWant(world, owner), here = world.actors[viewer]?.place;
  if (want?.step?.verb !== "call" || !here || world.actors[owner]?.place === here) return null;
  const memory = world.knowledge?.known?.[viewer]?.[questFactId(owner, want)];
  if (memory?.teller !== owner || here !== want.target) return null;
  return { beside: here, atCall: true };
}

// Revealing an owner changes the list even without a new turn.
export function createQuestTable() {
  let last;
  return (world, viewer, ids) => {
    const key = JSON.stringify([viewer, world.revision, ids]);
    if (last?.world !== world || last.key !== key)
      last = { world, key, table: tableQuests(world, viewer, ids, { memories: false }) };
    return last.table;
  };
}

export function tableQuests(world, viewer, ids, { memories = true } = {}) {
  const offers = new Map(assistOffers(world, viewer).map((offer) => [offer.source, offer]));
  const local = ids.map((owner) => tableQuest(world, viewer, owner, offers.get(owner) ?? null)).filter(Boolean);
  const remote = Object.keys(world.actors).flatMap((owner) => {
    if (ids.includes(owner)) return [];
    const source = callSource(world, viewer, owner);
    if (!source || !ids.includes(source.beside)) return [];
    const { beside, ...provenance } = source;
    const table = tableQuest(world, viewer, owner, null);
    return table?.quest ? [{ ...table, beside, quest: { ...table.quest, ...provenance } }] : [];
  });
  if (!memories) return [...local, ...remote];
  const placed = new Set([...ids, ...remote.map((table) => table.owner)]);
  const away = rememberedQuests(world, viewer)
    .filter((quest) => !placed.has(quest.offer))
    .map((quest) => ({ id: `offer:${quest.offer}`, owner: quest.offer, beside: viewer, quest }));
  return [...local, ...remote, ...away];
}

export function notBehindOwners(quests, tableHand) {
  const table = quests.some((q) => q.from?.startsWith("quest:from:")) ? tableHand() : [];
  const shown = (q) => (t) => q.from === `quest:from:${t.owner}` && t.quest && questEntryKey(t.quest) === questEntryKey(q);
  return quests.filter((q) => q.seals !== undefined || !table.some(shown(q)));
}

const awayBeside = (world, viewer, owner) =>
  ![world.actors[owner]?.place, owner].includes(world.actors[viewer]?.place) &&
  rememberedQuests(world, viewer).some((quest) => quest.offer === owner) ? viewer : null;
export const tableOwner = (id, world = null, viewer = null) => {
  const owner = id.slice("offer:".length);
  return (world && (callSource(world, viewer, owner)?.beside || awayBeside(world, viewer, owner))) || owner;
};

export function besideOwners(cards, entries, world, inPack = () => false) {
  const hand = [...cards];
  for (const { id, owner, beside = owner, quest } of entries) {
    let at = hand.indexOf(beside) + 1;
    if (!at) continue;
    if (!quest || owner !== beside || hand[at]?.startsWith("fate:"))
      while (at < hand.length && !inPack(hand[at]) && tableHolder(world, hand[at]) === beside) at++;
    hand.splice(at, 0, id);
  }
  return hand;
}

const downWords = (view, owner) =>
  `${view.name(owner, "Someone")}'s quest, face down until ${places[owner] ? "your next play here" : "you talk"}`;

export function tableBack(id, view) {
  const owner = tableOwner(id),
    frame = document.createElement("div"),
    card = document.createElement("button"),
    back = document.createElement("img");
  frame.className = "card-frame want-frame";
  Object.assign(frame.dataset, { want: "locked", questId: id, raised: "false", holder: owner });
  frame.hidden = !view.fanned;
  card.className = "card want-card";
  card.type = "button";
  card.disabled = view.blocked;
  Object.assign(card.dataset, { questId: id, questEntry: `locked:${owner}`, unrevealed: "true", picked: "false" });
  card.setAttribute("aria-pressed", "false");
  card.setAttribute("aria-label", downWords(view, owner));
  Object.assign(back, { className: "card-back", src: imageUrl(LOCKED_BACK, "card"), alt: "", draggable: false });
  card.append(back);
  card.addEventListener("click", view.tap);
  frame.append(card);
  return frame;
}

const faceArt = (quest, art, covered) =>
  covered
    ? art.back(quest.target)
    : quest.kind === "item"
      ? art.thing(quest.target)
      : quest.kind === "place"
        ? art.place(quest.target)
        : art.portrait(quest.target);

export function syncTableFold(fold, world, table, view) {
  const quest = table?.quest;
  fold.hidden = !table || view.fanned;
  if (!table) return;
  fold.dataset.face = quest ? "up" : "down";
  const src = quest
    ? faceArt(quest, view.art, view.covered(quest))
    : LOCKED_BACK;
  fold.style.setProperty("--card-back", `url("${imageUrl(src, "card")}")`);
  if (quest)
    fold.style.setProperty(
      "--tier-color",
      questTier(quest, world, view.known).color,
    );
  else fold.style.removeProperty("--tier-color");
  fold.setAttribute(
    "aria-label",
    quest ? `${offerWords(quest, view.known)}. Open it.` : downWords(view, table.owner),
  );
}

export function questPile({ actor, own, table, picked, selected, expanded, listener, dreams = [] }) {
  const groups = new Map();
  if (own.length) groups.set(actor, [...own]);
  for (const { id, beside, owner } of table) {
    const holder = beside ?? owner;
    if (!groups.has(holder)) groups.set(holder, []);
    groups.get(holder).push(id);
  }
  const automatic = table.find(t => t.id === listener || t.quest?.atCall);
  const chosen = [...groups.keys()].find(owner => groups.get(owner).includes(picked));
  const visible = [...expanded, ...selected].reverse().find(owner => expanded.has(owner) && groups.has(owner));
  const holder = chosen ?? visible ?? automatic?.beside ?? automatic?.owner;
  const ids = groups.get(holder) ?? [];
  const front = chosen ? picked : !visible && automatic ? automatic.id : ids[0];
  return (id) => {
    const dream = dreams.includes(id);
    const shown = dreams.length ? dream : id === front;
    return {
      kind: "quest", chosen: id === picked, open: dream, top: shown, shown,
      under: shown && !dream ? ids.length - 1 : 0,
      next: shown && !dream && ids.length > 1 ? ids[(ids.indexOf(id) + 1) % ids.length] : null,
    };
  };
}
export function rememberedQuests(world, viewer) {
  return recalled(world, viewer).flatMap((id) => {
    const owner = world.knowledge?.facts?.[id]?.source?.actorId;
    const card = owner && world.placeCard?.[owner];
    const want = owner && !card && ownerWant(world, owner);
    const live = card ? id === placeFactId(owner, card) : Boolean(want) && id === questFactId(owner, want);
    const shown = live && knowsFact(world, viewer, id) && ownerCard(world, viewer, owner);
    return shown ? [shown] : [];
  }).reverse();
}
