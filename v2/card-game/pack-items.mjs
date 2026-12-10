// Things that are used up and come back (rules 95). Each physical thing has
// its own saved record, even when several portions share one recipe type.
//
//   home            Consumed things return home. Made goods and Wine wait
//                   used up until replaced; other raw goods return at once.
//   absent hands    At dawn a thing marked `absentReturn` goes home from an
//                   absent traveler's hands (held for the owner's decision
//                   on absence penalties). A thing left lying stays there.
//   spends          A lane marked `spends` uses up the cargo that opened it
//                   when the ship arrives. Its free return leaves loose homed
//                   things on the quay it sails from.
//   kits            When every thing of a pack kit is home, its event scatters
//                   them to listed places, seeded by the run, the kit's count
//                   and the turn.
import { awayAvatar, humanAvatar, humanPresent } from "./human-cast.mjs";
import { bringBack, gone, sendHome, usedUp, useUp } from "./item-use.mjs";
import { DAYLIGHT_TURNS, presentStock, runHash } from "./pack-rules.mjs";
import {
  conditionsMet,
  entityActive,
  entityEnabled,
  entityShown,
  itemCopies,
  itemTypeMatches,
  packDefinitions,
  packPlaces,
  packIdOf,
  hub,
  packThings,
  returnPlace,
  transports,
} from "./pack-registry.mjs";
import { laneBetween } from "./pack-transport.mjs";
import { restForGood } from "./world/for-good.mjs";
import { scatterAboard } from "./world/heirloom.mjs";
import { heirOf } from "./world/office-authority.mjs";
import { heldInWilderness, scatterConsumedToWilderness } from "./world/wilderness.mjs";
import { worldLife } from "./resident-home.mjs";
import { isWineStock, wineProductionReady } from "./wine-production.mjs";

const homed = Object.keys(packThings)
  .filter((id) => packThings[id].home)
  .sort();
export const packKits = packDefinitions.flatMap((pack) =>
  (pack.kits || []).map((kit) => ({ ...kit, packId: pack.id })),
);

// Reserved possessions remain available to people, but do not invite an
// unsolicited resident pickup before their authored return is complete.
export const reservedItem = (s, id) => {
  const thing = packThings[id];
  return Boolean(thing?.reservedUntil?.length &&
    !conditionsMet(s, thing.packId, thing.reservedUntil));
};

function rootOf(s, id) {
  let holder = s.items[id].holder;
  for (let i = 0; i < 32 && s.items[holder]; i++)
    holder = s.items[holder].holder;
  return holder;
}
const the = (name) => (/^(the|a|an) /iu.test(name) ? name : `the ${name}`);
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const note = (s, id, text) => {
  s.items[id].history = [
    ...s.items[id].history,
    `Turn ${s.turn}: ${text}`,
  ].slice(-12);
};

// A thing back in play only where its own conditions let it be seen;
// otherwise it stays used up.
function tryBack(s, id, holder) {
  if (gone(s, id)) return false;
  // Replenishment can start on the next turn after someone offers this exact portion.
  const offering = s.polynicesRitual?.deliveries.at(-1);
  if (offering?.item === id && offering.turn === s.turn) return false;
  bringBack(s, id, holder);
  // A sealed item comes home shut, which is still in play (rules 133).
  if (entityEnabled(s, id) || (packThings[id].sealed && entityShown(s, id)))
    return true;
  s.items[id].holder = packThings[id].holder;
  s.usedUp = [...s.usedUp, id].sort();
  return false;
}

// Consumption clears custody and history, then returns renewable raw stock.
// Wine and crafted goods remain used up until production.
export const restOf = (id) => packThings[id].home ?? packThings[id].holder;
export const rawThing = (id) =>
  Boolean(packThings[id]?.home && !packThings[id].locked && !isWineStock(id));
export function consume(s, id) {
  useUp(s, id, packThings[id].holder);
  if (worldLife.visits && scatterConsumedToWilderness(s, id)) return;
  if (rawThing(id)) tryBack(s, id, returnPlace(s, id));
}
const lockedThings = Object.keys(packThings)
  .filter((id) => packThings[id].locked)
  .sort();
