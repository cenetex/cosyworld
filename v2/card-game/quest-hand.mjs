import { questEntryKey } from "./card-entry.mjs";
import { holderOffers, tarotInstruction, arcanaCards } from "./rules.mjs";
import { assistCard, offerWords, ownerCard, questTier } from "./quest-card.mjs";
import { talkCard } from "./rules.mjs";
import { nameOf, things, assistOffer, assistOffers, questFor, toldWant, revealed, entityActive, people, places, knowsFact, placeFactId, questFactId, callTeller, ownerWant, recalled } from "./rules.mjs";

export function questReminder(world, viewer, id, known) {
  if (id === viewer || !known(id) || (!things[id] && !people[id])) return "";
  for (const quest of rememberedQuests(world, viewer)) {
    const { offer, target, step, heardFrom } = quest;
    if (!people[offer] || !known(offer) || !known(target) || quest.completed ||
        !(offer === id || target === id || heardFrom === id || step?.to === id || step?.items?.includes(id))) continue;
    const words = offerWords(heardFrom && !known(heardFrom) ? { ...quest, heardFrom: null } : quest, known);
    return step?.verb === "trade" && offer !== id ? `${nameOf(offer)} · ${words}` : words;
  }
  return "";
}

export function questFan(quest) {
  const layers = quest.assisting ? quest.required - quest.seals : quest.layers;
  if (quest.phase === "personal") return { depth: 1 };
  if (quest.phase !== "helping" || !layers) return { layers, depth: layers };
  return { layers, depth: Math.min(4, layers), seals: `${quest.seals}/${quest.required}` };
}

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
  if (!revealed(world, owner, want, viewer))
    return { id: `offer:${owner}`, owner, quest: {
      key: `locked:${owner}`, actor: viewer, offer: owner, target: owner, kind: "person", face: "locked", locked: true, needsTrust: true,
    } };
  const quest = toldWant(world, viewer, owner) ? ownerCard(world, viewer, owner) : null;
  // Only a current request can have a face-down Talk preview.
  if (!quest && !world.actors[owner]?.want) return null;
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

// A person here with something for the viewer shows one face-down card
// (world/talk-cards.mjs); revealing it plays the exchange. A face-down
// request already is that card, so it only takes the lock.
export function revealCards(world, viewer, ids, requests) {
  const here = world.actors[viewer]?.place;
  const lockedFace = (id, owner, lock) => ({
    key: id, actor: viewer, offer: owner, target: owner, kind: "person", talk: "locked", lock,
  });
  return ids.filter((id) => people[id] && id !== viewer && world.actors[id]?.place === here && entityActive(world, id))
    .flatMap((owner) => {
      const { state, lock } = talkCard(world, viewer, owner);
      if (state === "none") return [];
      const request = requests.find((r) => r.owner === owner && !r.quest);
      if (request) return lock ? [{ ...request, quest: lockedFace(request.id, owner, lock) }] : [request];
      const id = `offer:${owner}:talk`;
      return [{ id, owner, beside: owner, quest: lock ? lockedFace(id, owner, lock) : null }];
    });
}

export function createQuestTable(readInstruction) {
  let last;
  return (world, viewer, ids, { talksOnly = false } = {}) => {
    const key = JSON.stringify([viewer, world.revision, ids, talksOnly]);
    if (last?.world !== world || last.key !== key) {
      const requests = tableQuests(world, viewer, ids, { memories: false, readInstruction });
      const reveals = revealCards(world, viewer, ids, requests);
      const faceDown = new Set(reveals.map((r) => r.owner));
      const fresh = [], rest = [];
      for (const entry of requests) {
        const { owner, quest } = entry;
        if (!quest && people[owner] && (faceDown.has(owner) || ids.includes(owner))) continue;
        const want = quest && !quest.holderCard && ownerWant(world, owner);
        const learned = want && world.knowledge?.known?.[viewer]?.[questFactId(owner, want)];
        if (learned?.learnedTurn === world.turn && learned.teller === owner) fresh.push(entry);
        else rest.push(entry);
      }
      last = { world, key, table: talksOnly ? reveals : [...fresh, ...rest, ...reveals] };
    }
    return last.table;
  };
}