export const makerOf = (s, id) => {
  const by = packThings[id].locked.by;
  return s.actors[by]?.fate?.state === "grave" ? heirOf(s, by) ?? by : by;
};
export const craftPlace = (s, id) => {
  const thing = packThings[id];
  return thing.locked?.tool ? s.actors[makerOf(s, id)]?.place : thing.home;
};
const placeOf = (s, id) => s.actors[rootOf(s, id)]?.place ?? rootOf(s, id);
export const toolReady = (s, id) => {
  const tool = packThings[id].locked.tool;
  return !tool || (s.items[tool] && entityActive(s, tool) && placeOf(s, tool) === craftPlace(s, id));
};
// A crafted thing still locked at its home, waiting for its maker.
export const lockedAt = (s, place) =>
  lockedThings.filter(
    (id) =>
      usedUp(s, id) &&
      craftPlace(s, id) === place &&
      entityActive(s, makerOf(s, id)),
  );

export function craftSupplies(s, id, offered) {
  const { locked } = packThings[id], home = craftPlace(s, id);
  const slots = locked.consumes.map((expected) => {
    const copies = itemCopies(expected).filter(
      (copy) =>
        s.items[copy] &&
        itemTypeMatches(expected, copy) &&
        entityActive(s, copy),
    );
    const ready = copies.filter((copy) =>
      [makerOf(s, id), home].includes(rootOf(s, copy)),
    );
    return { expected, copies, ready };
  });
  const used = new Set();
  // Keep a named copy for its exact slot before choosing interchangeable stock.
  for (const slot of [...slots].sort(
    (a, b) => itemCopies(a.expected).length - itemCopies(b.expected).length,
  )) {
    slot.selected =
      slot.ready.includes(offered) && !used.has(offered)
        ? offered
        : slot.ready.find((copy) => !used.has(copy));
    if (slot.selected) used.add(slot.selected);
  }
  return slots;
}

export function placeCraftOutput(world, action) {
  if (action?.kind !== "drop" || !action.item ||
    world.actors[action.actor]?.place !== action.target ||
    !packPlaces[action.target] || !entityActive(world, action.target)) return null;
  const placed = {
    ...world,
    items: { ...world.items, [action.item]: { ...world.items[action.item], holder: action.target } },
  };
  return Object.keys(packThings).sort().find((id) => {
    const { home, locked } = packThings[id];
    if (!locked || locked.by !== action.target || home !== action.target ||
      !usedUp(world, id) || gone(world, id) ||
      (isWineStock(id) && !wineProductionReady(world))) return false;
    const available = { ...placed, usedUp: world.usedUp.filter((copy) => copy !== id) };
    if (!entityEnabled(available, id)) return false;
    const supplies = craftSupplies(placed, id, action.item).map((slot) => slot.selected);
    return supplies.every(Boolean) && supplies.includes(action.item);
  }) ?? null;
}

// At its home, a recipe consumes the final offered input once all supplies
// are ready. An NPC accepts gifts or Drops; a place recipe requires a Drop.
export function settleCrafting(s, a, nameOf, log) {
  const weavers = readyWeavers(s);
  for (const id of lockedThings) {
    const { locked } = packThings[id], home = craftPlace(s, id), by = makerOf(s, id),
      placeMaker = Boolean(packPlaces[by] && by === home),
      maker = s.actors[by];
    if (!usedUp(s, id) || (!placeMaker && (!maker || maker.place !== home))) continue;
    if (isWineStock(id) && !wineProductionReady(s)) continue;
    const handed =
      ((!placeMaker && ["give", "trade"].includes(a.kind) && a.target === by) ||
        (a.kind === "drop" && a.target === home)) &&
      locked.consumes.some((expected) => itemTypeMatches(expected, a.item));
    if (!handed || !entityActive(s, by) || !toolReady(s, id)) continue;
    if (locked.tool && a.kind === "drop" && ambiguousWeave(s, id, weavers)) continue;
    const consumedIds = craftSupplies(s, id, a.item).map(
      (slot) => slot.selected,
    );
    if (
      consumedIds.some((copy) => !copy) ||
      !consumedIds.includes(a.item) ||
      !tryBack(s, id, home)
    )
      continue;
    for (const copy of consumedIds) consume(s, copy);
    const used = consumedIds.map((copy) => the(nameOf(copy)));
    const performer = placeMaker ? a.actor : by;
    const words = locked.tool
      ? `${nameOf(performer)} weaves ${the(nameOf(id))} on ${the(nameOf(locked.tool))}.`
      : id === "willows-paddle"
        ? `${nameOf(performer)} frees ${the(nameOf(id))} with ${used[0]}.`
        : `${nameOf(performer)} ${placeMaker ? "presses" : "uses"} ${used.slice(0, -1).join(", ")}${used.length > 1 ? " and " : ""}${used.at(-1)}${placeMaker ? ` at ${nameOf(home)}` : ""}. ${capital(the(nameOf(id)))} is ready.`;
    log(
      words,
      home,
      {
        actorId: performer,
        itemId: id,
        consumedIds,
        holderId: s.items[id].holder,
      },
    );
  }
}