export function tableQuests(world, viewer, ids, { memories = true, readInstruction = text => text } = {}) {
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
  const placed = new Set([...ids, ...remote.map((table) => table.owner)]);
  const away = rememberedQuests(world, viewer).flatMap(quest => {
    const owner = quest.offer;
    if (placed.has(owner) || (!memories && !offers.has(owner))) return [];
    const beside = memories ? viewer : reminderAnchor(quest, viewer, id => ids.includes(id));
    return beside ? [{ id: `offer:${owner}`, owner, beside, quest }] : [];
  });
  const tarots = holderOffers(world, viewer).map(({ holder, card }) => {
    const number = arcanaCards[card].number;
    const id = `offer:${holder}:${card}`;
    return { id, owner: holder, beside: ids.includes(holder) ? holder : viewer, quest: {
      key: id, actor: viewer, offer: holder, target: holder, kind: "person", level: number,
      holderCard: card, instruction: readInstruction(tarotInstruction(world, viewer, number, 0)),
    } };
  });
  return [...tarots, ...local, ...remote, ...away];
}

export function notBehindOwners(quests, tableHand) {
  const table = quests.some((q) => q.from?.startsWith("quest:from:")) ? tableHand() : [];
  const shown = (q) => (t) => q.from === `quest:from:${t.owner}` && t.quest && questEntryKey(t.quest) === questEntryKey(q);
  return quests.filter((q) => q.seals !== undefined || !table.some(shown(q)));
}

const reminderAnchor = (quest, viewer, here) =>
  [quest.target, quest.heardFrom].find(id => id && id !== viewer && here(id));

export const tableOwner = (id, world = null, viewer = null, entry = null) => {
  if (entry?.beside) return entry.beside;
  const owner = id.slice("offer:".length);
  if (!world || entry) return owner;
  const here = world.actors[viewer]?.place;
  if (!here || world.actors[owner]?.place === here) return owner;
  const call = callSource(world, viewer, owner);
  if (call) return call.beside;
  const quest = rememberedQuests(world, viewer).find(q => q.offer === owner);
  return quest && reminderAnchor(quest, viewer, key => key === here ||
    world.actors[key]?.place === here || world.items[key]?.holder === viewer || world.items[key]?.holder === here) || owner;
};

export function besideOwners(cards, entries) {
  const hand = [...cards];
  for (const { id, owner, beside = owner, quest } of entries) {
    const at = hand.indexOf(beside);
    if (at >= 0) hand.splice(at + (quest?.face === "offered" ? 1 : 0), 0, id);
  }
  return hand;
}

export function previewRequest(entry, actor) {
  if (entry.quest) return entry;
  const { id, owner } = entry;
  return { ...entry, quest: {
    key: id, offer: owner, actor, kind: places[owner] ? "place" : "person", target: owner, unheard: true,
  } };
}

export function syncTableFold(fold, world, table, known, fanned) {
  const quest = table?.quest;
  fold.hidden = !table || fanned;
  if (!table) return;
  fold.dataset.face = quest?.talk === "locked" || quest?.face === "locked" ? "locked"
    : quest?.holderCard ? "invitation" : quest ? "up" : "down";
  if (quest)
    fold.style.setProperty(
      "--tier-color",
      questTier(quest, world, known).color,
    );
  else fold.style.removeProperty("--tier-color");
}

export function questPile({ actor, own, table, picked, selected, listener, dreams = [] }) {
  const groups = new Map();
  if (own.length) groups.set(actor, [...own]);
  for (const { id, beside, owner } of table) {
    const holder = beside ?? owner;
    if (!groups.has(holder)) groups.set(holder, []);
    groups.get(holder).push(id);
  }
  const automatic = table.find(t => t.id === listener);
  const chosen = [...groups.keys()].find(owner => groups.get(owner).includes(picked));
  const visible = selected.findLast(owner => groups.has(owner));
  const holder = chosen ?? visible ?? automatic?.beside ?? automatic?.owner;
  const ids = groups.get(holder) ?? [];
  const front = chosen ? picked : !visible && automatic ? automatic.id : ids[0];
  return (id) => {
    const dream = dreams.includes(id);
    const shown = dreams.length ? dream : id === front;
    return {
      kind: "quest", chosen: id === picked, open: dream, top: shown, shown, fanned: !dreams.length && ids.includes(id),
      under: shown && !dream ? ids.length - 1 : 0,
      next: shown && !dream && ids.length > 1 ? ids[(ids.indexOf(id) + 1) % ids.length] : null,
    };
  };
}
export function rememberedQuests(world, viewer, facts = recalled(world, viewer)) {
  return facts.flatMap((id) => {
    const owner = world.knowledge?.facts?.[id]?.source?.actorId;
    const card = owner && world.placeCard?.[owner];
    const want = owner && !card && ownerWant(world, owner);
    const live = card ? id === placeFactId(owner, card) : Boolean(want) && id === questFactId(owner, want);
    const shown = live && knowsFact(world, viewer, id) && ownerCard(world, viewer, owner);
    if (!shown) return [];
    const teller = world.knowledge.known[viewer][id].teller;
    return teller && teller !== owner ? [{ ...shown, heardFrom: teller }] : [shown];
  }).reverse();
}