const weaving = lockedThings.filter((id) => packThings[id].locked.tool);
const readyWeavers = (s) => weaving.filter((id) =>
  usedUp(s, id) && !gone(s, id) && entityActive(s, makerOf(s, id)) && toolReady(s, id));
export function wantsWeavingSupply(s, recipient, item) {
  return weaving.some((id) => makerOf(s, id) === recipient && usedUp(s, id) &&
    !gone(s, id) && toolReady(s, id) &&
    packThings[id].locked.consumes.some((expected) => itemTypeMatches(expected, item)));
}
function ambiguousWeave(s, id, weavers) {
  const lock = packThings[id].locked;
  return weavers.some((other) => other !== id && craftPlace(s, other) === craftPlace(s, id) &&
    packThings[other].locked.consumes.some((item) => lock.consumes.includes(item)));
}

export function settleReadyCrafts(s, nameOf, log) {
  const weavers = readyWeavers(s);
  for (const id of lockedThings) {
    const { locked } = packThings[id], home = craftPlace(s, id), by = makerOf(s, id);
    if (!home || !usedUp(s, id) || s.actors[by]?.place !== home ||
        !entityActive(s, by)) continue;
    if (isWineStock(id) && !wineProductionReady(s)) continue;
    const consumedIds = craftSupplies(s, id).map((slot) => slot.selected);
    if (locked.tool && (!weavers.includes(id) || (ambiguousWeave(s, id, weavers) &&
      !consumedIds.every((copy) => copy && rootOf(s, copy) === by)))) continue;
    const untouchedSupply = (copy) => !s.items[copy].history.length &&
      packThings[copy].returnsTo?.includes(s.items[copy].holder);
    if (consumedIds.some((copy) => !copy || rootOf(s, copy) === packThings[copy].home ||
      (locked.tool && untouchedSupply(copy))) || !tryBack(s, id, home)) continue;
    for (const copy of consumedIds) consume(s, copy);
    const used = consumedIds.map((copy) => the(nameOf(copy)));
    log(
      locked.tool ? `${nameOf(by)} weaves ${the(nameOf(id))} on ${the(nameOf(locked.tool))}.` :
        `${nameOf(by)} uses ${used.slice(0, -1).join(", ")}${used.length > 1 ? " and " : ""}${used.at(-1)}. ${capital(the(nameOf(id)))} is ready.`,
      home,
    );
  }
}

const sealedIds = () =>
  Object.keys(packThings)
    .filter((id) => packThings[id].sealed)
    .sort();
export function settleSealedItems(s, nameOf, log) {
  for (const id of sealedIds()) {
    if (usedUp(s, id) || entityEnabled(s, id) || !entityShown(s, id)) continue;
    const rest = restOf(id);
    if (s.items[id].holder === rest) continue;
    const root = rootOf(s, id);
    const where = s.actors[root]?.place ?? root;
    sendHome(s, id, rest);
    // A shut item keeps no history: a save checks it lies as authored.
    log(
      `${capital(the(nameOf(id)))} goes back to ${the(nameOf(rest))} and is sealed again.`,
      where,
    );
  }
}

// A craft records the ingredients used in that occurrence. Later custody and
// recipe edits keep their own meaning; retained source actions still agree.
export function validCraftEvent(s, event) {
  if (event.verb !== "craft") return event.consumedIds === undefined;
  const { consumedIds, sourceSeq } = event;
  if (
    event.kind !== "narration" ||
    event.generated ||
    !Object.hasOwn(s.actors, event.actorId) ||
    !Object.hasOwn(s.items, event.itemId) ||
    !Number.isSafeInteger(event.seq) ||
    !Number.isSafeInteger(event.turn) ||
    event.turn < 0 || event.turn > s.turn ||
    !Number.isSafeInteger(sourceSeq) ||
    sourceSeq < 1 || sourceSeq >= event.seq ||
    !Array.isArray(consumedIds) ||
    consumedIds.length < 1 || consumedIds.length > 3 ||
    consumedIds.some((id, i) =>
      !Object.hasOwn(s.items, id) || id === event.itemId || consumedIds.indexOf(id) !== i) ||
    !Array.isArray(event.witnesses) ||
    !event.witnesses.includes(event.actorId)
  )
    return false;
  const source = s.log.find((entry) => entry.seq === sourceSeq);
  return (
    !source ||
    (source.kind === "action" && source.turn === event.turn &&
      ["give", "trade", "drop"].includes(source.verb) &&
      (source.verb === "drop" || source.accepted === true) && consumedIds.includes(source.itemId) &&
      source.targetId === (source.verb === "drop" ? event.locationId : event.actorId))
  );
}

// The light change and long rests this round brought.
export function itemEvents(s) {
  const events = [];
  if (s.turn > 0 && s.turn % DAYLIGHT_TURNS === 0)
    events.push(Math.floor(s.turn / DAYLIGHT_TURNS) % 2 ? "dusk" : "dawn");
  if ((s.log || []).some((e) => e.turn === s.turn && e.rest === "long"))
    events.push("rest");
  return events;
}

// The cargo that opened a lane, as it lies aboard: each named thing aboard,
// the first open alternative of an `any`, and one thing from a named pack.
function cargo(s, t, conditions) {
  const out = [];
  for (const c of conditions) {
    if (["item_present", "item_at"].includes(c.kind) && c.place === t.place) {
      const id = presentStock(s, c);
      if (packThings[id]) out.push(id);
    }
    if (
      ["pack_item_present", "home_item_present"].includes(c.kind) &&
      c.place === t.place
    ) {
      const id = Object.keys(packThings)
        .sort()
        .find((id) => {
          if (!(c.pack ? packThings[id].packId === c.pack : restForGood(id) === c.home) ||
              !entityActive(s, id)) return false;
          const root = rootOf(s, id);
          return (s.actors[root]?.place ?? root) === c.place;
        });
      if (id) out.push(id);
    }
    if (c.kind === "any")
      for (const option of c.conditions) {
        const found = cargo(s, t, [option]);
        if (found.length) {
          out.push(...found);
          break;
        }
      }
  }
  return [...new Set(out)];
}
// A return voyage is a free lane back along one that spends.
const returnVoyage = (t, from, to) =>
  !laneBetween(t, from, to)?.opensWith &&
  (t.lanes || []).some(
    (lane) => lane.spends && lane.from === to && lane.to === from,
  );

export function settleVoyageCargo(s, voyages, nameOf, log) {
  scatterAboard(s, nameOf, log);
  for (const v of voyages) {
    const t = transports[v.id];
    if (v.kind === "arrive" && laneBetween(t, v.from, v.dock)?.spends)
      for (const id of cargo(s, t, laneBetween(t, v.from, v.dock).opensWith)) {
        // Only a thing with a home is ever spent, so it can come back.
        if (!packThings[id].home) continue;
        consume(s, id);
        log(`The voyage uses up ${the(nameOf(id))}.`, t.place);
      }
    if (v.kind === "sail" && returnVoyage(t, v.from, v.to))
      for (const id of homed)
        if (!usedUp(s, id) && s.items[id].holder === t.place) {
          const text = `${capital(the(nameOf(t.place)))} leaves ${the(nameOf(id))} at ${nameOf(v.from)}.`;
          s.items[id].holder = v.from;
          note(s, id, text);
          log(text, v.from);
        }
  }
}

const sought = (s, holder, id) =>
  awayAvatar(s, holder) &&
  [s.actors[holder].want, ...(s.actors[holder].under || [])].some(
    (w) => w && (w.target === id || w.step?.items?.includes(id)),
  );
const absentHolder = (s, holder, id) =>
  humanAvatar(holder) && !humanPresent(s, holder) && !sought(s, holder, id);
const heldByAbsent = (s, id) =>
  packThings[id].absentReturn && absentHolder(s, rootOf(s, id), id);

const appeared = (s, id) =>
  !packThings[id].startsUsed ||
  packDefinitions.some((pack) => (pack.choices || []).some((c) =>
    s.packs?.[pack.id]?.receipts?.[c.id] !== undefined &&
    c.effects.some((e) => e.kind === "drop_item" && e.item === id)));
export function returnRawHome(s) {
  const back = [];
  for (const id of homed) {
    const { home } = packThings[id];
    if (!rawThing(id) || !usedUp(s, id) || gone(s, id) ||
        heldInWilderness(s, id) || !entityActive(s, home) || !appeared(s, id))
      continue;
    if (tryBack(s, id, home)) back.push(id);
  }
  return back;
}

export function settleItemMakers(s, nameOf, log) {
  for (const id of lockedThings) {
    const { consumes } = packThings[id].locked, by = makerOf(s, id);
    const tool = Boolean(packThings[by]), where = tool ? placeOf : rootOf;
    if (!(tool || (s.actors[by] && !packThings[id].home && !packThings[id].locked.tool)) || !usedUp(s, id) || !entityActive(s, by)) continue;
    const at = tool ? placeOf(s, by) : by;
    const inputs = consumes.map((kind) => itemCopies(kind).find((copy) =>
      s.items[copy] && itemTypeMatches(kind, copy) && entityActive(s, copy) &&
      where(s, copy) === at));
    if (inputs.some((copy) => !copy) || !tryBack(s, id, at)) continue;
    for (const copy of inputs) consume(s, copy);
    const used = inputs.map((copy) => the(nameOf(copy)));
    log(`${tool ? capital(the(nameOf(by))) : nameOf(by)} turns ${used.join(" and ")} into ${the(nameOf(id))}.`, tool ? at : s.actors[by].place);
  }
}

export function settleItemCycle(s, nameOf, log) {
  settleReadyCrafts(s, nameOf, log);
  settleItemMakers(s, nameOf, log);
  for (const id of returnRawHome(s)) {
    const { home } = packThings[id];
    log(`${capital(the(nameOf(home)))} has ${the(nameOf(id))} again.`, home);
  }
  const events = itemEvents(s);
  if (!events.length) return;
  if (events.includes("dawn")) {
    for (const [id, thing] of Object.entries(packThings)) {
      const places = [thing.recoverTo].flat().filter((p) => p && entityActive(s, p));
      if (!places.length || usedUp(s, id) || !entityEnabled(s, id)) continue;
      const holder = rootOf(s, id);
      const absent = absentHolder(s, holder, id);
      const present = s.actors[holder] || packPlaces[holder] || hub.places.includes(holder);
      if (places.includes(holder) || (!absent && present && entityActive(s, holder))) continue;
      const to = places[runHash(s, `recover:${id}:${s.turn}`) % places.length];
      // Only genuinely absent custody recovers. Loose deposits stay put;
      // an intentionally locked destination is still an active place.
      s.items[id].holder = to;
      const text = `${capital(the(nameOf(to)))} has ${the(nameOf(id))} back.`;
      note(s, id, text);
      log(text, to);
    }
    for (const id of homed) {
      const home = packThings[id].home;
      if (usedUp(s, id) || !entityActive(s, home) || !heldByAbsent(s, id))
        continue;
      const text = `${capital(the(nameOf(home)))} has ${the(nameOf(id))} back.`;
      s.items[id].holder = home;
      note(s, id, text);
      log(text, home);
    }
  }
  for (const kit of packKits) scatterKit(s, kit, events, nameOf, log);
}

function scatterKit(s, kit, events, nameOf, log) {
  if (
    !events.includes(kit.on) ||
    !conditionsMet(s, kit.packId, kit.requires || []) ||
    !kit.items.every(
      (id) => !usedUp(s, id) && s.items[id].holder === packThings[id].home,
    )
  )
    return;
  const places = kit.places.filter((id) => entityActive(s, id)).sort();
  if (!places.length) return;
  const count = s.scatters?.[kit.id] ?? 0;
  // Each place takes one thing until every place has one.
  let left = places;
  for (const id of [...kit.items].sort()) {
    const home = packThings[id].home;
    if (!left.some((p) => p !== home)) left = places;
    const choices = left.filter((p) => p !== home);
    if (!choices.length) continue;
    const to =
      choices[
        runHash(s, `kit:${kit.id}:${count}:${s.turn}:${id}`) % choices.length
      ];
    left = left.filter((p) => p !== to);
    const text = `${capital(the(nameOf(home)))} no longer has ${the(nameOf(id))}.`;
    s.items[id].holder = to;
    note(s, id, text);
    log(text, home);
  }
  s.scatters = { ...(s.scatters || {}), [kit.id]: count + 1 };
}

const scatteredItems = Object.keys(packThings)
  .filter((id) => packThings[id].scatterOutside)
  .sort();

// Cross-world keepsakes can name their starting places. Use one world per
// item before repeating a world, with the most constrained items placed first.
function scatterOutside(s) {
  // Shared creation and seedless imports receive their host seed afterward.
  if (!s.run) return;
  const groups = [
    { id: "hub", places: hub.places },
    ...packDefinitions.filter((p) => hub.packEntries[p.id]).map((p) =>
      ({ id: p.id, places: [p.entry] })),
  ];
  const used = new Map();
  const pending = [];
  for (const id of scatteredItems) {
    const thing = packThings[id], item = s.items[id];
    if (!item) continue;
    const taken = used.get(thing.packId) || new Set();
    used.set(thing.packId, taken);
    // History records the initial placement once. Existing custody, deliberate
    // deposits and already moved items survive content upgrades and reloads.
    if (item.holder !== thing.holder || item.history.length || usedUp(s, id)) {
      taken.add(packIdOf(rootOf(s, id)));
      continue;
    }
    const authored = Array.isArray(thing.scatterOutside) ? thing.scatterOutside : null;
    const candidates = groups.filter((g) => g.id !== thing.packId).map((g) => ({
      ...g, places: (authored || g.places).filter((p) =>
        packIdOf(p) === g.id && entityActive(s, p) && !packPlaces[p]?.requires?.length,
      ),
    })).filter((g) => g.places.length);
    if (candidates.length) pending.push({ id, item, candidates, taken });
  }
  pending.sort((a, b) => a.candidates.length - b.candidates.length);
  for (const { id, item, candidates, taken } of pending) {
    const fresh = candidates.filter((g) => !taken.has(g.id));
    const choices = fresh.length ? fresh : candidates;
    const group = choices[runHash(s, `scatter-world:${packThings[id].packId}:${id}`) % choices.length];
    item.holder = group.places[runHash(s, `scatter-place:${id}`) % group.places.length];
    taken.add(group.id);
    note(s, id, "Waiting beyond its home world.");
  }
}

// A world from before rules 95 takes the used-up list once: a thing that now
// starts used up and still lies untouched where it starts leaves play. A
// thing added to a later world starts as its content says.
export function installItemCycle(s, added = []) {
  const starts = (id) =>
    packThings[id]?.startsUsed === true &&
    s.items[id]?.holder === packThings[id].holder &&
    !s.items[id].history.length;
  const fresh = Array.isArray(s.usedUp) ? added : Object.keys(s.items);
  s.usedUp = [
    ...new Set([...(s.usedUp || []), ...fresh.filter(starts)]),
  ].sort();
  if (s.gone !== undefined) {
    s.gone = Array.isArray(s.gone)
      ? [...new Set(s.gone)].filter((id) => s.usedUp.includes(id)).sort()
      : [];
    if (!s.gone.length) delete s.gone;
  }
  scatterOutside(s);
}

const whole = (n) => Number.isSafeInteger(n) && n > 0;
export const validItemCycle = (s) =>
  Array.isArray(s.usedUp) &&
  s.usedUp.every(
    (id, i) =>
      (!i || s.usedUp[i - 1] < id) &&
      (packThings[id]
        ? [
            packThings[id].holder,
            restOf(id),
            ...(gone(s, id) ? [restForGood(id)] : []),
          ].includes(s.items[id]?.holder)
        : gone(s, id) && s.items[id]?.holder === restForGood(id)) &&
      s.items[id].history.length === 0,
  ) &&
  (s.scatters === undefined ||
    (Boolean(s.scatters) &&
      typeof s.scatters === "object" &&
      !Array.isArray(s.scatters) &&
      Object.entries(s.scatters).every(
        ([id, n]) => packKits.some((kit) => kit.id === id) && whole(n),
      ))) &&
  (s.gone === undefined ||
    (Array.isArray(s.gone) &&
      s.gone.length > 0 &&
      s.gone.every(
        (id, i) => s.usedUp.includes(id) && (!i || s.gone[i - 1] < id),
      )));
